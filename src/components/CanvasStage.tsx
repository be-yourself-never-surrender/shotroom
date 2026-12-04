import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Columns2,
  Crosshair,
  Eye,
  Film,
  Grid3X3,
  Hand,
  LayoutGrid,
  Maximize2,
  MessageSquarePlus,
  MousePointer2,
  Network,
  Plus,
  Sparkles,
  SquareDashedMousePointer,
  Trash2,
  Video,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  CanvasMode,
  CanvasPoint,
  ContinuityBibleData,
  GraphCommentBox,
  Locale,
  NormalizedBox,
  RegionAnnotation,
  Shot,
} from '../types/studio';
import {
  ASPECT_RATIO_DIMENSIONS,
  buildCssFilter,
  cropRegionThumbnail,
  LUT_PRESET_INFO,
} from '../lib/continuityEngine';
import { t } from '../lib/i18n';

type CanvasTool = 'select' | 'box' | 'pan';

interface CanvasStageProps {
  shots: Shot[];
  selectedShot: Shot;
  bible: ContinuityBibleData;
  graphComments: GraphCommentBox[];
  canvasMode: CanvasMode;
  onCanvasModeChange: (mode: CanvasMode) => void;
  onSelectShot: (shotId: string) => void;
  onSelectRevision: (shotId: string, revisionId: string) => void;
  onMoveShotNode: (shotId: string, pos: CanvasPoint) => void;
  onMoveBibleNode: (kind: 'character' | 'prop' | 'location', id: string, pos: CanvasPoint) => void;
  onLinkEntityToShot: (kind: 'character' | 'prop' | 'location', entityId: string, shotId: string) => void;
  onTidyGraphLayout: () => void;
  onAddShot: () => void;
  onSubmitRegionRevision: (
    shotId: string,
    payload: {
      box: NormalizedBox;
      comment: string;
      tag: string;
      linkedEntityId?: string;
      scope: 'inpaint' | 'video' | 'note';
    }
  ) => Promise<void>;
  onSubmitGraphBoxRevision: (payload: {
    worldRect: { x: number; y: number; w: number; h: number };
    targetShotIds: string[];
    comment: string;
    tag: string;
  }) => Promise<void>;
  onDeleteAnnotation: (shotId: string, annotationId: string) => void;
  onResolveAnnotation: (shotId: string, annotationId: string) => void;
  onRerunAnnotation: (shotId: string, annotation: RegionAnnotation) => Promise<void>;
  onDeleteGraphComment: (commentId: string) => void;
  onQuickGenerateImage: (shotId: string) => Promise<void>;
  onQuickGenerateVideo: (shotId: string) => Promise<void>;
  isPlaying: boolean;
  shotProgress: number; // 0..1 inside active shot
  subtitlesEnabled: boolean;
  onPauseForFix: () => void;
  isBusy: boolean;
  locale: Locale;
}

const DIRECTOR_TAGS = [
  'Fix Face / Match Bible',
  'Adjust Lighting',
  'Fix Hands / Anatomy',
  'Match Wardrobe',
  'Remove Object',
  'Refine Background',
  'Improve Motion',
];

const REF_W = 204;
const REF_H = 128;
const SHOT_W = 216;
const SHOT_H = 148;
const TAKE_W = 132;
const TAKE_H = 88;

function bezierPath(x1: number, y1: number, x2: number, y2: number): string {
  const dx = Math.max(60, Math.abs(x2 - x1) * 0.48);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
}

function getMotionStyle(motion: Shot['cameraMotion'], progress: number, isPlaying: boolean): React.CSSProperties {
  if (!isPlaying) return {};
  const p = Math.max(0, Math.min(1, progress));
  let s = 1;
  let tx = 0;
  let ty = 0;
  if (motion === 'push-in') s = 1 + p * 0.09;
  else if (motion === 'pull-out') s = 1.09 - p * 0.09;
  else if (motion === 'pan-left') {
    s = 1.08;
    tx = (0.5 - p) * 5;
  } else if (motion === 'pan-right') {
    s = 1.08;
    tx = (p - 0.5) * 5;
  } else if (motion === 'tilt-up') {
    s = 1.08;
    ty = (0.5 - p) * 4;
  } else if (motion === 'handheld') {
    s = 1.05;
    tx = Math.sin(p * Math.PI * 3) * 1.1;
    ty = Math.cos(p * Math.PI * 2.5) * 0.8;
  }
  return {
    transform: `scale(${s.toFixed(4)}) translate(${tx.toFixed(2)}%, ${ty.toFixed(2)}%)`,
    transition: 'transform 80ms linear',
  };
}

export const CanvasStage: React.FC<CanvasStageProps> = ({
  shots,
  selectedShot,
  bible,
  graphComments,
  canvasMode,
  onCanvasModeChange,
  onSelectShot,
  onSelectRevision,
  onMoveShotNode,
  onMoveBibleNode,
  onLinkEntityToShot,
  onTidyGraphLayout,
  onAddShot,
  onSubmitRegionRevision,
  onSubmitGraphBoxRevision,
  onDeleteAnnotation,
  onResolveAnnotation,
  onRerunAnnotation,
  onDeleteGraphComment,
  onQuickGenerateImage,
  onQuickGenerateVideo,
  isPlaying,
  shotProgress,
  subtitlesEnabled,
  onPauseForFix,
  isBusy,
  locale,
}) => {
  const [tool, setTool] = useState<CanvasTool>('select');
  const [showGuides, setShowGuides] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [compareSplit, setCompareSplit] = useState(50);

  // Infinite Graph Viewport Transform
  const graphContainerRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(0.66);
  const [pan, setPan] = useState<CanvasPoint>({ x: 24, y: 18 });
  const [hoveredEntityId, setHoveredEntityId] = useState<string | null>(null);
  const [hoveredShotId, setHoveredShotId] = useState<string | null>(null);

  // Interactive Node & Wire Dragging on Graph
  const [draggingNode, setDraggingNode] = useState<{
    kind: 'shot' | 'character' | 'prop' | 'location';
    id: string;
    startMouse: CanvasPoint;
    startPos: CanvasPoint;
  } | null>(null);

  const [wiringFrom, setWiringFrom] = useState<{
    kind: 'character' | 'prop' | 'location';
    id: string;
    startWorld: CanvasPoint;
    currentWorld: CanvasPoint;
  } | null>(null);

  // Graph Marquee Box Selection + Right-Click AI Comment Popover
  const [graphDraftBox, setGraphDraftBox] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);
  const [graphBoxDragStart, setGraphBoxDragStart] = useState<CanvasPoint | null>(null);
  const [graphPopover, setGraphPopover] = useState<{
    screenX: number;
    screenY: number;
    worldRect: { x: number; y: number; w: number; h: number };
    targetShotIds: string[];
  } | null>(null);

  // Frame Editor Box Selection + Right-Click AI Comment Popover
  const frameBoxRef = useRef<HTMLDivElement>(null);
  const [frameDraftBox, setFrameDraftBox] = useState<NormalizedBox | null>(null);
  const [frameDragOrigin, setFrameDragOrigin] = useState<{ x: number; y: number } | null>(null);
  const [framePopover, setFramePopover] = useState<{
    screenX: number;
    screenY: number;
    box: NormalizedBox;
    cropThumb: string;
  } | null>(null);

  // Shared Popover Form State
  const [commentText, setCommentText] = useState('');
  const [commentTag, setCommentTag] = useState(DIRECTOR_TAGS[0]);
  const [linkedEntityId, setLinkedEntityId] = useState('');
  const [revisionScope, setRevisionScope] = useState<'inpaint' | 'video' | 'note'>('inpaint');
  const [submittingComment, setSubmittingComment] = useState(false);

  // Sync keyboard shortcuts for tools inside CanvasStage (B / V / H)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key.toLowerCase() === 'b') setTool('box');
      if (e.key.toLowerCase() === 'v') setTool('select');
      if (e.key.toLowerCase() === 'h') setTool('pan');
      if (e.key === 'Escape') {
        setFrameDraftBox(null);
        setFramePopover(null);
        setGraphDraftBox(null);
        setGraphPopover(null);
        setWiringFrom(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Reset compare mode if selected shot only has 1 revision
  useEffect(() => {
    if (selectedShot.revisions.length < 2) setCompareMode(false);
  }, [selectedShot.id, selectedShot.revisions.length]);

  const screenToWorld = (clientX: number, clientY: number): CanvasPoint => {
    const rect = graphContainerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left - pan.x) / zoom,
      y: (clientY - rect.top - pan.y) / zoom,
    };
  };

  const fitGraphToView = () => {
    const el = graphContainerRef.current;
    if (!el) return;
    const allX: number[] = [40];
    const allY: number[] = [36];
    bible.characters.forEach((c) => {
      allX.push(c.canvasPos.x, c.canvasPos.x + REF_W);
      allY.push(c.canvasPos.y, c.canvasPos.y + REF_H);
    });
    bible.props.forEach((p) => {
      allX.push(p.canvasPos.x, p.canvasPos.x + REF_W);
      allY.push(p.canvasPos.y, p.canvasPos.y + REF_H);
    });
    bible.locations.forEach((l) => {
      allX.push(l.canvasPos.x, l.canvasPos.x + REF_W);
      allY.push(l.canvasPos.y, l.canvasPos.y + REF_H);
    });
    shots.forEach((s) => {
      const extraTakeW = Math.max(0, s.revisions.length - 1) * (TAKE_W + 24);
      allX.push(s.canvasPos.x, s.canvasPos.x + SHOT_W + extraTakeW);
      allY.push(s.canvasPos.y, s.canvasPos.y + SHOT_H);
    });

    const minX = Math.min(...allX) - 40;
    const maxX = Math.max(...allX) + 60;
    const minY = Math.min(...allY) - 40;
    const maxY = Math.max(...allY) + 60;
    const contentW = Math.max(400, maxX - minX);
    const contentH = Math.max(300, maxY - minY);
    const rect = el.getBoundingClientRect();
    const nextZoom = Math.max(0.28, Math.min(1.1, Math.min(rect.width / contentW, rect.height / contentH)));
    setZoom(nextZoom);
    setPan({
      x: (rect.width - contentW * nextZoom) / 2 - minX * nextZoom,
      y: (rect.height - contentH * nextZoom) / 2 - minY * nextZoom,
    });
  };

  // Global mouse listeners for node drag / wire drag on Infinite Graph
  useEffect(() => {
    if (!draggingNode && !wiringFrom) return;
    const onMove = (e: MouseEvent) => {
      if (draggingNode) {
        const dx = (e.clientX - draggingNode.startMouse.x) / zoom;
        const dy = (e.clientY - draggingNode.startMouse.y) / zoom;
        const nextPos = {
          x: Math.round(draggingNode.startPos.x + dx),
          y: Math.round(draggingNode.startPos.y + dy),
        };
        if (draggingNode.kind === 'shot') {
          onMoveShotNode(draggingNode.id, nextPos);
        } else {
          onMoveBibleNode(draggingNode.kind, draggingNode.id, nextPos);
        }
      }
      if (wiringFrom) {
        setWiringFrom((prev) =>
          prev ? { ...prev, currentWorld: screenToWorld(e.clientX, e.clientY) } : null
        );
      }
    };
    const onUp = () => {
      setDraggingNode(null);
      setWiringFrom(null);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [draggingNode, wiringFrom, zoom, pan]);

  // Graph Wheel Zoom
  const handleGraphWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.09 : 0.91;
    const nextZoom = Math.max(0.24, Math.min(1.85, zoom * factor));
    const rect = graphContainerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const wx = (mx - pan.x) / zoom;
    const wy = (my - pan.y) / zoom;
    setZoom(nextZoom);
    setPan({ x: mx - wx * nextZoom, y: my - wy * nextZoom });
  };

  // Graph Background MouseDown (Pan OR Marquee Box Select)
  const handleGraphMouseDown = (e: React.MouseEvent) => {
    if (e.button === 2) return; // handled by onContextMenu
    setGraphPopover(null);

    const isBoxMode = tool === 'box' || e.shiftKey;
    if (isBoxMode && e.button === 0) {
      const worldPt = screenToWorld(e.clientX, e.clientY);
      setGraphBoxDragStart(worldPt);
      setGraphDraftBox({ x: worldPt.x, y: worldPt.y, w: 0, h: 0 });
      return;
    }

    if (e.button === 0 || e.button === 1) {
      const startX = e.clientX;
      const startY = e.clientY;
      const originPan = { ...pan };
      const onMove = (ev: MouseEvent) => {
        setPan({
          x: originPan.x + (ev.clientX - startX),
          y: originPan.y + (ev.clientY - startY),
        });
      };
      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    }
  };

  const handleGraphMouseMove = (e: React.MouseEvent) => {
    if (!graphBoxDragStart) return;
    const cur = screenToWorld(e.clientX, e.clientY);
    setGraphDraftBox({
      x: Math.min(graphBoxDragStart.x, cur.x),
      y: Math.min(graphBoxDragStart.y, cur.y),
      w: Math.abs(cur.x - graphBoxDragStart.x),
      h: Math.abs(cur.y - graphBoxDragStart.y),
    });
  };

  const handleGraphMouseUp = () => {
    if (graphBoxDragStart) {
      setGraphBoxDragStart(null);
      if (graphDraftBox && (graphDraftBox.w < 20 || graphDraftBox.h < 20)) {
        setGraphDraftBox(null);
      }
    }
  };

  const getIntersectingShotIds = (rect: { x: number; y: number; w: number; h: number }): string[] => {
    return shots
      .filter((s) => {
        const sx1 = s.canvasPos.x;
        const sy1 = s.canvasPos.y;
        const sx2 = sx1 + SHOT_W;
        const sy2 = sy1 + SHOT_H;
        return sx1 < rect.x + rect.w && sx2 > rect.x && sy1 < rect.y + rect.h && sy2 > rect.y;
      })
      .map((s) => s.id);
  };

  // Right-click on Graph Canvas (inside boxed area OR on any shot)
  const handleGraphContextMenu = (e: React.MouseEvent, explicitShotId?: string) => {
    e.preventDefault();
    e.stopPropagation();

    const worldPt = screenToWorld(e.clientX, e.clientY);
    let targetRect = graphDraftBox;
    let targetShotIds: string[] = [];

    if (
      targetRect &&
      worldPt.x >= targetRect.x &&
      worldPt.x <= targetRect.x + targetRect.w &&
      worldPt.y >= targetRect.y &&
      worldPt.y <= targetRect.y + targetRect.h
    ) {
      targetShotIds = getIntersectingShotIds(targetRect);
    } else if (explicitShotId) {
      const sh = shots.find((s) => s.id === explicitShotId);
      if (sh) {
        targetRect = {
          x: sh.canvasPos.x - 10,
          y: sh.canvasPos.y - 10,
          w: SHOT_W + 20,
          h: SHOT_H + 20,
        };
        targetShotIds = [sh.id];
        setGraphDraftBox(targetRect);
      }
    } else {
      // Quick region box centered on cursor
      targetRect = {
        x: worldPt.x - 130,
        y: worldPt.y - 90,
        w: 260,
        h: 180,
      };
      targetShotIds = getIntersectingShotIds(targetRect);
      if (targetShotIds.length === 0) targetShotIds = [selectedShot.id];
      setGraphDraftBox(targetRect);
    }

    if (!targetRect) return;
    if (targetShotIds.length === 0) targetShotIds = [selectedShot.id];

    const clampedX = Math.min(window.innerWidth - 350, Math.max(16, e.clientX + 8));
    const clampedY = Math.min(window.innerHeight - 310, Math.max(54, e.clientY + 8));

    setCommentText('');
    setCommentTag(DIRECTOR_TAGS[0]);
    setGraphPopover({
      screenX: clampedX,
      screenY: clampedY,
      worldRect: targetRect,
      targetShotIds,
    });
  };

  // Frame Editor Mouse Handlers (Drag to Box + Right-click to open AI Revision Comment Popover)
  const getNormPointInFrame = (clientX: number, clientY: number) => {
    const rect = frameBoxRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0.5, y: 0.5 };
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
  };

  const handleFrameMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    if (isPlaying) {
      onPauseForFix();
      return;
    }
    setFramePopover(null);
    const pt = getNormPointInFrame(e.clientX, e.clientY);
    setFrameDragOrigin(pt);
    setFrameDraftBox({ x: pt.x, y: pt.y, w: 0, h: 0 });
  };

  const handleFrameMouseMove = (e: React.MouseEvent) => {
    if (!frameDragOrigin) return;
    const pt = getNormPointInFrame(e.clientX, e.clientY);
    setFrameDraftBox({
      x: Math.min(frameDragOrigin.x, pt.x),
      y: Math.min(frameDragOrigin.y, pt.y),
      w: Math.abs(pt.x - frameDragOrigin.x),
      h: Math.abs(pt.y - frameDragOrigin.y),
    });
  };

  const handleFrameMouseUp = () => {
    if (!frameDragOrigin) return;
    setFrameDragOrigin(null);
    if (frameDraftBox && (frameDraftBox.w < 0.025 || frameDraftBox.h < 0.025)) {
      setFrameDraftBox(null);
    }
  };

  const handleFrameContextMenu = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isPlaying) onPauseForFix();

    const pt = getNormPointInFrame(e.clientX, e.clientY);
    let box = frameDraftBox;

    // If user right-clicked without dragging a box first (or outside existing box), drop a crisp box at cursor!
    const insideDraft =
      box &&
      pt.x >= box.x &&
      pt.x <= box.x + box.w &&
      pt.y >= box.y &&
      pt.y <= box.y + box.h;

    if (!box || !insideDraft) {
      const bw = 0.24;
      const bh = 0.28;
      box = {
        x: Math.max(0.02, Math.min(1 - bw - 0.02, pt.x - bw / 2)),
        y: Math.max(0.02, Math.min(1 - bh - 0.02, pt.y - bh / 2)),
        w: bw,
        h: bh,
      };
      setFrameDraftBox(box);
    }

    const thumb = await cropRegionThumbnail(selectedShot.mediaUrl, selectedShot.mediaType, box);
    const clampedX = Math.min(window.innerWidth - 365, Math.max(16, e.clientX + 10));
    const clampedY = Math.min(window.innerHeight - 440, Math.max(54, e.clientY - 40));

    setCommentText('');
    setCommentTag(DIRECTOR_TAGS[0]);
    setLinkedEntityId(selectedShot.characterIds[0] || '');
    setRevisionScope('inpaint');
    setFramePopover({
      screenX: clampedX,
      screenY: clampedY,
      box,
      cropThumb: thumb,
    });
  };

  const submitFrameRevision = async (scopeOverride?: 'inpaint' | 'video' | 'note') => {
    if (!framePopover || !commentText.trim()) return;
    setSubmittingComment(true);
    try {
      await onSubmitRegionRevision(selectedShot.id, {
        box: framePopover.box,
        comment: commentText.trim(),
        tag: commentTag,
        linkedEntityId: linkedEntityId || undefined,
        scope: scopeOverride || revisionScope,
      });
      setFramePopover(null);
      setFrameDraftBox(null);
      setCommentText('');
    } finally {
      setSubmittingComment(false);
    }
  };

  const submitGraphRevision = async () => {
    if (!graphPopover || !commentText.trim()) return;
    setSubmittingComment(true);
    try {
      await onSubmitGraphBoxRevision({
        worldRect: graphPopover.worldRect,
        targetShotIds: graphPopover.targetShotIds,
        comment: commentText.trim(),
        tag: commentTag,
      });
      setGraphPopover(null);
      setGraphDraftBox(null);
      setCommentText('');
    } finally {
      setSubmittingComment(false);
    }
  };

  // Precompute all continuity wires for SVG Layer
  const graphWires = useMemo(() => {
    const wires: {
      id: string;
      path: string;
      kind: 'character' | 'prop' | 'location' | 'sequence' | 'take';
      highlighted: boolean;
    }[] = [];

    const shotById = new Map(shots.map((s) => [s.id, s]));

    shots.forEach((shot) => {
      const shotInX = shot.canvasPos.x;
      const shotInY = shot.canvasPos.y + SHOT_H * 0.45;
      const isShotFocused = shot.id === selectedShot.id || shot.id === hoveredShotId;

      // Character -> Shot continuity wires
      shot.characterIds.forEach((cid) => {
        const ch = bible.characters.find((c) => c.id === cid);
        if (!ch) return;
        const x1 = ch.canvasPos.x + REF_W;
        const y1 = ch.canvasPos.y + REF_H * 0.5;
        wires.push({
          id: `w-c-${cid}-${shot.id}`,
          path: bezierPath(x1, y1, shotInX, shotInY - 12),
          kind: 'character',
          highlighted: isShotFocused || hoveredEntityId === cid,
        });
      });

      // Prop -> Shot continuity wires
      shot.propIds.forEach((pid) => {
        const pr = bible.props.find((p) => p.id === pid);
        if (!pr) return;
        const x1 = pr.canvasPos.x + REF_W;
        const y1 = pr.canvasPos.y + REF_H * 0.5;
        wires.push({
          id: `w-p-${pid}-${shot.id}`,
          path: bezierPath(x1, y1, shotInX, shotInY),
          kind: 'prop',
          highlighted: isShotFocused || hoveredEntityId === pid,
        });
      });

      // Location -> Shot continuity wires
      if (shot.locationId) {
        const loc = bible.locations.find((l) => l.id === shot.locationId);
        if (loc) {
          const x1 = loc.canvasPos.x + REF_W;
          const y1 = loc.canvasPos.y + REF_H * 0.5;
          wires.push({
            id: `w-l-${loc.id}-${shot.id}`,
            path: bezierPath(x1, y1, shotInX, shotInY + 12),
            kind: 'location',
            highlighted: isShotFocused || hoveredEntityId === loc.id,
          });
        }
      }

      // Parent Shot -> Next Shot sequence wire
      if (shot.parentShotId) {
        const parent = shotById.get(shot.parentShotId);
        if (parent) {
          const x1 = parent.canvasPos.x + SHOT_W;
          const y1 = parent.canvasPos.y + SHOT_H * 0.5;
          wires.push({
            id: `w-s-${parent.id}-${shot.id}`,
            path: bezierPath(x1, y1, shotInX, shotInY),
            kind: 'sequence',
            highlighted: isShotFocused || parent.id === selectedShot.id,
          });
        }
      }

      // Horizontal Take/Revision branch wires (V1 -> V2 -> V3)
      if (shot.revisions.length > 1) {
        shot.revisions.slice(0, -1).forEach((rev, idx) => {
          const fromX =
            idx === 0
              ? shot.canvasPos.x + SHOT_W
              : shot.canvasPos.x + SHOT_W + 26 + (idx - 1) * (TAKE_W + 20) + TAKE_W;
          const toX = shot.canvasPos.x + SHOT_W + 26 + idx * (TAKE_W + 20);
          const y = shot.canvasPos.y + SHOT_H * 0.48;
          wires.push({
            id: `w-rev-${shot.id}-${rev.id}`,
            path: `M ${fromX} ${y} L ${toX} ${y}`,
            kind: 'take',
            highlighted: isShotFocused,
          });
        });
      }
    });

    return wires;
  }, [shots, bible, selectedShot.id, hoveredShotId, hoveredEntityId]);

  const aspectInfo = ASPECT_RATIO_DIMENSIONS[bible.look.aspectRatio] || ASPECT_RATIO_DIMENSIONS['16:9'];
  const activeFilter = buildCssFilter(selectedShot.grade);
  const lutTint = LUT_PRESET_INFO[selectedShot.grade.lut]?.tintOverlay || 'rgba(0,0,0,0)';
  const motionStyle = getMotionStyle(selectedShot.cameraMotion, shotProgress, isPlaying);
  const v1Revision = selectedShot.revisions[0];

  const boxedShotIds = graphDraftBox ? getIntersectingShotIds(graphDraftBox) : [];

  return (
    <div className="flex-1 min-w-0 min-h-0 relative bg-[#121316] flex flex-col overflow-hidden select-none">
      {/* Floating Top Canvas Toolbar */}
      <div className="h-10 shrink-0 bg-[#14171D] border-b border-[#222630] px-3 flex items-center justify-between gap-2 z-20">
        {/* Left: Mode Switcher (Node Graph Canvas vs Frame Editor) + Tool buttons */}
        <div className="flex items-center gap-2">
          <div className="flex items-center bg-[#0B0C0E] p-0.5 rounded border border-[#242832]">
            <button
              onClick={() => onCanvasModeChange('graph')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                canvasMode === 'graph'
                  ? 'bg-[#202530] text-[#F2F4F8]'
                  : 'text-[#848C9B] hover:text-[#D5DAE3]'
              }`}
            >
              <Network className={`w-3.5 h-3.5 ${canvasMode === 'graph' ? 'text-[#E5A93B]' : ''}`} />
              <span>Node Canvas</span>
            </button>
            <button
              onClick={() => onCanvasModeChange('frame')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                canvasMode === 'frame'
                  ? 'bg-[#202530] text-[#F2F4F8]'
                  : 'text-[#848C9B] hover:text-[#D5DAE3]'
              }`}
            >
              <Film className={`w-3.5 h-3.5 ${canvasMode === 'frame' ? 'text-[#E5A93B]' : ''}`} />
              <span>Frame Editor</span>
            </button>
          </div>

          <div className="h-4 w-[1px] bg-[#252A34]" />

          {/* Interactive Tool Pills */}
          <div className="flex items-center gap-1">
            {canvasMode === 'graph' && (
              <>
                <button
                  onClick={() => setTool('select')}
                  title="Select / Drag Nodes (V)"
                  className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] transition-colors ${
                    tool === 'select'
                      ? 'bg-[#252B37] text-[#F4F6F9] border border-[#384152]'
                      : 'text-[#8B93A1] hover:text-[#E2E6EE] hover:bg-[#1B1F28]'
                  }`}
                >
                  <MousePointer2 className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">Select</span>
                </button>
                <button
                  onClick={() => setTool('box')}
                  title={t(locale, 'boxTool')}
                  className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] transition-colors ${
                    tool === 'box'
                      ? 'bg-[#E5484D]/20 text-[#FF9296] border border-[#E5484D]/50'
                      : 'text-[#8B93A1] hover:text-[#E2E6EE] hover:bg-[#1B1F28]'
                  }`}
                >
                  <SquareDashedMousePointer className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t(locale, 'boxTool')}</span>
                </button>
                <button
                  onClick={() => setTool('pan')}
                  title="Pan Canvas (H)"
                  className={`p-1.5 rounded text-[11px] transition-colors ${
                    tool === 'pan'
                      ? 'bg-[#252B37] text-[#F4F6F9]'
                      : 'text-[#8B93A1] hover:text-[#E2E6EE] hover:bg-[#1B1F28]'
                  }`}
                >
                  <Hand className="w-3.5 h-3.5" />
                </button>
              </>
            )}

            {canvasMode === 'frame' && (
              <>
                <span className="flex items-center gap-1.5 px-2 py-1 rounded text-[11px] bg-[#E5484D]/15 text-[#FF9296] border border-[#E5484D]/40">
                  <SquareDashedMousePointer className="w-3.5 h-3.5" />
                  <span>{locale === 'id' ? 'Blok Area + Klik Kanan' : 'Drag Box + Right-Click Fix'}</span>
                </span>
                <button
                  onClick={() => setShowGuides((v) => !v)}
                  className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] border ${
                    showGuides
                      ? 'bg-[#212632] border-[#384152] text-[#E5A93B]'
                      : 'border-transparent text-[#8B93A1] hover:text-[#E2E6EE] hover:bg-[#1B1F28]'
                  }`}
                >
                  <Grid3X3 className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">{t(locale, 'guides')}</span>
                </button>
                {selectedShot.revisions.length > 1 && (
                  <button
                    onClick={() => setCompareMode((v) => !v)}
                    className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] border ${
                      compareMode
                        ? 'bg-[#232A22] border-[#34B37E]/60 text-[#6EE2AF]'
                        : 'border-transparent text-[#8B93A1] hover:text-[#E2E6EE] hover:bg-[#1B1F28]'
                    }`}
                  >
                    <Columns2 className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">{t(locale, 'compare')}</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Right: Contextual Graph / Frame Controls */}
        <div className="flex items-center gap-1.5">
          {canvasMode === 'graph' ? (
            <>
              <button
                onClick={onAddShot}
                className="flex items-center gap-1 px-2 py-1 rounded text-[11px] bg-[#1C2029] hover:bg-[#252B37] text-[#E0E4EC] border border-[#2B313F]"
              >
                <Plus className="w-3 h-3 text-[#E5A93B]" />
                <span>Shot</span>
              </button>
              <button
                onClick={onTidyGraphLayout}
                title="Auto-arrange scene columns and reference nodes"
                className="flex items-center gap-1 px-2 py-1 rounded text-[11px] text-[#9BA3B0] hover:text-[#F0F2F5] hover:bg-[#1E222B]"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Tidy</span>
              </button>
              <div className="flex items-center bg-[#0B0C0E] rounded border border-[#232730] px-1">
                <button
                  onClick={() => setZoom((z) => Math.max(0.24, z - 0.12))}
                  className="p-1 text-[#8B93A1] hover:text-[#F0F2F5]"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono text-[10px] text-[#B8C0CE] w-10 text-center">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  onClick={() => setZoom((z) => Math.min(1.85, z + 0.12))}
                  className="p-1 text-[#8B93A1] hover:text-[#F0F2F5]"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={fitGraphToView}
                  title="Fit entire film graph"
                  className="p-1 text-[#8B93A1] hover:text-[#E5A93B] border-l border-[#232730] ml-0.5 pl-1.5"
                >
                  <Maximize2 className="w-3 h-3" />
                </button>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[11px] text-[#8B93A1]">
                {selectedShot.code} / {bible.look.aspectRatio}
              </span>
              <div className="flex items-center gap-1 pl-1.5 border-l border-[#252A34]">
                {selectedShot.revisions.map((rev) => {
                  const active = rev.id === selectedShot.activeRevisionId;
                  return (
                    <button
                      key={rev.id}
                      onClick={() => onSelectRevision(selectedShot.id, rev.id)}
                      title={`${rev.note} (${rev.providerUsed})`}
                      className={`px-2 py-0.5 rounded font-mono text-[10px] border transition-colors ${
                        active
                          ? 'bg-[#E5A93B]/20 border-[#E5A93B] text-[#F5CB74]'
                          : 'bg-[#191C24] border-[#282D38] text-[#8A92A0] hover:text-[#E4E7EE]'
                      }`}
                    >
                      V{rev.version}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ====================================================================
          MODE 1: INFINITE NODE-GRAPH FILM CANVAS (MATCHING USER REFERENCE!)
         ==================================================================== */}
      {canvasMode === 'graph' && (
        <div
          ref={graphContainerRef}
          onWheel={handleGraphWheel}
          onMouseDown={handleGraphMouseDown}
          onMouseMove={handleGraphMouseMove}
          onMouseUp={handleGraphMouseUp}
          onContextMenu={(e) => handleGraphContextMenu(e)}
          className={`flex-1 relative overflow-hidden bg-[#141517] ${
            tool === 'box' ? 'cursor-crosshair' : tool === 'pan' ? 'cursor-grab' : 'cursor-default'
          }`}
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)',
            backgroundSize: `${Math.max(12, Math.round(24 * zoom))}px ${Math.max(12, Math.round(24 * zoom))}px`,
            backgroundPosition: `${pan.x}px ${pan.y}px`,
          }}
        >
          {/* World Transform Container */}
          <div
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: '0 0',
            }}
            className="absolute inset-0 pointer-events-none"
          >
            {/* Layer 1: Graceful Translucent Bezier Continuity & Sequence Cables */}
            <svg
              className="absolute overflow-visible pointer-events-none"
              style={{ left: 0, top: 0, width: 1, height: 1 }}
            >
              {graphWires.map((w) => (
                <path
                  key={w.id}
                  d={w.path}
                  fill="none"
                  stroke={
                    w.highlighted
                      ? w.kind === 'character'
                        ? '#E5A93B'
                        : w.kind === 'prop'
                          ? '#34B37E'
                          : w.kind === 'location'
                            ? '#4EC4DB'
                            : '#F2C063'
                      : w.kind === 'take'
                        ? 'rgba(255,255,255,0.28)'
                        : 'rgba(255,255,255,0.13)'
                  }
                  strokeWidth={w.highlighted ? 2 : 1.15}
                  strokeDasharray={w.kind === 'sequence' && !w.highlighted ? '4 4' : undefined}
                />
              ))}

              {/* Active Dragging Wire Preview */}
              {wiringFrom && (
                <path
                  d={bezierPath(
                    wiringFrom.startWorld.x,
                    wiringFrom.startWorld.y,
                    wiringFrom.currentWorld.x,
                    wiringFrom.currentWorld.y
                  )}
                  fill="none"
                  stroke="#E5A93B"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                />
              )}
            </svg>

            {/* Section Watermarks on the Infinite Board */}
            <div
              style={{ left: 40, top: 8 }}
              className="absolute font-mono text-[10px] uppercase tracking-[0.16em] text-[#5B6270] pointer-events-none"
            >
              CONTINUITY BIBLE REFERENCES (DRAG WIRE TO ANY SHOT TO LOCK)
            </div>
            <div
              style={{ left: 60, top: 238 }}
              className="absolute font-mono text-[10px] uppercase tracking-[0.16em] text-[#5B6270] pointer-events-none"
            >
              SCENE GRAPH &amp; TAKE BRANCHES (DOUBLE-CLICK ANY FRAME TO EDIT / BOX-FIX)
            </div>

            {/* Layer 2: Continuity Reference Nodes (Characters, Props, Locations) */}
            {bible.characters.map((ch) => (
              <div
                key={ch.id}
                style={{ left: ch.canvasPos.x, top: ch.canvasPos.y, width: REF_W, height: REF_H }}
                onMouseEnter={() => setHoveredEntityId(ch.id)}
                onMouseLeave={() => setHoveredEntityId(null)}
                onMouseDown={(e) => {
                  if (tool === 'box' || e.shiftKey || e.button !== 0) return;
                  e.stopPropagation();
                  setDraggingNode({
                    kind: 'character',
                    id: ch.id,
                    startMouse: { x: e.clientX, y: e.clientY },
                    startPos: { ...ch.canvasPos },
                  });
                }}
                className={`absolute pointer-events-auto rounded bg-[#181A1F] border shadow-lg overflow-visible transition-colors cursor-grab active:cursor-grabbing ${
                  hoveredEntityId === ch.id
                    ? 'border-[#E5A93B]'
                    : 'border-[#2B303A] hover:border-[#495162]'
                }`}
              >
                <div className="h-[92px] w-full overflow-hidden rounded-t bg-[#0D0F12] relative">
                  {ch.referenceImageUrl && (
                    <img
                      src={ch.referenceImageUrl}
                      alt={ch.name}
                      className="w-full h-full object-cover"
                      draggable={false}
                    />
                  )}
                  <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/75 font-mono text-[9px] text-[#E5A93B] border border-[#E5A93B]/30">
                    CHAR
                  </span>
                  <span className="absolute top-1 right-1 px-1 py-0.5 rounded bg-black/70 font-mono text-[9px] text-[#9BA3B0]">
                    #{ch.lockedSeed}
                  </span>
                </div>
                <div className="px-2 py-1 flex items-center justify-between">
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-[#ECEFF4] truncate">
                      {ch.name}
                    </div>
                    <div className="text-[9px] font-mono text-[#7C8594] truncate">
                      {ch.handle}
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    {ch.colorTokens.slice(0, 3).map((hex) => (
                      <span
                        key={hex}
                        style={{ backgroundColor: hex }}
                        className="w-2.5 h-2.5 rounded-full border border-white/20"
                      />
                    ))}
                  </div>
                </div>

                {/* Output Wire Port */}
                <button
                  type="button"
                  title="Drag wire to any Shot node to lock this Character"
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    const portWorld = {
                      x: ch.canvasPos.x + REF_W,
                      y: ch.canvasPos.y + REF_H * 0.5,
                    };
                    setWiringFrom({
                      kind: 'character',
                      id: ch.id,
                      startWorld: portWorld,
                      currentWorld: portWorld,
                    });
                  }}
                  className="absolute -right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#1C2029] border-2 border-[#E5A93B] hover:scale-125 transition-transform cursor-crosshair"
                />
              </div>
            ))}

            {bible.props.map((pr) => (
              <div
                key={pr.id}
                style={{ left: pr.canvasPos.x, top: pr.canvasPos.y, width: REF_W, height: REF_H }}
                onMouseEnter={() => setHoveredEntityId(pr.id)}
                onMouseLeave={() => setHoveredEntityId(null)}
                onMouseDown={(e) => {
                  if (tool === 'box' || e.shiftKey || e.button !== 0) return;
                  e.stopPropagation();
                  setDraggingNode({
                    kind: 'prop',
                    id: pr.id,
                    startMouse: { x: e.clientX, y: e.clientY },
                    startPos: { ...pr.canvasPos },
                  });
                }}
                className={`absolute pointer-events-auto rounded bg-[#181A1F] border shadow-lg overflow-visible transition-colors cursor-grab active:cursor-grabbing ${
                  hoveredEntityId === pr.id
                    ? 'border-[#34B37E]'
                    : 'border-[#2B303A] hover:border-[#495162]'
                }`}
              >
                <div className="h-[92px] w-full overflow-hidden rounded-t bg-[#0D0F12] relative">
                  {pr.referenceImageUrl && (
                    <img
                      src={pr.referenceImageUrl}
                      alt={pr.name}
                      className="w-full h-full object-cover"
                      draggable={false}
                    />
                  )}
                  <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/75 font-mono text-[9px] text-[#6EE2AF] border border-[#34B37E]/40">
                    PROP
                  </span>
                </div>
                <div className="px-2 py-1">
                  <div className="text-[11px] font-medium text-[#ECEFF4] truncate">{pr.name}</div>
                  <div className="text-[9px] font-mono text-[#7C8594] truncate">{pr.handle}</div>
                </div>
                <button
                  type="button"
                  title="Drag wire to any Shot node to lock this Prop"
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    const portWorld = {
                      x: pr.canvasPos.x + REF_W,
                      y: pr.canvasPos.y + REF_H * 0.5,
                    };
                    setWiringFrom({
                      kind: 'prop',
                      id: pr.id,
                      startWorld: portWorld,
                      currentWorld: portWorld,
                    });
                  }}
                  className="absolute -right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#1C2029] border-2 border-[#34B37E] hover:scale-125 transition-transform cursor-crosshair"
                />
              </div>
            ))}

            {bible.locations.map((loc) => (
              <div
                key={loc.id}
                style={{ left: loc.canvasPos.x, top: loc.canvasPos.y, width: REF_W, height: REF_H }}
                onMouseEnter={() => setHoveredEntityId(loc.id)}
                onMouseLeave={() => setHoveredEntityId(null)}
                onMouseDown={(e) => {
                  if (tool === 'box' || e.shiftKey || e.button !== 0) return;
                  e.stopPropagation();
                  setDraggingNode({
                    kind: 'location',
                    id: loc.id,
                    startMouse: { x: e.clientX, y: e.clientY },
                    startPos: { ...loc.canvasPos },
                  });
                }}
                className={`absolute pointer-events-auto rounded bg-[#181A1F] border shadow-lg overflow-visible transition-colors cursor-grab active:cursor-grabbing ${
                  hoveredEntityId === loc.id
                    ? 'border-[#4EC4DB]'
                    : 'border-[#2B303A] hover:border-[#495162]'
                }`}
              >
                <div className="h-[92px] w-full overflow-hidden rounded-t bg-[#0D0F12] relative">
                  {loc.referenceImageUrl && (
                    <img
                      src={loc.referenceImageUrl}
                      alt={loc.name}
                      className="w-full h-full object-cover"
                      draggable={false}
                    />
                  )}
                  <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/75 font-mono text-[9px] text-[#7DE6F8] border border-[#4EC4DB]/40">
                    SET
                  </span>
                </div>
                <div className="px-2 py-1">
                  <div className="text-[11px] font-medium text-[#ECEFF4] truncate">{loc.name}</div>
                  <div className="text-[9px] font-mono text-[#7C8594] truncate">{loc.handle}</div>
                </div>
                <button
                  type="button"
                  title="Drag wire to any Shot node to lock this Set"
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    const portWorld = {
                      x: loc.canvasPos.x + REF_W,
                      y: loc.canvasPos.y + REF_H * 0.5,
                    };
                    setWiringFrom({
                      kind: 'location',
                      id: loc.id,
                      startWorld: portWorld,
                      currentWorld: portWorld,
                    });
                  }}
                  className="absolute -right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#1C2029] border-2 border-[#4EC4DB] hover:scale-125 transition-transform cursor-crosshair"
                />
              </div>
            ))}

            {/* Layer 3: Shot Nodes & Horizontal Take Branches */}
            {shots.map((shot) => {
              const isSelected = shot.id === selectedShot.id;
              const isBoxed = boxedShotIds.includes(shot.id);
              const openNotes = shot.annotations.filter((a) => a.status === 'open').length;
              const shotFilter = buildCssFilter(shot.grade);

              return (
                <React.Fragment key={shot.id}>
                  <div
                    style={{
                      left: shot.canvasPos.x,
                      top: shot.canvasPos.y,
                      width: SHOT_W,
                      height: SHOT_H,
                    }}
                    onMouseEnter={() => setHoveredShotId(shot.id)}
                    onMouseLeave={() => setHoveredShotId(null)}
                    onMouseUp={(e) => {
                      if (wiringFrom) {
                        e.stopPropagation();
                        onLinkEntityToShot(wiringFrom.kind, wiringFrom.id, shot.id);
                        setWiringFrom(null);
                      }
                    }}
                    onMouseDown={(e) => {
                      if (tool === 'box' || e.shiftKey || e.button !== 0) return;
                      e.stopPropagation();
                      onSelectShot(shot.id);
                      setDraggingNode({
                        kind: 'shot',
                        id: shot.id,
                        startMouse: { x: e.clientX, y: e.clientY },
                        startPos: { ...shot.canvasPos },
                      });
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      onSelectShot(shot.id);
                      onCanvasModeChange('frame');
                    }}
                    onContextMenu={(e) => handleGraphContextMenu(e, shot.id)}
                    className={`absolute pointer-events-auto rounded bg-[#181B21] border shadow-xl group transition-all cursor-grab active:cursor-grabbing ${
                      isBoxed
                        ? 'border-[#E5484D] ring-2 ring-[#E5484D]/40'
                        : isSelected && isPlaying
                          ? 'border-[#E5A93B] ring-2 ring-[#E5A93B]/60'
                          : isSelected
                            ? 'border-[#E5A93B] ring-1 ring-[#E5A93B]/35'
                            : 'border-[#2B313D] hover:border-[#4D5668]'
                    }`}
                  >
                    {/* Input Continuity Port */}
                    <div
                      title="Drop Continuity Reference wire here"
                      className={`absolute -left-2 top-[45%] -translate-y-1/2 w-3.5 h-3.5 rounded-full border-2 transition-transform ${
                        wiringFrom
                          ? 'bg-[#E5A93B] border-white scale-125'
                          : 'bg-[#171A21] border-[#596275]'
                      }`}
                    />

                    {/* Frame Preview */}
                    <div className="h-[112px] w-full overflow-hidden rounded-t bg-black relative">
                      {shot.mediaType === 'video' ? (
                        <video
                          src={shot.mediaUrl}
                          muted
                          loop
                          autoPlay
                          playsInline
                          style={{ filter: shotFilter }}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <img
                          src={shot.mediaUrl}
                          alt={shot.code}
                          style={{ filter: shotFilter }}
                          className="w-full h-full object-cover"
                          draggable={false}
                        />
                      )}

                      {/* Top metadata bar */}
                      <div className="absolute top-1 left-1 right-1 flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1">
                          <span className="px-1.5 py-0.5 rounded bg-black/75 font-mono text-[10px] font-semibold text-[#F4F6F9]">
                            {shot.code}
                          </span>
                          <span className="px-1 py-0.5 rounded bg-black/65 font-mono text-[9px] text-[#9FA8B7]">
                            SC{shot.sceneNumber}
                          </span>
                          {isSelected && isPlaying && (
                            <span className="px-1.5 py-0.5 rounded bg-[#E5484D] font-mono text-[9px] font-semibold text-white">
                              PLAY
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          {openNotes > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-[#E5484D] font-mono text-[9px] font-semibold text-white">
                              {openNotes} FIX
                            </span>
                          )}
                          <span className="px-1 py-0.5 rounded bg-black/70 font-mono text-[9px] text-[#D8DDE6]">
                            {shot.duration.toFixed(1)}s
                          </span>
                        </div>
                      </div>

                      {/* Subtle Hover Quick Actions */}
                      <div className="absolute bottom-1 right-1 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectShot(shot.id);
                            onCanvasModeChange('frame');
                          }}
                          title="Open Frame Editor to edit or box-fix area"
                          className="px-1.5 py-0.5 rounded bg-black/85 hover:bg-[#E5A93B] text-[#F2F4F8] hover:text-[#0B0C0E] text-[9px] font-medium flex items-center gap-1"
                        >
                          <Eye className="w-2.5 h-2.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void onQuickGenerateImage(shot.id);
                          }}
                          title="Regenerate AI Frame"
                          className="p-1 rounded bg-black/85 hover:bg-[#2A3140] text-[#E5A93B]"
                        >
                          <Wand2 className="w-2.5 h-2.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void onQuickGenerateVideo(shot.id);
                          }}
                          title="Animate Image to Video"
                          className="p-1 rounded bg-black/85 hover:bg-[#2A3140] text-[#7CC2F5]"
                        >
                          <Video className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    </div>

                    {/* Bottom Node Caption */}
                    <div className="px-2 py-1 flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-[#E6EAF0] truncate">
                        {shot.title}
                      </span>
                      <span className="font-mono text-[9px] text-[#7A8392] uppercase shrink-0">
                        {shot.cameraMotion}
                      </span>
                    </div>

                    {/* Output Sequence / Take Port */}
                    <div className="absolute -right-1.5 top-[48%] -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-[#242934] border border-[#6E7789]" />
                  </div>

                  {/* Horizontal Revision / Take Nodes branching to the right (matching reference image!) */}
                  {shot.revisions.length > 1 &&
                    shot.revisions.map((rev, rIdx) => {
                      const isRevActive = rev.id === shot.activeRevisionId;
                      const rx = shot.canvasPos.x + SHOT_W + 26 + rIdx * (TAKE_W + 20);
                      const ry = shot.canvasPos.y + 30;
                      return (
                        <button
                          key={rev.id}
                          type="button"
                          style={{ left: rx, top: ry, width: TAKE_W, height: TAKE_H }}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectShot(shot.id);
                            onSelectRevision(shot.id, rev.id);
                          }}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            onSelectShot(shot.id);
                            onSelectRevision(shot.id, rev.id);
                            onCanvasModeChange('frame');
                          }}
                          title={`Take V${rev.version}: ${rev.note} (${rev.providerUsed})`}
                          className={`absolute pointer-events-auto rounded overflow-hidden bg-[#17191F] border text-left transition-all ${
                            isRevActive
                              ? 'border-[#34B37E] ring-1 ring-[#34B37E]/50'
                              : 'border-[#2A2F3A] opacity-75 hover:opacity-100 hover:border-[#4F5869]'
                          }`}
                        >
                          <img
                            src={rev.mediaUrl}
                            alt={`V${rev.version}`}
                            className="w-full h-[64px] object-cover"
                            draggable={false}
                          />
                          <div className="px-1.5 py-0.5 flex items-center justify-between text-[9px] font-mono">
                            <span className={isRevActive ? 'text-[#6EE2AF] font-semibold' : 'text-[#9BA3B0]'}>
                              V{rev.version} {isRevActive ? 'ACTIVE' : ''}
                            </span>
                            <span className="text-[#666E7C] truncate max-w-[68px]">
                              {rev.mediaType === 'video' ? 'VID' : 'IMG'}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                </React.Fragment>
              );
            })}

            {/* Saved Graph Comment Region Boxes */}
            {graphComments.map((gc) => (
              <div
                key={gc.id}
                style={{ left: gc.x, top: gc.y, width: gc.w, height: gc.h }}
                className="absolute pointer-events-auto rounded border border-dashed border-[#E5484D]/75 bg-[#E5484D]/[0.05]"
              >
                <div className="absolute -top-6 left-0 flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#1D1619] border border-[#E5484D]/50 text-[10px] text-[#FFB2B5] whitespace-nowrap">
                  <Sparkles className="w-3 h-3 text-[#E5484D]" />
                  <span className="font-medium max-w-[220px] truncate">{gc.comment}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteGraphComment(gc.id);
                    }}
                    className="text-[#9E7476] hover:text-white ml-1"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}

            {/* Active Box-Select Marquee on Graph */}
            {graphDraftBox && graphDraftBox.w > 4 && graphDraftBox.h > 4 && (
              <div
                style={{
                  left: graphDraftBox.x,
                  top: graphDraftBox.y,
                  width: graphDraftBox.w,
                  height: graphDraftBox.h,
                }}
                onContextMenu={(e) => handleGraphContextMenu(e)}
                className="absolute pointer-events-auto border-2 border-dashed border-[#E5484D] bg-[#E5484D]/10 rounded-sm"
              >
                <div className="absolute -bottom-7 left-0 px-2 py-0.5 rounded bg-[#14171D]/95 border border-[#E5484D]/50 text-[10px] text-[#FF9FA3] font-medium whitespace-nowrap shadow-lg">
                  {boxedShotIds.length > 0
                    ? `${boxedShotIds.length} shot(s) boxed - ${t(locale, 'rightClickActiveHint')}`
                    : t(locale, 'rightClickActiveHint')}
                </div>
              </div>
            )}
          </div>

          {/* Floating Bottom-Left Guide Pill on Graph Canvas */}
          <div className="absolute bottom-3 left-3 px-2.5 py-1.5 rounded bg-[#111317]/90 border border-[#252A34] text-[11px] text-[#9BA3B0] flex items-center gap-2 pointer-events-none z-10">
            <Crosshair className="w-3.5 h-3.5 text-[#E5A93B] shrink-0" />
            <span>
              {tool === 'box'
                ? t(locale, 'rightClickHint')
                : locale === 'id'
                  ? 'Shift+Tarik (atau tombol Blok Area) lalu klik kanan untuk komentar AI. Klik ganda frame untuk edit detail.'
                  : 'Shift+Drag (or Box tool) then right-click for AI comment. Double-click any shot to inspect & box-fix pixels.'}
            </span>
          </div>

          {/* Live Cinema Screening Preview PiP when playing in Graph Mode */}
          {isPlaying && (
            <div className="absolute top-3 right-3 w-[360px] rounded-md overflow-hidden bg-[#0A0B0E] border border-[#E5A93B]/70 shadow-2xl z-20">
              <div className="px-2.5 py-1 bg-[#14171D] border-b border-[#252A34] flex items-center justify-between text-[11px]">
                <div className="flex items-center gap-1.5 font-mono">
                  <span className="w-2 h-2 rounded-full bg-[#E5484D] animate-pulse" />
                  <span className="text-[#F0F2F5] font-semibold">{selectedShot.code}</span>
                  <span className="text-[#8A92A0] truncate max-w-[140px]">{selectedShot.title}</span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={onPauseForFix}
                    className="px-2 py-0.5 rounded bg-[#E5484D] hover:bg-[#F05A5F] text-white text-[10px] font-medium"
                  >
                    {locale === 'id' ? 'Jeda & Perbaiki' : 'Pause & Fix'}
                  </button>
                  <button
                    onClick={() => onCanvasModeChange('frame')}
                    title="Full Frame Monitor"
                    className="p-1 text-[#9BA3B0] hover:text-white"
                  >
                    <Maximize2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
              <div className="relative aspect-video bg-black overflow-hidden">
                {selectedShot.mediaType === 'video' ? (
                  <video
                    src={selectedShot.mediaUrl}
                    autoPlay
                    muted
                    loop
                    playsInline
                    style={{ filter: activeFilter }}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <img
                    src={selectedShot.mediaUrl}
                    alt={selectedShot.code}
                    style={{ filter: activeFilter, ...motionStyle }}
                    className="w-full h-full object-cover"
                  />
                )}
                {subtitlesEnabled && selectedShot.subtitle.trim() && (
                  <div className="absolute bottom-2 inset-x-3 text-center">
                    <span className="inline-block px-2 py-0.5 rounded bg-black/75 text-[11px] text-[#F4F6F9]">
                      {selectedShot.subtitle}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Subtle Bottom-Right Minimap */}
          <div className="hidden lg:block absolute bottom-3 right-3 w-36 h-22 rounded bg-[#0E1014]/90 border border-[#252A34] p-1.5 pointer-events-none z-10">
            <div className="relative w-full h-16 overflow-hidden">
              {bible.characters.map((c) => (
                <div
                  key={`mm-c-${c.id}`}
                  style={{
                    left: `${Math.max(0, Math.min(90, (c.canvasPos.x / 1450) * 100))}%`,
                    top: `${Math.max(0, Math.min(85, (c.canvasPos.y / 900) * 100))}%`,
                  }}
                  className="absolute w-2.5 h-1.5 rounded-[1px] bg-[#E5A93B]/80"
                />
              ))}
              {shots.map((s) => (
                <div
                  key={`mm-s-${s.id}`}
                  style={{
                    left: `${Math.max(0, Math.min(90, (s.canvasPos.x / 1450) * 100))}%`,
                    top: `${Math.max(0, Math.min(85, (s.canvasPos.y / 900) * 100))}%`,
                  }}
                  className={`absolute w-3 h-2 rounded-[1px] ${
                    s.id === selectedShot.id ? 'bg-[#F0F2F5]' : 'bg-[#5A6476]'
                  }`}
                />
              ))}
            </div>
            <div className="text-[9px] font-mono text-[#5F6775] flex justify-between mt-0.5">
              <span>MAP</span>
              <span>{shots.length} SHOTS</span>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODE 2: PIXEL-LEVEL FRAME EDITOR & CINEMA SCREENING MONITOR
         ==================================================================== */}
      {canvasMode === 'frame' && (
        <div className="flex-1 relative bg-[#0B0C0E] flex flex-col items-center justify-center p-5 overflow-hidden">
          <div
            ref={frameBoxRef}
            onMouseDown={handleFrameMouseDown}
            onMouseMove={handleFrameMouseMove}
            onMouseUp={handleFrameMouseUp}
            onContextMenu={handleFrameContextMenu}
            style={{ aspectRatio: aspectInfo.cssRatio }}
            className={`relative max-w-full max-h-full shadow-2xl border border-[#272C36] bg-black overflow-hidden cursor-crosshair ${
              bible.look.aspectRatio === '9:16' || bible.look.aspectRatio === '1:1'
                ? 'h-full w-auto'
                : 'w-full h-auto'
            }`}
          >
            {/* Base Media Layer */}
            <div
              className="absolute inset-0 overflow-hidden"
              style={{
                transform: `scale(${selectedShot.transform.scale}) translate(${selectedShot.transform.offsetX}%, ${selectedShot.transform.offsetY}%) scaleX(${
                  selectedShot.transform.flipX ? -1 : 1
                })`,
              }}
            >
              {selectedShot.mediaType === 'video' ? (
                <video
                  src={selectedShot.mediaUrl}
                  autoPlay={isPlaying}
                  muted
                  loop
                  playsInline
                  style={{ filter: activeFilter }}
                  className="w-full h-full object-cover pointer-events-none"
                />
              ) : (
                <img
                  src={selectedShot.mediaUrl}
                  alt={selectedShot.code}
                  style={{ filter: activeFilter, ...motionStyle }}
                  className="w-full h-full object-cover pointer-events-none"
                  draggable={false}
                />
              )}
            </div>

            {/* Before/After Split Compare Overlay (V1 vs Current Revision) */}
            {compareMode && v1Revision && v1Revision.id !== selectedShot.activeRevisionId && (
              <>
                <div
                  style={{ clipPath: `inset(0 ${100 - compareSplit}% 0 0)` }}
                  className="absolute inset-0 pointer-events-none"
                >
                  <img
                    src={v1Revision.mediaUrl}
                    alt="Before V1"
                    style={{ filter: activeFilter }}
                    className="w-full h-full object-cover"
                    draggable={false}
                  />
                  <span className="absolute top-3 left-3 px-2 py-0.5 rounded bg-black/80 font-mono text-[10px] text-[#DCE1EA] border border-white/15">
                    BEFORE (V1)
                  </span>
                </div>
                <span className="absolute top-3 right-3 px-2 py-0.5 rounded bg-black/80 font-mono text-[10px] text-[#6EE2AF] border border-[#34B37E]/50 pointer-events-none">
                  AFTER (V{selectedShot.revisions.find((r) => r.id === selectedShot.activeRevisionId)?.version || 2})
                </span>
                <div
                  style={{ left: `${compareSplit}%` }}
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    const rect = frameBoxRef.current?.getBoundingClientRect();
                    if (!rect) return;
                    const onMove = (ev: MouseEvent) => {
                      const pct = Math.max(4, Math.min(96, ((ev.clientX - rect.left) / rect.width) * 100));
                      setCompareSplit(pct);
                    };
                    const onUp = () => {
                      window.removeEventListener('mousemove', onMove);
                      window.removeEventListener('mouseup', onUp);
                    };
                    window.addEventListener('mousemove', onMove);
                    window.addEventListener('mouseup', onUp);
                  }}
                  className="absolute top-0 bottom-0 w-0.5 bg-[#E5A93B] cursor-ew-resize z-20"
                >
                  <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-6 h-6 rounded-full bg-[#E5A93B] text-[#0B0C0E] flex items-center justify-center shadow-lg">
                    <Columns2 className="w-3.5 h-3.5" />
                  </div>
                </div>
              </>
            )}

            {/* LUT Tint Wash */}
            {lutTint !== 'rgba(0,0,0,0)' && (
              <div style={{ backgroundColor: lutTint }} className="absolute inset-0 pointer-events-none" />
            )}

            {/* Vignette Overlay */}
            {selectedShot.grade.vignette > 0 && (
              <div
                style={{
                  background: `radial-gradient(circle, rgba(0,0,0,0) 44%, rgba(0,0,0,${
                    (selectedShot.grade.vignette / 100) * 0.78
                  }) 100%)`,
                }}
                className="absolute inset-0 pointer-events-none"
              />
            )}

            {/* Film Grain */}
            {selectedShot.grade.grain > 0 && (
              <div
                style={{ opacity: (selectedShot.grade.grain / 100) * 0.65 }}
                className="absolute inset-0 film-grain-overlay"
              />
            )}

            {/* Anamorphic Letterbox Bars */}
            {selectedShot.grade.letterbox && (
              <>
                <div className="absolute top-0 inset-x-0 h-[11%] bg-black pointer-events-none" />
                <div className="absolute bottom-0 inset-x-0 h-[11%] bg-black pointer-events-none" />
              </>
            )}

            {/* Rule of Thirds & Title Safe Guides */}
            {showGuides && (
              <div className="absolute inset-0 pointer-events-none">
                <div className="absolute inset-y-0 left-1/3 w-[1px] bg-white/15" />
                <div className="absolute inset-y-0 left-2/3 w-[1px] bg-white/15" />
                <div className="absolute inset-x-0 top-1/3 h-[1px] bg-white/15" />
                <div className="absolute inset-x-0 top-2/3 h-[1px] bg-white/15" />
                <div className="absolute inset-[8%] border border-dashed border-[#E5A93B]/30" />
              </div>
            )}

            {/* Live Subtitles */}
            {subtitlesEnabled && selectedShot.subtitle.trim() && (
              <div
                className={`absolute inset-x-8 text-center pointer-events-none ${
                  selectedShot.grade.letterbox ? 'bottom-[13%]' : 'bottom-5'
                }`}
              >
                <span className="inline-block px-3.5 py-1.5 rounded bg-black/75 text-[14px] text-[#F4F6F9] font-medium shadow-md max-w-[82%]">
                  {selectedShot.subtitle}
                </span>
              </div>
            )}

            {/* Existing Pixel Region Annotations (#1, #2...) */}
            {!isPlaying &&
              selectedShot.annotations.map((ann) => (
                <div
                  key={ann.id}
                  style={{
                    left: `${ann.box.x * 100}%`,
                    top: `${ann.box.y * 100}%`,
                    width: `${ann.box.w * 100}%`,
                    height: `${ann.box.h * 100}%`,
                  }}
                  onMouseDown={(e) => e.stopPropagation()}
                  className={`absolute border-2 rounded-sm group transition-colors ${
                    ann.status === 'resolved'
                      ? 'border-[#34B37E]/60 bg-[#34B37E]/5'
                      : ann.status === 'applied'
                        ? 'border-[#E5A93B]/80 bg-[#E5A93B]/10'
                        : 'border-[#E5484D] bg-[#E5484D]/10'
                  }`}
                >
                  <div className="absolute -top-6 left-0 flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#14171D]/95 border border-white/15 text-[10px] shadow-md whitespace-nowrap">
                    <span
                      className={`font-mono font-semibold ${
                        ann.status === 'resolved'
                          ? 'text-[#6EE2AF]'
                          : ann.status === 'applied'
                            ? 'text-[#E5A93B]'
                            : 'text-[#FF8A8E]'
                      }`}
                    >
                      #{ann.index}
                    </span>
                    <span className="text-[#D9DEE8] max-w-[160px] truncate">{ann.comment}</span>
                    <button
                      type="button"
                      title="Re-run AI Fix on this region"
                      onClick={() => void onRerunAnnotation(selectedShot.id, ann)}
                      className="text-[#E5A93B] hover:text-white ml-1"
                    >
                      <Sparkles className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      title="Mark Resolved"
                      onClick={() => onResolveAnnotation(selectedShot.id, ann.id)}
                      className="text-[#6EE2AF] hover:text-white"
                    >
                      <Check className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      title="Delete Box"
                      onClick={() => onDeleteAnnotation(selectedShot.id, ann.id)}
                      className="text-[#8B93A1] hover:text-[#E5484D]"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}

            {/* Active Draft Marquee Box in Frame Editor */}
            {frameDraftBox && frameDraftBox.w > 0.01 && frameDraftBox.h > 0.01 && (
              <div
                style={{
                  left: `${frameDraftBox.x * 100}%`,
                  top: `${frameDraftBox.y * 100}%`,
                  width: `${frameDraftBox.w * 100}%`,
                  height: `${frameDraftBox.h * 100}%`,
                }}
                className="absolute border-2 border-dashed border-[#E5484D] bg-[#E5484D]/15 pointer-events-none"
              >
                <div className="absolute -bottom-7 left-0 px-2 py-0.5 rounded bg-[#14171D]/95 border border-[#E5484D]/60 text-[10px] text-[#FFB2B5] whitespace-nowrap font-medium shadow-lg">
                  {t(locale, 'rightClickActiveHint')}
                </div>
              </div>
            )}

            {/* Processing Overlay */}
            {(isBusy || submittingComment) && (
              <div className="absolute inset-0 bg-black/55 backdrop-blur-[2px] flex items-center justify-center z-30">
                <div className="px-4 py-2.5 rounded-md bg-[#14171D] border border-[#E5A93B]/60 flex items-center gap-2.5 text-[12px] text-[#F0F2F5] shadow-2xl">
                  <Sparkles className="w-4 h-4 text-[#E5A93B] animate-spin" />
                  <span>{t(locale, 'applying')}</span>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Helper Line under Frame */}
          <div className="mt-2.5 flex items-center gap-2 text-[11px] text-[#8A92A0]">
            <MessageSquarePlus className="w-3.5 h-3.5 text-[#E5484D]" />
            <span>{isPlaying ? t(locale, 'playingHint') : t(locale, 'rightClickHint')}</span>
          </div>
        </div>
      )}

      {/* ====================================================================
          RIGHT-CLICK AI REGION REVISION POPOVER (FRAME EDITOR)
         ==================================================================== */}
      {framePopover && (
        <div
          style={{ left: framePopover.screenX, top: framePopover.screenY }}
          onMouseDown={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
          className="fixed w-[344px] rounded-lg bg-[#161920] border border-[#343B4A] shadow-2xl z-50 p-3 flex flex-col gap-2.5"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#E5484D]" />
              <span className="font-semibold text-[12px] text-[#F2F4F8]">
                {t(locale, 'aiRevisionTitle')}
              </span>
            </div>
            <button
              onClick={() => setFramePopover(null)}
              className="text-[#808896] hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Cropped Preview of Exact Boxed Area */}
          <div className="flex items-center gap-2.5 p-1.5 rounded bg-[#0E1014] border border-[#242934]">
            {framePopover.cropThumb && (
              <img
                src={framePopover.cropThumb}
                alt="Selected region crop"
                className="w-20 h-14 object-cover rounded border border-[#E5484D]/40 shrink-0"
              />
            )}
            <div className="text-[10px] font-mono text-[#8B93A1] space-y-0.5">
              <div className="text-[#DCE1EA] font-semibold">
                {selectedShot.code} REGION MASK
              </div>
              <div>
                X:{Math.round(framePopover.box.x * 100)}% Y:{Math.round(framePopover.box.y * 100)}%
              </div>
              <div>
                W:{Math.round(framePopover.box.w * 100)}% H:{Math.round(framePopover.box.h * 100)}%
              </div>
            </div>
          </div>

          {/* Quick Director Chips */}
          <div className="flex flex-wrap gap-1">
            {DIRECTOR_TAGS.slice(0, 6).map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setCommentTag(tag)}
                className={`px-2 py-0.5 rounded text-[10px] border transition-colors ${
                  commentTag === tag
                    ? 'bg-[#E5A93B]/20 border-[#E5A93B] text-[#F6CC76]'
                    : 'bg-[#1D212B] border-[#2B313F] text-[#9BA3B0] hover:text-white'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>

          {/* Comment Textarea */}
          <textarea
            autoFocus
            rows={3}
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                void submitFrameRevision();
              }
            }}
            placeholder={t(locale, 'regionDirectionPlaceholder')}
            className="w-full rounded bg-[#0E1014] border border-[#2C3240] focus:border-[#E5A93B] focus:outline-none p-2 text-[12px] text-[#F0F2F5] resize-none"
          />

          {/* Continuity Bible Reference Lock + Scope */}
          <div className="grid grid-cols-2 gap-1.5">
            <select
              value={linkedEntityId}
              onChange={(e) => setLinkedEntityId(e.target.value)}
              className="rounded bg-[#0E1014] border border-[#2A303D] px-2 py-1 text-[11px] text-[#CFD5E0]"
            >
              <option value="">Bible Ref (Auto)</option>
              {bible.characters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.handle} ({c.name})
                </option>
              ))}
              {bible.props.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.handle} ({p.name})
                </option>
              ))}
              {bible.locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.handle}
                </option>
              ))}
            </select>

            <select
              value={revisionScope}
              onChange={(e) => setRevisionScope(e.target.value as 'inpaint' | 'video' | 'note')}
              className="rounded bg-[#0E1014] border border-[#2A303D] px-2 py-1 text-[11px] text-[#CFD5E0]"
            >
              <option value="inpaint">Inpaint / Fix Image</option>
              <option value="video">Re-animate Video</option>
              <option value="note">Comment Only</option>
            </select>
          </div>

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => void submitFrameRevision('note')}
              disabled={!commentText.trim() || submittingComment}
              className="px-2.5 py-1.5 rounded text-[11px] bg-[#1E232D] hover:bg-[#272D3A] text-[#C8CFD9] disabled:opacity-40"
            >
              {t(locale, 'saveNoteOnly')}
            </button>
            <button
              type="button"
              onClick={() => void submitFrameRevision()}
              disabled={!commentText.trim() || submittingComment}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded text-[11px] font-semibold bg-[#E5A93B] hover:bg-[#EEB64D] text-[#0B0C0E] disabled:opacity-40"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{submittingComment ? t(locale, 'applying') : t(locale, 'submitRevision')}</span>
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================
          RIGHT-CLICK AI BATCH COMMENT POPOVER (NODE GRAPH CANVAS)
         ==================================================================== */}
      {graphPopover && (
        <div
          style={{ left: graphPopover.screenX, top: graphPopover.screenY }}
          onMouseDown={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
          className="fixed w-[336px] rounded-lg bg-[#161920] border border-[#343B4A] shadow-2xl z-50 p-3 flex flex-col gap-2.5"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#E5484D]" />
              <span className="font-semibold text-[12px] text-[#F2F4F8]">
                {locale === 'id' ? 'Komentar Revisi AI (Area Canvas)' : 'AI Canvas Region Comment'}
              </span>
            </div>
            <button
              onClick={() => setGraphPopover(null)}
              className="text-[#808896] hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="text-[11px] font-mono text-[#9BA3B0] bg-[#0E1014] border border-[#242934] rounded px-2 py-1.5">
            Targets:{' '}
            <span className="text-[#E5A93B]">
              {graphPopover.targetShotIds
                .map((id) => shots.find((s) => s.id === id)?.code)
                .filter(Boolean)
                .join(', ')}
            </span>
          </div>

          <div className="flex flex-wrap gap-1">
            {['Match Character Bible', 'Relight Warm', 'Relight Cool Noir', 'Fix Continuity'].map(
              (tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setCommentTag(tag)}
                  className={`px-2 py-0.5 rounded text-[10px] border ${
                    commentTag === tag
                      ? 'bg-[#E5A93B]/20 border-[#E5A93B] text-[#F6CC76]'
                      : 'bg-[#1D212B] border-[#2B313F] text-[#9BA3B0]'
                  }`}
                >
                  {tag}
                </button>
              )
            )}
          </div>

          <textarea
            autoFocus
            rows={3}
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                void submitGraphRevision();
              }
            }}
            placeholder={
              locale === 'id'
                ? 'Arahkan AI untuk memperbaiki shot di dalam area blok ini (akan membuat cabang take V2 otomatis)...'
                : 'Direct AI on how to revise the boxed shot(s) (spawns a wired V2 take branch automatically)...'
            }
            className="w-full rounded bg-[#0E1014] border border-[#2C3240] focus:border-[#E5A93B] focus:outline-none p-2 text-[12px] text-[#F0F2F5] resize-none"
          />

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setGraphPopover(null)}
              className="px-2.5 py-1.5 rounded text-[11px] bg-[#1E232D] hover:bg-[#272D3A] text-[#C8CFD9]"
            >
              {t(locale, 'cancel')}
            </button>
            <button
              type="button"
              onClick={() => void submitGraphRevision()}
              disabled={!commentText.trim() || submittingComment}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded text-[11px] font-semibold bg-[#E5A93B] hover:bg-[#EEB64D] text-[#0B0C0E] disabled:opacity-40"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{submittingComment ? t(locale, 'applying') : t(locale, 'submitRevision')}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

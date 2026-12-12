import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  Check,
  Clapperboard,
  Columns2,
  Download,
  Eye,
  FileText,
  Film,
  FolderOpen,
  Grid3X3,
  Hand,
  Image as ImageIcon,
  LayoutGrid,
  Loader2,
  Maximize2,
  Mic,
  Minimize2,
  MousePointer2,
  Network,
  Play,
  Plus,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Square,
  SquareDashedMousePointer,
  Trash2,
  Type,
  Upload,
  Users,
  Video,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  AspectRatio,
  BatchPipelineState,
  BatchPipelineSummary,
  BatchProductionMode,
  CanvasMode,
  CanvasPoint,
  CaptionStyleConfig,
  ContinuityBibleData,
  GraphCommentBox,
  Locale,
  NormalizedBox,
  OverlayItem,
  RegionAnnotation,
  Shot,
  WorkspaceTab,
} from '../types/studio';
import {
  ASPECT_RATIO_DIMENSIONS,
  buildCssFilter,
  cropRegionThumbnail,
  LUT_PRESET_INFO,
} from '../lib/continuityEngine';
import {
  GRAPH_MASTER_H,
  GRAPH_MASTER_W,
  GRAPH_REF_H,
  GRAPH_REF_W,
  GRAPH_SHOT_H,
  GRAPH_SHOT_W,
} from '../lib/graphLayout';
import { computeKaraokeState, evaluateShotFraming } from '../lib/nleEngine';
import { t } from '../lib/i18n';
import { WebGLMonitorCanvas } from './studio/WebGLMonitorCanvas';

type CanvasTool = 'select' | 'box' | 'pan';

interface CanvasStageProps {
  shots: Shot[];
  selectedShot: Shot | null;
  previousShot?: Shot;
  bible: ContinuityBibleData;
  onChangeAspectRatio: (ratio: AspectRatio) => void;
  onImportNewMedia: (file: File) => void;
  onNavigateTab: (tab: WorkspaceTab) => void;
  graphComments: GraphCommentBox[];
  canvasMode: CanvasMode;
  zenMode: boolean;
  onToggleZenMode: () => void;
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
  onQuickGenerateVoice?: (shotId: string) => Promise<void>;
  graphAssetsOpen?: boolean;
  graphInspectorOpen?: boolean;
  graphTimelineOpen?: boolean;
  onToggleGraphAssets?: () => void;
  onToggleGraphInspector?: () => void;
  onToggleGraphTimeline?: () => void;
  onOpenExport?: () => void;
  batchState?: BatchPipelineState | null;
  batchSummary?: BatchPipelineSummary | null;
  hasScript?: boolean;
  onBuildFromScript?: (autoProduce?: boolean) => void;
  onStartBatch?: (mode: BatchProductionMode) => void;
  onCancelBatch?: () => void;
  onDismissBatchSummary?: () => void;
  onPlayFullFilm?: () => void;
  isPlaying: boolean;
  currentTime: number;
  shotProgress: number;
  subtitlesEnabled: boolean;
  captionStyle: CaptionStyleConfig;
  overlays: OverlayItem[];
  overlaysVisible: boolean;
  selectedOverlayId: string | null;
  onSelectOverlay: (id: string | null) => void;
  onUpdateOverlay: (id: string, patch: Partial<OverlayItem>) => void;
  onDeleteOverlay: (id: string) => void;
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

const REF_W = GRAPH_REF_W;
const REF_H = GRAPH_REF_H;
const SHOT_W = GRAPH_SHOT_W;
const SHOT_H = GRAPH_SHOT_H;
const MASTER_W = GRAPH_MASTER_W;
const MASTER_H = GRAPH_MASTER_H;

function bezierPath(x1: number, y1: number, x2: number, y2: number): string {
  const dx = Math.max(64, Math.abs(x2 - x1) * 0.48);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
}

function getMotionStyle(
  motion: Shot['cameraMotion'],
  progress: number,
  isPlaying: boolean
): React.CSSProperties {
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
    willChange: 'transform',
  };
}

export const CanvasStage: React.FC<CanvasStageProps> = ({
  shots,
  selectedShot,
  previousShot,
  bible,
  onChangeAspectRatio,
  onImportNewMedia,
  onNavigateTab,
  graphComments,
  canvasMode,
  zenMode,
  onToggleZenMode,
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
  onQuickGenerateVoice,
  graphAssetsOpen,
  graphInspectorOpen,
  graphTimelineOpen,
  onToggleGraphAssets,
  onToggleGraphInspector,
  onToggleGraphTimeline,
  onOpenExport,
  batchState,
  batchSummary,
  hasScript,
  onBuildFromScript,
  onStartBatch,
  onCancelBatch,
  onDismissBatchSummary,
  onPlayFullFilm,
  isPlaying,
  currentTime,
  shotProgress,
  subtitlesEnabled,
  captionStyle,
  overlays,
  overlaysVisible,
  selectedOverlayId,
  onSelectOverlay,
  onUpdateOverlay,
  onDeleteOverlay,
  onPauseForFix,
  isBusy,
  locale,
}) => {
  const [tool, setTool] = useState<CanvasTool>('select');
  const [showGuides, setShowGuides] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [compareSplit, setCompareSplit] = useState(50);
  const [gpuMonitorEnabled, setGpuMonitorEnabled] = useState(true);
  const [gpuMonitorActive, setGpuMonitorActive] = useState(false);
  const [batchElapsed, setBatchElapsed] = useState(0);

  useEffect(() => {
    if (!batchState?.running) {
      setBatchElapsed(0);
      return;
    }
    const tick = () => {
      setBatchElapsed(Math.round((Date.now() - batchState.startedAt) / 100) / 10);
    };
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [batchState?.running, batchState?.startedAt]);

  const graphContainerRef = useRef<HTMLDivElement>(null);
  const graphUploadRef = useRef<HTMLInputElement>(null);
  const [zoom, setZoom] = useState(0.62);
  const [pan, setPan] = useState<CanvasPoint>({ x: 90, y: 64 });
  const [hoveredEntityId, setHoveredEntityId] = useState<string | null>(null);
  const [hoveredShotId, setHoveredShotId] = useState<string | null>(null);
  const [directorDrawerOpen, setDirectorDrawerOpen] = useState(false);
  const lastAutoFitSigRef = useRef<string>('');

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

  const frameBoxRef = useRef<HTMLDivElement>(null);
  const emptyUploadRef = useRef<HTMLInputElement>(null);
  const [frameDraftBox, setFrameDraftBox] = useState<NormalizedBox | null>(null);
  const [frameDragOrigin, setFrameDragOrigin] = useState<{ x: number; y: number } | null>(null);
  const [framePopover, setFramePopover] = useState<{
    screenX: number;
    screenY: number;
    box: NormalizedBox;
    cropThumb: string;
  } | null>(null);

  const [commentText, setCommentText] = useState('');
  const [commentTag, setCommentTag] = useState(DIRECTOR_TAGS[0]);
  const [linkedEntityId, setLinkedEntityId] = useState('');
  const [revisionScope, setRevisionScope] = useState<'inpaint' | 'video' | 'note'>('inpaint');
  const [submittingComment, setSubmittingComment] = useState(false);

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

  useEffect(() => {
    if (!selectedShot || selectedShot.revisions.length < 2) setCompareMode(false);
  }, [selectedShot?.id, selectedShot?.revisions.length]);

  const screenToWorld = (clientX: number, clientY: number): CanvasPoint => {
    const rect = graphContainerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left - pan.x) / zoom,
      y: (clientY - rect.top - pan.y) / zoom,
    };
  };

  // Compute Master Sequence Output Node position at the far right of the pipeline
  const masterNodePos = useMemo(() => {
    if (shots.length === 0) return null;
    const maxShotX = Math.max(...shots.map((s) => s.canvasPos.x + SHOT_W));
    const minShotY = Math.min(...shots.map((s) => s.canvasPos.y));
    const maxShotY = Math.max(...shots.map((s) => s.canvasPos.y + SHOT_H));
    return {
      x: maxShotX + 116,
      y: Math.round((minShotY + maxShotY - MASTER_H) / 2),
    };
  }, [shots]);

  const fitGraphToView = () => {
    const el = graphContainerRef.current;
    if (!el) return;
    const allX: number[] = [];
    const allY: number[] = [];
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
      allX.push(s.canvasPos.x, s.canvasPos.x + SHOT_W);
      allY.push(s.canvasPos.y, s.canvasPos.y + SHOT_H);
    });
    if (masterNodePos) {
      allX.push(masterNodePos.x, masterNodePos.x + MASTER_W);
      allY.push(masterNodePos.y, masterNodePos.y + MASTER_H);
    }
    if (allX.length === 0 || allY.length === 0) {
      setZoom(0.75);
      setPan({ x: 96, y: 72 });
      return;
    }

    const minX = Math.min(...allX) - 110;
    const maxX = Math.max(...allX) + 110;
    const minY = Math.min(...allY) - 90;
    const maxY = Math.max(...allY) + 110;
    const contentW = Math.max(480, maxX - minX);
    const contentH = Math.max(320, maxY - minY);
    const rect = el.getBoundingClientRect();
    if (rect.width < 100 || rect.height < 100) return;
    const nextZoom = Math.max(
      0.22,
      Math.min(0.95, Math.min(rect.width / contentW, rect.height / contentH))
    );
    setZoom(nextZoom);
    setPan({
      x: Math.round((rect.width - contentW * nextZoom) / 2 - minX * nextZoom),
      y: Math.round((rect.height - contentH * nextZoom) / 2 - minY * nextZoom),
    });
  };

  // Auto-center the infinite canvas neatly when entering Node Graph or when nodes appear
  useEffect(() => {
    if (canvasMode !== 'graph') return;
    const sig = `${bible.characters.length}-${bible.props.length}-${bible.locations.length}-${shots.length}`;
    if (sig === lastAutoFitSigRef.current) return;
    lastAutoFitSigRef.current = sig;
    const raf = window.requestAnimationFrame(() => fitGraphToView());
    return () => window.cancelAnimationFrame(raf);
  }, [canvasMode, bible.characters.length, bible.props.length, bible.locations.length, shots.length]);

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

  const handleGraphMouseDown = (e: React.MouseEvent) => {
    if (e.button === 2) return;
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
      targetRect = { x: worldPt.x - 130, y: worldPt.y - 90, w: 260, h: 180 };
      targetShotIds = getIntersectingShotIds(targetRect);
      if (targetShotIds.length === 0 && selectedShot) targetShotIds = [selectedShot.id];
      setGraphDraftBox(targetRect);
    }

    if (!targetRect) return;
    if (targetShotIds.length === 0 && selectedShot) targetShotIds = [selectedShot.id];
    if (targetShotIds.length === 0) return;

    const clampedX = Math.min(window.innerWidth - 360, Math.max(16, e.clientX + 8));
    const clampedY = Math.min(window.innerHeight - 340, Math.max(58, e.clientY + 8));

    setCommentText('');
    setCommentTag(DIRECTOR_TAGS[0]);
    setGraphPopover({
      screenX: clampedX,
      screenY: clampedY,
      worldRect: targetRect,
      targetShotIds,
    });
  };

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

    if (!selectedShot) return;
    const thumb = await cropRegionThumbnail(selectedShot.mediaUrl, selectedShot.mediaType, box);
    const clampedX = Math.min(window.innerWidth - 368, Math.max(16, e.clientX + 10));
    const clampedY = Math.min(window.innerHeight - 440, Math.max(58, e.clientY - 40));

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
    if (!framePopover || !commentText.trim() || !selectedShot) return;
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

  // Clean pipeline statistics for Master Output node
  const pipelineStats = useMemo(() => {
    const videoCount = shots.filter((s) => s.mediaType === 'video').length;
    const voiceCount = shots.filter((s) => Boolean(s.voice.audioUrl)).length;
    const totalSec = Math.round(shots.reduce((acc, s) => acc + s.duration, 0) * 10) / 10;
    return { videoCount, voiceCount, totalSec };
  }, [shots]);

  // Precompute Left-to-Right Luminous Bezier Continuity & Pipeline Cables
  const graphWires = useMemo(() => {
    const wires: {
      id: string;
      path: string;
      kind: 'character' | 'prop' | 'location' | 'sequence' | 'master';
      highlighted: boolean;
    }[] = [];

    const shotById = new Map(shots.map((s) => [s.id, s]));

    shots.forEach((shot) => {
      const shotInX = shot.canvasPos.x;
      const shotInY = shot.canvasPos.y + SHOT_H * 0.5;
      const isShotFocused = shot.id === selectedShot?.id || shot.id === hoveredShotId;

      shot.characterIds.forEach((cid) => {
        const ch = bible.characters.find((c) => c.id === cid);
        if (!ch) return;
        const x1 = ch.canvasPos.x + REF_W;
        const y1 = ch.canvasPos.y + REF_H * 0.5;
        wires.push({
          id: `w-c-${cid}-${shot.id}`,
          path: bezierPath(x1, y1, shotInX, shotInY - 10),
          kind: 'character',
          highlighted: isShotFocused || hoveredEntityId === cid,
        });
      });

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

      if (shot.locationId) {
        const loc = bible.locations.find((l) => l.id === shot.locationId);
        if (loc) {
          const x1 = loc.canvasPos.x + REF_W;
          const y1 = loc.canvasPos.y + REF_H * 0.5;
          wires.push({
            id: `w-l-${loc.id}-${shot.id}`,
            path: bezierPath(x1, y1, shotInX, shotInY + 10),
            kind: 'location',
            highlighted: isShotFocused || hoveredEntityId === loc.id,
          });
        }
      }

      if (shot.parentShotId) {
        const parent = shotById.get(shot.parentShotId);
        if (parent && parent.canvasPos.x < shot.canvasPos.x) {
          const x1 = parent.canvasPos.x + SHOT_W;
          const y1 = parent.canvasPos.y + SHOT_H * 0.5;
          wires.push({
            id: `w-s-${parent.id}-${shot.id}`,
            path: bezierPath(x1, y1, shotInX, shotInY),
            kind: 'sequence',
            highlighted: isShotFocused || parent.id === selectedShot?.id,
          });
        }
      }

      // Converge Shot outputs smoothly into the far-right Master Film Output node
      if (masterNodePos) {
        const hasRightNeighbor = shots.some(
          (other) =>
            other.parentShotId === shot.id && other.canvasPos.x > shot.canvasPos.x
        );
        if (!hasRightNeighbor || shots.length <= 6) {
          const x1 = shot.canvasPos.x + SHOT_W;
          const y1 = shot.canvasPos.y + SHOT_H * 0.5;
          const mx = masterNodePos.x;
          const my = masterNodePos.y + MASTER_H * 0.5;
          wires.push({
            id: `w-m-${shot.id}`,
            path: bezierPath(x1, y1, mx, my),
            kind: 'master',
            highlighted: isShotFocused,
          });
        }
      }
    });

    return wires;
  }, [shots, bible, selectedShot?.id, hoveredShotId, hoveredEntityId, masterNodePos]);

  const aspectInfo =
    ASPECT_RATIO_DIMENSIONS[bible.look.aspectRatio] || ASPECT_RATIO_DIMENSIONS['16:9'];
  const activeFilter = selectedShot ? buildCssFilter(selectedShot.grade) : 'none';
  const lutTint = selectedShot
    ? LUT_PRESET_INFO[selectedShot.grade.lut]?.tintOverlay || 'rgba(0,0,0,0)'
    : 'rgba(0,0,0,0)';
  const motionStyle = selectedShot
    ? getMotionStyle(selectedShot.cameraMotion, shotProgress, isPlaying)
    : {};
  const activeFraming = selectedShot
    ? evaluateShotFraming(
        selectedShot,
        shotProgress,
        isPlaying || Boolean(selectedShot.keyframes?.enabled)
      )
    : { scale: 1, offsetX: 0, offsetY: 0, flipX: false };
  const activeOverlays = useMemo(
    () =>
      overlaysVisible
        ? overlays.filter(
            (ov) => currentTime >= ov.startTime && currentTime <= ov.startTime + ov.duration
          )
        : [],
    [overlays, overlaysVisible, currentTime]
  );
  const isVerticalAspect = bible.look.aspectRatio === '9:16' || bible.look.aspectRatio === '1:1';
  const karaokeState = useMemo(
    () =>
      selectedShot && captionStyle.karaokeHighlight
        ? computeKaraokeState(selectedShot.subtitle, shotProgress, isVerticalAspect ? 4 : 7)
        : null,
    [captionStyle.karaokeHighlight, selectedShot?.subtitle, shotProgress, isVerticalAspect]
  );
  const v1Revision = selectedShot?.revisions[0];
  const boxedShotIds = graphDraftBox ? getIntersectingShotIds(graphDraftBox) : [];

  const startDragOverlay = (e: React.MouseEvent, ov: OverlayItem) => {
    e.stopPropagation();
    if (isPlaying) return;
    onSelectOverlay(ov.id);
    const rect = frameBoxRef.current?.getBoundingClientRect();
    if (!rect) return;
    const startMouseX = e.clientX;
    const startMouseY = e.clientY;
    const originX = ov.x;
    const originY = ov.y;

    const onMove = (ev: MouseEvent) => {
      const dxPct = ((ev.clientX - startMouseX) / rect.width) * 100;
      const dyPct = ((ev.clientY - startMouseY) / rect.height) * 100;
      onUpdateOverlay(ov.id, {
        x: Math.max(6, Math.min(94, Math.round((originX + dxPct) * 10) / 10)),
        y: Math.max(6, Math.min(94, Math.round((originY + dyPct) * 10) / 10)),
      });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div className="flex-1 min-w-0 min-h-0 relative bg-[#0B0B0D] flex flex-col overflow-hidden select-none">
      {/* ====================================================================
          FLUSH INTEGRATED 34PX VIEWER HEADER BAR (SHOWN IN NLE EDIT MONITOR MODE)
         ==================================================================== */}
      {canvasMode === 'frame' && (
      <div className="h-[34px] shrink-0 bg-[#141416] border-b border-[#232327] px-3 flex items-center justify-between gap-3 z-20">
        {/* Left: Edit Monitor | Node Graph flat text switcher */}
        <div className="flex items-center gap-2.5 text-[11.5px] font-medium">
          <button
            onClick={() => onCanvasModeChange('frame')}
            className="transition-colors text-[#F2F2F4]"
          >
            Edit Monitor
          </button>
          <span className="text-[#2E2E34]">|</span>
          <button
            onClick={() => onCanvasModeChange('graph')}
            className="transition-colors text-[#6D6D76] hover:text-[#C8C8D0]"
          >
            Node Graph
          </button>
        </div>

        {/* Center: Clean Tabular Clip & Format Telemetry */}
        <div className="flex items-center gap-2.5 sr-tabular text-[11px] text-[#8E8E96]">
          <span className="text-[#ECECEF] font-medium">{selectedShot?.code || 'REEL EMPTY'}</span>
          {selectedShot && (
            <span
              className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold border ${
                selectedShot.mediaType === 'video'
                  ? 'bg-[#122D21] border-[#34B37E]/65 text-[#7CF0BE]'
                  : 'bg-[#1C1C20] border-white/10 text-[#969EA8]'
              }`}
            >
              {selectedShot.mediaType === 'video' ? 'AI VIDEO' : 'STILL FRAME'}
            </span>
          )}
          <select
            aria-label="Quick aspect ratio"
            value={bible.look.aspectRatio}
            onChange={(e) => onChangeAspectRatio(e.target.value as AspectRatio)}
            className="bg-transparent hover:bg-white/[0.05] border border-transparent hover:border-[#2E2E35] rounded px-1 py-0.5 text-[11px] sr-tabular text-[#B8B8C0] focus:outline-none cursor-pointer"
          >
            <option value="16:9" className="bg-[#141416]">16:9</option>
            <option value="9:16" className="bg-[#141416]">9:16</option>
            <option value="1:1" className="bg-[#141416]">1:1</option>
            <option value="2.39:1" className="bg-[#141416]">2.39:1</option>
            <option value="4:3" className="bg-[#141416]">4:3</option>
          </select>
          <span>{bible.look.fps} FPS</span>
          {selectedShot && (selectedShot.playbackRate ?? 1) !== 1 && (
            <span className="text-[#DFDFE4]">{(selectedShot.playbackRate ?? 1).toFixed(2)}x</span>
          )}
          {selectedShot?.keyframes?.enabled && (
            <span className="text-[#D69F3E] text-[10px]">KF</span>
          )}
        </div>

        {/* Right: Auto-Produce CTA + Quiet Hardware Indicators (GPU GLSL, Guides, Takes, Focus) */}
        <div className="flex items-center gap-2.5 text-[11px]">
          {!batchState?.running && onStartBatch && (shots.length > 0 || hasScript) && (
            <button
              type="button"
              onClick={() =>
                shots.length > 0
                  ? onStartBatch('full-auto')
                  : onBuildFromScript
                    ? onBuildFromScript(true)
                    : onStartBatch('full-auto')
              }
              title={
                locale === 'id'
                  ? 'Generate otomatis seluruh film: Keyframe Image -> Img2Vid -> Voice -> SFX tanpa klik satu-satu'
                  : 'Autonomously generate the entire film: Keyframe Image -> Img2Vid -> Voice -> SFX'
              }
              className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-[4px] bg-[#34B37E] hover:bg-[#3EC28B] text-[#07150E] font-semibold text-[10.5px] transition-colors shrink-0"
            >
              <Sparkles className="w-3 h-3" />
              <span>
                {shots.length > 0
                  ? locale === 'id'
                    ? `Generate Full Video (${shots.length} Shot)`
                    : `Generate Full Video (${shots.length})`
                  : locale === 'id'
                    ? 'Build & Generate Full Video'
                    : 'Build & Generate Full Video'}
              </span>
            </button>
          )}
          {canvasMode === 'frame' && selectedShot && (
            <>
              <button
                type="button"
                onClick={() => setGpuMonitorEnabled((v) => !v)}
                title="Toggle real-time WebGL2 GLSL 300 es cinema grading shader"
                className="flex items-center gap-1.5 sr-tabular text-[10.5px] text-[#A2A2AA] hover:text-[#F2F2F4] transition-colors"
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    gpuMonitorEnabled && gpuMonitorActive
                      ? 'bg-[#58B88A]'
                      : gpuMonitorEnabled
                        ? 'bg-[#D69F3E]'
                        : 'bg-[#52525A]'
                  }`}
                />
                <span>{gpuMonitorEnabled && gpuMonitorActive ? 'GPU GLSL' : 'CSS 2D'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowGuides((v) => !v)}
                className={`text-[11px] transition-colors ${
                  showGuides ? 'text-[#ECECEF]' : 'text-[#76767F] hover:text-[#D2D2D8]'
                }`}
              >
                {t(locale, 'guides')}
              </button>

              {selectedShot.revisions.length > 1 && (
                <div className="flex items-center gap-1 border-l border-[#242428] pl-2">
                  {selectedShot.revisions.map((rev) => {
                    const active = rev.id === selectedShot.activeRevisionId;
                    return (
                      <button
                        key={rev.id}
                        onClick={() => onSelectRevision(selectedShot.id, rev.id)}
                        title={`${rev.note} (${rev.providerUsed})`}
                        className={`px-1.5 py-0.5 rounded sr-tabular text-[10px] transition-colors ${
                          active
                            ? 'bg-[#26262C] text-[#F2F2F4]'
                            : 'text-[#6E6E77] hover:text-[#D2D2D8]'
                        }`}
                      >
                        V{rev.version}
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}

          <button
            onClick={onToggleZenMode}
            title={zenMode ? 'Exit Focus Monitor (F)' : 'Focus Monitor (F)'}
            className={`p-1 rounded transition-colors ${
              zenMode ? 'text-[#ECECEF] bg-white/[0.08]' : 'text-[#76767F] hover:text-[#ECECEF]'
            }`}
          >
            {zenMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
      )}

      {/* ====================================================================
          LIVE AUTOPILOT PRODUCTION TELEMETRY STRIP (FLUSH 1PX BORDER)
         ==================================================================== */}
      {batchState?.running && (
        <div className="shrink-0 bg-[#111714] border-b border-[#244435] px-3 py-1.5 flex flex-wrap items-center justify-between gap-3 z-20">
          <div className="flex items-center gap-2.5 min-w-0">
            <Loader2 className="w-3.5 h-3.5 text-[#58D19A] animate-spin shrink-0" />
            <span className="px-1.5 py-0.5 rounded bg-[#183327] border border-[#2D5E47] font-mono text-[9.5px] font-semibold text-[#7CF0BE] shrink-0">
              AUTOPILOT
            </span>
            <span className="text-[11px] font-medium text-[#ECECEF] truncate">
              {batchState.label} ({batchState.current}/{batchState.total})
            </span>
            <div className="hidden lg:flex items-center gap-1.5 font-mono text-[9.5px]">
              {(['image', 'video', 'voice', 'sfx'] as const).map((st, idx) => {
                const isCurrent = batchState.stage === st;
                const stageOrder = ['image', 'video', 'voice', 'sfx'];
                const isPast = stageOrder.indexOf(st) < stageOrder.indexOf(batchState.stage);
                return (
                  <span
                    key={st}
                    className={`px-1.5 py-0.5 rounded border ${
                      isCurrent
                        ? 'bg-[#262112] border-[#E5A93B] text-[#F6CC76]'
                        : isPast
                          ? 'bg-[#14281F] border-[#2C5A44] text-[#6EE2AF]'
                          : 'bg-[#161619] border-white/[0.07] text-[#6D7685]'
                    }`}
                  >
                    {idx + 1}. {st === 'image' ? 'Image' : st === 'video' ? 'Img2Vid' : st === 'voice' ? 'Voice' : 'SFX'}
                  </span>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="w-28 h-1.5 rounded-full bg-black/60 overflow-hidden">
              <div
                style={{
                  width: `${Math.min(
                    100,
                    Math.round((batchState.completedUnits / Math.max(1, batchState.totalUnits)) * 100)
                  )}%`,
                }}
                className="h-full bg-[#34B37E] transition-all"
              />
            </div>
            <span className="sr-tabular font-mono text-[10.5px] text-[#9BA3B0]">
              {batchElapsed.toFixed(1)}s
            </span>
            {onCancelBatch && (
              <button
                type="button"
                onClick={onCancelBatch}
                className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#DC3E3E] hover:bg-[#E54D4D] text-white text-[10px] font-semibold"
              >
                <Square className="w-2.5 h-2.5 fill-current" />
                <span>Stop</span>
              </button>
            )}
          </div>
        </div>
      )}

      {!batchState?.running && batchSummary && (
        <div className="shrink-0 bg-[#13171B] border-b border-[#27313C] px-3 py-2 flex flex-col gap-1.5 z-20 text-[11px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <span className="px-1.5 py-0.5 rounded bg-[#142920] border border-[#285440] font-mono text-[9.5px] text-[#6EE2AF] shrink-0">
                {batchSummary.cancelled ? 'STOPPED' : 'PRODUCED'}
              </span>
              <span className="text-[#E6EAF0] font-medium">
                {batchSummary.completedImages} Image · {batchSummary.completedVideos} Video · {batchSummary.completedVoices} Voice
                {batchSummary.completedSfx > 0 ? ` · ${batchSummary.completedSfx} SFX` : ''} ({batchSummary.elapsedSec}s)
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {batchSummary.warnings.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(batchSummary.warnings.join('\n'));
                  }}
                  className="px-2 py-0.5 rounded bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[#DCE1EA] text-[10px]"
                >
                  Copy Errors
                </button>
              )}
              {batchSummary.completedVideos === 0 && batchSummary.completedImages > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('providers')}
                  className="px-2 py-0.5 rounded bg-[#292012] hover:bg-[#3A2D18] border border-[#E5A93B]/60 text-[#F6CC76] font-medium text-[10.5px]"
                >
                  Setup Video AI
                </button>
              )}
              {onPlayFullFilm && (
                <button
                  type="button"
                  onClick={onPlayFullFilm}
                  className="flex items-center gap-1 px-2.5 py-0.5 rounded bg-[#34B37E] hover:bg-[#3EC28B] text-[#07150E] font-semibold text-[10.5px]"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>Play Film</span>
                </button>
              )}
              {onDismissBatchSummary && (
                <button
                  type="button"
                  onClick={onDismissBatchSummary}
                  className="p-0.5 text-[#8A93A3] hover:text-white"
                  aria-label="Dismiss production summary"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
          {batchSummary.warnings.length > 0 && (
            <div className="flex flex-col gap-0.5 pl-1 border-l-2 border-[#E5A93B]/60 text-[10.5px] text-[#F6CC76] select-text">
              {batchSummary.warnings
                .filter((w) => !w.startsWith('Tahap '))
                .slice(0, 4)
                .map((w, i) => (
                  <div key={i} className="leading-snug break-words">
                    {w}
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          MODE 1: FULL-BLEED INFINITE NODE-GRAPH FILM CANVAS (CHROMA-GRADE)
         ==================================================================== */}
      {canvasMode === 'graph' && (
        <div
          ref={graphContainerRef}
          onWheel={handleGraphWheel}
          onMouseDown={handleGraphMouseDown}
          onMouseMove={handleGraphMouseMove}
          onMouseUp={handleGraphMouseUp}
          onContextMenu={(e) => handleGraphContextMenu(e)}
          className={`flex-1 relative overflow-hidden bg-[#0B0B0D] ${
            tool === 'box' ? 'cursor-crosshair' : tool === 'pan' ? 'cursor-grab' : 'cursor-default'
          }`}
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.032) 1px, transparent 1px)',
            backgroundSize: `${Math.max(16, Math.round(28 * zoom))}px ${Math.max(16, Math.round(28 * zoom))}px`,
            backgroundPosition: `${pan.x}px ${pan.y}px`,
          }}
        >
          <input
            ref={graphUploadRef}
            type="file"
            accept="image/*,video/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportNewMedia(f);
              e.target.value = '';
            }}
          />

          {/* Subtle Floating Top-Left View Switcher Pill (Node Graph | Edit Monitor) */}
          <div
            onMouseDown={(e) => e.stopPropagation()}
            className="absolute top-3.5 left-4 z-20 flex items-center gap-1.5 h-8 px-1.5 rounded-xl bg-[#141417]/92 border border-white/[0.08] backdrop-blur-md shadow-lg text-[11px]"
          >
            <button
              type="button"
              onClick={() => onCanvasModeChange('graph')}
              className="px-2.5 py-1 rounded-lg bg-white/[0.09] text-[#F2F2F4] font-medium"
            >
              Node Graph
            </button>
            <button
              type="button"
              onClick={() => onCanvasModeChange('frame')}
              className="px-2.5 py-1 rounded-lg text-[#8A8A94] hover:text-[#ECECEF] transition-colors font-medium"
            >
              Edit Monitor
            </button>
            <span className="w-px h-3.5 bg-white/[0.08] mx-0.5" />
            <select
              aria-label="Quick aspect ratio"
              value={bible.look.aspectRatio}
              onChange={(e) => onChangeAspectRatio(e.target.value as AspectRatio)}
              className="bg-transparent text-[10.5px] sr-tabular text-[#9A9AA4] hover:text-white focus:outline-none cursor-pointer px-1"
            >
              <option value="16:9" className="bg-[#141416]">16:9</option>
              <option value="9:16" className="bg-[#141416]">9:16</option>
              <option value="1:1" className="bg-[#141416]">1:1</option>
              <option value="2.39:1" className="bg-[#141416]">2.39:1</option>
              <option value="4:3" className="bg-[#141416]">4:3</option>
            </select>
          </div>

          {/* Subtle Floating Top-Right Quick Action Pill */}
          {!batchState?.running && onStartBatch && (shots.length > 0 || hasScript) && (
            <div
              onMouseDown={(e) => e.stopPropagation()}
              className="absolute top-3.5 right-4 z-20 flex items-center gap-1.5"
            >
              {shots.length > 0 && (
                <button
                  type="button"
                  onClick={() => onStartBatch('video')}
                  title="Animate all shot keyframes to MP4 video"
                  className="h-8 px-3 rounded-xl bg-[#141417]/92 hover:bg-[#1D242C] border border-white/[0.09] text-[#B8D8F8] text-[11px] font-medium flex items-center gap-1.5 backdrop-blur-md shadow-lg transition-colors"
                >
                  <Video className="w-3.5 h-3.5 text-[#7CC2F5]" />
                  <span>Img2Vid All</span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  shots.length > 0
                    ? onStartBatch('full-auto')
                    : onBuildFromScript
                      ? onBuildFromScript(true)
                      : onStartBatch('full-auto')
                }
                title="Autonomously produce all shots: Keyframe Image -> Img2Vid -> Voice -> SFX"
                className="h-8 px-3.5 rounded-xl bg-[#ECECEF] hover:bg-white text-[#0B0B0D] text-[11px] font-semibold flex items-center gap-1.5 shadow-lg transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {shots.length > 0
                    ? `Generate All (${shots.length})`
                    : 'Build & Generate All'}
                </span>
              </button>
            </div>
          )}

          {/* World Transform Container */}
          <div
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: '0 0',
            }}
            className="absolute inset-0 pointer-events-none"
          >
            {/* Layer 1: Luminous Fine-Line Bezier Continuity & Pipeline Cables */}
            <svg
              className="absolute overflow-visible pointer-events-none"
              style={{ left: 0, top: 0, width: 1, height: 1 }}
            >
              {graphWires.map((w) => (
                <path
                  key={w.id}
                  d={w.path}
                  fill="none"
                  className={w.highlighted && isPlaying ? 'wire-flow-active' : undefined}
                  stroke={
                    w.highlighted
                      ? w.kind === 'character'
                        ? '#E5A93B'
                        : w.kind === 'prop'
                          ? '#34B37E'
                          : w.kind === 'location'
                            ? '#4EC4DB'
                            : '#F2F4F8'
                      : w.kind === 'master'
                        ? 'rgba(255,255,255,0.18)'
                        : 'rgba(255,255,255,0.14)'
                  }
                  strokeWidth={w.highlighted ? 2 : 1.15}
                />
              ))}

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

            {/* Layer 2: Edge-to-Edge Continuity Reference Nodes (Cast, Props, Sets) */}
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
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  onNavigateTab('casting');
                }}
                className={`absolute pointer-events-auto rounded-md bg-[#111216] border shadow-[0_10px_30px_rgba(0,0,0,0.55)] overflow-visible group transition-all cursor-grab active:cursor-grabbing ${
                  hoveredEntityId === ch.id
                    ? 'border-[#E5A93B] ring-1 ring-[#E5A93B]/35'
                    : 'border-white/[0.11] hover:border-white/[0.26]'
                }`}
              >
                <div className="w-full h-full overflow-hidden rounded-md bg-[#0E1014] relative">
                  {ch.referenceImageUrl ? (
                    <img
                      src={ch.referenceImageUrl}
                      alt={ch.name}
                      className="w-full h-full object-contain bg-[#101115]"
                      draggable={false}
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-[#6A7385] text-[10px]">
                      <Users className="w-4 h-4 mb-1 opacity-60" />
                      <span>{ch.name}</span>
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 h-9 bg-gradient-to-t from-black/80 via-black/35 to-transparent pointer-events-none" />
                  <div className="absolute bottom-1.5 left-2 right-2 flex items-center justify-between gap-1 pointer-events-none">
                    <span className="text-[10.5px] font-medium text-[#F4F5F8] truncate drop-shadow">
                      {ch.name}
                    </span>
                    <span className="w-1.5 h-1.5 rounded-full bg-[#E5A93B] shrink-0" />
                  </div>
                </div>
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
                  className="absolute -right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-[#161920] border border-[#E5A93B]/80 opacity-60 group-hover:opacity-100 hover:scale-125 transition-all cursor-crosshair"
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
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  onNavigateTab('bible');
                }}
                className={`absolute pointer-events-auto rounded-md bg-[#111216] border shadow-[0_10px_30px_rgba(0,0,0,0.55)] overflow-visible group transition-all cursor-grab active:cursor-grabbing ${
                  hoveredEntityId === pr.id
                    ? 'border-[#34B37E] ring-1 ring-[#34B37E]/35'
                    : 'border-white/[0.11] hover:border-white/[0.26]'
                }`}
              >
                <div className="w-full h-full overflow-hidden rounded-md bg-[#0E1014] relative">
                  {pr.referenceImageUrl ? (
                    <img
                      src={pr.referenceImageUrl}
                      alt={pr.name}
                      className="w-full h-full object-cover"
                      draggable={false}
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center px-3 text-center bg-gradient-to-br from-[#141A18] to-[#0C0E11]">
                      <Sparkles className="w-4 h-4 text-[#34B37E]/75 mb-1.5" />
                      <span className="text-[10px] text-[#8E9B95] line-clamp-2 leading-snug">
                        {pr.description || 'Locked Continuity Prop'}
                      </span>
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 h-9 bg-gradient-to-t from-black/80 via-black/35 to-transparent pointer-events-none" />
                  <div className="absolute bottom-1.5 left-2 right-2 flex items-center justify-between gap-1 pointer-events-none">
                    <span className="text-[10.5px] font-medium text-[#F4F5F8] truncate drop-shadow">
                      {pr.name}
                    </span>
                    <span className="w-1.5 h-1.5 rounded-full bg-[#34B37E] shrink-0" />
                  </div>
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
                  className="absolute -right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-[#161920] border border-[#34B37E]/80 opacity-60 group-hover:opacity-100 hover:scale-125 transition-all cursor-crosshair"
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
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  onNavigateTab('casting');
                }}
                className={`absolute pointer-events-auto rounded-md bg-[#111216] border shadow-[0_10px_30px_rgba(0,0,0,0.55)] overflow-visible group transition-all cursor-grab active:cursor-grabbing ${
                  hoveredEntityId === loc.id
                    ? 'border-[#4EC4DB] ring-1 ring-[#4EC4DB]/35'
                    : 'border-white/[0.11] hover:border-white/[0.26]'
                }`}
              >
                <div className="w-full h-full overflow-hidden rounded-md bg-[#0E1014] relative">
                  {loc.referenceImageUrl ? (
                    <img
                      src={loc.referenceImageUrl}
                      alt={loc.name}
                      className="w-full h-full object-cover"
                      draggable={false}
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center px-3 text-center text-[#6C7A8C] text-[10px]">
                      <ImageIcon className="w-4 h-4 mb-1 opacity-60" />
                      <span className="truncate max-w-full">{loc.name}</span>
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 h-9 bg-gradient-to-t from-black/80 via-black/35 to-transparent pointer-events-none" />
                  <div className="absolute bottom-1.5 left-2 right-2 flex items-center justify-between gap-1 pointer-events-none">
                    <span className="text-[10.5px] font-medium text-[#F4F5F8] truncate drop-shadow">
                      {loc.name}
                    </span>
                    <span className="w-1.5 h-1.5 rounded-full bg-[#4EC4DB] shrink-0" />
                  </div>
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
                  className="absolute -right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-[#161920] border border-[#4EC4DB]/80 opacity-60 group-hover:opacity-100 hover:scale-125 transition-all cursor-crosshair"
                />
              </div>
            ))}

            {/* Layer 3: Edge-to-Edge Cinema Shot Nodes */}
            {shots.map((shot) => {
              const isSelected = shot.id === selectedShot?.id;
              const isBoxed = boxedShotIds.includes(shot.id);
              const openNotes = shot.annotations.filter((a) => a.status === 'open').length;
              const shotFilter = buildCssFilter(shot.grade);
              const isRenderingThis = batchState?.running && batchState.shotCode === shot.code;

              return (
                <div
                  key={shot.id}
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
                  className={`absolute pointer-events-auto rounded-md bg-[#101114] border shadow-[0_12px_32px_rgba(0,0,0,0.6)] group transition-all cursor-grab active:cursor-grabbing ${
                    isBoxed
                      ? 'border-[#E5484D] ring-2 ring-[#E5484D]/45'
                      : isRenderingThis
                        ? 'border-[#34B37E] ring-2 ring-[#34B37E]/55'
                        : isSelected && isPlaying
                          ? 'border-[#E5A93B] ring-2 ring-[#E5A93B]/60'
                          : isSelected
                            ? 'border-[#F2F2F4]/80 ring-1 ring-white/30'
                            : 'border-white/[0.11] hover:border-white/[0.28]'
                  }`}
                >
                  {/* Left Input Wire Port */}
                  <div
                    title="Drop Continuity Reference wire here"
                    className={`absolute -left-1.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full border transition-all ${
                      wiringFrom
                        ? 'bg-[#E5A93B] border-white scale-125 opacity-100'
                        : 'bg-[#141519] border-white/35 opacity-55 group-hover:opacity-100'
                    }`}
                  />

                  <div className="w-full h-full overflow-hidden rounded-md bg-black relative">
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

                    {/* Subtle Top Telemetry Overlay */}
                    <div className="absolute top-1.5 left-1.5 right-1.5 flex items-center justify-between gap-1 pointer-events-none">
                      <div className="flex items-center gap-1">
                        <span className="px-1.5 py-0.5 rounded bg-black/70 backdrop-blur-sm font-mono text-[9.5px] font-semibold text-[#F4F6F9]">
                          {shot.code}
                        </span>
                        {shot.mediaType === 'video' && (
                          <span className="px-1.5 py-0.5 rounded bg-[#102E21]/90 border border-[#34B37E]/65 font-mono text-[8.5px] font-semibold text-[#7CF0BE]">
                            MP4
                          </span>
                        )}
                        {shot.voice.audioUrl && (
                          <span className="px-1 py-0.5 rounded bg-[#231B36]/90 border border-[#8E6CE6]/55 font-mono text-[8px] text-[#CDBBFF]">
                            VO
                          </span>
                        )}
                        {isSelected && isPlaying && (
                          <span className="px-1.5 py-0.5 rounded bg-[#E5484D] font-mono text-[8.5px] font-semibold text-white">
                            LIVE
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 pointer-events-auto">
                        {openNotes > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-[#E5484D] font-mono text-[8.5px] font-semibold text-white">
                            {openNotes} FIX
                          </span>
                        )}
                        {shot.revisions.length > 1 && (
                          <div className="flex items-center gap-0.5 bg-black/75 rounded px-1 py-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                            {shot.revisions.slice(-3).map((rev) => (
                              <button
                                key={rev.id}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectRevision(shot.id, rev.id);
                                }}
                                className={`px-1 rounded font-mono text-[8.5px] ${
                                  rev.id === shot.activeRevisionId
                                    ? 'bg-[#34B37E] text-[#07150E] font-bold'
                                    : 'text-[#A0A8B8] hover:text-white'
                                }`}
                              >
                                V{rev.version}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Subtle Bottom Scrim + Title & Hover Action Strip */}
                    <div className="absolute inset-x-0 bottom-0 h-11 bg-gradient-to-t from-black/85 via-black/40 to-transparent pointer-events-none" />
                    <div className="absolute bottom-1.5 left-2 right-2 flex items-center justify-between gap-1.5">
                      <span className="text-[10px] font-medium text-[#E8EBF1] truncate pointer-events-none">
                        {shot.title}
                      </span>
                      <span className="font-mono text-[9px] text-[#9BA3B0] shrink-0 group-hover:hidden">
                        {shot.duration.toFixed(1)}s
                      </span>
                      <div className="hidden group-hover:flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectShot(shot.id);
                            onCanvasModeChange('frame');
                          }}
                          title="Open in Edit Monitor"
                          className="px-1.5 py-0.5 rounded bg-black/85 hover:bg-[#ECECEF] text-[#F2F4F8] hover:text-[#0A0A0B] text-[9px] font-medium flex items-center gap-0.5"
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
                          title="Regenerate Keyframe Image"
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
                          title="Animate Keyframe to MP4 Video (Img2Vid)"
                          className="p-1 rounded bg-black/85 hover:bg-[#2A3140] text-[#7CC2F5]"
                        >
                          <Video className="w-2.5 h-2.5" />
                        </button>
                        {onQuickGenerateVoice && shot.voice.text.trim() && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void onQuickGenerateVoice(shot.id);
                            }}
                            title="Generate Voice Dialogue"
                            className="p-1 rounded bg-black/85 hover:bg-[#2A3140] text-[#C4A8FF]"
                          >
                            <Mic className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {isRenderingThis && (
                      <div className="absolute inset-0 bg-black/45 flex items-center justify-center pointer-events-none">
                        <div className="px-2 py-1 rounded bg-black/85 border border-[#34B37E]/60 flex items-center gap-1.5 text-[9.5px] font-mono text-[#7CF0BE]">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          <span>{batchState.stage.toUpperCase()}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Right Output Wire Port */}
                  <div className="absolute -right-1.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-[#141519] border border-white/35 opacity-55 group-hover:opacity-100" />
                </div>
              );
            })}

            {/* Layer 4: Far-Right Master Film Output Node */}
            {masterNodePos && shots.length > 0 && (
              <div
                style={{
                  left: masterNodePos.x,
                  top: masterNodePos.y,
                  width: MASTER_W,
                  height: MASTER_H,
                }}
                onMouseDown={(e) => e.stopPropagation()}
                className="absolute pointer-events-auto rounded-md bg-[#121419] border border-white/[0.16] hover:border-[#34B37E]/75 shadow-[0_14px_40px_rgba(0,0,0,0.65)] overflow-visible group transition-all"
              >
                <div className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-[#162820] border border-[#34B37E]" />
                <div className="w-full h-full rounded-md overflow-hidden relative bg-black">
                  {(selectedShot || shots[0]).mediaType === 'video' ? (
                    <video
                      src={(selectedShot || shots[0]).mediaUrl}
                      muted
                      loop
                      autoPlay
                      playsInline
                      className="w-full h-full object-cover opacity-80"
                    />
                  ) : (
                    <img
                      src={(selectedShot || shots[0]).mediaUrl}
                      alt="Master Film Cut"
                      className="w-full h-full object-cover opacity-75"
                      draggable={false}
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/30" />
                  <div className="absolute top-2 left-2.5 right-2.5 flex items-center justify-between">
                    <span className="px-1.5 py-0.5 rounded bg-[#11281E]/90 border border-[#34B37E]/60 font-mono text-[9px] font-semibold text-[#7CF0BE]">
                      MASTER FILM
                    </span>
                    <span className="font-mono text-[9.5px] text-[#D2D6DF]">
                      {pipelineStats.totalSec}s
                    </span>
                  </div>
                  <div className="absolute bottom-2 left-2.5 right-2.5 space-y-1.5">
                    <div className="font-mono text-[9px] text-[#A2AAB8]">
                      {shots.length} Shots · {pipelineStats.videoCount} MP4 · {pipelineStats.voiceCount} VO
                    </div>
                    <div className="flex items-center gap-1.5">
                      {onPlayFullFilm && (
                        <button
                          type="button"
                          onClick={onPlayFullFilm}
                          className="flex-1 py-1 rounded bg-[#ECECEF] hover:bg-white text-[#0B0B0D] text-[10px] font-semibold flex items-center justify-center gap-1"
                        >
                          <Play className="w-2.5 h-2.5 fill-current" />
                          <span>Play</span>
                        </button>
                      )}
                      {onOpenExport && (
                        <button
                          type="button"
                          onClick={onOpenExport}
                          className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-[#F2F4F8] text-[10px] font-medium flex items-center gap-1"
                        >
                          <Download className="w-2.5 h-2.5" />
                          <span>Export</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Saved Graph Comment Regions */}
            {graphComments.map((gc) => (
              <div
                key={gc.id}
                style={{ left: gc.x, top: gc.y, width: gc.w, height: gc.h }}
                className="absolute pointer-events-auto rounded-md border border-dashed border-[#E5484D]/75 bg-[#E5484D]/[0.05]"
              >
                <div className="absolute -top-6 left-0 flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#1D1518] border border-[#E5484D]/50 text-[10px] text-[#FFB2B5] whitespace-nowrap shadow">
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

            {/* Active Draft Marquee Box on Graph */}
            {graphDraftBox && graphDraftBox.w > 4 && graphDraftBox.h > 4 && (
              <div
                style={{
                  left: graphDraftBox.x,
                  top: graphDraftBox.y,
                  width: graphDraftBox.w,
                  height: graphDraftBox.h,
                }}
                onContextMenu={(e) => handleGraphContextMenu(e)}
                className="absolute pointer-events-auto border-2 border-dashed border-[#E5484D] bg-[#E5484D]/10 rounded-md"
              >
                <div className="absolute -bottom-7 left-0 px-2.5 py-0.5 rounded-md bg-[#161619]/95 border border-[#E5484D]/50 text-[10px] text-[#FF9FA3] font-medium whitespace-nowrap shadow-lg">
                  {boxedShotIds.length > 0
                    ? `${boxedShotIds.length} shot(s) boxed · ${t(locale, 'rightClickActiveHint')}`
                    : t(locale, 'rightClickActiveHint')}
                </div>
              </div>
            )}
          </div>

          {/* ================================================================
              FLOATING LEFT VERTICAL TOOL DOCK (CHROMA-AWARDS / TAPNOW STYLE)
             ================================================================ */}
          <div
            onMouseDown={(e) => e.stopPropagation()}
            className="absolute left-4 top-1/2 -translate-y-1/2 z-20 w-[44px] rounded-2xl bg-[#151518]/92 border border-white/[0.08] backdrop-blur-md shadow-[0_14px_40px_rgba(0,0,0,0.6)] py-2 flex flex-col items-center gap-1"
          >
            <button
              type="button"
              onClick={() => onNavigateTab('script')}
              title="Script & Screenplay Prompt (T)"
              className="w-8 h-8 rounded-xl flex items-center justify-center text-[#A0A0AA] hover:text-white hover:bg-white/[0.08] transition-colors"
            >
              <Type className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => (shots.length > 0 && onStartBatch ? onStartBatch('image') : onNavigateTab('casting'))}
              title={shots.length > 0 ? 'Batch Generate AI Keyframe Images' : 'Open Casting & Image Generation'}
              className="w-8 h-8 rounded-xl flex items-center justify-center text-[#A0A0AA] hover:text-white hover:bg-white/[0.08] transition-colors"
            >
              <ImageIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => (shots.length > 0 && onStartBatch ? onStartBatch('video') : onBuildFromScript?.(true))}
              title="Batch Animate All Shots to MP4 Video (Img2Vid)"
              className="w-8 h-8 rounded-xl flex items-center justify-center text-[#A0A0AA] hover:text-[#7CC2F5] hover:bg-white/[0.08] transition-colors"
            >
              <Video className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => (shots.length > 0 && onStartBatch ? onStartBatch('voice') : onNavigateTab('providers'))}
              title="Batch Generate Character Voice-Over (ElevenLabs / TTS)"
              className="w-8 h-8 rounded-xl flex items-center justify-center text-[#A0A0AA] hover:text-[#C4A8FF] hover:bg-white/[0.08] transition-colors"
            >
              <AudioLines className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onAddShot}
              title="Add New Shot Node"
              className="w-8 h-8 rounded-xl flex items-center justify-center text-[#A0A0AA] hover:text-[#E5A93B] hover:bg-white/[0.08] transition-colors"
            >
              <Clapperboard className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('casting')}
              title="Asset Management (5-View Characters & Master Sets)"
              className="w-8 h-8 rounded-xl flex items-center justify-center text-[#A0A0AA] hover:text-white hover:bg-white/[0.08] transition-colors"
            >
              <Users className="w-4 h-4" />
            </button>
            {onToggleGraphInspector && (
              <button
                type="button"
                onClick={onToggleGraphInspector}
                title="Toggle Node Inspector Drawer"
                className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors ${
                  graphInspectorOpen
                    ? 'bg-white/[0.12] text-white'
                    : 'text-[#A0A0AA] hover:text-white hover:bg-white/[0.08]'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
            )}

            <div className="w-5 h-px bg-white/[0.08] my-1" />

            <button
              type="button"
              onClick={() => {
                onTidyGraphLayout();
                window.requestAnimationFrame(() => fitGraphToView());
              }}
              title="Auto-Arrange Left-to-Right Pipeline & Fit View"
              className="w-8 h-8 rounded-xl flex items-center justify-center text-[#A0A0AA] hover:text-[#6EE2AF] hover:bg-white/[0.08] transition-colors"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            {onToggleGraphAssets && (
              <button
                type="button"
                onClick={onToggleGraphAssets}
                title="Toggle Media Pool & Audio Bin Drawer"
                className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors ${
                  graphAssetsOpen
                    ? 'bg-white/[0.12] text-white'
                    : 'text-[#A0A0AA] hover:text-white hover:bg-white/[0.08]'
                }`}
              >
                <FolderOpen className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => graphUploadRef.current?.click()}
              title="Upload Local Photo or Video Footage"
              className="w-8 h-8 rounded-xl flex items-center justify-center text-[#A0A0AA] hover:text-white hover:bg-white/[0.08] transition-colors"
            >
              <Upload className="w-4 h-4" />
            </button>
          </div>

          {/* ================================================================
              FLOATING BOTTOM-LEFT TOOL, TIMELINE & ZOOM CAPSULE
             ================================================================ */}
          <div
            onMouseDown={(e) => e.stopPropagation()}
            className="absolute left-4 bottom-4 z-20 h-9 rounded-xl bg-[#151518]/92 border border-white/[0.08] backdrop-blur-md shadow-xl px-1.5 flex items-center gap-0.5 text-[11px]"
          >
            <button
              type="button"
              onClick={() => setTool('select')}
              title="Select & Drag Nodes (V)"
              className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                tool === 'select' ? 'bg-white/[0.12] text-white' : 'text-[#868692] hover:text-white'
              }`}
            >
              <MousePointer2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setTool('box')}
              title="Box Select for Right-Click AI Fix (B)"
              className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                tool === 'box' ? 'bg-[#331B1E] text-[#F28488]' : 'text-[#868692] hover:text-white'
              }`}
            >
              <SquareDashedMousePointer className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setTool('pan')}
              title="Pan Canvas (H)"
              className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                tool === 'pan' ? 'bg-white/[0.12] text-white' : 'text-[#868692] hover:text-white'
              }`}
            >
              <Hand className="w-3.5 h-3.5" />
            </button>
            {onToggleGraphTimeline && (
              <button
                type="button"
                onClick={onToggleGraphTimeline}
                title="Toggle Multi-Track NLE Timeline Drawer"
                className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                  graphTimelineOpen ? 'bg-white/[0.12] text-[#6EE2AF]' : 'text-[#868692] hover:text-white'
                }`}
              >
                <Film className="w-3.5 h-3.5" />
              </button>
            )}
            <span className="w-px h-4 bg-white/[0.08] mx-1" />
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.22, z - 0.1))}
              title="Zoom Out"
              className="w-6 h-7 rounded flex items-center justify-center text-[#868692] hover:text-white"
            >
              <ZoomOut className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={fitGraphToView}
              title="Fit Entire Pipeline to View"
              className="px-1.5 h-7 rounded sr-tabular text-[11px] text-[#B8B8C2] hover:text-white hover:bg-white/[0.06]"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.85, z + 0.1))}
              title="Zoom In"
              className="w-6 h-7 rounded flex items-center justify-center text-[#868692] hover:text-white"
            >
              <ZoomIn className="w-3 h-3" />
            </button>
          </div>

          {/* ================================================================
              FLOATING BOTTOM-RIGHT AI DIRECTOR / AUTOPILOT PILL & POPOVER
             ================================================================ */}
          <div
            onMouseDown={(e) => e.stopPropagation()}
            className="absolute right-4 bottom-4 z-20 flex flex-col items-end gap-2"
          >
            {directorDrawerOpen && (
              <div className="w-[292px] rounded-2xl bg-[#14171D]/95 border border-[#283344] backdrop-blur-xl shadow-2xl p-3.5 space-y-2.5 text-[11px]">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-semibold text-[#F0F4FA]">
                    <Sparkles className="w-3.5 h-3.5 text-[#7CC2F5]" />
                    <span>AI Director Autopilot</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDirectorDrawerOpen(false)}
                    className="text-[#7E899B] hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-[10.5px] text-[#8E99AC] leading-relaxed">
                  {shots.length > 0
                    ? `${shots.length} shots wired to ${bible.characters.length} cast & ${bible.locations.length} set. Run the entire pipeline or individual stages.`
                    : 'Build shots from your screenplay and automatically generate frames, video clips, voice, and SFX.'}
                </p>

                {batchState?.running ? (
                  <div className="p-2.5 rounded-xl bg-[#0F1B16] border border-[#244D3B] space-y-2">
                    <div className="flex items-center justify-between text-[10.5px] text-[#7CF0BE]">
                      <span className="font-medium truncate">{batchState.label}</span>
                      <span className="font-mono">{batchElapsed.toFixed(1)}s</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-black/60 overflow-hidden">
                      <div
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round((batchState.completedUnits / Math.max(1, batchState.totalUnits)) * 100)
                          )}%`,
                        }}
                        className="h-full bg-[#34B37E] transition-all"
                      />
                    </div>
                    {onCancelBatch && (
                      <button
                        type="button"
                        onClick={onCancelBatch}
                        className="w-full py-1.5 rounded-lg bg-[#DC3E3E] hover:bg-[#E54D4D] text-white font-semibold text-[10.5px] flex items-center justify-center gap-1.5"
                      >
                        <Square className="w-2.5 h-2.5 fill-current" />
                        <span>Stop Autopilot</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {onStartBatch && (shots.length > 0 || hasScript) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (shots.length > 0) onStartBatch('full-auto');
                          else if (onBuildFromScript) onBuildFromScript(true);
                          else onStartBatch('full-auto');
                        }}
                        className="w-full py-2 rounded-xl bg-[#34B37E] hover:bg-[#3EC28B] text-[#07150E] font-semibold text-[11px] flex items-center justify-center gap-1.5"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>
                          {shots.length > 0
                            ? `Generate Full Video (${shots.length} Shots)`
                            : 'Build Shots & Generate Full Video'}
                        </span>
                      </button>
                    )}
                    {shots.length > 0 && onStartBatch && (
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => onStartBatch('image')}
                          className="py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.10] text-[#D8DEE8] text-[10.5px]"
                        >
                          Keyframes
                        </button>
                        <button
                          type="button"
                          onClick={() => onStartBatch('video')}
                          className="py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.10] text-[#9ED4FA] text-[10.5px]"
                        >
                          Img2Vid
                        </button>
                        <button
                          type="button"
                          onClick={() => onStartBatch('voice')}
                          className="py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.10] text-[#CDBBFF] text-[10.5px]"
                        >
                          Voices
                        </button>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setDirectorDrawerOpen(false);
                        onCanvasModeChange('frame');
                      }}
                      className="w-full py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] text-[#B8C0CE] text-[10.5px] flex items-center justify-center gap-1.5"
                    >
                      <Film className="w-3 h-3" />
                      <span>Switch to NLE Edit Monitor</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setDirectorDrawerOpen((v) => !v)}
              className="h-9 px-3.5 rounded-xl bg-[#16202C]/95 hover:bg-[#1D2B3B] border border-[#2B425E] text-[#D8E9FF] text-[11.5px] font-medium flex items-center gap-2 backdrop-blur-md shadow-[0_10px_30px_rgba(0,0,0,0.55)] transition-colors"
            >
              {batchState?.running ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 text-[#58D19A] animate-spin" />
                  <span className="font-mono text-[10.5px] text-[#7CF0BE]">
                    {batchState.shotCode} · {batchState.current}/{batchState.total}
                  </span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5 text-[#6EB6FF]" />
                  <span>Director</span>
                </>
              )}
            </button>
          </div>

          {/* Live Cinema Screening Preview PiP when playing */}
          {isPlaying && selectedShot && (
            <div className="absolute top-14 right-4 w-[348px] rounded-xl overflow-hidden studio-glass border-[#E5A93B]/60 z-20">
              <div className="px-3 py-1.5 bg-[#141416]/90 border-b border-white/[0.08] flex items-center justify-between text-[11px]">
                <div className="flex items-center gap-1.5 font-mono">
                  <span className="w-2 h-2 rounded-full bg-[#E5484D] animate-pulse" />
                  <span className="text-[#F2F4F8] font-semibold">{selectedShot.code}</span>
                  <span className="text-[#8A92A0] truncate max-w-[130px]">{selectedShot.title}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={onPauseForFix}
                    className="px-2 py-0.5 rounded-md bg-[#E5484D] hover:bg-[#F05A5F] text-white text-[10px] font-semibold"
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
                  <div
                    className={`absolute inset-x-3 text-center pointer-events-none ${
                      captionStyle.position === 'top'
                        ? 'top-2'
                        : captionStyle.position === 'middle'
                          ? 'top-1/2 -translate-y-1/2'
                          : 'bottom-2'
                    }`}
                  >
                    <span
                      className={
                        captionStyle.preset === 'capcut-yellow'
                          ? 'inline-block px-2 py-0.5 text-[11px] font-black uppercase text-[#FFE44D] drop-shadow-[0_1.5px_1.5px_rgba(0,0,0,0.95)]'
                          : captionStyle.preset === 'tiktok-pill'
                            ? 'inline-block px-2 py-0.5 rounded bg-[#E5A93B] text-[#0A0A0B] text-[10.5px] font-extrabold'
                            : 'inline-block px-2.5 py-0.5 rounded-md bg-black/80 text-[11px] text-[#F4F6F9]'
                      }
                    >
                      {selectedShot.subtitle}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Empty Shot Graph Action Overlay */}
          {shots.length === 0 && (
            <div
              onMouseDown={(e) => e.stopPropagation()}
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-[440px] max-w-[90%] rounded-2xl studio-glass border border-white/[0.10] p-5 text-center space-y-3.5 shadow-2xl"
            >
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#13261E] border border-[#27513E] font-mono text-[10px] text-[#7CF0BE]">
                <Film className="w-3 h-3" />
                <span>
                  {bible.characters.length} Cast · {bible.locations.length} Set · {bible.props.length} Prop
                </span>
              </div>
              <div className="space-y-1">
                <h3 className="text-[14px] font-semibold text-[#F2F4F8]">
                  {hasScript
                    ? locale === 'id'
                      ? 'Cast & Set Siap - Bangun Alur Node Film'
                      : 'Cast & Sets Ready - Build Film Node Graph'
                    : locale === 'id'
                      ? 'Kanvas Produksi Siap - Mulai dari Naskah atau Shot'
                      : 'Clean Infinite Film Canvas - Start Your Flow'}
                </h3>
                <p className="text-[11.5px] text-[#8E96A4] leading-relaxed">
                  {hasScript
                    ? locale === 'id'
                      ? 'Klik tombol di bawah untuk membangun alur node kiri-ke-kanan (Cast & Set -> Shot Keyframe -> Video -> Master Cut) dan langsung render otomatis.'
                      : 'Click below to wire your Cast & Sets left-to-right into Shot Keyframes, Video Clips, and Master Film Output.'
                    : locale === 'id'
                      ? 'Tulis naskah di tab Script, generate karakter 5-view di Casting, atau tambahkan shot node pertama.'
                      : 'Draft a screenplay in Script, generate 5-view cast sheets in Asset Management, or add your first shot node.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {hasScript && onBuildFromScript ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onBuildFromScript(true)}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#ECECEF] hover:bg-white text-[#0B0B0D] font-semibold text-[11.5px] transition-colors"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Build &amp; Generate Full Video</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onBuildFromScript(false)}
                      className="sr-btn-console flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-medium"
                    >
                      <Network className="w-3.5 h-3.5 text-[#E5A93B]" />
                      <span>
                        {locale === 'id' ? 'Bangun Node Dulu' : 'Build Nodes First'}
                      </span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onNavigateTab('script')}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#ECECEF] hover:bg-white text-[#0B0B0D] font-semibold text-[11.5px]"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>{locale === 'id' ? 'Buka Script Studio' : 'Open Script Studio'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onAddShot}
                      className="sr-btn-console flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-medium"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#E5A93B]" />
                      <span>{locale === 'id' ? 'Tambah Shot Node' : 'Add Shot Node'}</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          MODE 2: PIXEL-LEVEL FRAME EDITOR & CINEMA SCREENING MONITOR
         ==================================================================== */}
      {canvasMode === 'frame' && !selectedShot && (
        <div className="flex-1 relative sr-monitor-matte flex flex-col items-center justify-center p-6 overflow-hidden">
          <input
            ref={emptyUploadRef}
            type="file"
            accept="image/*,video/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportNewMedia(f);
              e.target.value = '';
            }}
          />

          {/* Calibrated ARRI / DaVinci Optical Director's Viewfinder (live aspect ratio!) */}
          <div
            style={{ aspectRatio: aspectInfo.cssRatio }}
            className={`sr-viewfinder sr-viewfinder-grid rounded-md flex flex-col items-center justify-center p-6 overflow-hidden ${
              bible.look.aspectRatio === '9:16' || bible.look.aspectRatio === '1:1'
                ? 'h-full max-h-[540px] w-auto'
                : 'w-full max-w-[760px] h-auto'
            }`}
          >
            {/* Machined Optical Corner L-Brackets */}
            <span className="sr-corner-tl" />
            <span className="sr-corner-tr" />
            <span className="sr-corner-bl" />
            <span className="sr-corner-br" />

            {/* Subtle Top Optical Telemetry */}
            <div className="absolute top-4 inset-x-7 flex items-center justify-between sr-tabular text-[9.5px] uppercase tracking-[0.14em] text-[#5C5C65] pointer-events-none">
              <span className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#58B88A]/80" />
                <span>STBY · REC.709</span>
              </span>
              <span>
                {bible.look.aspectRatio} · {bible.look.fps}.00 FPS
              </span>
            </div>

            {/* Center Focal Content */}
            <div className="relative z-10 max-w-sm w-full text-center space-y-4">
              <div className="w-11 h-11 rounded-[6px] overflow-hidden border border-[#2A2A30] mx-auto bg-[#0B0B0D]">
                <img
                  src="/shotroom-mark.jpg"
                  alt="Shotroom"
                  className="w-full h-full object-cover"
                  draggable={false}
                />
              </div>

              <div className="space-y-1">
                <h2 className="text-[14px] font-medium tracking-tight text-[#F0F0F4]">
                  {locale === 'id' ? 'Reel Kosong - Siap Produksi' : 'Clean Reel - Ready for Production'}
                </h2>
                <p className="text-[11.5px] text-[#7D7D86] leading-relaxed">
                  {locale === 'id'
                    ? 'Import footage lokal, tulis naskah AI, buat kampanye UGC 9:16, atau tambahkan slate shot pertama.'
                    : 'Import footage, draft an AI screenplay, build a 9:16 UGC affiliate video, or create your first shot slate.'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                {hasScript && onBuildFromScript && (
                  <button
                    type="button"
                    onClick={() => onBuildFromScript(true)}
                    className="col-span-2 flex items-center justify-center gap-1.5 py-2 px-3 rounded-[4px] bg-[#34B37E] hover:bg-[#3EC28B] text-[#07150E] text-[11.5px] font-semibold transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {locale === 'id'
                        ? 'Build Shots & Generate Full Video dari Naskah'
                        : 'Build Shots & Generate Full Video from Script'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => emptyUploadRef.current?.click()}
                  className="sr-btn-primary flex items-center justify-center gap-1.5 py-2 px-3 rounded-[4px] text-[11.5px] font-semibold"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import Media</span>
                </button>
                <button
                  type="button"
                  onClick={onAddShot}
                  className="sr-btn-console flex items-center justify-center gap-1.5 py-2 px-3 rounded-[4px] text-[11.5px] font-medium"
                >
                  <Plus className="w-3.5 h-3.5 text-[#A0A0A8]" />
                  <span>New Shot Slate</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('script')}
                  className="sr-btn-console flex items-center justify-center gap-1.5 py-2 px-3 rounded-[4px] text-[11.5px] font-medium"
                >
                  <FileText className="w-3.5 h-3.5 text-[#8E8E96]" />
                  <span>Script Studio</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('ugc')}
                  className="sr-btn-console flex items-center justify-center gap-1.5 py-2 px-3 rounded-[4px] text-[11.5px] font-medium"
                >
                  <ShoppingBag className="w-3.5 h-3.5 text-[#8E8E96]" />
                  <span>UGC Affiliate</span>
                </button>
              </div>
            </div>

            {/* Subtle Bottom Optical Safe-Area Ruler */}
            <div className="absolute bottom-3.5 inset-x-7 flex items-center justify-between sr-tabular text-[9px] tracking-[0.12em] text-[#52525A] pointer-events-none">
              <span>{bible.look.cameraSpec.toUpperCase()}</span>
              <span>SAFE GATE · CTRL+K COMMANDS</span>
            </div>
          </div>
        </div>
      )}

      {canvasMode === 'frame' && selectedShot && (
        <div className="flex-1 relative bg-[#09090A] flex flex-col items-center justify-center p-5 overflow-hidden">
          <div
            ref={frameBoxRef}
            onMouseDown={handleFrameMouseDown}
            onMouseMove={handleFrameMouseMove}
            onMouseUp={handleFrameMouseUp}
            onContextMenu={handleFrameContextMenu}
            style={{ aspectRatio: aspectInfo.cssRatio }}
            className={`relative max-w-full max-h-full shadow-[0_24px_64px_rgba(0,0,0,0.72)] rounded-sm border border-white/[0.1] bg-black overflow-hidden cursor-crosshair ${
              bible.look.aspectRatio === '9:16' || bible.look.aspectRatio === '1:1'
                ? 'h-full w-auto'
                : 'w-full h-auto'
            }`}
          >
            <div
              className="absolute inset-0 overflow-hidden"
              style={{
                transform: `scale(${activeFraming.scale.toFixed(4)}) translate(${activeFraming.offsetX.toFixed(2)}%, ${activeFraming.offsetY.toFixed(2)}%) scaleX(${
                  activeFraming.flipX ? -1 : 1
                })`,
                transition: isPlaying ? 'transform 70ms linear' : 'transform 120ms ease-out',
              }}
            >
              <WebGLMonitorCanvas
                mediaUrl={selectedShot.mediaUrl}
                mediaType={selectedShot.mediaType}
                alt={selectedShot.code}
                grade={selectedShot.grade}
                cssFilter={activeFilter}
                isPlaying={isPlaying}
                localTimeSec={shotProgress * selectedShot.duration}
                playbackRate={selectedShot.playbackRate ?? 1}
                gpuEnabled={gpuMonitorEnabled}
                onGpuActiveChange={setGpuMonitorActive}
              />
            </div>

            {/* Live Crossfade Dissolve Transition Preview from Previous Shot (playback only) */}
            {isPlaying &&
              selectedShot.transition === 'dissolve' &&
              previousShot &&
              shotProgress < 0.22 && (
                <img
                  src={previousShot.mediaUrl}
                  alt="Dissolve blend"
                  style={{
                    opacity: Math.max(0, 1 - shotProgress / 0.22),
                    filter: buildCssFilter(previousShot.grade),
                  }}
                  className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                  draggable={false}
                />
              )}

            {/* Live Fade-from-Black Transition Preview (playback only, never hides frame while paused!) */}
            {isPlaying && selectedShot.transition === 'fade-black' && shotProgress < 0.16 && (
              <div
                style={{ opacity: Math.max(0, 1 - shotProgress / 0.16) }}
                className="absolute inset-0 bg-black pointer-events-none"
              />
            )}

            {/* Before/After Split Compare Wipe */}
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
                  <span className="absolute top-3 left-3 px-2 py-0.5 rounded-md bg-black/80 font-mono text-[10px] text-[#DCE1EA] border border-white/15">
                    BEFORE (V1)
                  </span>
                </div>
                <span className="absolute top-3 right-3 px-2 py-0.5 rounded-md bg-black/80 font-mono text-[10px] text-[#6EE2AF] border border-[#34B37E]/50 pointer-events-none">
                  AFTER (V
                  {selectedShot.revisions.find((r) => r.id === selectedShot.activeRevisionId)
                    ?.version || 2}
                  )
                </span>
                <div
                  style={{ left: `${compareSplit}%` }}
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    const rect = frameBoxRef.current?.getBoundingClientRect();
                    if (!rect) return;
                    const onMove = (ev: MouseEvent) => {
                      const pct = Math.max(
                        4,
                        Math.min(96, ((ev.clientX - rect.left) / rect.width) * 100)
                      );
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
                  <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-6 h-6 rounded-full bg-[#E5A93B] text-[#0A0A0B] flex items-center justify-center shadow-lg">
                    <Columns2 className="w-3.5 h-3.5" />
                  </div>
                </div>
              </>
            )}

            {!(gpuMonitorEnabled && gpuMonitorActive) && lutTint !== 'rgba(0,0,0,0)' && (
              <div style={{ backgroundColor: lutTint }} className="absolute inset-0 pointer-events-none" />
            )}

            {!(gpuMonitorEnabled && gpuMonitorActive) && selectedShot.grade.vignette > 0 && (
              <div
                style={{
                  background: `radial-gradient(circle, rgba(0,0,0,0) 44%, rgba(0,0,0,${
                    (selectedShot.grade.vignette / 100) * 0.78
                  }) 100%)`,
                }}
                className="absolute inset-0 pointer-events-none"
              />
            )}

            {!(gpuMonitorEnabled && gpuMonitorActive) && selectedShot.grade.grain > 0 && (
              <div
                style={{ opacity: (selectedShot.grade.grain / 100) * 0.65 }}
                className="absolute inset-0 film-grain-overlay"
              />
            )}

            {!(gpuMonitorEnabled && gpuMonitorActive) && selectedShot.grade.letterbox && (
              <>
                <div className="absolute top-0 inset-x-0 h-[11%] bg-black pointer-events-none" />
                <div className="absolute bottom-0 inset-x-0 h-[11%] bg-black pointer-events-none" />
              </>
            )}

            {showGuides && (
              <div className="absolute inset-0 pointer-events-none">
                <div className="absolute inset-y-0 left-1/3 w-[1px] bg-white/15" />
                <div className="absolute inset-y-0 left-2/3 w-[1px] bg-white/15" />
                <div className="absolute inset-x-0 top-1/3 h-[1px] bg-white/15" />
                <div className="absolute inset-x-0 top-2/3 h-[1px] bg-white/15" />
                <div className="absolute inset-[8%] border border-dashed border-[#E5A93B]/35" />
                {bible.look.aspectRatio === '9:16' && (
                  <>
                    <div className="absolute right-2 bottom-[22%] w-10 h-36 rounded-lg border border-dashed border-[#E5484D]/55 bg-[#E5484D]/10 flex items-center justify-center">
                      <span className="font-mono text-[8px] text-[#FFB2B5] -rotate-90 whitespace-nowrap">
                        SOCIAL UI
                      </span>
                    </div>
                    <div className="absolute inset-x-3 bottom-2 h-[18%] rounded-lg border border-dashed border-[#E5484D]/55 bg-[#E5484D]/10 flex items-center justify-center">
                      <span className="font-mono text-[8.5px] text-[#FFB2B5]">
                        TIKTOK / SHOPEE CAPTION &amp; CART ZONE
                      </span>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Track V2 Overlays (Floating Product Cards, Brand Logos, Promo Badges - Direct Drag without AI Box Conflict) */}
            {activeOverlays.map((ov) => {
              const isSelected = ov.id === selectedOverlayId && !isPlaying;
              return (
                <div
                  key={ov.id}
                  onMouseDown={(e) => startDragOverlay(e, ov)}
                  onContextMenu={(e) => e.stopPropagation()}
                  style={{
                    left: `${ov.x}%`,
                    top: `${ov.y}%`,
                    opacity: ov.opacity,
                    transform: `translate(-50%, -50%) scale(${ov.scale})`,
                  }}
                  className={`absolute z-20 select-none ${
                    isPlaying ? 'pointer-events-none' : 'cursor-move'
                  } ${isSelected ? 'ring-2 ring-[#9B7BF7] rounded-lg' : ''}`}
                >
                  {ov.kind === 'image' && ov.imageUrl ? (
                    <div className="relative rounded-lg overflow-hidden shadow-2xl border border-white/20 bg-black/50 p-1">
                      <img
                        src={ov.imageUrl}
                        alt={ov.label}
                        className="w-20 h-20 object-contain rounded pointer-events-none"
                        draggable={false}
                      />
                    </div>
                  ) : ov.kind === 'badge' ? (
                    <div
                      style={{ backgroundColor: ov.accentColor }}
                      className="px-3 py-1 rounded-full text-[11px] font-black tracking-wide uppercase text-[#0A0A0B] shadow-[0_6px_20px_rgba(0,0,0,0.65)] whitespace-nowrap"
                    >
                      {ov.text || ov.label}
                    </div>
                  ) : (
                    <div
                      style={{ borderLeftColor: ov.accentColor }}
                      className="px-3 py-1 rounded bg-black/80 backdrop-blur-sm border-l-[3px] text-[11px] font-mono font-semibold tracking-wider text-[#F4F6F9] shadow-xl whitespace-nowrap"
                    >
                      {ov.text || ov.label}
                    </div>
                  )}

                  {isSelected && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteOverlay(ov.id);
                      }}
                      title="Delete V2 overlay"
                      className="absolute -top-2.5 -right-2.5 w-5 h-5 rounded-full bg-[#E5484D] text-white flex items-center justify-center shadow"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}

            {subtitlesEnabled && selectedShot.subtitle.trim() && (
              <div
                className={`absolute inset-x-6 text-center pointer-events-none z-10 ${
                  captionStyle.position === 'top'
                    ? selectedShot.grade.letterbox
                      ? 'top-[13%]'
                      : 'top-6'
                    : captionStyle.position === 'middle'
                      ? 'top-1/2 -translate-y-1/2'
                      : selectedShot.grade.letterbox
                        ? 'bottom-[13%]'
                        : 'bottom-6'
                }`}
              >
                <span
                  style={{
                    fontSize: `${captionStyle.fontSize}px`,
                    ...(captionStyle.preset === 'capcut-yellow'
                      ? {
                          textShadow:
                            '-2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 2px 2px 0 #000, 0 4px 12px rgba(0,0,0,0.85)',
                        }
                      : {}),
                  }}
                  className={
                    captionStyle.preset === 'capcut-yellow'
                      ? 'inline-block px-3 py-1 font-black uppercase tracking-tight text-[#FFE44D] leading-snug max-w-[88%]'
                      : captionStyle.preset === 'tiktok-pill'
                        ? 'inline-block px-3.5 py-1.5 rounded-lg bg-[#E5A93B] text-[#0A0A0B] font-extrabold shadow-xl leading-snug max-w-[86%]'
                        : captionStyle.preset === 'minimal-lower'
                          ? 'inline-block px-3.5 py-1 rounded bg-black/60 backdrop-blur-sm border-l-2 border-[#E5A93B] text-[#F5F7FA] font-medium tracking-wide max-w-[84%]'
                          : captionStyle.preset === 'editorial-top'
                            ? 'inline-block px-3 py-1 rounded bg-black/80 border border-white/15 font-mono uppercase tracking-[0.12em] text-[#DCE1EA] max-w-[86%]'
                            : 'inline-block px-3.5 py-1.5 rounded-md bg-black/75 text-[#F4F6F9] font-medium shadow-md max-w-[84%]'
                  }
                >
                  {karaokeState && karaokeState.words.length > 0
                    ? karaokeState.words.map((word, wi) => {
                        const isActiveWord = wi === karaokeState.activeWordIndex;
                        const hlColor = captionStyle.highlightColor || '#FFE44D';
                        return (
                          <span
                            key={`${word}-${wi}`}
                            style={
                              isActiveWord
                                ? captionStyle.preset === 'tiktok-pill'
                                  ? {
                                      backgroundColor: '#0A0A0B',
                                      color: hlColor,
                                    }
                                  : {
                                      color: hlColor,
                                      transform: 'scale(1.12)',
                                    }
                                : captionStyle.preset === 'capcut-yellow'
                                  ? { color: '#FFFFFF' }
                                  : undefined
                            }
                            className={`inline-block mx-[0.18em] transition-transform duration-75 ${
                              isActiveWord
                                ? 'font-black px-1 rounded'
                                : 'opacity-90'
                            }`}
                          >
                            {word}
                          </span>
                        );
                      })
                    : selectedShot.subtitle}
                </span>
              </div>
            )}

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
                  className={`absolute border-2 rounded-sm transition-colors ${
                    ann.status === 'resolved'
                      ? 'border-[#34B37E]/60 bg-[#34B37E]/5'
                      : ann.status === 'applied'
                        ? 'border-[#E5A93B]/80 bg-[#E5A93B]/10'
                        : 'border-[#E5484D] bg-[#E5484D]/10'
                  }`}
                >
                  <div className="absolute -top-6 left-0 flex items-center gap-1 px-2 py-0.5 rounded-md studio-glass text-[10px] whitespace-nowrap">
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
                <div className="absolute -bottom-7 left-0 px-2.5 py-0.5 rounded-md bg-[#161619]/95 border border-[#E5484D]/60 text-[10px] text-[#FFB2B5] whitespace-nowrap font-medium shadow-lg">
                  {t(locale, 'rightClickActiveHint')}
                </div>
              </div>
            )}

            {(isBusy || submittingComment) && (
              <div className="absolute inset-0 bg-black/55 backdrop-blur-[2px] flex items-center justify-center z-30">
                <div className="px-4 py-2.5 rounded-xl studio-glass border-[#E5A93B]/60 flex items-center gap-2.5 text-[12px] text-[#F0F2F5]">
                  <Sparkles className="w-4 h-4 text-[#E5A93B] animate-spin" />
                  <span>{t(locale, 'applying')}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ====================================================================
          FLUSH 28PX VIEWER BOTTOM STATUS STRIP (SHOWN IN NLE EDIT MONITOR MODE)
         ==================================================================== */}
      {canvasMode === 'frame' && (
      <div className="h-[28px] shrink-0 bg-[#121214] border-t border-[#232327] px-3 flex items-center justify-between gap-3 z-20">
        <div className="flex items-center gap-3 sr-tabular text-[10px] text-[#7A7A84]">
          <span>100%</span>
          <span>REC.709</span>
          <span>{bible.look.fps}.000 FPS</span>
          {selectedShot && (
            <span className="hidden md:inline text-[#686872]">
              {isPlaying
                ? locale === 'id'
                  ? 'Spasi: Jeda & AI Fix'
                  : 'Space: Pause & AI Fix'
                : locale === 'id'
                  ? 'Tarik kotak di frame -> Klik kanan AI Fix'
                  : 'Drag region on frame -> Right-click AI Fix'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-[10.5px]">
          {selectedShot && selectedShot.revisions.length > 1 && (
            <button
              onClick={() => setCompareMode((v) => !v)}
              className={`flex items-center gap-1 px-1.5 py-0.5 rounded transition-colors ${
                compareMode ? 'bg-[#232328] text-[#ECECEF]' : 'text-[#7A7A84] hover:text-[#DFDFE4]'
              }`}
            >
              <Columns2 className="w-3 h-3" />
              <span>{t(locale, 'compare')}</span>
            </button>
          )}
          <span className="sr-tabular text-[10px] text-[#5C5C64]">
            {bible.look.cameraSpec.toUpperCase()}
          </span>
        </div>
      </div>
      )}

      {/* ====================================================================
          RIGHT-CLICK AI REGION REVISION POPOVER (FRAME EDITOR)
         ==================================================================== */}
      {framePopover && selectedShot && (
        <div
          style={{ left: framePopover.screenX, top: framePopover.screenY }}
          onMouseDown={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
          className="fixed w-[352px] rounded-xl studio-glass z-50 p-3.5 flex flex-col gap-2.5"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#E5484D]" />
              <span className="font-semibold text-[12.5px] text-[#F5F7FA]">
                {t(locale, 'aiRevisionTitle')}
              </span>
            </div>
            <button onClick={() => setFramePopover(null)} className="text-[#808896] hover:text-white">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-2.5 p-2 rounded-lg bg-black/45 border border-white/[0.07]">
            {framePopover.cropThumb && (
              <img
                src={framePopover.cropThumb}
                alt="Selected region crop"
                className="w-20 h-14 object-cover rounded border border-[#E5484D]/50 shrink-0"
              />
            )}
            <div className="text-[10px] font-mono text-[#8B93A1] space-y-0.5">
              <div className="text-[#ECEFF4] font-semibold">{selectedShot.code} REGION MASK</div>
              <div>
                X:{Math.round(framePopover.box.x * 100)}% Y:{Math.round(framePopover.box.y * 100)}%
              </div>
              <div>
                W:{Math.round(framePopover.box.w * 100)}% H:{Math.round(framePopover.box.h * 100)}%
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-1">
            {DIRECTOR_TAGS.slice(0, 6).map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setCommentTag(tag)}
                className={`px-2 py-0.5 rounded-md text-[10px] border transition-colors ${
                  commentTag === tag
                    ? 'bg-[#E5A93B]/20 border-[#E5A93B] text-[#F6CC76]'
                    : 'bg-white/[0.04] border-white/[0.08] text-[#9BA3B0] hover:text-white'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>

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
            className="w-full rounded-lg studio-input p-2.5 text-[12px] text-[#F0F2F5] resize-none"
          />

          <div className="grid grid-cols-2 gap-1.5">
            <select
              value={linkedEntityId}
              onChange={(e) => setLinkedEntityId(e.target.value)}
              className="rounded-lg studio-input px-2 py-1.5 text-[11px] text-[#CFD5E0]"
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
              className="rounded-lg studio-input px-2 py-1.5 text-[11px] text-[#CFD5E0]"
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
              className="px-3 py-1.5 rounded-lg text-[11px] bg-white/[0.06] hover:bg-white/[0.11] text-[#D2D8E2] disabled:opacity-40"
            >
              {t(locale, 'saveNoteOnly')}
            </button>
            <button
              type="button"
              onClick={() => void submitFrameRevision()}
              disabled={!commentText.trim() || submittingComment}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[11px] font-semibold bg-[#E5A93B] hover:bg-[#F0B84D] text-[#0A0A0B] disabled:opacity-40"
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
          className="fixed w-[340px] rounded-xl studio-glass z-50 p-3.5 flex flex-col gap-2.5"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#E5484D]" />
              <span className="font-semibold text-[12.5px] text-[#F5F7FA]">
                {locale === 'id' ? 'Komentar Revisi AI (Area Canvas)' : 'AI Canvas Region Comment'}
              </span>
            </div>
            <button onClick={() => setGraphPopover(null)} className="text-[#808896] hover:text-white">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="text-[11px] font-mono text-[#9BA3B0] bg-black/45 border border-white/[0.07] rounded-lg px-2.5 py-1.5">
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
                  className={`px-2 py-0.5 rounded-md text-[10px] border ${
                    commentTag === tag
                      ? 'bg-[#E5A93B]/20 border-[#E5A93B] text-[#F6CC76]'
                      : 'bg-white/[0.04] border-white/[0.08] text-[#9BA3B0]'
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
                ? 'Arahkan AI untuk memperbaiki shot di dalam area blok ini (membuat cabang take V2 otomatis)...'
                : 'Direct AI on how to revise the boxed shot(s) (spawns a wired V2 take branch automatically)...'
            }
            className="w-full rounded-lg studio-input p-2.5 text-[12px] text-[#F0F2F5] resize-none"
          />

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setGraphPopover(null)}
              className="px-3 py-1.5 rounded-lg text-[11px] bg-white/[0.06] hover:bg-white/[0.11] text-[#D2D8E2]"
            >
              {t(locale, 'cancel')}
            </button>
            <button
              type="button"
              onClick={() => void submitGraphRevision()}
              disabled={!commentText.trim() || submittingComment}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[11px] font-semibold bg-[#E5A93B] hover:bg-[#F0B84D] text-[#0A0A0B] disabled:opacity-40"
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

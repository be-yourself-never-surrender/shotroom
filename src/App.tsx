import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AIProvidersConfig,
  AspectRatio,
  BatchPipelineState,
  BatchPipelineSummary,
  BatchProductionMode,
  BgmTrackConfig,
  CameraMotion,
  CanvasMode,
  CanvasPoint,
  CaptionStyleConfig,
  ContinuityBibleData,
  FilmProject,
  Locale,
  LutPreset,
  NormalizedBox,
  OverlayItem,
  RegionAnnotation,
  SfxPreset,
  Shot,
  TransitionType,
  VisualArtStyle,
  WorkspaceTab,
} from './types/studio';
import { createBlankProject } from './lib/demoProject';
import {
  analyzeScriptWorldWithAI,
  applyRegionRevisionWithAI,
  generateImageWithAI,
  generateSfxWithAI,
  generateVideoWithAI,
  generateVoiceWithAI,
  isPlaceholderMediaUrl,
} from './lib/aiProviders';
import { compileShotPrompt } from './lib/continuityEngine';
import { ART_STYLE_META, renderCinematicFrame } from './lib/demoRenderer';
import { studioAudio } from './lib/foleyAudio';
import { computeLeftToRightGraphLayout, isLegacyTopDownLayout } from './lib/graphLayout';
import { parseScreenplayToProject } from './lib/scriptParser';
import {
  deleteProjectFromLibrary,
  listProjectLibrary,
  loadProjectById,
  loadProjectFromDb,
  loadProvidersConfig,
  saveProjectToDb,
  saveProvidersConfig,
  type ProjectSummary,
} from './lib/storage';
import type { CastingBanner } from './components/CastingWorkspace';
import { TopBar } from './components/TopBar';
import { ShotSidebar } from './components/ShotSidebar';
import { CanvasStage } from './components/CanvasStage';
import { ShotInspector } from './components/ShotInspector';
import { TimelineDock } from './components/TimelineDock';
import { ExportModal, ShortcutsModal } from './components/ExportModal';
import { ProjectsModal } from './components/ProjectsModal';
import { CommandPalette } from './components/CommandPalette';

const ScriptWorkspace = lazy(() =>
  import('./components/ScriptWorkspace').then((m) => ({ default: m.ScriptWorkspace }))
);
const CastingWorkspace = lazy(() =>
  import('./components/CastingWorkspace').then((m) => ({ default: m.CastingWorkspace }))
);
const UGCStudioWorkspace = lazy(() =>
  import('./components/UGCStudioWorkspace').then((m) => ({ default: m.UGCStudioWorkspace }))
);
const ContinuityBible = lazy(() =>
  import('./components/ContinuityBible').then((m) => ({ default: m.ContinuityBible }))
);
const ProvidersWorkspace = lazy(() =>
  import('./components/ProvidersWorkspace').then((m) => ({ default: m.ProvidersWorkspace }))
);

const DEFAULT_BGM: BgmTrackConfig = {
  preset: 'none',
  title: 'No Background Music',
  volume: 0.35,
  muted: true,
  autoDucking: true,
  duckLevel: 0.32,
};

const DEFAULT_CAPTION_STYLE: CaptionStyleConfig = {
  preset: 'cinema-clean',
  position: 'bottom',
  fontSize: 15,
  karaokeHighlight: false,
  highlightColor: '#FFE44D',
};

const PLAYBACK_SPEEDS = [0.5, 1, 1.5, 2] as const;

export default function App() {
  const [project, setProject] = useState<FilmProject>(() => createBlankProject());
  const [history, setHistory] = useState<{ past: FilmProject[]; future: FilmProject[] }>({
    past: [],
    future: [],
  });
  const [providers, setProviders] = useState<AIProvidersConfig>(() => loadProvidersConfig());
  const [locale, setLocale] = useState<Locale>('en');
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('studio');
  const [canvasMode, setCanvasMode] = useState<CanvasMode>('graph');
  const [selectedShotId, setSelectedShotId] = useState<string | null>(null);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const [graphAssetsOpen, setGraphAssetsOpen] = useState(false);
  const [graphInspectorOpen, setGraphInspectorOpen] = useState(false);
  const [graphTimelineOpen, setGraphTimelineOpen] = useState(false);
  const [leftWidth, setLeftWidth] = useState(272);
  const [rightWidth, setRightWidth] = useState(304);
  const [timelineHeight, setTimelineHeight] = useState(252);
  const [overlaysVisible, setOverlaysVisible] = useState(true);
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [projectLibrary, setProjectLibrary] = useState<ProjectSummary[]>([]);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [batchState, setBatchState] = useState<BatchPipelineState | null>(null);
  const [batchSummary, setBatchSummary] = useState<BatchPipelineSummary | null>(null);
  const batchCancelRef = useRef(false);
  const projectRef = useRef(project);
  projectRef.current = project;
  const [toast, setToast] = useState<{ message: string; kind: 'info' | 'error' } | null>(null);
  const [toastCopied, setToastCopied] = useState(false);
  const [castingBanner, setCastingBanner] = useState<CastingBanner | null>(null);
  const [castingAutoGenNonce, setCastingAutoGenNonce] = useState(0);

  const zenMode = sidebarCollapsed && inspectorCollapsed;
  const toggleZenMode = useCallback(() => {
    const next = !(sidebarCollapsed && inspectorCollapsed);
    setSidebarCollapsed(next);
    setInspectorCollapsed(next);
  }, [sidebarCollapsed, inspectorCollapsed]);

  // Playback & Audio Mixer State
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [loop, setLoop] = useState(true);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [sfxEnabled, setSfxEnabled] = useState(true);
  const [bgmEnabled, setBgmEnabled] = useState(true);
  const [subtitlesEnabled, setSubtitlesEnabled] = useState(true);
  const [masterVolume, setMasterVolume] = useState(0.85);

  const activeBgm = project.bgm || DEFAULT_BGM;
  const activeCaptionStyle = project.captionStyle || DEFAULT_CAPTION_STYLE;
  const activeOverlays = project.overlays || [];

  const toastTimerRef = useRef<number | null>(null);
  const hydratedRef = useRef(false);

  const notify = useCallback((msg: string, kind: 'info' | 'error' = 'info') => {
    setToast({ message: msg, kind });
    setToastCopied(false);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    // Keep error notifications pinned until manually dismissed so users can always read & copy them
    if (kind !== 'error') {
      toastTimerRef.current = window.setTimeout(() => setToast(null), 4500);
    }
  }, []);

  // Load persisted project + multi-project library from IndexedDB on initial mount
  useEffect(() => {
    void loadProjectFromDb().then(async (saved) => {
      if (saved && saved.bible) {
        const savedShots = saved.shots || [];
        const upgraded = isLegacyTopDownLayout(saved.bible, savedShots)
          ? computeLeftToRightGraphLayout(saved.bible, savedShots)
          : { bible: saved.bible, shots: savedShots };
        setProject({
          ...saved,
          bible: upgraded.bible,
          shots: upgraded.shots,
          overlays: saved.overlays || [],
          graphComments: saved.graphComments || [],
          bgm: saved.bgm || DEFAULT_BGM,
          captionStyle: saved.captionStyle || DEFAULT_CAPTION_STYLE,
        });
        setSelectedShotId(upgraded.shots?.[0]?.id ?? null);
      }
      const list = await listProjectLibrary();
      setProjectLibrary(list);
      hydratedRef.current = true;
    });
  }, []);

  // Persist project cleanly into multi-project library on changes
  useEffect(() => {
    if (!hydratedRef.current) return;
    const id = window.setTimeout(() => {
      void saveProjectToDb(project).then((updatedList) => {
        if (updatedList) setProjectLibrary(updatedList);
      });
    }, 450);
    return () => window.clearTimeout(id);
  }, [project]);

  useEffect(() => {
    saveProvidersConfig(providers);
  }, [providers]);

  const commitProject = useCallback((updater: (prev: FilmProject) => FilmProject, recordHistory = true) => {
    setProject((prev) => {
      const next = { ...updater(prev), updatedAt: new Date().toISOString() };
      if (recordHistory) {
        setHistory((h) => ({
          past: [...h.past.slice(-24), prev],
          future: [],
        }));
      }
      return next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.past.length === 0) return h;
      const previous = h.past[h.past.length - 1];
      setProject(previous);
      return {
        past: h.past.slice(0, -1),
        future: [project, ...h.future.slice(0, 24)],
      };
    });
  }, [project]);

  const handleRedo = useCallback(() => {
    setHistory((h) => {
      if (h.future.length === 0) return h;
      const next = h.future[0];
      setProject(next);
      return {
        past: [...h.past, project],
        future: h.future.slice(1),
      };
    });
  }, [project]);

  const totalDuration = useMemo(
    () => project.shots.reduce((sum, s) => sum + s.duration, 0),
    [project.shots]
  );

  // Locate shot & progress at any timeline timestamp
  const playheadShotInfo = useMemo(() => {
    if (project.shots.length === 0) {
      return { shot: null as Shot | null, start: 0, progress: 0 };
    }
    let cursor = 0;
    for (const s of project.shots) {
      if (currentTime <= cursor + s.duration || s === project.shots[project.shots.length - 1]) {
        const localTime = Math.max(0, currentTime - cursor);
        return {
          shot: s,
          start: cursor,
          progress: Math.min(1, localTime / Math.max(0.1, s.duration)),
        };
      }
      cursor += s.duration;
    }
    return { shot: project.shots[0] ?? null, start: 0, progress: 0 };
  }, [project.shots, currentTime]);

  const selectedShot: Shot | null = useMemo(() => {
    if (project.shots.length === 0) return null;
    if (isPlaying && playheadShotInfo.shot) return playheadShotInfo.shot;
    return project.shots.find((s) => s.id === selectedShotId) || project.shots[0] || null;
  }, [isPlaying, playheadShotInfo.shot, project.shots, selectedShotId]);

  const currentShotRateRef = useRef(1);
  useEffect(() => {
    currentShotRateRef.current = playheadShotInfo.shot?.playbackRate ?? 1;
  }, [playheadShotInfo.shot?.playbackRate]);

  // Playback RAF Loop + Audio Sync
  useEffect(() => {
    if (!isPlaying) {
      studioAudio.stopAll();
      return;
    }

    let last = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000) * playbackSpeed * currentShotRateRef.current;
      last = now;
      setCurrentTime((prev) => {
        const next = prev + dt;
        if (next >= totalDuration) {
          if (loop) return 0;
          setIsPlaying(false);
          return totalDuration;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, totalDuration, loop, playbackSpeed]);

  // Continuous A3 Background Music Track + Live Auto-Ducking synced to Play/Pause & A1 Voice
  const activeShotHasSpeech = Boolean(
    voiceEnabled &&
      playheadShotInfo.shot &&
      (playheadShotInfo.shot.voice.text.trim().length > 0 || playheadShotInfo.shot.voice.audioUrl)
  );

  useEffect(() => {
    if (isPlaying && bgmEnabled && !activeBgm.muted && activeBgm.preset !== 'none') {
      studioAudio.startBgm(
        activeBgm,
        masterVolume,
        Math.max(12, totalDuration + 4),
        activeShotHasSpeech
      );
    } else {
      studioAudio.stopBgm();
    }
  }, [isPlaying, bgmEnabled, activeBgm, masterVolume, totalDuration, activeShotHasSpeech]);

  useEffect(() => {
    if (!isPlaying || !bgmEnabled || activeBgm.muted || activeBgm.preset === 'none') return;
    const shouldDuck = Boolean(activeBgm.autoDucking ?? true) && activeShotHasSpeech;
    studioAudio.setBgmDucked(shouldDuck, activeBgm.duckLevel ?? 0.32);
  }, [
    isPlaying,
    bgmEnabled,
    activeBgm.muted,
    activeBgm.preset,
    activeBgm.autoDucking,
    activeBgm.duckLevel,
    activeShotHasSpeech,
  ]);

  // Trigger voice & foley SFX whenever active shot changes during playback
  useEffect(() => {
    if (!isPlaying || !playheadShotInfo.shot) return;
    setSelectedShotId(playheadShotInfo.shot.id);
    studioAudio.triggerShotAudio(playheadShotInfo.shot, {
      voiceEnabled,
      sfxEnabled,
      masterVolume,
    });
  }, [isPlaying, playheadShotInfo.shot?.id, voiceEnabled, sfxEnabled, masterVolume]);

  const seekToShot = useCallback(
    (shotId: string) => {
      let cursor = 0;
      for (const s of project.shots) {
        if (s.id === shotId) {
          setSelectedShotId(shotId);
          setCurrentTime(cursor + 0.01);
          return;
        }
        cursor += s.duration;
      }
    },
    [project.shots]
  );

  const handleStepFrame = useCallback(
    (dir: -1 | 1) => {
      setIsPlaying(false);
      const step = 1 / (project.bible.look.fps || 24);
      const nextTime = Math.max(0, Math.min(totalDuration, currentTime + dir * step));
      setCurrentTime(nextTime);
      let cursor = 0;
      for (const s of project.shots) {
        if (nextTime <= cursor + s.duration || s === project.shots[project.shots.length - 1]) {
          setSelectedShotId(s.id);
          break;
        }
        cursor += s.duration;
      }
    },
    [currentTime, project.bible.look.fps, project.shots, totalDuration]
  );

  const handleCyclePlaybackSpeed = useCallback(() => {
    setPlaybackSpeed((cur) => {
      const idx = PLAYBACK_SPEEDS.indexOf(cur as (typeof PLAYBACK_SPEEDS)[number]);
      return PLAYBACK_SPEEDS[(idx + 1) % PLAYBACK_SPEEDS.length];
    });
  }, []);

  const handleSplitAtPlayhead = useCallback(() => {
    const target = playheadShotInfo.shot;
    if (!target) return;
    const localOffset = Math.round((currentTime - playheadShotInfo.start) * 10) / 10;
    if (localOffset < 0.5 || localOffset > target.duration - 0.5) {
      notify(
        locale === 'id'
          ? 'Geser playhead ke tengah klip (min 0.5 detik dari tepi) untuk memotong (Razor Split).'
          : 'Move the playhead inside the clip (at least 0.5s from edges) to Razor Split.'
      );
      return;
    }

    const firstDur = Math.max(0.5, localOffset);
    const secondDur = Math.max(0.5, Math.round((target.duration - firstDur) * 10) / 10);
    const words = target.subtitle.trim().split(/\s+/).filter(Boolean);
    const splitWordIdx = words.length >= 4 ? Math.ceil((firstDur / target.duration) * words.length) : 0;
    const subA = splitWordIdx > 0 ? words.slice(0, splitWordIdx).join(' ') : target.subtitle;
    const subB = splitWordIdx > 0 ? words.slice(splitWordIdx).join(' ') : '';

    const partBId = `shot-split-${Date.now()}`;
    const partB: Shot = {
      ...target,
      id: partBId,
      title: `${target.title} (Part B)`,
      duration: secondDur,
      transition: 'cut',
      parentShotId: target.id,
      canvasPos: { x: target.canvasPos.x, y: target.canvasPos.y + 195 },
      annotations: [],
      subtitle: subB,
      voice: {
        ...target.voice,
        text: subB,
        audioUrl: undefined,
        status: subB ? 'ready' : 'idle',
      },
    };

    commitProject((prev) => {
      const idx = prev.shots.findIndex((s) => s.id === target.id);
      if (idx < 0) return prev;
      const partA: Shot = {
        ...prev.shots[idx],
        duration: firstDur,
        subtitle: subA,
        voice: {
          ...prev.shots[idx].voice,
          text: subA,
        },
      };
      const nextArr = [...prev.shots];
      nextArr.splice(idx, 1, partA, partB);
      return {
        ...prev,
        shots: nextArr.map((s, i) => ({
          ...s,
          code: `SH${String(i + 1).padStart(2, '0')}`,
        })),
      };
    });

    setSelectedShotId(partBId);
    notify(
      locale === 'id'
        ? `Klip ${target.code} dipotong pada ${firstDur.toFixed(1)}s menjadi dua bagian.`
        : `Razor split ${target.code} at ${firstDur.toFixed(1)}s into two clips.`
    );
  }, [commitProject, currentTime, locale, notify, playheadShotInfo.shot, playheadShotInfo.start]);

  const startResizeLeft = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const initial = leftWidth;
    const onMove = (ev: MouseEvent) => {
      setLeftWidth(Math.max(220, Math.min(420, initial + (ev.clientX - startX))));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startResizeRight = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const initial = rightWidth;
    const onMove = (ev: MouseEvent) => {
      setRightWidth(Math.max(256, Math.min(440, initial - (ev.clientX - startX))));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const inField =
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (!inField) {
          e.preventDefault();
          if (e.shiftKey) handleRedo();
          else handleUndo();
        }
        return;
      }
      if (inField) return;

      if (e.key.toLowerCase() === 'f' && activeTab === 'studio') {
        e.preventDefault();
        toggleZenMode();
      } else if (e.key.toLowerCase() === 's' && !e.ctrlKey && !e.metaKey && activeTab === 'studio') {
        e.preventDefault();
        handleSplitAtPlayhead();
      } else if (e.key === ',' && activeTab === 'studio') {
        e.preventDefault();
        handleStepFrame(-1);
      } else if (e.key === '.' && activeTab === 'studio') {
        e.preventDefault();
        handleStepFrame(1);
      } else if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      } else if (e.code === 'Space' && activeTab === 'studio') {
        e.preventDefault();
        if (project.shots.length > 0) setIsPlaying((p) => !p);
      } else if (e.key === 'ArrowLeft' && activeTab === 'studio' && selectedShot) {
        const idx = project.shots.findIndex((s) => s.id === selectedShot.id);
        if (idx > 0) seekToShot(project.shots[idx - 1].id);
      } else if (e.key === 'ArrowRight' && activeTab === 'studio' && selectedShot) {
        const idx = project.shots.findIndex((s) => s.id === selectedShot.id);
        if (idx >= 0 && idx < project.shots.length - 1) seekToShot(project.shots[idx + 1].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTab,
    handleRedo,
    handleSplitAtPlayhead,
    handleStepFrame,
    handleUndo,
    project.shots,
    seekToShot,
    selectedShot?.id,
    toggleZenMode,
  ]);

  // Shot Updates & Node Operations
  const updateShot = useCallback(
    (shotId: string, updater: (prev: Shot) => Shot, record = true) => {
      commitProject(
        (prev) => ({
          ...prev,
          shots: prev.shots.map((s) => (s.id === shotId ? updater(s) : s)),
        }),
        record
      );
    },
    [commitProject]
  );

  const handleAddShot = () => {
    const idx = project.shots.length + 1;
    const prevShot = project.shots[project.shots.length - 1];
    const sceneNum = prevShot ? prevShot.sceneNumber : 1;
    const shotId = `shot-${Date.now()}`;
    const revId = `rev-${shotId}-v1`;

    const draft: Shot = {
      id: shotId,
      code: `SH${String(idx).padStart(2, '0')}`,
      sceneNumber: sceneNum,
      title: `New Shot ${idx}`,
      shotType: 'Medium Shot, 40mm',
      duration: 4.5,
      transition: 'cut',
      actionPrompt: prevShot
        ? `Continuation beat following ${prevShot.code} in consistent set lighting.`
        : 'New cinematic frame.',
      cameraMotion: 'push-in',
      characterIds: prevShot?.characterIds || [],
      propIds: prevShot?.propIds || [],
      locationId: prevShot?.locationId || project.bible.locations[0]?.id,
      parentShotId: prevShot?.id,
      canvasPos: {
        x: prevShot ? prevShot.canvasPos.x : 60,
        y: prevShot ? prevShot.canvasPos.y + 200 : 270,
      },
      seed: (prevShot?.seed || 482910) + 37,
      mediaType: 'image',
      mediaUrl: '',
      activeRevisionId: revId,
      revisions: [],
      annotations: [],
      grade: prevShot
        ? { ...prevShot.grade }
        : {
            lut: project.bible.look.defaultLut,
            exposure: 0,
            contrast: 4,
            saturation: 0,
            temperature: 0,
            vignette: 25,
            grain: 18,
            letterbox: false,
          },
      transform: { scale: 1, offsetX: 0, offsetY: 0, flipX: false },
      voice: {
        speakerName: project.bible.characters[0]?.name || 'Narrator',
        characterId: project.bible.characters[0]?.id,
        text: '',
        pitch: project.bible.characters[0]?.voiceProfile.pitch ?? 1,
        rate: project.bible.characters[0]?.voiceProfile.rate ?? 0.96,
        volume: 0.9,
        status: 'idle',
      },
      sfx: {
        preset: prevShot?.sfx.preset || 'rain-night',
        prompt: 'Consistent set ambient atmosphere',
        volume: 0.5,
        status: 'ready',
      },
      subtitle: '',
    };

    draft.mediaUrl = renderCinematicFrame(draft, project.bible, idx);
    draft.revisions = [
      {
        id: revId,
        version: 1,
        mediaType: 'image',
        mediaUrl: draft.mediaUrl,
        promptUsed: draft.actionPrompt,
        providerUsed: 'Built-in Cinematic Renderer',
        seed: draft.seed,
        note: 'Initial frame',
        createdAt: new Date().toISOString(),
      },
    ];

    commitProject((prev) => ({ ...prev, shots: [...prev.shots, draft] }));
    setSelectedShotId(shotId);
    notify(`Added ${draft.code} linked to Continuity Bible.`);
  };

  const handleDuplicateShot = (shotId: string) => {
    const source = project.shots.find((s) => s.id === shotId);
    if (!source) return;
    const newId = `shot-${Date.now()}`;
    const clone: Shot = {
      ...source,
      id: newId,
      code: `SH${String(project.shots.length + 1).padStart(2, '0')}`,
      title: `${source.title} (Alt)`,
      parentShotId: source.id,
      canvasPos: { x: source.canvasPos.x + 28, y: source.canvasPos.y + 188 },
      annotations: [],
    };
    commitProject((prev) => ({ ...prev, shots: [...prev.shots, clone] }));
    setSelectedShotId(newId);
    notify(`Duplicated ${source.code} as ${clone.code}.`);
  };

  const handleDeleteShot = (shotId: string) => {
    const nextShots = project.shots
      .filter((s) => s.id !== shotId)
      .map((s, i) => ({ ...s, code: `SH${String(i + 1).padStart(2, '0')}` }));
    commitProject((prev) => ({ ...prev, shots: nextShots }));
    if (selectedShotId === shotId) setSelectedShotId(nextShots[0]?.id ?? null);
    if (nextShots.length === 0) {
      setIsPlaying(false);
      setCurrentTime(0);
    }
    notify('Removed shot from timeline and canvas.');
  };

  const handleMoveShotOrder = (shotId: string, dir: -1 | 1) => {
    const idx = project.shots.findIndex((s) => s.id === shotId);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= project.shots.length) return;
    commitProject((prev) => {
      const arr = [...prev.shots];
      const [moved] = arr.splice(idx, 1);
      arr.splice(target, 0, moved);
      return {
        ...prev,
        shots: arr.map((s, i) => ({ ...s, code: `SH${String(i + 1).padStart(2, '0')}` })),
      };
    });
  };

  const handleReorderShot = (fromShotId: string, toIndex: number) => {
    const fromIdx = project.shots.findIndex((s) => s.id === fromShotId);
    if (fromIdx < 0 || toIndex < 0 || toIndex >= project.shots.length || fromIdx === toIndex) return;
    commitProject((prev) => {
      const arr = [...prev.shots];
      const [moved] = arr.splice(fromIdx, 1);
      arr.splice(toIndex, 0, moved);
      return {
        ...prev,
        shots: arr.map((s, i) => ({ ...s, code: `SH${String(i + 1).padStart(2, '0')}` })),
      };
    });
    notify(`Reordered clip to position #${toIndex + 1} on V1 timeline.`);
  };

  const handleAddOverlay = (item: OverlayItem) => {
    commitProject((prev) => ({
      ...prev,
      overlays: [...(prev.overlays || []), item],
    }));
    setOverlaysVisible(true);
    setSelectedOverlayId(item.id);
    notify(`Added "${item.label}" to Track V2 Overlay.`);
  };

  const handleUpdateOverlay = (id: string, patch: Partial<OverlayItem>) => {
    commitProject(
      (prev) => ({
        ...prev,
        overlays: (prev.overlays || []).map((ov) => (ov.id === id ? { ...ov, ...patch } : ov)),
      }),
      false
    );
  };

  const handleDeleteOverlay = (id: string) => {
    commitProject((prev) => ({
      ...prev,
      overlays: (prev.overlays || []).filter((ov) => ov.id !== id),
    }));
    if (selectedOverlayId === id) setSelectedOverlayId(null);
    notify('Removed overlay from Track V2.');
  };

  const handleTidyGraphLayout = () => {
    commitProject((prev) => {
      const laidOut = computeLeftToRightGraphLayout(prev.bible, prev.shots);
      return {
        ...prev,
        bible: laidOut.bible,
        shots: laidOut.shots,
      };
    });
    notify('Aligned pipeline flow left-to-right (Props -> Cast/Sets -> Shots -> Master Cut).');
  };

  // AI Pipeline Handlers (with Sequence Continuity N-1 -> N)
  const getPreviousShot = (shotId: string): Shot | undefined => {
    const idx = project.shots.findIndex((s) => s.id === shotId);
    return idx > 0 ? project.shots[idx - 1] : undefined;
  };

  const handleGenerateImage = async (shotId: string) => {
    const shot = project.shots.find((s) => s.id === shotId);
    if (!shot) return;
    setIsBusy(true);
    try {
      const compiled = compileShotPrompt(
        shot,
        project.bible,
        undefined,
        getPreviousShot(shotId)
      );
      const res = await generateImageWithAI(
        compiled,
        shot,
        project.bible,
        providers,
        shot.revisions.length + 1
      );
      const revId = `rev-${Date.now()}`;
      const nextVersion = shot.revisions.length + 1;
      updateShot(shotId, (prev) => ({
        ...prev,
        mediaType: 'image',
        mediaUrl: res.mediaUrl,
        activeRevisionId: revId,
        revisions: [
          ...prev.revisions,
          {
            id: revId,
            version: nextVersion,
            mediaType: 'image',
            mediaUrl: res.mediaUrl,
            promptUsed: compiled.fullPrompt,
            providerUsed: res.providerUsed,
            seed: compiled.lockedSeed,
            note: `Generated frame V${nextVersion}`,
            createdAt: new Date().toISOString(),
          },
        ],
      }));
      notify(`${shot.code} V${nextVersion} generated via ${res.providerUsed} (${(res.elapsedMs / 1000).toFixed(1)}s)`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Image generation error', 'error');
    } finally {
      setIsBusy(false);
    }
  };

  const handleGenerateVideo = async (shotId: string, mode: 'img2vid' | 'direct') => {
    const shot = project.shots.find((s) => s.id === shotId);
    if (!shot) return;
    setIsBusy(true);
    try {
      const compiled = compileShotPrompt(
        shot,
        project.bible,
        undefined,
        getPreviousShot(shotId)
      );
      const res = await generateVideoWithAI(mode, compiled, shot, project.bible, providers);
      const revId = `rev-vid-${Date.now()}`;
      const nextVersion = shot.revisions.length + 1;
      updateShot(shotId, (prev) => ({
        ...prev,
        mediaType: res.mediaType,
        mediaUrl: res.mediaUrl,
        activeRevisionId: revId,
        revisions: [
          ...prev.revisions,
          {
            id: revId,
            version: nextVersion,
            mediaType: res.mediaType,
            mediaUrl: res.mediaUrl,
            promptUsed: compiled.fullPrompt,
            providerUsed: res.providerUsed,
            seed: compiled.lockedSeed,
            note: mode === 'img2vid' ? `Img2Vid V${nextVersion}` : `Direct Video V${nextVersion}`,
            createdAt: new Date().toISOString(),
          },
        ],
      }));
      const secLabel = res.elapsedMs ? ` (${(res.elapsedMs / 1000).toFixed(1)}s)` : '';
      notify(`${shot.code} animated via ${res.providerUsed}${secLabel}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Video generation error', 'error');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSubmitRegionRevision = async (
    shotId: string,
    payload: {
      box: NormalizedBox;
      comment: string;
      tag: string;
      linkedEntityId?: string;
      scope: 'inpaint' | 'video' | 'note';
    }
  ) => {
    const shot = project.shots.find((s) => s.id === shotId);
    if (!shot) return;

    const annId = `ann-${Date.now()}`;
    const newAnnotation: RegionAnnotation = {
      id: annId,
      index: shot.annotations.length + 1,
      box: payload.box,
      comment: payload.comment,
      tag: payload.tag,
      linkedEntityId: payload.linkedEntityId,
      scope: payload.scope,
      status: payload.scope === 'note' ? 'open' : 'applying',
      createdAt: new Date().toISOString(),
    };

    updateShot(shotId, (prev) => ({
      ...prev,
      annotations: [...prev.annotations, newAnnotation],
    }));

    if (payload.scope === 'note') {
      notify(`Saved region note #${newAnnotation.index} on ${shot.code}.`);
      return;
    }

    setIsBusy(true);
    try {
      if (payload.scope === 'video') {
        const compiled = compileShotPrompt(
          shot,
          project.bible,
          newAnnotation,
          getPreviousShot(shotId)
        );
        const vidRes = await generateVideoWithAI(
          'img2vid',
          compiled,
          shot,
          project.bible,
          providers
        );
        const revId = `rev-vidfix-${Date.now()}`;
        const nextVersion = shot.revisions.length + 1;
        updateShot(shotId, (prev) => ({
          ...prev,
          mediaType: vidRes.mediaType,
          mediaUrl: vidRes.mediaUrl,
          activeRevisionId: revId,
          revisions: [
            ...prev.revisions,
            {
              id: revId,
              version: nextVersion,
              mediaType: vidRes.mediaType,
              mediaUrl: vidRes.mediaUrl,
              promptUsed: compiled.fullPrompt,
              providerUsed: vidRes.providerUsed,
              seed: compiled.lockedSeed,
              note: `Video Fix #${newAnnotation.index}: ${payload.comment.slice(0, 44)}`,
              regionBox: payload.box,
              createdAt: new Date().toISOString(),
            },
          ],
          annotations: prev.annotations.map((a) =>
            a.id === annId ? { ...a, status: 'applied', resultRevisionId: revId } : a
          ),
        }));
        notify(
          `Re-animated ${shot.code} V${nextVersion} with region direction #${newAnnotation.index}.`
        );
        return;
      }

      const res = await applyRegionRevisionWithAI(
        shot,
        newAnnotation,
        project.bible,
        providers
      );
      const revId = `rev-fix-${Date.now()}`;
      const nextVersion = shot.revisions.length + 1;
      updateShot(shotId, (prev) => ({
        ...prev,
        mediaType: 'image',
        mediaUrl: res.mediaUrl,
        activeRevisionId: revId,
        revisions: [
          ...prev.revisions,
          {
            id: revId,
            version: nextVersion,
            mediaType: 'image',
            mediaUrl: res.mediaUrl,
            promptUsed: res.promptUsed,
            providerUsed: res.providerUsed,
            seed: prev.seed + nextVersion * 13,
            note: `Fix #${newAnnotation.index}: ${payload.comment.slice(0, 48)}`,
            regionBox: payload.box,
            createdAt: new Date().toISOString(),
          },
        ],
        annotations: prev.annotations.map((a) =>
          a.id === annId ? { ...a, status: 'applied', resultRevisionId: revId } : a
        ),
      }));
      notify(
        `Applied AI region fix #${newAnnotation.index} -> created V${nextVersion} (toggle Compare V1/V2 to inspect).`
      );
    } catch (err) {
      updateShot(shotId, (prev) => ({
        ...prev,
        annotations: prev.annotations.map((a) =>
          a.id === annId ? { ...a, status: 'open' } : a
        ),
      }));
      notify(err instanceof Error ? err.message : 'Region revision error', 'error');
    } finally {
      setIsBusy(false);
    }
  };

  const handleRerunAnnotation = async (shotId: string, ann: RegionAnnotation) => {
    const shot = project.shots.find((s) => s.id === shotId);
    if (!shot) return;
    setIsBusy(true);
    try {
      const res = await applyRegionRevisionWithAI(shot, ann, project.bible, providers);
      const revId = `rev-rerun-${Date.now()}`;
      const nextVersion = shot.revisions.length + 1;
      updateShot(shotId, (prev) => ({
        ...prev,
        mediaType: 'image',
        mediaUrl: res.mediaUrl,
        activeRevisionId: revId,
        revisions: [
          ...prev.revisions,
          {
            id: revId,
            version: nextVersion,
            mediaType: 'image',
            mediaUrl: res.mediaUrl,
            promptUsed: res.promptUsed,
            providerUsed: res.providerUsed,
            seed: prev.seed + nextVersion * 19,
            note: `Re-run #${ann.index}: ${ann.comment.slice(0, 44)}`,
            regionBox: ann.box,
            createdAt: new Date().toISOString(),
          },
        ],
        annotations: prev.annotations.map((a) =>
          a.id === ann.id ? { ...a, status: 'applied', resultRevisionId: revId } : a
        ),
      }));
      notify(`Updated ${shot.code} -> V${nextVersion} from region comment #${ann.index}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Re-run failed');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSubmitGraphBoxRevision = async (payload: {
    worldRect: { x: number; y: number; w: number; h: number };
    targetShotIds: string[];
    comment: string;
    tag: string;
  }) => {
    setIsBusy(true);
    try {
      const commentId = `gc-${Date.now()}`;
      commitProject((prev) => ({
        ...prev,
        graphComments: [
          ...prev.graphComments,
          {
            id: commentId,
            x: payload.worldRect.x,
            y: payload.worldRect.y,
            w: payload.worldRect.w,
            h: payload.worldRect.h,
            comment: payload.comment,
            tag: payload.tag,
            targetShotIds: payload.targetShotIds,
            status: 'applied',
            createdAt: new Date().toISOString(),
          },
        ],
      }));

      for (const sid of payload.targetShotIds) {
        const sh = project.shots.find((s) => s.id === sid);
        if (!sh) continue;
        const syntheticAnn: RegionAnnotation = {
          id: `ann-g-${Date.now()}-${sid}`,
          index: sh.annotations.length + 1,
          box: { x: 0.1, y: 0.1, w: 0.8, h: 0.8 },
          comment: payload.comment,
          tag: payload.tag,
          scope: 'inpaint',
          status: 'applied',
          createdAt: new Date().toISOString(),
        };
        const res = await applyRegionRevisionWithAI(sh, syntheticAnn, project.bible, providers);
        const revId = `rev-g-${Date.now()}-${sid}`;
        const nextVer = sh.revisions.length + 1;
        updateShot(sid, (prev) => ({
          ...prev,
          mediaType: 'image',
          mediaUrl: res.mediaUrl,
          activeRevisionId: revId,
          revisions: [
            ...prev.revisions,
            {
              id: revId,
              version: nextVer,
              mediaType: 'image',
              mediaUrl: res.mediaUrl,
              promptUsed: res.promptUsed,
              providerUsed: res.providerUsed,
              seed: prev.seed + nextVer * 23,
              note: `Canvas note: ${payload.comment.slice(0, 44)}`,
              createdAt: new Date().toISOString(),
            },
          ],
        }));
      }

      notify(
        `AI created revised takes for ${payload.targetShotIds.length} boxed shot(s) on the Node Canvas.`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Batch graph revision failed');
    } finally {
      setIsBusy(false);
    }
  };

  const handleGenerateVoice = async (shotId: string) => {
    const shot = project.shots.find((s) => s.id === shotId);
    if (!shot) return;
    setIsBusy(true);
    try {
      const res = await generateVoiceWithAI(shot, providers);
      updateShot(shotId, (prev) => ({
        ...prev,
        voice: {
          ...prev.voice,
          audioUrl: res.audioUrl ?? prev.voice.audioUrl,
          status: 'ready',
        },
      }));
      studioAudio.playVoice({ ...shot, voice: { ...shot.voice, audioUrl: res.audioUrl } }, masterVolume);
      notify(`Voice Over ready via ${res.providerUsed}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Voice generation error', 'error');
    } finally {
      setIsBusy(false);
    }
  };

  const handleGenerateSfx = async (shotId: string) => {
    const shot = project.shots.find((s) => s.id === shotId);
    if (!shot) return;
    setIsBusy(true);
    try {
      const res = await generateSfxWithAI(shot, providers);
      updateShot(shotId, (prev) => ({
        ...prev,
        sfx: {
          ...prev.sfx,
          audioUrl: res.audioUrl ?? prev.sfx.audioUrl,
          status: 'ready',
        },
      }));
      studioAudio.playSfxPreset(
        shot.sfx.preset,
        Math.min(3.5, shot.duration),
        shot.sfx.volume * masterVolume,
        res.audioUrl
      );
      notify(`SFX ready via ${res.providerUsed}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'SFX generation error', 'error');
    } finally {
      setIsBusy(false);
    }
  };

  const handleImportNewMedia = (file: File) => {
    const isVideo = file.type.startsWith('video/');
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === 'string' ? reader.result : '';
      if (!url) return;
      const idx = project.shots.length + 1;
      const prevShot = project.shots[project.shots.length - 1];
      const shotId = `shot-${Date.now()}`;
      const revId = `rev-up-${Date.now()}`;
      const cleanName = file.name.replace(/\.[^/.]+$/, '').slice(0, 40) || `Shot ${idx}`;
      const newShot: Shot = {
        id: shotId,
        code: `SH${String(idx).padStart(2, '0')}`,
        sceneNumber: prevShot ? prevShot.sceneNumber : 1,
        title: cleanName,
        shotType: isVideo ? 'Imported Video Clip' : 'Imported Still Frame',
        duration: 5,
        transition: 'cut',
        actionPrompt: cleanName,
        cameraMotion: isVideo ? 'static' : 'push-in',
        characterIds: [],
        propIds: [],
        locationId: prevShot?.locationId || project.bible.locations[0]?.id,
        parentShotId: prevShot?.id,
        canvasPos: {
          x: prevShot ? prevShot.canvasPos.x : 60,
          y: prevShot ? prevShot.canvasPos.y + 200 : 270,
        },
        seed: Math.floor(100000 + Math.random() * 899999),
        mediaType: isVideo ? 'video' : 'image',
        mediaUrl: url,
        activeRevisionId: revId,
        revisions: [
          {
            id: revId,
            version: 1,
            mediaType: isVideo ? 'video' : 'image',
            mediaUrl: url,
            promptUsed: 'Direct media import',
            providerUsed: file.name,
            seed: 100000,
            note: `Imported ${file.name}`,
            createdAt: new Date().toISOString(),
          },
        ],
        annotations: [],
        grade: {
          lut: project.bible.look.defaultLut,
          exposure: 0,
          contrast: 0,
          saturation: 0,
          temperature: 0,
          vignette: 0,
          grain: 0,
          letterbox: false,
        },
        transform: { scale: 1, offsetX: 0, offsetY: 0, flipX: false },
        voice: {
          speakerName: 'Narrator',
          text: '',
          pitch: 1,
          rate: 0.98,
          volume: 0.9,
          status: 'idle',
        },
        sfx: {
          preset: 'none',
          prompt: '',
          volume: 0.5,
          status: 'idle',
        },
        subtitle: '',
      };
      commitProject((prev) => ({ ...prev, shots: [...prev.shots, newShot] }));
      setSelectedShotId(shotId);
      setCanvasMode('frame');
      notify(`Imported "${file.name}" as ${newShot.code}.`);
    };
    reader.readAsDataURL(file);
  };

  const handleUploadMedia = (shotId: string | null, file: File) => {
    if (!shotId) {
      handleImportNewMedia(file);
      return;
    }
    const isVideo = file.type.startsWith('video/');
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === 'string' ? reader.result : '';
      if (!url) return;
      const revId = `rev-up-${Date.now()}`;
      updateShot(shotId, (prev) => ({
        ...prev,
        mediaType: isVideo ? 'video' : 'image',
        mediaUrl: url,
        activeRevisionId: revId,
        revisions: [
          ...prev.revisions,
          {
            id: revId,
            version: prev.revisions.length + 1,
            mediaType: isVideo ? 'video' : 'image',
            mediaUrl: url,
            promptUsed: 'Manual director media upload',
            providerUsed: file.name,
            seed: prev.seed,
            note: `Uploaded ${file.name}`,
            createdAt: new Date().toISOString(),
          },
        ],
      }));
      notify(`Attached "${file.name}" to shot.`);
    };
    reader.readAsDataURL(file);
  };

  const handleApplyScriptBreakdown = (scriptText: string, targetDurationSec?: number) => {
    const parsed = parseScreenplayToProject(
      scriptText,
      project.bible,
      targetDurationSec ?? project.targetDurationSeconds
    );
    if (parsed.shots.length === 0) {
      notify('Could not detect any scenes or shots in script.');
      return;
    }
    commitProject((prev) => ({
      ...prev,
      title: parsed.detectedTitle || prev.title,
      targetDurationSeconds: targetDurationSec ?? prev.targetDurationSeconds,
      scriptText,
      bible: parsed.bible,
      shots: parsed.shots,
    }));
    setSelectedShotId(parsed.shots[0].id);
    setCurrentTime(0);
    setActiveTab('studio');
    setCanvasMode('graph');
    notify(
      `Built ${parsed.shots.length} shots wired to ${parsed.bible.characters.length} approved character(s) onto the Node Canvas.`
    );
  };

  const handleAnalyzeCharactersAndCast = async (
    scriptText: string,
    targetDurationSec?: number
  ) => {
    setIsBusy(true);
    try {
      const style = project.bible.look.artStyle || 'realistic';
      const world = await analyzeScriptWorldWithAI(
        scriptText,
        project.bible,
        style,
        providers
      );
      commitProject((prev) => ({
        ...prev,
        scriptText,
        targetDurationSeconds: targetDurationSec ?? prev.targetDurationSeconds,
        bible: {
          ...prev.bible,
          characters: world.characters,
          props: world.props,
          locations: world.locations,
        },
      }));

      if (world.aiWarning) {
        setCastingBanner({ kind: 'warning', message: world.aiWarning });
      } else if (world.usedRealAi) {
        setCastingBanner({
          kind: 'info',
          message: `Script AI (${world.providerUsed}, ${(world.elapsedMs / 1000).toFixed(1)}s) mengekstrak ${world.characters.length} karakter, ${world.props.length} properti, dan ${world.locations.length} set.${
            providers.image.provider !== 'demo'
              ? ` Memulai generate foto karakter dengan ${providers.image.model}...`
              : ''
          }`,
        });
      } else {
        setCastingBanner(
          providers.image.provider === 'demo'
            ? {
                kind: 'warning',
                message:
                  'Saat ini Image AI masih di mode Local Mock (tanpa API Key), sehingga foto karakter masih berupa preview lokal. Hubungkan 9router / API Key di tab Providers untuk foto AI sungguhan.',
              }
            : null
        );
      }

      setActiveTab('casting');
      if (providers.image.provider !== 'demo' && world.characters.length > 0) {
        setCastingAutoGenNonce((n) => n + 1);
      }
      notify(
        `Extracted ${world.characters.length} character(s), ${world.props.length} prop(s), ${world.locations.length} set(s) via ${world.providerUsed}.`,
        world.aiWarning ? 'error' : 'info'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'World analysis failed';
      setCastingBanner({ kind: 'error', message: msg });
      notify(msg, 'error');
    } finally {
      setIsBusy(false);
    }
  };

  const isDraftStoryboardShot = (sh: Shot): boolean => {
    if (isPlaceholderMediaUrl(sh.mediaUrl)) return true;
    const activeRev =
      sh.revisions.find((r) => r.id === sh.activeRevisionId) ||
      sh.revisions[sh.revisions.length - 1];
    const prov = (activeRev?.providerUsed || '').toLowerCase();
    return (
      prov.includes('script + approved cast') ||
      prov.includes('built-in cinematic renderer') ||
      prov.includes('local mock')
    );
  };

  const handleStartBatchProduction = async (
    mode: BatchProductionMode,
    shotsOverride?: Shot[],
    bibleOverride?: ContinuityBibleData
  ) => {
    if (batchState?.running) return;
    let workingBible = bibleOverride ?? projectRef.current.bible;
    let workingShots = (shotsOverride ?? projectRef.current.shots).map((s) => ({
      ...s,
      revisions: [...s.revisions],
      voice: { ...s.voice },
      sfx: { ...s.sfx },
    }));

    // Auto-build shots from screenplay if Studio reel is still empty while script exists
    if (workingShots.length === 0 && projectRef.current.scriptText.trim().length > 0) {
      const lockedBible: ContinuityBibleData = {
        ...workingBible,
        characters: workingBible.characters.map((c) => ({ ...c, castingApproved: true })),
        locations: workingBible.locations.map((l) => ({ ...l, setApproved: true })),
      };
      const parsed = parseScreenplayToProject(
        projectRef.current.scriptText,
        lockedBible,
        projectRef.current.targetDurationSeconds
      );
      if (parsed.shots.length > 0) {
        workingBible = parsed.bible;
        workingShots = parsed.shots.map((s) => ({
          ...s,
          revisions: [...s.revisions],
          voice: { ...s.voice },
          sfx: { ...s.sfx },
        }));
        commitProject((prev) => ({
          ...prev,
          title: parsed.detectedTitle || prev.title,
          bible: parsed.bible,
          shots: parsed.shots,
        }));
        setSelectedShotId(parsed.shots[0].id);
        setCurrentTime(0);
      }
    }

    if (workingShots.length === 0) {
      notify('Belum ada shot di timeline. Buat naskah atau tambah shot terlebih dahulu.', 'error');
      return;
    }

    batchCancelRef.current = false;
    setBatchSummary(null);
    setIsPlaying(false);
    const pipelineStart = Date.now();
    const warnings: string[] = [];
    let completedImages = 0;
    let completedVideos = 0;
    let completedVoices = 0;
    let completedSfx = 0;

    const runImages = mode === 'full-auto' || mode === 'image';
    const runVideos = mode === 'full-auto' || mode === 'video';
    const runVoices = mode === 'full-auto' || mode === 'voice';
    const runSfx =
      mode === 'sfx' || (mode === 'full-auto' && providers.sfx.provider !== 'demo');

    const imgTargets = runImages
      ? mode === 'full-auto'
        ? workingShots.filter((s) => isDraftStoryboardShot(s))
        : workingShots
      : [];
    const effectiveImgTargets =
      runImages && imgTargets.length === 0 && mode === 'image' ? workingShots : imgTargets;

    const vidTargets = runVideos
      ? mode === 'full-auto'
        ? workingShots.filter((s) => s.mediaType !== 'video')
        : workingShots
      : [];
    const voiceTargets = runVoices
      ? workingShots.filter((s) => s.voice.text.trim().length > 0 && (mode === 'voice' || !s.voice.audioUrl))
      : [];
    const sfxTargets = runSfx
      ? workingShots.filter((s) => s.sfx.preset !== 'none' && (mode === 'sfx' || !s.sfx.audioUrl))
      : [];

    if (mode === 'voice' && voiceTargets.length === 0) {
      notify('Tidak ada shot berdialog untuk di-generate suaranya.');
      return;
    }

    const stagesToRun: Array<'image' | 'video' | 'voice' | 'sfx'> = [];
    if (effectiveImgTargets.length > 0) stagesToRun.push('image');
    if (vidTargets.length > 0) stagesToRun.push('video');
    if (voiceTargets.length > 0) stagesToRun.push('voice');
    if (sfxTargets.length > 0) stagesToRun.push('sfx');

    const totalUnits =
      effectiveImgTargets.length + vidTargets.length + voiceTargets.length + sfxTargets.length;
    if (totalUnits === 0) {
      notify('Semua shot sudah selesai di-render!');
      return;
    }

    let completedUnits = 0;
    const stageIdxOf = (st: 'image' | 'video' | 'voice' | 'sfx') =>
      Math.max(1, stagesToRun.indexOf(st) + 1);

    // ==================== STAGE 1: KEYFRAME IMAGES ====================
    if (effectiveImgTargets.length > 0 && !batchCancelRef.current) {
      let consecutiveErrors = 0;
      for (let i = 0; i < effectiveImgTargets.length; i++) {
        if (batchCancelRef.current) break;
        const idxInWorking = workingShots.findIndex((s) => s.id === effectiveImgTargets[i].id);
        if (idxInWorking < 0) continue;
        const sh = workingShots[idxInWorking];
        const prevShot = idxInWorking > 0 ? workingShots[idxInWorking - 1] : undefined;

        setSelectedShotId(sh.id);
        setBatchState({
          running: true,
          mode,
          stage: 'image',
          stageIndex: stageIdxOf('image'),
          stageTotal: stagesToRun.length,
          current: i + 1,
          total: effectiveImgTargets.length,
          shotCode: sh.code,
          label: `Stage ${stageIdxOf('image')}/${stagesToRun.length}: Keyframe ${sh.code}`,
          startedAt: pipelineStart,
          completedUnits,
          totalUnits,
        });

        try {
          const compiled = compileShotPrompt(sh, workingBible, undefined, prevShot);
          const nextVersion = sh.revisions.length + 1;
          const res = await generateImageWithAI(
            compiled,
            sh,
            workingBible,
            providers,
            nextVersion
          );
          const revId = `rev-${Date.now()}-${i}`;
          const newRev = {
            id: revId,
            version: nextVersion,
            mediaType: 'image' as const,
            mediaUrl: res.mediaUrl,
            promptUsed: compiled.fullPrompt,
            providerUsed: res.providerUsed,
            seed: compiled.lockedSeed,
            note: `Auto Keyframe V${nextVersion}`,
            createdAt: new Date().toISOString(),
          };
          workingShots[idxInWorking] = {
            ...sh,
            mediaType: 'image',
            mediaUrl: res.mediaUrl,
            activeRevisionId: revId,
            revisions: [...sh.revisions, newRev],
          };
          updateShot(sh.id, (prev) => ({
            ...prev,
            mediaType: 'image',
            mediaUrl: res.mediaUrl,
            activeRevisionId: revId,
            revisions: [...prev.revisions, newRev],
          }), false);
          completedImages++;
          completedUnits++;
          consecutiveErrors = 0;
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Image generation failed';
          consecutiveErrors++;
          warnings.push(`Image ${sh.code}: ${msg}`);
          notify(`Image ${sh.code} gagal: ${msg}`, 'error');
          if (consecutiveErrors >= 2 || /API Key|401|403|404|429|RESOURCE_EXHAUSTED|model chat\/teks/i.test(msg)) {
            warnings.push('Tahap Keyframe Image dihentikan karena error provider/konfigurasi.');
            break;
          }
        }
      }
    }

    // ==================== STAGE 2: IMAGE-TO-VIDEO ====================
    if (vidTargets.length > 0 && !batchCancelRef.current) {
      let consecutiveErrors = 0;
      for (let i = 0; i < vidTargets.length; i++) {
        if (batchCancelRef.current) break;
        const idxInWorking = workingShots.findIndex((s) => s.id === vidTargets[i].id);
        if (idxInWorking < 0) continue;
        const sh = workingShots[idxInWorking];
        const prevShot = idxInWorking > 0 ? workingShots[idxInWorking - 1] : undefined;

        setSelectedShotId(sh.id);
        setBatchState({
          running: true,
          mode,
          stage: 'video',
          stageIndex: stageIdxOf('video'),
          stageTotal: stagesToRun.length,
          current: i + 1,
          total: vidTargets.length,
          shotCode: sh.code,
          label: `Stage ${stageIdxOf('video')}/${stagesToRun.length}: Img2Vid ${sh.code}`,
          startedAt: pipelineStart,
          completedUnits,
          totalUnits,
        });

        try {
          const compiled = compileShotPrompt(sh, workingBible, undefined, prevShot);
          const nextVersion = sh.revisions.length + 1;
          const res = await generateVideoWithAI('img2vid', compiled, sh, workingBible, providers);
          const revId = `rev-vid-${Date.now()}-${i}`;
          const newRev = {
            id: revId,
            version: nextVersion,
            mediaType: res.mediaType,
            mediaUrl: res.mediaUrl,
            promptUsed: compiled.fullPrompt,
            providerUsed: res.providerUsed,
            seed: compiled.lockedSeed,
            note: `Auto Img2Vid V${nextVersion}`,
            createdAt: new Date().toISOString(),
          };
          workingShots[idxInWorking] = {
            ...sh,
            mediaType: res.mediaType,
            mediaUrl: res.mediaUrl,
            activeRevisionId: revId,
            revisions: [...sh.revisions, newRev],
          };
          updateShot(sh.id, (prev) => ({
            ...prev,
            mediaType: res.mediaType,
            mediaUrl: res.mediaUrl,
            activeRevisionId: revId,
            revisions: [...prev.revisions, newRev],
          }), false);
          completedVideos++;
          completedUnits++;
          consecutiveErrors = 0;
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Video generation failed';
          consecutiveErrors++;
          warnings.push(`Video AI (${sh.code}): ${msg}`);
          if (mode === 'full-auto') {
            warnings.push(
              'Tahap Video AI dilewati (keyframe AI tetap aman dengan animasi kamera 24fps).'
            );
            break;
          }
          notify(`Video ${sh.code} gagal: ${msg}`, 'error');
          if (consecutiveErrors >= 2 || /API Key|401|403|404|429|RESOURCE_EXHAUSTED|does not support video|No credentials/i.test(msg)) {
            break;
          }
        }
      }
    }

    // ==================== STAGE 3: VOICE OVER (TTS) ====================
    if (voiceTargets.length > 0 && !batchCancelRef.current) {
      for (let i = 0; i < voiceTargets.length; i++) {
        if (batchCancelRef.current) break;
        const idxInWorking = workingShots.findIndex((s) => s.id === voiceTargets[i].id);
        if (idxInWorking < 0) continue;
        const sh = workingShots[idxInWorking];

        setSelectedShotId(sh.id);
        setBatchState({
          running: true,
          mode,
          stage: 'voice',
          stageIndex: stageIdxOf('voice'),
          stageTotal: stagesToRun.length,
          current: i + 1,
          total: voiceTargets.length,
          shotCode: sh.code,
          label: `Stage ${stageIdxOf('voice')}/${stagesToRun.length}: Voice ${sh.code}`,
          startedAt: pipelineStart,
          completedUnits,
          totalUnits,
        });

        try {
          const res = await generateVoiceWithAI(sh, providers);
          workingShots[idxInWorking] = {
            ...sh,
            voice: {
              ...sh.voice,
              audioUrl: res.audioUrl ?? sh.voice.audioUrl,
              status: 'ready',
            },
          };
          updateShot(sh.id, (prev) => ({
            ...prev,
            voice: {
              ...prev.voice,
              audioUrl: res.audioUrl ?? prev.voice.audioUrl,
              status: 'ready',
            },
          }), false);
          completedVoices++;
          completedUnits++;
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Voice synthesis failed';
          warnings.push(`Voice AI (${sh.code}): ${msg}`);
          if (mode === 'full-auto') {
            warnings.push('Tahap Voice AI eksternal dilewati (Web Speech TTS lokal tetap siap).');
            break;
          }
          notify(`Voice ${sh.code} gagal: ${msg}`, 'error');
          break;
        }
      }
    }

    // ==================== STAGE 4: FOLEY SFX ====================
    if (sfxTargets.length > 0 && !batchCancelRef.current) {
      for (let i = 0; i < sfxTargets.length; i++) {
        if (batchCancelRef.current) break;
        const idxInWorking = workingShots.findIndex((s) => s.id === sfxTargets[i].id);
        if (idxInWorking < 0) continue;
        const sh = workingShots[idxInWorking];

        setSelectedShotId(sh.id);
        setBatchState({
          running: true,
          mode,
          stage: 'sfx',
          stageIndex: stageIdxOf('sfx'),
          stageTotal: stagesToRun.length,
          current: i + 1,
          total: sfxTargets.length,
          shotCode: sh.code,
          label: `Stage ${stageIdxOf('sfx')}/${stagesToRun.length}: SFX ${sh.code}`,
          startedAt: pipelineStart,
          completedUnits,
          totalUnits,
        });

        try {
          const res = await generateSfxWithAI(sh, providers);
          updateShot(sh.id, (prev) => ({
            ...prev,
            sfx: {
              ...prev.sfx,
              audioUrl: res.audioUrl ?? prev.sfx.audioUrl,
              status: 'ready',
            },
          }), false);
          completedSfx++;
          completedUnits++;
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'SFX generation failed';
          warnings.push(`SFX AI (${sh.code}): ${msg}`);
          break;
        }
      }
    }

    const wasCancelled = batchCancelRef.current;
    const elapsedSec = Math.round((Date.now() - pipelineStart) / 100) / 10;
    setBatchState(null);
    setBatchSummary({
      completedImages,
      completedVideos,
      completedVoices,
      completedSfx,
      cancelled: wasCancelled,
      warnings,
      elapsedSec,
    });
    if (workingShots[0]) {
      setSelectedShotId(workingShots[0].id);
      setCurrentTime(0);
    }
    notify(
      wasCancelled
        ? `Autopilot dihentikan (${completedImages} img, ${completedVideos} vid, ${completedVoices} voice).`
        : `Autopilot selesai dalam ${elapsedSec}s: ${completedImages} Frame, ${completedVideos} Video, ${completedVoices} Voice.`,
      warnings.length > 0 && completedImages === 0 && completedVideos === 0 ? 'error' : 'info'
    );
  };

  const handleBuildShotsFromScript = (autoProduceAll = false) => {
    const rawScript = projectRef.current.scriptText.trim();
    if (!rawScript) {
      setActiveTab('script');
      notify('Tulis atau paste naskah terlebih dahulu di tab Script.', 'error');
      return;
    }

    const cleanBible: ContinuityBibleData = {
      ...projectRef.current.bible,
      characters: projectRef.current.bible.characters.map((c) => ({ ...c, castingApproved: true })),
      locations: projectRef.current.bible.locations.map((l) => ({ ...l, setApproved: true })),
    };

    const parsed = parseScreenplayToProject(
      rawScript,
      cleanBible,
      projectRef.current.targetDurationSeconds
    );

    if (parsed.shots.length === 0) {
      notify('Naskah tidak menghasilkan shot. Pastikan naskah berisi adegan/aksi yang jelas.', 'error');
      return;
    }

    commitProject((prev) => ({
      ...prev,
      title: parsed.detectedTitle || prev.title,
      bible: parsed.bible,
      shots: parsed.shots,
    }));
    setSelectedShotId(parsed.shots[0].id);
    setCurrentTime(0);
    setActiveTab('studio');

    if (autoProduceAll) {
      notify(
        `Naskah dipecah jadi ${parsed.shots.length} shot! Memulai Autopilot (Image -> Img2Vid -> Voice)...`
      );
      void handleStartBatchProduction('full-auto', parsed.shots, parsed.bible);
    } else {
      notify(
        `${parsed.shots.length} shot dibangun ke Node Graph & Timeline. Klik "Generate Full Video" untuk produksi otomatis.`
      );
    }
  };

  const handleProceedCastToProduction = (
    artStyle: VisualArtStyle,
    customStyleText: string,
    autoProduceAll = true
  ) => {
    const stylePrefix =
      artStyle === 'custom' && customStyleText.trim()
        ? customStyleText.trim()
        : ART_STYLE_META[artStyle].promptPrefix;

    const cleanBible: ContinuityBibleData = {
      characters: project.bible.characters.map((c) => ({ ...c, castingApproved: true })),
      props: project.bible.props,
      locations: project.bible.locations.map((l) => ({ ...l, setApproved: true })),
      look: {
        ...project.bible.look,
        artStyle,
        customArtStyle: customStyleText,
        stylePrefix,
      },
    };

    const parsed = parseScreenplayToProject(
      project.scriptText,
      cleanBible,
      project.targetDurationSeconds
    );

    if (parsed.shots.length === 0) {
      commitProject((prev) => ({ ...prev, bible: cleanBible }));
      setActiveTab('studio');
      notify('Locked approved cast into Continuity Bible.');
      return;
    }

    commitProject((prev) => ({
      ...prev,
      title: parsed.detectedTitle || prev.title,
      bible: parsed.bible,
      shots: parsed.shots,
    }));
    setSelectedShotId(parsed.shots[0].id);
    setCurrentTime(0);
    setActiveTab('studio');
    setCanvasMode(autoProduceAll ? 'frame' : 'graph');

    if (autoProduceAll) {
      notify(
        `Cast & Set dikunci! Memulai Auto-Produce ${parsed.shots.length} shot (Image -> Img2Vid -> Voice)...`
      );
      void handleStartBatchProduction('full-auto', parsed.shots, parsed.bible);
    } else {
      notify(
        `Locked ${parsed.bible.characters.length} character(s) and built ${parsed.shots.length} shots. Klik "Auto-Produce All" kapan saja untuk render otomatis.`
      );
    }
  };

  const handleOpenProjectFromLibrary = async (id: string) => {
    setIsPlaying(false);
    await saveProjectToDb(project);
    const loaded = await loadProjectById(id);
    if (!loaded) {
      notify('Could not open project from library.');
      return;
    }
    setProject({
      ...loaded,
      shots: loaded.shots || [],
      overlays: loaded.overlays || [],
      graphComments: loaded.graphComments || [],
      bgm: loaded.bgm || DEFAULT_BGM,
      captionStyle: loaded.captionStyle || DEFAULT_CAPTION_STYLE,
    });
    setHistory({ past: [], future: [] });
    setSelectedShotId(loaded.shots?.[0]?.id ?? null);
    setSelectedOverlayId(null);
    setCurrentTime(0);
    setActiveTab('studio');
    setCanvasMode('frame');
    notify(`Opened project "${loaded.title}".`);
  };

  const handleDuplicateProjectInLibrary = async (id: string) => {
    await saveProjectToDb(project);
    const source = id === project.id ? project : await loadProjectById(id);
    if (!source) return;
    const cloned: FilmProject = {
      ...source,
      id: `proj-${Date.now()}`,
      title: `${source.title} (Copy)`,
      updatedAt: new Date().toISOString(),
    };
    const updatedList = await saveProjectToDb(cloned);
    setProjectLibrary(updatedList);
    setProject(cloned);
    setHistory({ past: [], future: [] });
    setSelectedShotId(cloned.shots?.[0]?.id ?? null);
    setSelectedOverlayId(null);
    setCurrentTime(0);
    notify(`Duplicated "${source.title}" in Project Library.`);
  };

  const handleDeleteProjectFromLibrary = async (id: string) => {
    const remaining = await deleteProjectFromLibrary(id);
    setProjectLibrary(remaining);
    if (id === project.id && remaining.length > 0) {
      await handleOpenProjectFromLibrary(remaining[0].id);
    }
    notify('Deleted project from library.');
  };

  const handleImportProjectFile = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as FilmProject;
      if (!parsed.shots || !parsed.bible) throw new Error('Invalid .shotroom.json file');
      await saveProjectToDb(project);
      const normalized: FilmProject = {
        ...parsed,
        id: parsed.id || `proj-imp-${Date.now()}`,
        overlays: parsed.overlays || [],
        graphComments: parsed.graphComments || [],
        bgm: parsed.bgm || DEFAULT_BGM,
        captionStyle: parsed.captionStyle || DEFAULT_CAPTION_STYLE,
      };
      setProject(normalized);
      setHistory({ past: [], future: [] });
      setSelectedShotId(normalized.shots?.[0]?.id ?? null);
      setSelectedOverlayId(null);
      setCurrentTime(0);
      notify(`Loaded project "${normalized.title}".`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to import project JSON');
    }
  };

  const activeProviderBadge =
    providers.image.provider === 'demo' &&
    providers.video.provider === 'demo' &&
    providers.script.provider === 'demo'
      ? 'Local Mock'
      : providers.image.provider !== 'demo'
        ? `${providers.image.provider} · ${providers.image.model}`
        : `${providers.script.provider} · ${providers.script.model}`;

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#0A0A0B] text-[#F0F2F5]">
      <TopBar
        title={project.title}
        onTitleChange={(title) => commitProject((p) => ({ ...p, title }), false)}
        activeTab={activeTab}
        onTabChange={(tab) => {
          setIsPlaying(false);
          if (
            tab === 'studio' &&
            projectRef.current.shots.length === 0 &&
            projectRef.current.scriptText.trim().length > 0
          ) {
            handleBuildShotsFromScript(false);
            return;
          }
          setActiveTab(tab);
        }}
        locale={locale}
        onLocaleToggle={() => setLocale((l) => (l === 'en' ? 'id' : 'en'))}
        canUndo={history.past.length > 0}
        canRedo={history.future.length > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onNewProject={() => {
          setIsPlaying(false);
          void saveProjectToDb(project).then(() => {
            const blank = createBlankProject();
            setProject(blank);
            setHistory({ past: [], future: [] });
            setSelectedShotId(null);
            setSelectedOverlayId(null);
            setCurrentTime(0);
            notify('Created new blank project.');
          });
        }}
        onImportProjectFile={(f) => void handleImportProjectFile(f)}
        onOpenProjects={() => setProjectsOpen(true)}
        projectCount={Math.max(1, projectLibrary.length)}
        onOpenExport={() => setExportOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        activeProviderBadge={activeProviderBadge}
        nodeCount={
          project.bible.characters.length +
          project.bible.props.length +
          project.bible.locations.length +
          project.shots.length +
          (project.shots.length > 0 ? 1 : 0)
        }
      />

      {/* WORKSPACE BODY */}
      {activeTab === 'studio' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 flex overflow-hidden">
            {(canvasMode === 'frame' || graphAssetsOpen) && (
              <>
                <ShotSidebar
                  shots={project.shots}
                  selectedShot={selectedShot}
                  bible={project.bible}
                  bgm={activeBgm}
                  captionStyle={activeCaptionStyle}
                  overlays={activeOverlays}
                  selectedOverlayId={selectedOverlayId}
                  currentTime={currentTime}
                  totalDuration={totalDuration}
                  width={leftWidth}
                  collapsed={canvasMode === 'frame' ? sidebarCollapsed : false}
                  batchState={batchState}
                  hasScript={project.scriptText.trim().length > 0}
                  onBuildFromScript={(auto) => handleBuildShotsFromScript(auto)}
                  onStartBatch={(m) => void handleStartBatchProduction(m)}
                  onCancelBatch={() => {
                    batchCancelRef.current = true;
                  }}
                  onToggleCollapse={() =>
                    canvasMode === 'graph'
                      ? setGraphAssetsOpen(false)
                      : setSidebarCollapsed((c) => !c)
                  }
                  onSelectShot={(id) => seekToShot(id)}
                  onDoubleClickShot={(id) => {
                    seekToShot(id);
                    setCanvasMode('frame');
                  }}
                  onAddShot={handleAddShot}
                  onImportMediaToShot={handleUploadMedia}
                  onMoveShotOrder={handleMoveShotOrder}
                  onToggleEntityOnShot={(kind, entityId) => {
                    if (!selectedShot) return;
                    updateShot(selectedShot.id, (prev) => {
                      if (kind === 'character') {
                        const exists = prev.characterIds.includes(entityId);
                        return {
                          ...prev,
                          characterIds: exists
                            ? prev.characterIds.filter((id) => id !== entityId)
                            : [...prev.characterIds, entityId],
                        };
                      }
                      if (kind === 'prop') {
                        const exists = prev.propIds.includes(entityId);
                        return {
                          ...prev,
                          propIds: exists
                            ? prev.propIds.filter((id) => id !== entityId)
                            : [...prev.propIds, entityId],
                        };
                      }
                      return {
                        ...prev,
                        locationId: prev.locationId === entityId ? undefined : entityId,
                      };
                    });
                  }}
                  onUpdateBgm={(next) => {
                    setBgmEnabled(!next.muted);
                    commitProject((p) => ({ ...p, bgm: next }), false);
                  }}
                  onUpdateCaptionStyle={(next) => {
                    commitProject((p) => ({ ...p, captionStyle: next }), false);
                  }}
                  onSelectOverlay={setSelectedOverlayId}
                  onAddOverlay={handleAddOverlay}
                  onUpdateOverlay={handleUpdateOverlay}
                  onDeleteOverlay={handleDeleteOverlay}
                  onApplyShotQuickFx={(patch: {
                    lut?: LutPreset;
                    transition?: TransitionType;
                    cameraMotion?: CameraMotion;
                    sfxPreset?: SfxPreset;
                  }) => {
                    if (!selectedShot) return;
                    updateShot(selectedShot.id, (prev) => ({
                      ...prev,
                      grade: patch.lut ? { ...prev.grade, lut: patch.lut } : prev.grade,
                      transition: patch.transition ?? prev.transition,
                      cameraMotion: patch.cameraMotion ?? prev.cameraMotion,
                      sfx: patch.sfxPreset ? { ...prev.sfx, preset: patch.sfxPreset } : prev.sfx,
                    }));
                    notify(`Applied FX update to ${selectedShot.code}.`);
                  }}
                  locale={locale}
                />

                {!(canvasMode === 'frame' && sidebarCollapsed) && (
                  <div
                    onMouseDown={startResizeLeft}
                    title="Drag to resize left bin"
                    className="w-1 shrink-0 bg-transparent hover:bg-[#E5A93B]/60 cursor-col-resize transition-colors"
                  />
                )}
              </>
            )}

            <CanvasStage
              shots={project.shots}
              selectedShot={selectedShot}
              previousShot={selectedShot ? getPreviousShot(selectedShot.id) : undefined}
              bible={project.bible}
              onChangeAspectRatio={(ratio: AspectRatio) => {
                commitProject((p) => ({
                  ...p,
                  bible: { ...p.bible, look: { ...p.bible.look, aspectRatio: ratio } },
                }));
                notify(`Switched monitor aspect ratio to ${ratio}.`);
              }}
              onImportNewMedia={handleImportNewMedia}
              onNavigateTab={(tab) => {
                setIsPlaying(false);
                setActiveTab(tab);
              }}
              graphComments={project.graphComments}
              canvasMode={canvasMode}
              zenMode={zenMode}
              onToggleZenMode={toggleZenMode}
              onCanvasModeChange={setCanvasMode}
              onSelectShot={(id) => seekToShot(id)}
              onSelectRevision={(shotId, revId) => {
                updateShot(shotId, (prev) => {
                  const found = prev.revisions.find((r) => r.id === revId);
                  if (!found) return prev;
                  return {
                    ...prev,
                    activeRevisionId: found.id,
                    mediaType: found.mediaType,
                    mediaUrl: found.mediaUrl,
                  };
                });
              }}
              onMoveShotNode={(shotId, pos: CanvasPoint) =>
                updateShot(shotId, (prev) => ({ ...prev, canvasPos: pos }), false)
              }
              onMoveBibleNode={(kind, id, pos) =>
                commitProject(
                  (prev) => ({
                    ...prev,
                    bible: {
                      ...prev.bible,
                      characters:
                        kind === 'character'
                          ? prev.bible.characters.map((c) =>
                              c.id === id ? { ...c, canvasPos: pos } : c
                            )
                          : prev.bible.characters,
                      props:
                        kind === 'prop'
                          ? prev.bible.props.map((p) =>
                              p.id === id ? { ...p, canvasPos: pos } : p
                            )
                          : prev.bible.props,
                      locations:
                        kind === 'location'
                          ? prev.bible.locations.map((l) =>
                              l.id === id ? { ...l, canvasPos: pos } : l
                            )
                          : prev.bible.locations,
                    },
                  }),
                  false
                )
              }
              onLinkEntityToShot={(kind, entityId, shotId) => {
                updateShot(shotId, (prev) => {
                  if (kind === 'character') {
                    const exists = prev.characterIds.includes(entityId);
                    return {
                      ...prev,
                      characterIds: exists
                        ? prev.characterIds
                        : [...prev.characterIds, entityId],
                    };
                  }
                  if (kind === 'prop') {
                    const exists = prev.propIds.includes(entityId);
                    return {
                      ...prev,
                      propIds: exists ? prev.propIds : [...prev.propIds, entityId],
                    };
                  }
                  return { ...prev, locationId: entityId };
                });
                notify('Wired Continuity Bible lock onto shot node.');
              }}
              onTidyGraphLayout={handleTidyGraphLayout}
              onAddShot={handleAddShot}
              onSubmitRegionRevision={handleSubmitRegionRevision}
              onSubmitGraphBoxRevision={handleSubmitGraphBoxRevision}
              onDeleteAnnotation={(shotId, annId) =>
                updateShot(shotId, (prev) => ({
                  ...prev,
                  annotations: prev.annotations.filter((a) => a.id !== annId),
                }))
              }
              onResolveAnnotation={(shotId, annId) =>
                updateShot(shotId, (prev) => ({
                  ...prev,
                  annotations: prev.annotations.map((a) =>
                    a.id === annId
                      ? { ...a, status: a.status === 'resolved' ? 'open' : 'resolved' }
                      : a
                  ),
                }))
              }
              onRerunAnnotation={handleRerunAnnotation}
              onDeleteGraphComment={(commentId) =>
                commitProject((prev) => ({
                  ...prev,
                  graphComments: prev.graphComments.filter((c) => c.id !== commentId),
                }))
              }
              onQuickGenerateImage={handleGenerateImage}
              onQuickGenerateVideo={(sid) => handleGenerateVideo(sid, 'img2vid')}
              onQuickGenerateVoice={handleGenerateVoice}
              graphAssetsOpen={graphAssetsOpen}
              graphInspectorOpen={graphInspectorOpen}
              graphTimelineOpen={graphTimelineOpen}
              onToggleGraphAssets={() => setGraphAssetsOpen((v) => !v)}
              onToggleGraphInspector={() => setGraphInspectorOpen((v) => !v)}
              onToggleGraphTimeline={() => setGraphTimelineOpen((v) => !v)}
              onOpenExport={() => setExportOpen(true)}
              batchState={batchState}
              batchSummary={batchSummary}
              hasScript={project.scriptText.trim().length > 0}
              onBuildFromScript={(auto) => handleBuildShotsFromScript(auto)}
              onStartBatch={(m) => void handleStartBatchProduction(m)}
              onCancelBatch={() => {
                batchCancelRef.current = true;
              }}
              onDismissBatchSummary={() => setBatchSummary(null)}
              onPlayFullFilm={() => {
                setCurrentTime(0);
                setCanvasMode('frame');
                if (project.shots.length > 0) setIsPlaying(true);
              }}
              isPlaying={isPlaying}
              currentTime={currentTime}
              shotProgress={playheadShotInfo.progress}
              subtitlesEnabled={subtitlesEnabled}
              captionStyle={activeCaptionStyle}
              overlays={activeOverlays}
              overlaysVisible={overlaysVisible}
              selectedOverlayId={selectedOverlayId}
              onSelectOverlay={setSelectedOverlayId}
              onUpdateOverlay={handleUpdateOverlay}
              onDeleteOverlay={handleDeleteOverlay}
              onPauseForFix={() => {
                setIsPlaying(false);
                setCanvasMode('frame');
                notify(
                  locale === 'id'
                    ? 'Dijeda pada frame aktif. Tarik kotak di area bermasalah lalu klik kanan untuk komentar AI.'
                    : 'Paused on active frame. Drag a box over any detail and right-click to instruct AI.'
                );
              }}
              isBusy={isBusy}
              locale={locale}
            />

            {(canvasMode === 'frame' || graphInspectorOpen) && (
              <>
                {!(canvasMode === 'frame' && inspectorCollapsed) && (
                  <div
                    onMouseDown={startResizeRight}
                    title="Drag to resize right inspector"
                    className="w-1 shrink-0 bg-transparent hover:bg-[#E5A93B]/60 cursor-col-resize transition-colors"
                  />
                )}

                <ShotInspector
                  shot={selectedShot}
                  previousShot={selectedShot ? getPreviousShot(selectedShot.id) : undefined}
                  bible={project.bible}
                  width={rightWidth}
                  collapsed={canvasMode === 'frame' ? inspectorCollapsed : false}
                  onToggleCollapse={() =>
                    canvasMode === 'graph'
                      ? setGraphInspectorOpen(false)
                      : setInspectorCollapsed((c) => !c)
                  }
                  onUpdateShot={(sid, fn) => updateShot(sid, fn)}
                  onGenerateImage={handleGenerateImage}
                  onGenerateVideo={handleGenerateVideo}
                  onGenerateVoice={handleGenerateVoice}
                  onGenerateSfx={handleGenerateSfx}
                  onUploadMedia={handleUploadMedia}
                  onSelectRevision={(shotId, revId) => {
                    updateShot(shotId, (prev) => {
                      const found = prev.revisions.find((r) => r.id === revId);
                      if (!found) return prev;
                      return {
                        ...prev,
                        activeRevisionId: found.id,
                        mediaType: found.mediaType,
                        mediaUrl: found.mediaUrl,
                      };
                    });
                  }}
                  onRerunAnnotation={handleRerunAnnotation}
                  onResolveAnnotation={(shotId, annId) =>
                    updateShot(shotId, (prev) => ({
                      ...prev,
                      annotations: prev.annotations.map((a) =>
                        a.id === annId ? { ...a, status: 'resolved' } : a
                      ),
                    }))
                  }
                  onDeleteAnnotation={(shotId, annId) =>
                    updateShot(shotId, (prev) => ({
                      ...prev,
                      annotations: prev.annotations.filter((a) => a.id !== annId),
                    }))
                  }
                  onOpenFrameEditor={() => setCanvasMode('frame')}
                  onNotify={notify}
                  isBusy={isBusy}
                  locale={locale}
                />
              </>
            )}
          </div>

          {(canvasMode === 'frame' || graphTimelineOpen) && (
          <TimelineDock
            shots={project.shots}
            selectedShotId={selectedShot?.id ?? null}
            overlays={activeOverlays}
            overlaysVisible={overlaysVisible}
            selectedOverlayId={selectedOverlayId}
            bgm={activeBgm}
            height={timelineHeight}
            onHeightChange={setTimelineHeight}
            onSelectShot={(id) => seekToShot(id)}
            onReorderShot={handleReorderShot}
            onToggleOverlaysVisible={() => setOverlaysVisible((v) => !v)}
            onSelectOverlay={setSelectedOverlayId}
            onUpdateOverlay={handleUpdateOverlay}
            currentTime={currentTime}
            totalDuration={totalDuration}
            fps={project.bible.look.fps}
            isPlaying={isPlaying}
            playbackSpeed={playbackSpeed}
            onCyclePlaybackSpeed={handleCyclePlaybackSpeed}
            loop={loop}
            onTogglePlay={() => {
              if (project.shots.length > 0) setIsPlaying((p) => !p);
            }}
            onSeek={(sec) => setCurrentTime(sec)}
            onStepFrame={handleStepFrame}
            onToggleLoop={() => setLoop((v) => !v)}
            onPrevShot={() => {
              if (!selectedShot) return;
              const idx = project.shots.findIndex((s) => s.id === selectedShot.id);
              if (idx > 0) seekToShot(project.shots[idx - 1].id);
            }}
            onNextShot={() => {
              if (!selectedShot) return;
              const idx = project.shots.findIndex((s) => s.id === selectedShot.id);
              if (idx >= 0 && idx < project.shots.length - 1) {
                seekToShot(project.shots[idx + 1].id);
              }
            }}
            onJumpStart={() => {
              setCurrentTime(0);
              if (project.shots[0]) setSelectedShotId(project.shots[0].id);
            }}
            voiceEnabled={voiceEnabled}
            sfxEnabled={sfxEnabled}
            bgmEnabled={bgmEnabled}
            subtitlesEnabled={subtitlesEnabled}
            masterVolume={masterVolume}
            onToggleVoice={() => setVoiceEnabled((v) => !v)}
            onToggleSfx={() => setSfxEnabled((v) => !v)}
            onToggleBgm={() => {
              setBgmEnabled((v) => {
                const next = !v;
                commitProject((p) => ({
                  ...p,
                  bgm: { ...(p.bgm || DEFAULT_BGM), muted: !next },
                }), false);
                return next;
              });
            }}
            onToggleSubtitles={() => setSubtitlesEnabled((v) => !v)}
            onMasterVolumeChange={setMasterVolume}
            onResizeShotDuration={(sid, duration) =>
              updateShot(sid, (prev) => ({ ...prev, duration }), false)
            }
            onSplitAtPlayhead={handleSplitAtPlayhead}
            onCycleTransition={(sid, transition: TransitionType) =>
              updateShot(sid, (prev) => ({ ...prev, transition }))
            }
            onAddShot={handleAddShot}
            onDuplicateShot={handleDuplicateShot}
            onDeleteShot={handleDeleteShot}
            onPauseAndFix={() => {
              setIsPlaying(false);
              setCanvasMode('frame');
            }}
            locale={locale}
          />
          )}
        </div>
      )}

      <Suspense
        fallback={
          <div className="flex-1 flex items-center justify-center bg-[#0D0D0F] text-[12px] font-mono text-[#8A93A3]">
            Loading workspace...
          </div>
        }
      >
        {activeTab === 'script' && (
          <ScriptWorkspace
            scriptText={project.scriptText}
            genre={project.genre}
            logline={project.logline}
            targetDurationSeconds={project.targetDurationSeconds || 30}
            providers={providers}
            locale={locale}
            onScriptChange={(text) => commitProject((p) => ({ ...p, scriptText: text }), false)}
            onMetaChange={(patch) => commitProject((p) => ({ ...p, ...patch }), false)}
            onAnalyzeCharactersAndCast={handleAnalyzeCharactersAndCast}
            onApplyBreakdown={handleApplyScriptBreakdown}
            onNotify={notify}
          />
        )}

        {activeTab === 'casting' && (
          <CastingWorkspace
            scriptText={project.scriptText}
            bible={project.bible}
            providers={providers}
            locale={locale}
            aiBanner={castingBanner}
            autoGenerateTrigger={castingAutoGenNonce}
            onDismissBanner={() => setCastingBanner(null)}
            onOpenProviders={() => setActiveTab('providers')}
            onUpdateBible={(bible) => commitProject((p) => ({ ...p, bible }))}
            onRescanScriptCharacters={() =>
              handleAnalyzeCharactersAndCast(project.scriptText, project.targetDurationSeconds)
            }
            onProceedToVideoProduction={handleProceedCastToProduction}
            onNotify={notify}
          />
        )}

        {activeTab === 'ugc' && (
          <UGCStudioWorkspace
            providers={providers}
            locale={locale}
            onLaunchUgcProduction={(pkg) => {
              const totalUgcDur = pkg.shots.reduce((sum, s) => sum + s.duration, 0);
              const lastShot = pkg.shots[pkg.shots.length - 1];
              const ctaStart = Math.max(0, totalUgcDur - (lastShot?.duration || 3.5));
              const defaultOverlays: OverlayItem[] = [
                {
                  id: `ov-ugc-cta-${Date.now()}`,
                  kind: 'badge',
                  label: 'Keranjang Kuning CTA',
                  text: 'CEK KERANJANG KUNING',
                  accentColor: '#E5A93B',
                  startTime: Number(ctaStart.toFixed(1)),
                  duration: Math.max(2, lastShot?.duration || 3.5),
                  x: 50,
                  y: 78,
                  scale: 1,
                  opacity: 1,
                },
              ];
              void saveProjectToDb(project);
              const newUgcProject: FilmProject = {
                id: `proj-ugc-${Date.now()}`,
                title: pkg.title,
                genre: pkg.genre,
                logline: pkg.logline,
                scriptText: pkg.scriptText,
                bible: pkg.bible,
                shots: pkg.shots,
                overlays: defaultOverlays,
                graphComments: [],
                bgm: {
                  preset: 'upbeat-affiliate',
                  title: 'Crisp Viral Pulse',
                  volume: 0.28,
                  muted: false,
                  autoDucking: true,
                  duckLevel: 0.3,
                },
                captionStyle: {
                  preset: 'capcut-yellow',
                  position: 'middle',
                  fontSize: 18,
                  karaokeHighlight: true,
                  highlightColor: '#FFE44D',
                },
                updatedAt: new Date().toISOString(),
              };
              setProject(newUgcProject);
              setHistory({ past: [], future: [] });
              setSelectedShotId(pkg.shots[0].id);
              setSelectedOverlayId(null);
              setCurrentTime(0);
              setActiveTab('studio');
              setCanvasMode('frame');
              notify(
                `Launched 9:16 UGC Affiliate campaign "${pkg.title}" as a new project in Library!`
              );
            }}
            onNotify={notify}
          />
        )}

        {activeTab === 'bible' && (
          <ContinuityBible
            bible={project.bible}
            onChange={(bible) => commitProject((p) => ({ ...p, bible }))}
            locale={locale}
          />
        )}

        {activeTab === 'providers' && (
          <ProvidersWorkspace config={providers} onChange={setProviders} locale={locale} />
        )}
      </Suspense>

      {/* Modals & Status Toast */}
      <ProjectsModal
        open={projectsOpen}
        onClose={() => setProjectsOpen(false)}
        projects={projectLibrary}
        activeProjectId={project.id}
        onOpenProject={(id) => void handleOpenProjectFromLibrary(id)}
        onDuplicateProject={(id) => void handleDuplicateProjectInLibrary(id)}
        onDeleteProject={(id) => void handleDeleteProjectFromLibrary(id)}
        onNewProject={() => {
          setIsPlaying(false);
          void saveProjectToDb(project).then(() => {
            const blank = createBlankProject();
            setProject(blank);
            setHistory({ past: [], future: [] });
            setSelectedShotId(null);
            setSelectedOverlayId(null);
            setCurrentTime(0);
            notify('Created new blank project.');
          });
        }}
        onImportProjectFile={(f) => void handleImportProjectFile(f)}
      />
      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        project={project}
        locale={locale}
        onNotify={notify}
      />
      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        shots={project.shots}
        locale={locale}
        onNavigateTab={(tab) => {
          setIsPlaying(false);
          setActiveTab(tab);
        }}
        onSelectShot={seekToShot}
        onSwitchCanvasMode={setCanvasMode}
        onTogglePlay={() => setIsPlaying((p) => !p)}
        onTidyGraph={handleTidyGraphLayout}
        onToggleZen={toggleZenMode}
        onOpenProjects={() => setProjectsOpen(true)}
        onOpenExport={() => setExportOpen(true)}
        onToggleLocale={() => setLocale((l) => (l === 'en' ? 'id' : 'en'))}
      />

      {toast && (
        <div
          className={`fixed bottom-14 left-1/2 -translate-x-1/2 max-w-[92vw] sm:max-w-3xl px-4 py-2.5 rounded-xl z-50 flex items-center gap-3 text-[12px] shadow-2xl border select-text ${
            toast.kind === 'error'
              ? 'bg-[#2A1315]/95 border-[#E5484D]/80 text-[#FFD0D2]'
              : 'studio-glass border-[#E5A93B]/55 text-[#F5F7FA]'
          }`}
        >
          <span className="break-words font-mono text-[11px] max-h-28 overflow-y-auto">
            {toast.message}
          </span>
          {toast.kind === 'error' && (
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(toast.message);
                setToastCopied(true);
                window.setTimeout(() => setToastCopied(false), 1800);
              }}
              className="px-2 py-0.5 rounded bg-[#461E22] hover:bg-[#5E282D] border border-[#E5484D]/60 text-[10.5px] font-mono text-[#FFD0D2] shrink-0"
            >
              {toastCopied ? 'Copied!' : 'Copy'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-[11px] opacity-75 hover:opacity-100 shrink-0 font-mono"
            aria-label="Dismiss notification"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}

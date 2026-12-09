import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Captions,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Film,
  Layers,
  Lock,
  Magnet,
  Maximize2,
  Mic,
  Music,
  Pause,
  Play,
  Plus,
  Repeat,
  Scissors,
  SkipBack,
  Sparkles,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import type { BgmTrackConfig, Locale, OverlayItem, Shot, TransitionType } from '../types/studio';
import { formatTimecode } from '../lib/continuityEngine';
import { SFX_PRESET_LABELS, studioAudio } from '../lib/foleyAudio';
import { computeBgmDuckingSegments, extractAudioPeaks } from '../lib/nleEngine';
import { t } from '../lib/i18n';

interface TimelineDockProps {
  shots: Shot[];
  selectedShotId: string | null;
  overlays: OverlayItem[];
  overlaysVisible: boolean;
  selectedOverlayId: string | null;
  bgm: BgmTrackConfig;
  height: number;
  onHeightChange: (h: number) => void;
  onSelectShot: (shotId: string) => void;
  onReorderShot: (fromShotId: string, toIndex: number) => void;
  onToggleOverlaysVisible: () => void;
  onSelectOverlay: (id: string | null) => void;
  onUpdateOverlay: (id: string, patch: Partial<OverlayItem>) => void;
  currentTime: number;
  totalDuration: number;
  fps: 24 | 30;
  isPlaying: boolean;
  playbackSpeed: number;
  onCyclePlaybackSpeed: () => void;
  loop: boolean;
  onTogglePlay: () => void;
  onSeek: (timeSec: number) => void;
  onStepFrame: (dir: -1 | 1) => void;
  onToggleLoop: () => void;
  onPrevShot: () => void;
  onNextShot: () => void;
  onJumpStart: () => void;
  voiceEnabled: boolean;
  sfxEnabled: boolean;
  bgmEnabled: boolean;
  subtitlesEnabled: boolean;
  masterVolume: number;
  onToggleVoice: () => void;
  onToggleSfx: () => void;
  onToggleBgm: () => void;
  onToggleSubtitles: () => void;
  onMasterVolumeChange: (vol: number) => void;
  onResizeShotDuration: (shotId: string, duration: number) => void;
  onSplitAtPlayhead: () => void;
  onCycleTransition: (shotId: string, next: TransitionType) => void;
  onAddShot: () => void;
  onDuplicateShot: (shotId: string) => void;
  onDeleteShot: (shotId: string) => void;
  onPauseAndFix: () => void;
  locale: Locale;
}

const TRANSITION_ORDER: TransitionType[] = ['cut', 'dissolve', 'fade-black'];

/** Real decoded audio waveform bars when an audio file/blob exists, with clean deterministic fallback */
function WaveformBars({
  seed,
  count,
  color,
  audioUrl,
}: {
  seed: number;
  count: number;
  color: string;
  audioUrl?: string;
}) {
  const n = Math.max(10, Math.min(320, count));
  const [realPeaks, setRealPeaks] = useState<number[] | null>(null);

  useEffect(() => {
    let active = true;
    if (!audioUrl) {
      setRealPeaks(null);
      return;
    }
    void extractAudioPeaks(audioUrl, Math.min(140, n)).then((peaks) => {
      if (active) setRealPeaks(peaks);
    });
    return () => {
      active = false;
    };
  }, [audioUrl, n]);

  const fallbackBars = useMemo(() => {
    const arr: number[] = [];
    let s = (seed >>> 0) || 42;
    for (let i = 0; i < n; i++) {
      s = (s * 1664525 + 1013904223) >>> 0;
      arr.push(18 + (s % 74));
    }
    return arr;
  }, [seed, n]);

  const bars = realPeaks && realPeaks.length > 0 ? realPeaks : fallbackBars;

  return (
    <div className="absolute inset-0 flex items-center justify-between gap-[1px] px-1 opacity-45 pointer-events-none overflow-hidden">
      {bars.map((h, i) => (
        <span
          key={i}
          style={{ height: `${h}%`, backgroundColor: color }}
          className="w-[2px] rounded-full shrink-0"
        />
      ))}
    </div>
  );
}

export const TimelineDock: React.FC<TimelineDockProps> = ({
  shots,
  selectedShotId,
  overlays,
  overlaysVisible,
  selectedOverlayId,
  bgm,
  height,
  onHeightChange,
  onSelectShot,
  onReorderShot,
  onToggleOverlaysVisible,
  onSelectOverlay,
  onUpdateOverlay,
  currentTime,
  totalDuration,
  fps,
  isPlaying,
  playbackSpeed,
  onCyclePlaybackSpeed,
  loop,
  onTogglePlay,
  onSeek,
  onStepFrame,
  onToggleLoop,
  onPrevShot,
  onNextShot,
  onJumpStart,
  voiceEnabled,
  sfxEnabled,
  bgmEnabled,
  subtitlesEnabled,
  masterVolume,
  onToggleVoice,
  onToggleSfx,
  onToggleBgm,
  onToggleSubtitles,
  onMasterVolumeChange,
  onResizeShotDuration,
  onSplitAtPlayhead,
  onCycleTransition,
  onAddShot,
  onDuplicateShot,
  onDeleteShot,
  onPauseAndFix,
  locale,
}) => {
  const tracksRef = useRef<HTMLDivElement>(null);
  const [pxPerSec, setPxPerSec] = useState(58);
  const [scrubbing, setScrubbing] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [v1Locked, setV1Locked] = useState(false);
  const [draggingShotId, setDraggingShotId] = useState<string | null>(null);
  const [dropTargetIdx, setDropTargetIdx] = useState<number | null>(null);

  const duckingSegments = useMemo(
    () => (bgm.autoDucking ?? true ? computeBgmDuckingSegments(shots, voiceEnabled) : []),
    [bgm.autoDucking, shots, voiceEnabled]
  );

  const startDragOverlayTiming = (
    e: React.MouseEvent,
    ov: OverlayItem,
    mode: 'move' | 'resize'
  ) => {
    e.stopPropagation();
    onSelectOverlay(ov.id);
    const startX = e.clientX;
    const origStart = ov.startTime;
    const origDur = ov.duration;
    const onMove = (ev: MouseEvent) => {
      const deltaSec = (ev.clientX - startX) / pxPerSec;
      if (mode === 'move') {
        const raw = origStart + deltaSec;
        const nextStart = Math.max(
          0,
          Math.min(
            Math.max(0, totalDuration - 0.5),
            snapEnabled ? Math.round(raw * 2) / 2 : Math.round(raw * 10) / 10
          )
        );
        onUpdateOverlay(ov.id, { startTime: nextStart });
      } else {
        const raw = origDur + deltaSec;
        const nextDur = Math.max(
          0.6,
          Math.min(
            totalDuration,
            snapEnabled ? Math.round(raw * 2) / 2 : Math.round(raw * 10) / 10
          )
        );
        onUpdateOverlay(ov.id, { duration: nextDur });
      }
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const shotOffsets = useMemo(() => {
    let cursor = 0;
    return shots.map((shot) => {
      const start = cursor;
      cursor += shot.duration;
      return { shot, start, end: cursor };
    });
  }, [shots]);

  const timelineWidth = Math.max(760, Math.ceil((totalDuration + 2) * pxPerSec));
  const playheadLeft = currentTime * pxPerSec;

  const fitTimelineToViewport = () => {
    const el = tracksRef.current;
    if (!el || totalDuration <= 0) return;
    const avail = Math.max(300, el.clientWidth - 40);
    setPxPerSec(Math.max(16, Math.min(115, Math.floor(avail / totalDuration))));
  };

  const seekFromClientX = (clientX: number) => {
    const el = tracksRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = clientX - rect.left + el.scrollLeft;
    let nextSec = Math.max(0, Math.min(totalDuration, x / pxPerSec));
    if (snapEnabled) {
      for (const item of shotOffsets) {
        if (Math.abs(nextSec - item.start) < 0.18) {
          nextSec = item.start;
          break;
        }
      }
    }
    onSeek(nextSec);
  };

  const handleRulerMouseDown = (e: React.MouseEvent) => {
    setScrubbing(true);
    seekFromClientX(e.clientX);
    const onMove = (ev: MouseEvent) => seekFromClientX(ev.clientX);
    const onUp = () => {
      setScrubbing(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startResizeDuration = (e: React.MouseEvent, shot: Shot) => {
    if (v1Locked) return;
    e.stopPropagation();
    const startX = e.clientX;
    const startDur = shot.duration;
    const onMove = (ev: MouseEvent) => {
      const deltaSec = (ev.clientX - startX) / pxPerSec;
      const clamped = Math.max(1, Math.min(30, Math.round((startDur + deltaSec) * 2) / 2));
      onResizeShotDuration(shot.id, clamped);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startDragTimelineHeight = (e: React.MouseEvent) => {
    if (collapsed) return;
    e.preventDefault();
    const startY = e.clientY;
    const startH = height;
    const onMove = (ev: MouseEvent) => {
      const next = Math.max(176, Math.min(380, startH + (startY - ev.clientY)));
      onHeightChange(next);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const rulerTicks = useMemo(() => {
    const ticks: number[] = [];
    const maxSec = Math.ceil(totalDuration + 2);
    const step = totalDuration > 300 ? 30 : totalDuration > 90 ? 10 : pxPerSec < 32 ? 2 : 1;
    for (let s = 0; s <= maxSec; s += step) ticks.push(s);
    return ticks;
  }, [totalDuration, pxPerSec]);

  // Real Web Audio AnalyserNode stereo VU meter with broadcast ballistic smoothing
  const [vuLevels, setVuLevels] = useState<{ left: number; right: number }>({ left: 0, right: 0 });

  useEffect(() => {
    let rafId = 0;
    let active = true;
    const poll = () => {
      if (!active) return;
      const sample = isPlaying && masterVolume > 0.01
        ? studioAudio.getStereoLevels()
        : { left: 0, right: 0, peakDb: -96 };
      setVuLevels((prev) => {
        const smooth = (curr: number, target: number) => {
          const next = target > curr ? curr + (target - curr) * 0.55 : curr * 0.82 + target * 0.18;
          return next < 0.8 ? 0 : Math.min(100, next);
        };
        const left = smooth(prev.left, sample.left);
        const right = smooth(prev.right, sample.right);
        if (Math.abs(left - prev.left) < 0.3 && Math.abs(right - prev.right) < 0.3) {
          return prev;
        }
        return { left, right };
      });
      if (isPlaying || vuLevels.left > 0.5 || vuLevels.right > 0.5) {
        rafId = window.requestAnimationFrame(poll);
      }
    };

    if (isPlaying) {
      rafId = window.requestAnimationFrame(poll);
    } else {
      setVuLevels({ left: 0, right: 0 });
    }

    return () => {
      active = false;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isPlaying, masterVolume]);

  const vuLevelL = Math.max(3, vuLevels.left);
  const vuLevelR = Math.max(3, vuLevels.right);

  return (
    <section
      style={{ height: collapsed ? 44 : height }}
      className="shrink-0 sr-timeline-shell flex flex-col select-none z-20 relative"
    >
      {/* Top Vertical Resize Handle (Premiere / CapCut style) */}
      {!collapsed && (
        <div
          onMouseDown={startDragTimelineHeight}
          title="Drag to resize timeline height"
          className="absolute -top-1 inset-x-0 h-2 cursor-ns-resize hover:bg-[#E5A93B]/45 z-30 transition-colors"
        />
      )}

      {/* NLE Transport & Editing Toolbar */}
      <div className="h-11 shrink-0 px-3 border-b sr-anodized-deck flex items-center justify-between gap-2">
        {/* Left: NLE Razor Split / Edit Tools */}
        <div className="flex items-center gap-1">
          <button
            onClick={onSplitAtPlayhead}
            disabled={shots.length === 0}
            title="Split Clip at Playhead (S)"
            className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-white/[0.05] hover:bg-white/[0.11] text-[#E8EBF1] border border-white/[0.08] disabled:opacity-35 disabled:pointer-events-none"
          >
            <Scissors className="w-3.5 h-3.5 text-[#E5A93B]" />
            <span className="hidden lg:inline">Split</span>
          </button>
          <button
            onClick={onAddShot}
            title={t(locale, 'addShot')}
            className="p-1.5 rounded-md text-[#CFD5E0] hover:text-[#E5A93B] hover:bg-white/[0.07]"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => selectedShotId && onDuplicateShot(selectedShotId)}
            disabled={!selectedShotId}
            title="Duplicate Clip"
            className="p-1.5 rounded-md text-[#8E96A4] hover:text-white hover:bg-white/[0.07] disabled:opacity-30 disabled:pointer-events-none"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => selectedShotId && onDeleteShot(selectedShotId)}
            disabled={!selectedShotId || shots.length === 0}
            title="Delete Clip"
            className="p-1.5 rounded-md text-[#8E96A4] hover:text-[#E5484D] hover:bg-white/[0.07] disabled:opacity-30 disabled:pointer-events-none"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setSnapEnabled((v) => !v)}
            title="Magnet Snap to Clip Edges"
            className={`p-1.5 rounded-md transition-colors ${
              snapEnabled
                ? 'bg-[#262013] text-[#E5A93B]'
                : 'text-[#6F7889] hover:text-white hover:bg-white/[0.07]'
            }`}
          >
            <Magnet className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Center: Precision DaVinci / Premiere Transport + Timecode */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={onJumpStart}
            title="Return to Start (Home)"
            className="p-1.5 rounded-md text-[#9BA3B0] hover:text-white hover:bg-white/[0.06]"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onStepFrame(-1)}
            title="Step Back 1 Frame (,)"
            className="hidden sm:flex px-1.5 py-1 rounded text-[10px] font-mono text-[#9BA3B0] hover:text-white hover:bg-white/[0.06]"
          >
            -1f
          </button>
          <button
            onClick={onPrevShot}
            title="Previous Clip"
            className="p-1 rounded-md text-[#9BA3B0] hover:text-white hover:bg-white/[0.06]"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            onClick={onTogglePlay}
            disabled={shots.length === 0}
            title={`${isPlaying ? t(locale, 'pause') : t(locale, 'play')} (Space)`}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-semibold text-[12px] disabled:opacity-40 disabled:pointer-events-none ${
              isPlaying
                ? 'bg-[#E5484D] hover:bg-[#F0575C] text-white'
                : 'sr-btn-primary'
            }`}
          >
            {isPlaying ? (
              <Pause className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
            <span>{isPlaying ? t(locale, 'pause') : t(locale, 'play')}</span>
          </button>

          <button
            onClick={onNextShot}
            title="Next Clip"
            className="p-1 rounded-md text-[#9BA3B0] hover:text-white hover:bg-white/[0.06]"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            onClick={() => onStepFrame(1)}
            title="Step Forward 1 Frame (.)"
            className="hidden sm:flex px-1.5 py-1 rounded text-[10px] font-mono text-[#9BA3B0] hover:text-white hover:bg-white/[0.06]"
          >
            +1f
          </button>
          <button
            onClick={onCyclePlaybackSpeed}
            title="Cycle Playback Speed"
            className="hidden md:flex px-1.5 py-1 rounded-md bg-white/[0.05] hover:bg-white/[0.1] font-mono text-[10px] text-[#DCE1EA]"
          >
            {playbackSpeed}x
          </button>
          <button
            onClick={onToggleLoop}
            title={t(locale, 'loop')}
            className={`p-1.5 rounded-md ${
              loop ? 'bg-white/[0.09] text-[#E5A93B]' : 'text-[#747D8E] hover:text-white'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>

          <div className="px-2.5 py-1 rounded-md sr-timecode-well text-[11px] flex items-center gap-1.5">
            <span className="text-[#E5A93B] font-semibold">
              {formatTimecode(currentTime, fps)}
            </span>
            <span className="text-[#4B5361]">/</span>
            <span className="text-[#8B93A1]">{formatTimecode(totalDuration, fps)}</span>
          </div>

          {isPlaying && (
            <button
              onClick={onPauseAndFix}
              className="hidden xl:flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#E5484D]/15 hover:bg-[#E5484D]/25 border border-[#E5484D]/45 text-[#FF9296] text-[10.5px] font-medium"
            >
              <Sparkles className="w-3 h-3" />
              <span>Pause &amp; Fix</span>
            </button>
          )}
        </div>

        {/* Right: Live Stereo VU Meter, Master Volume, Fit/Zoom & Collapse */}
        <div className="flex items-center gap-2">
          {/* DaVinci / Premiere Live Stereo VU Meter */}
          <div
            title="Stereo Master Audio Level (L / R)"
            className="hidden xl:flex flex-col gap-0.5 w-14 px-1.5 py-1 rounded sr-timecode-well"
          >
            <div className="h-1.5 w-full bg-white/[0.06] rounded-full overflow-hidden">
              <div
                style={{ width: `${Math.min(100, vuLevelL)}%` }}
                className="h-full sr-vu-fill transition-all duration-75"
              />
            </div>
            <div className="h-1.5 w-full bg-white/[0.06] rounded-full overflow-hidden">
              <div
                style={{ width: `${Math.min(100, vuLevelR)}%` }}
                className="h-full sr-vu-fill transition-all duration-75"
              />
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-1.5">
            <button
              onClick={() => onMasterVolumeChange(masterVolume > 0 ? 0 : 0.85)}
              className="text-[#8F97A6] hover:text-white"
            >
              {masterVolume <= 0.01 ? (
                <VolumeX className="w-3.5 h-3.5 text-[#E5484D]" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={masterVolume}
              onChange={(e) => onMasterVolumeChange(parseFloat(e.target.value))}
              className="studio-slider w-12"
            />
          </div>

          {!collapsed && (
            <div className="hidden md:flex items-center gap-1 pl-1.5 border-l border-white/[0.08]">
              <button
                onClick={fitTimelineToViewport}
                title="Fit Entire Timeline"
                className="p-1 rounded text-[#8B93A1] hover:text-[#E5A93B]"
              >
                <Maximize2 className="w-3 h-3" />
              </button>
              <input
                type="range"
                min={20}
                max={120}
                value={pxPerSec}
                onChange={(e) => setPxPerSec(Number(e.target.value))}
                className="studio-slider w-16"
              />
            </div>
          )}

          <button
            onClick={() => setCollapsed((v) => !v)}
            title={collapsed ? 'Expand Timeline' : 'Collapse Timeline'}
            className="p-1.5 rounded-md text-[#8B93A1] hover:text-white hover:bg-white/[0.08]"
          >
            {collapsed ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* 5-Track Pro NLE Multi-Track Area */}
      {!collapsed && (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Track Control Headers (with M / Lock toggles like Premiere & DaVinci) */}
          <div className="w-36 shrink-0 bg-[#11141B] border-r border-white/[0.07] flex flex-col text-[10.5px] overflow-y-auto">
            <div className="h-6 shrink-0 border-b border-white/[0.06] px-2.5 flex items-center justify-between text-[9.5px] font-mono text-[#626B7A]">
              <span>TRACKS</span>
              <span>{fps} FPS</span>
            </div>

            {/* V2 Overlay Header */}
            <div className="h-[26px] shrink-0 border-b border-white/[0.05] px-2 flex items-center justify-between text-[#C5ACF9]">
              <div className="flex items-center gap-1.5 min-w-0">
                <Layers className="w-3 h-3 shrink-0" />
                <span className="truncate text-[10px]">V2 Overlay</span>
              </div>
              <button
                onClick={onToggleOverlaysVisible}
                title="Hide/Show V2 Overlays"
                className={`px-1 rounded font-mono text-[9px] font-semibold ${
                  !overlaysVisible ? 'bg-[#E5484D] text-white' : 'text-[#667080] hover:text-white'
                }`}
              >
                M
              </button>
            </div>

            {/* V1 Video Header */}
            <div className="h-[54px] shrink-0 border-b border-white/[0.05] px-2 flex items-center justify-between text-[#DCE1EA]">
              <div className="flex items-center gap-1.5 min-w-0">
                <Film className="w-3.5 h-3.5 text-[#E5A93B] shrink-0" />
                <span className="font-medium truncate">V1 Video</span>
              </div>
              <button
                onClick={() => setV1Locked((v) => !v)}
                title="Lock/Unlock V1 Track"
                className={`p-1 rounded ${v1Locked ? 'text-[#E5A93B]' : 'text-[#5C6575] hover:text-white'}`}
              >
                {v1Locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
              </button>
            </div>

            {/* T1 Captions Header */}
            <div className="h-[24px] shrink-0 border-b border-white/[0.05] px-2 flex items-center justify-between text-[#A2AAB8]">
              <div className="flex items-center gap-1.5 min-w-0">
                <Captions className="w-3 h-3 shrink-0" />
                <span className="truncate text-[10px]">T1 Text</span>
              </div>
              <button
                onClick={onToggleSubtitles}
                title="Mute/Hide Captions"
                className={`px-1 rounded font-mono text-[9px] font-semibold ${
                  !subtitlesEnabled ? 'bg-[#E5484D] text-white' : 'text-[#667080] hover:text-white'
                }`}
              >
                M
              </button>
            </div>

            {/* A1 Voice Header */}
            <div className="h-[32px] shrink-0 border-b border-white/[0.05] px-2 flex items-center justify-between text-[#84C2F5]">
              <div className="flex items-center gap-1.5 min-w-0">
                <Mic className="w-3 h-3 shrink-0" />
                <span className="truncate">A1 Voice</span>
              </div>
              <button
                onClick={onToggleVoice}
                title="Mute Voice Track"
                className={`px-1 rounded font-mono text-[9px] font-semibold ${
                  !voiceEnabled ? 'bg-[#E5484D] text-white' : 'text-[#667080] hover:text-white'
                }`}
              >
                M
              </button>
            </div>

            {/* A2 SFX Header */}
            <div className="h-[28px] shrink-0 border-b border-white/[0.05] px-2 flex items-center justify-between text-[#E5B06B]">
              <div className="flex items-center gap-1.5 min-w-0">
                <Waves className="w-3 h-3 shrink-0" />
                <span className="truncate">A2 SFX</span>
              </div>
              <button
                onClick={onToggleSfx}
                title="Mute SFX Track"
                className={`px-1 rounded font-mono text-[9px] font-semibold ${
                  !sfxEnabled ? 'bg-[#E5484D] text-white' : 'text-[#667080] hover:text-white'
                }`}
              >
                M
              </button>
            </div>

            {/* A3 BGM Music Header */}
            <div className="h-[28px] shrink-0 px-2 flex items-center justify-between text-[#6EE2AF]">
              <div className="flex items-center gap-1.5 min-w-0">
                <Music className="w-3 h-3 shrink-0" />
                <span className="truncate">A3 Music</span>
              </div>
              <button
                onClick={onToggleBgm}
                title="Mute Background Music"
                className={`px-1 rounded font-mono text-[9px] font-semibold ${
                  !bgmEnabled || bgm.muted
                    ? 'bg-[#E5484D] text-white'
                    : 'text-[#667080] hover:text-white'
                }`}
              >
                M
              </button>
            </div>
          </div>

          {/* Scrollable Clips Canvas */}
          <div
            ref={tracksRef}
            className={`flex-1 overflow-x-auto overflow-y-auto relative bg-[#0A0B0E] ${
              scrubbing ? 'cursor-ew-resize' : ''
            }`}
          >
            <div style={{ width: timelineWidth }} className="relative min-h-full">
              {/* Time Ruler */}
              <div
                onMouseDown={handleRulerMouseDown}
                className="h-6 border-b border-white/[0.07] bg-[#12151C] relative cursor-pointer sticky top-0 z-10"
              >
                {rulerTicks.map((sec) => (
                  <div
                    key={sec}
                    style={{ left: sec * pxPerSec }}
                    className="absolute top-0 bottom-0 border-l border-white/[0.09] pl-1 text-[9.5px] font-mono text-[#687182] pointer-events-none"
                  >
                    {sec}s
                  </div>
                ))}
              </div>

              {/* V2 Overlay Track (Stickers, Floating Products, Brand Logos) */}
              <div className="h-[26px] border-b border-white/[0.05] relative">
                {overlays.length === 0 && (
                  <div className="h-full px-2 flex items-center text-[9px] font-mono text-[#4B5364] pointer-events-none">
                    V2 Overlay Track (Add promo stickers, logos, or floating products from Left Rail)
                  </div>
                )}
                {overlays.map((ov) => {
                  const left = ov.startTime * pxPerSec;
                  const width = Math.max(38, ov.duration * pxPerSec - 2);
                  const active = ov.id === selectedOverlayId;
                  return (
                    <div
                      key={ov.id}
                      style={{ left, width }}
                      onMouseDown={(e) => startDragOverlayTiming(e, ov, 'move')}
                      className={`absolute top-0.5 bottom-0.5 rounded px-1.5 flex items-center justify-between gap-1 text-[9.5px] border cursor-grab active:cursor-grabbing overflow-hidden ${
                        !overlaysVisible
                          ? 'bg-white/[0.02] border-white/[0.05] text-[#555C69] opacity-55'
                          : active
                            ? 'bg-[#2C204A] border-[#B794F6] text-[#F5F2FF] z-10'
                            : 'bg-[#1F1834] border-[#5D439B] text-[#D8C7FC] hover:border-[#9B7BF7]'
                      }`}
                    >
                      <span className="truncate font-medium">{ov.label}</span>
                      <div
                        onMouseDown={(e) => startDragOverlayTiming(e, ov, 'resize')}
                        title="Drag edge to adjust overlay duration"
                        className="absolute right-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-[#B794F6]"
                      />
                    </div>
                  );
                })}
              </div>

              {/* V1 Filmstrip Video Track (with Direct Drag-and-Drop Reorder!) */}
              <div className="h-[54px] border-b border-white/[0.05] relative">
                {shots.length === 0 && (
                  <div className="h-full px-3 flex items-center text-[10px] font-mono text-[#5C6575] pointer-events-none">
                    Empty V1 Video Track - Import media, add a shot (+), or generate from Script / UGC Affiliate
                  </div>
                )}
                {shotOffsets.map(({ shot, start }, shotIdx) => {
                  const left = start * pxPerSec;
                  const width = Math.max(44, shot.duration * pxPerSec - 2);
                  const selected = shot.id === selectedShotId;
                  const openNotes = shot.annotations.filter((a) => a.status === 'open').length;
                  const tileCount = Math.max(1, Math.min(8, Math.ceil(width / 68)));
                  const isDropTarget =
                    dropTargetIdx === shotIdx && draggingShotId && draggingShotId !== shot.id;

                  return (
                    <div
                      key={shot.id}
                      draggable={!v1Locked}
                      onDragStart={(e) => {
                        if (v1Locked) {
                          e.preventDefault();
                          return;
                        }
                        setDraggingShotId(shot.id);
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', shot.id);
                      }}
                      onDragOver={(e) => {
                        if (!draggingShotId || v1Locked) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        setDropTargetIdx(shotIdx);
                      }}
                      onDragLeave={() => {
                        if (dropTargetIdx === shotIdx) setDropTargetIdx(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const fromId = draggingShotId || e.dataTransfer.getData('text/plain');
                        if (fromId && fromId !== shot.id) {
                          onReorderShot(fromId, shotIdx);
                        }
                        setDraggingShotId(null);
                        setDropTargetIdx(null);
                      }}
                      onDragEnd={() => {
                        setDraggingShotId(null);
                        setDropTargetIdx(null);
                      }}
                      style={{ left, width }}
                      onClick={() => {
                        onSelectShot(shot.id);
                        onSeek(start + 0.01);
                      }}
                      className={`absolute top-1 bottom-1 rounded-md overflow-hidden cursor-pointer group border transition-all ${
                        draggingShotId === shot.id ? 'opacity-45' : ''
                      } ${
                        isDropTarget
                          ? 'border-l-[3px] border-l-[#E5A93B] border-[#E5A93B]/60'
                          : selected
                            ? 'border-[#E5A93B] ring-1 ring-[#E5A93B]/45 z-10'
                            : 'border-white/[0.11] hover:border-white/[0.28]'
                      }`}
                    >
                      {/* Multi-Frame Filmstrip Tiles (Premiere / CapCut style!) */}
                      <div className="absolute inset-0 flex">
                        {Array.from({ length: tileCount }).map((_, ti) => (
                          <img
                            key={ti}
                            src={shot.mediaUrl}
                            alt=""
                            className="h-full flex-1 min-w-0 object-cover opacity-80 border-r border-black/30 last:border-r-0"
                            draggable={false}
                          />
                        ))}
                      </div>

                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/50 p-1 flex flex-col justify-between">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[9.5px] font-mono font-semibold text-[#F4F6F9] bg-black/65 px-1 rounded">
                            {shot.code}
                          </span>
                          <div className="flex items-center gap-1">
                            {shot.revisions.length > 1 && (
                              <span className="text-[8.5px] font-mono px-1 rounded bg-[#34B37E]/30 text-[#6EE2AF] border border-[#34B37E]/50">
                                V{shot.revisions.length}
                              </span>
                            )}
                            {openNotes > 0 && (
                              <span className="text-[8.5px] font-mono px-1 rounded bg-[#E5484D] text-white">
                                {openNotes}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-1 text-[9.5px]">
                          <span className="truncate text-[#E6EAF0] font-medium">{shot.title}</span>
                          <span className="font-mono text-[#AEB6C4] shrink-0">
                            {shot.duration.toFixed(1)}s
                          </span>
                        </div>
                      </div>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          const nextIdx =
                            (TRANSITION_ORDER.indexOf(shot.transition) + 1) %
                            TRANSITION_ORDER.length;
                          onCycleTransition(shot.id, TRANSITION_ORDER[nextIdx]);
                        }}
                        title={`Transition: ${shot.transition}`}
                        className="absolute left-0 top-1/2 -translate-y-1/2 px-1 py-0.5 text-[8px] font-mono bg-black/85 text-[#D5DAE4] hover:text-[#E5A93B] opacity-0 group-hover:opacity-100"
                      >
                        {shot.transition === 'cut'
                          ? 'CUT'
                          : shot.transition === 'dissolve'
                            ? 'XFD'
                            : 'BLK'}
                      </button>

                      {!v1Locked && (
                        <div
                          draggable={false}
                          onDragStart={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                          }}
                          onMouseDown={(e) => startResizeDuration(e, shot)}
                          title="Drag edge to trim clip duration"
                          className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-[#E5A93B]/75"
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* T1 Captions Track */}
              <div className="h-[24px] border-b border-white/[0.05] relative">
                {shotOffsets.map(({ shot, start }) => {
                  if (!shot.subtitle.trim()) return null;
                  const left = start * pxPerSec;
                  const width = Math.max(40, shot.duration * pxPerSec - 2);
                  return (
                    <div
                      key={`cc-${shot.id}`}
                      style={{ left, width }}
                      onClick={() => onSelectShot(shot.id)}
                      className={`absolute top-0.5 bottom-0.5 rounded px-1.5 flex items-center text-[9.5px] truncate border cursor-pointer ${
                        subtitlesEnabled
                          ? 'bg-[#221F18] border-[#4A3F25] text-[#F2D58F]'
                          : 'bg-white/[0.02] border-white/[0.05] text-[#555C69]'
                      }`}
                    >
                      {shot.subtitle}
                    </div>
                  );
                })}
              </div>

              {/* A1 Voice Track with Rendered Waveform Bars */}
              <div className="h-[32px] border-b border-white/[0.05] relative">
                {shotOffsets.map(({ shot, start }) => {
                  if (!shot.voice.text.trim()) return null;
                  const left = start * pxPerSec;
                  const width = Math.max(40, shot.duration * pxPerSec - 2);
                  return (
                    <div
                      key={`vo-${shot.id}`}
                      style={{ left, width }}
                      onClick={() => {
                        onSelectShot(shot.id);
                        onSeek(start + 0.01);
                      }}
                      className={`absolute top-1 bottom-1 rounded-md px-2 flex items-center border cursor-pointer overflow-hidden ${
                        voiceEnabled
                          ? 'bg-[#102234] border-[#224A70] text-[#B6DCFA]'
                          : 'bg-white/[0.03] border-white/[0.06] text-[#5B6372] opacity-55'
                      }`}
                    >
                      <WaveformBars
                        seed={shot.seed}
                        count={Math.floor(width / 5)}
                        color="#5BB2F5"
                        audioUrl={shot.voice.audioUrl}
                      />
                      <div className="relative z-10 min-w-0 truncate text-[9.5px]">
                        <span className="font-mono font-semibold text-[#75C2FA] mr-1">
                          {shot.voice.speakerName}:
                        </span>
                        <span>{shot.voice.text}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* A2 SFX Track with Waveform Bars */}
              <div className="h-[28px] border-b border-white/[0.05] relative">
                {shotOffsets.map(({ shot, start }) => {
                  if (shot.sfx.preset === 'none' && !shot.sfx.audioUrl) return null;
                  const left = start * pxPerSec;
                  const width = Math.max(40, shot.duration * pxPerSec - 2);
                  return (
                    <div
                      key={`sfx-${shot.id}`}
                      style={{ left, width }}
                      onClick={() => {
                        onSelectShot(shot.id);
                        onSeek(start + 0.01);
                      }}
                      className={`absolute top-1 bottom-1 rounded-md px-2 flex items-center border cursor-pointer overflow-hidden ${
                        sfxEnabled
                          ? 'bg-[#261D12] border-[#4E391F] text-[#EBB87B]'
                          : 'bg-white/[0.03] border-white/[0.06] text-[#5B6372] opacity-55'
                      }`}
                    >
                      <WaveformBars
                        seed={shot.seed + 77}
                        count={Math.floor(width / 6)}
                        color="#E5A93B"
                        audioUrl={shot.sfx.audioUrl}
                      />
                      <span className="relative z-10 truncate text-[9.5px] font-mono">
                        {SFX_PRESET_LABELS[shot.sfx.preset]}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* A3 Continuous Background Music (BGM) Track with Visual Auto-Ducking Dips */}
              <div className="h-[28px] relative">
                {bgm.preset !== 'none' && (
                  <div
                    style={{ left: 0, width: Math.max(120, totalDuration * pxPerSec) }}
                    className={`absolute top-1 bottom-1 rounded-md px-2 flex items-center justify-between border overflow-hidden ${
                      bgmEnabled && !bgm.muted
                        ? 'bg-[#10261D] border-[#245743] text-[#84EBC0]'
                        : 'bg-white/[0.03] border-white/[0.06] text-[#5B6372] opacity-55'
                    }`}
                  >
                    <WaveformBars
                      seed={99102}
                      count={Math.floor((totalDuration * pxPerSec) / 6)}
                      color="#34B37E"
                      audioUrl={bgm.audioUrl}
                    />
                    {bgmEnabled &&
                      !bgm.muted &&
                      duckingSegments.map((seg) => (
                        <div
                          key={`duck-${seg.shotId}`}
                          style={{
                            left: seg.start * pxPerSec,
                            width: Math.max(12, (seg.end - seg.start) * pxPerSec),
                          }}
                          title="Auto-Ducking active while A1 Voice speaks"
                          className="absolute inset-y-0 bg-black/35 border-t border-dashed border-[#6EE2AF]/45 pointer-events-none"
                        />
                      ))}
                    <div className="relative z-10 flex items-center gap-2 min-w-0">
                      <span className="font-mono text-[9.5px] truncate">
                        BGM: {bgm.title} ({Math.round(bgm.volume * 100)}%)
                      </span>
                      {(bgm.autoDucking ?? true) && (
                        <span className="px-1 rounded bg-[#18382B] border border-[#34B37E]/50 font-mono text-[8px] text-[#6EE2AF] shrink-0">
                          AUTO-DUCK
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Active Playhead Needle */}
              <div
                style={{ left: playheadLeft }}
                className="absolute top-0 bottom-0 w-[1.5px] bg-[#E5A93B] pointer-events-none z-20 shadow-[0_0_8px_rgba(229,169,59,0.65)]"
              >
                <div className="w-2.5 h-2.5 bg-[#E5A93B] -translate-x-[4px] rotate-45 -mt-1 rounded-[1px]" />
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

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
    <div className="w-full h-full flex items-end justify-between gap-[1px] px-1.5 opacity-60 pointer-events-none overflow-hidden">
      {bars.map((h, i) => (
        <span
          key={i}
          style={{ height: `${Math.max(12, h)}%`, backgroundColor: color }}
          className="w-[1.5px] rounded-t-[1px] shrink-0"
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
      {/* Top Vertical Resize Handle */}
      {!collapsed && (
        <div
          onMouseDown={startDragTimelineHeight}
          title="Drag to resize timeline height"
          className="absolute -top-1 inset-x-0 h-2 cursor-ns-resize hover:bg-white/20 z-30 transition-colors"
        />
      )}

      {/* Flush 38px Monochrome Cinema Transport Bar */}
      <div className="h-[38px] shrink-0 px-3 sr-timeline-transport flex items-center justify-between gap-2">
        {/* Left: Minimal NLE Edit Tools */}
        <div className="flex items-center gap-0.5">
          <button
            onClick={onSplitAtPlayhead}
            disabled={shots.length === 0}
            title="Split Clip at Playhead (S)"
            className="flex items-center gap-1 px-2 py-1 rounded text-[11px] text-[#B8B8C0] hover:text-[#FFFFFF] hover:bg-white/[0.06] disabled:opacity-30 disabled:pointer-events-none transition-colors"
          >
            <Scissors className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Split</span>
          </button>
          <button
            onClick={onAddShot}
            title={t(locale, 'addShot')}
            className="p-1.5 rounded sr-btn-ghost"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => selectedShotId && onDuplicateShot(selectedShotId)}
            disabled={!selectedShotId}
            title="Duplicate Clip"
            className="p-1.5 rounded sr-btn-ghost disabled:opacity-25 disabled:pointer-events-none"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => selectedShotId && onDeleteShot(selectedShotId)}
            disabled={!selectedShotId || shots.length === 0}
            title="Delete Clip"
            className="p-1.5 rounded text-[#7A7A84] hover:text-[#E06C6C] hover:bg-white/[0.05] disabled:opacity-25 disabled:pointer-events-none"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setSnapEnabled((v) => !v)}
            title="Magnet Snap to Clip Edges"
            className={`p-1.5 rounded transition-colors ${
              snapEnabled
                ? 'bg-[#222227] text-[#ECECEF]'
                : 'text-[#64646D] hover:text-[#ECECEF] hover:bg-white/[0.05]'
            }`}
          >
            <Magnet className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Center: Clean Broadcast Transport + Circular Monochrome Play + Tabular SMPTE */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={onJumpStart}
            title="Return to Start (Home)"
            className="p-1 rounded sr-btn-ghost"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onStepFrame(-1)}
            title="Step Back 1 Frame (,)"
            className="hidden sm:flex px-1.5 py-0.5 rounded sr-tabular text-[10px] sr-btn-ghost"
          >
            -1f
          </button>
          <button
            onClick={onPrevShot}
            title="Previous Clip"
            className="p-1 rounded sr-btn-ghost"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            onClick={onTogglePlay}
            disabled={shots.length === 0}
            title={`${isPlaying ? t(locale, 'pause') : t(locale, 'play')} (Space)`}
            className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors disabled:opacity-30 disabled:pointer-events-none ${
              isPlaying
                ? 'bg-[#DC3E3E] hover:bg-[#EA4D4D] text-white'
                : 'bg-[#ECECEF] hover:bg-white text-[#0A0A0B]'
            }`}
          >
            {isPlaying ? (
              <Pause className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current translate-x-[0.5px]" />
            )}
          </button>

          <button
            onClick={onNextShot}
            title="Next Clip"
            className="p-1 rounded sr-btn-ghost"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            onClick={() => onStepFrame(1)}
            title="Step Forward 1 Frame (.)"
            className="hidden sm:flex px-1.5 py-0.5 rounded sr-tabular text-[10px] sr-btn-ghost"
          >
            +1f
          </button>
          <button
            onClick={onCyclePlaybackSpeed}
            title="Cycle Playback Speed"
            className="hidden md:flex px-1.5 py-0.5 rounded sr-tabular text-[10px] text-[#9A9AA3] hover:text-[#ECECEF] hover:bg-white/[0.05]"
          >
            {playbackSpeed}x
          </button>
          <button
            onClick={onToggleLoop}
            title={t(locale, 'loop')}
            className={`p-1 rounded transition-colors ${
              loop ? 'bg-[#222227] text-[#ECECEF]' : 'text-[#6A6A73] hover:text-[#ECECEF]'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>

          <div className="pl-2.5 ml-1 border-l border-[#232327] sr-timecode-well text-[12px] flex items-center gap-1.5">
            <span className="text-[#F2F2F4] font-medium">
              {formatTimecode(currentTime, fps)}
            </span>
            <span className="text-[#45454D]">/</span>
            <span className="text-[#72727B] text-[11px]">{formatTimecode(totalDuration, fps)}</span>
          </div>

          {isPlaying && (
            <button
              onClick={onPauseAndFix}
              className="hidden xl:flex items-center gap-1 ml-2 px-2 py-0.5 rounded bg-[#2A181A] hover:bg-[#381F22] border border-[#5C2B30] text-[#EA8A8E] text-[10.5px] font-medium"
            >
              <Sparkles className="w-3 h-3" />
              <span>Pause &amp; Fix</span>
            </button>
          )}
        </div>

        {/* Right: Stereo VU Meter, Master Volume, Zoom & Collapse */}
        <div className="flex items-center gap-2.5">
          <div
            title="Stereo Master Audio Level (L / R)"
            className="hidden xl:flex flex-col gap-[3px] w-14 px-1.5 py-1 rounded sr-vu-well"
          >
            <div className="h-[3px] w-full bg-[#1E1E22] overflow-hidden">
              <div
                style={{ width: `${Math.min(100, vuLevelL)}%` }}
                className="h-full sr-vu-fill transition-all duration-75"
              />
            </div>
            <div className="h-[3px] w-full bg-[#1E1E22] overflow-hidden">
              <div
                style={{ width: `${Math.min(100, vuLevelR)}%` }}
                className="h-full sr-vu-fill transition-all duration-75"
              />
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-1.5">
            <button
              onClick={() => onMasterVolumeChange(masterVolume > 0 ? 0 : 0.85)}
              className="text-[#7A7A84] hover:text-[#ECECEF]"
            >
              {masterVolume <= 0.01 ? (
                <VolumeX className="w-3.5 h-3.5 text-[#DC3E3E]" />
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
              className="sr-fader w-12"
            />
          </div>

          {!collapsed && (
            <div className="hidden md:flex items-center gap-1.5 pl-2 border-l border-[#232327]">
              <button
                onClick={fitTimelineToViewport}
                title="Fit Entire Timeline"
                className="p-1 rounded text-[#7A7A84] hover:text-[#ECECEF]"
              >
                <Maximize2 className="w-3 h-3" />
              </button>
              <input
                type="range"
                min={20}
                max={120}
                value={pxPerSec}
                onChange={(e) => setPxPerSec(Number(e.target.value))}
                className="sr-fader w-16"
              />
            </div>
          )}

          <button
            onClick={() => setCollapsed((v) => !v)}
            title={collapsed ? 'Expand Timeline' : 'Collapse Timeline'}
            className="p-1 rounded sr-btn-ghost"
          >
            {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* 6-Track Neutral Darkroom Multi-Track Area */}
      {!collapsed && (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Clean Monochrome Track Headers with 3px Left Accent Strips */}
          <div className="w-[106px] shrink-0 bg-[#121214] border-r border-[#232327] flex flex-col text-[10.5px] overflow-y-auto">
            <div className="h-6 shrink-0 border-b border-[#232327] px-2.5 flex items-center justify-between sr-tabular text-[9px] text-[#5C5C65]">
              <span>TRACK</span>
              <span>{fps}P</span>
            </div>

            {/* V2 Overlay */}
            <div className="h-[26px] shrink-0 sr-track-header sr-track-accent-v2 px-2.5 flex items-center justify-between">
              <span className="sr-tabular text-[10.5px] font-medium text-[#D6D6DC]">V2</span>
              <button
                onClick={onToggleOverlaysVisible}
                title="Mute/Hide V2 Overlays"
                className={`px-1 rounded sr-tabular text-[9px] ${
                  !overlaysVisible ? 'bg-[#DC3E3E] text-white' : 'text-[#5C5C65] hover:text-[#ECECEF]'
                }`}
              >
                M
              </button>
            </div>

            {/* V1 Video */}
            <div className="h-[52px] shrink-0 sr-track-header sr-track-accent-v1 px-2.5 flex items-center justify-between">
              <span className="sr-tabular text-[10.5px] font-semibold text-[#F0F0F4]">V1</span>
              <button
                onClick={() => setV1Locked((v) => !v)}
                title="Lock/Unlock V1 Track"
                className={`p-0.5 rounded ${v1Locked ? 'text-[#ECECEF]' : 'text-[#5C5C65] hover:text-[#ECECEF]'}`}
              >
                {v1Locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
              </button>
            </div>

            {/* T1 Text */}
            <div className="h-[24px] shrink-0 sr-track-header sr-track-accent-t1 px-2.5 flex items-center justify-between">
              <span className="sr-tabular text-[10.5px] font-medium text-[#C8C8D0]">T1</span>
              <button
                onClick={onToggleSubtitles}
                title="Mute/Hide Captions"
                className={`px-1 rounded sr-tabular text-[9px] ${
                  !subtitlesEnabled ? 'bg-[#DC3E3E] text-white' : 'text-[#5C5C65] hover:text-[#ECECEF]'
                }`}
              >
                M
              </button>
            </div>

            {/* A1 Voice */}
            <div className="h-[34px] shrink-0 sr-track-header sr-track-accent-a1 px-2.5 flex items-center justify-between">
              <span className="sr-tabular text-[10.5px] font-medium text-[#D6D6DC]">A1</span>
              <button
                onClick={onToggleVoice}
                title="Mute Voice Track"
                className={`px-1 rounded sr-tabular text-[9px] ${
                  !voiceEnabled ? 'bg-[#DC3E3E] text-white' : 'text-[#5C5C65] hover:text-[#ECECEF]'
                }`}
              >
                M
              </button>
            </div>

            {/* A2 SFX */}
            <div className="h-[34px] shrink-0 sr-track-header sr-track-accent-a2 px-2.5 flex items-center justify-between">
              <span className="sr-tabular text-[10.5px] font-medium text-[#D6D6DC]">A2</span>
              <button
                onClick={onToggleSfx}
                title="Mute SFX Track"
                className={`px-1 rounded sr-tabular text-[9px] ${
                  !sfxEnabled ? 'bg-[#DC3E3E] text-white' : 'text-[#5C5C65] hover:text-[#ECECEF]'
                }`}
              >
                M
              </button>
            </div>

            {/* A3 Music */}
            <div className="h-[34px] shrink-0 sr-track-header sr-track-accent-a3 px-2.5 flex items-center justify-between">
              <span className="sr-tabular text-[10.5px] font-medium text-[#D6D6DC]">A3</span>
              <button
                onClick={onToggleBgm}
                title="Mute Background Music"
                className={`px-1 rounded sr-tabular text-[9px] ${
                  !bgmEnabled || bgm.muted
                    ? 'bg-[#DC3E3E] text-white'
                    : 'text-[#5C5C65] hover:text-[#ECECEF]'
                }`}
              >
                M
              </button>
            </div>
          </div>

          {/* Scrollable Clips Canvas */}
          <div
            ref={tracksRef}
            className={`flex-1 overflow-x-auto overflow-y-auto relative bg-[#0D0D0F] ${
              scrubbing ? 'cursor-ew-resize' : ''
            }`}
          >
            <div style={{ width: timelineWidth }} className="relative min-h-full">
              {/* Timecode Ruler */}
              <div
                onMouseDown={handleRulerMouseDown}
                className="h-6 sr-timeline-ruler relative cursor-pointer sticky top-0 z-10"
              >
                {rulerTicks.map((sec) => {
                  const mm = String(Math.floor(sec / 60)).padStart(2, '0');
                  const ss = String(sec % 60).padStart(2, '0');
                  return (
                    <div
                      key={sec}
                      style={{ left: sec * pxPerSec }}
                      className="absolute top-0 bottom-0 border-l border-[#26262C] pl-1.5 flex items-center text-[9px] text-[#666670] pointer-events-none"
                    >
                      00:{mm}:{ss}
                    </div>
                  );
                })}
              </div>

              {/* V2 Overlay Track */}
              <div className="h-[26px] sr-track-lane relative">
                {overlays.map((ov) => {
                  const left = ov.startTime * pxPerSec;
                  const width = Math.max(42, ov.duration * pxPerSec - 2);
                  const active = ov.id === selectedOverlayId;
                  return (
                    <div
                      key={ov.id}
                      style={{ left, width }}
                      onMouseDown={(e) => startDragOverlayTiming(e, ov, 'move')}
                      className={`absolute top-0.5 bottom-0.5 px-2 flex items-center justify-between gap-1 text-[9.5px] cursor-grab active:cursor-grabbing overflow-hidden ${
                        !overlaysVisible
                          ? 'sr-clip-block text-[#5A5A63] opacity-45'
                          : active
                            ? 'sr-clip-block sr-clip-block-active text-[#F2F2F4] z-10'
                            : 'sr-clip-block text-[#C8C8D0]'
                      }`}
                    >
                      <span className="truncate sr-tabular">{ov.label}</span>
                      <div
                        onMouseDown={(e) => startDragOverlayTiming(e, ov, 'resize')}
                        title="Drag edge to adjust overlay duration"
                        className="absolute right-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-white/40"
                      />
                    </div>
                  );
                })}
              </div>

              {/* V1 Filmstrip Video Track */}
              <div className="h-[52px] sr-track-lane relative">
                {shots.length === 0 && (
                  <div className="h-full px-3 flex items-center sr-tabular text-[10px] text-[#4E4E57] pointer-events-none">
                    EMPTY REEL - IMPORT MEDIA OR ADD SHOT SLATE
                  </div>
                )}
                {shotOffsets.map(({ shot, start }, shotIdx) => {
                  const left = start * pxPerSec;
                  const width = Math.max(48, shot.duration * pxPerSec - 2);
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
                      className={`absolute top-1 bottom-1 rounded-[3px] overflow-hidden cursor-pointer group border transition-colors ${
                        draggingShotId === shot.id ? 'opacity-45' : ''
                      } ${
                        isDropTarget
                          ? 'border-l-[2px] border-l-[#ECECEF] border-[#4A4A54]'
                          : selected
                            ? 'border-[#ECECEF] z-10'
                            : 'border-[#2E2E35] hover:border-[#4D4D58]'
                      }`}
                    >
                      <div className="absolute inset-0 flex bg-[#161619]">
                        {Array.from({ length: tileCount }).map((_, ti) => (
                          <img
                            key={ti}
                            src={shot.mediaUrl}
                            alt=""
                            className="h-full flex-1 min-w-0 object-cover opacity-55 border-r border-black/40 last:border-r-0"
                            draggable={false}
                          />
                        ))}
                      </div>

                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/65 px-1.5 py-1 flex flex-col justify-between">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[9.5px] sr-tabular font-medium text-[#ECECEF]">
                            {shot.code}
                          </span>
                          <div className="flex items-center gap-1">
                            {shot.revisions.length > 1 && (
                              <span className="text-[8.5px] sr-tabular px-1 rounded bg-black/70 text-[#B8B8C0]">
                                V{shot.revisions.length}
                              </span>
                            )}
                            {openNotes > 0 && (
                              <span className="text-[8.5px] sr-tabular px-1 rounded bg-[#DC3E3E] text-white">
                                {openNotes}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-1 text-[9.5px]">
                          <span className="truncate text-[#C8C8D0]">{shot.title}</span>
                          <span className="sr-tabular text-[#8A8A93] shrink-0">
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
                        className="absolute left-0 top-1/2 -translate-y-1/2 px-1 py-0.5 text-[8px] sr-tabular bg-black/85 text-[#D2D2D8] hover:text-white opacity-0 group-hover:opacity-100"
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
                          className="absolute right-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-white/60"
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* T1 Captions Track */}
              <div className="h-[24px] sr-track-lane relative">
                {shotOffsets.map(({ shot, start }) => {
                  if (!shot.subtitle.trim()) return null;
                  const left = start * pxPerSec;
                  const width = Math.max(40, shot.duration * pxPerSec - 2);
                  return (
                    <div
                      key={`cc-${shot.id}`}
                      style={{ left, width }}
                      onClick={() => onSelectShot(shot.id)}
                      className={`absolute top-0.5 bottom-0.5 px-2 flex items-center text-[9.5px] truncate cursor-pointer sr-clip-block ${
                        subtitlesEnabled ? 'text-[#D4D4DA]' : 'text-[#55555E] opacity-45'
                      }`}
                    >
                      {shot.subtitle}
                    </div>
                  );
                })}
              </div>

              {/* A1 Voice Track (Clean 2-Row Split: Top Title Bar + Bottom Unobstructed Waveform) */}
              <div className="h-[34px] sr-track-lane relative">
                {shotOffsets.map(({ shot, start }) => {
                  if (!shot.voice.text.trim() && !shot.voice.audioUrl) return null;
                  const left = start * pxPerSec;
                  const width = Math.max(48, shot.duration * pxPerSec - 2);
                  return (
                    <div
                      key={`vo-${shot.id}`}
                      style={{ left, width }}
                      onClick={() => {
                        onSelectShot(shot.id);
                        onSeek(start + 0.01);
                      }}
                      className={`absolute top-0.5 bottom-0.5 flex flex-col justify-between cursor-pointer overflow-hidden sr-clip-block ${
                        voiceEnabled ? 'text-[#D8D8DF]' : 'text-[#5A5A63] opacity-45'
                      }`}
                    >
                      <div className="px-1.5 pt-0.5 text-[9px] sr-tabular truncate leading-tight">
                        <span className="text-[#8E8E98] mr-1">
                          {shot.voice.speakerName || 'VO'}:
                        </span>
                        <span>{shot.voice.text || 'Recorded Audio'}</span>
                      </div>
                      <div className="h-[13px] w-full shrink-0">
                        <WaveformBars
                          seed={shot.seed}
                          count={Math.floor(width / 4)}
                          color="#7EB598"
                          audioUrl={shot.voice.audioUrl}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* A2 SFX Track (Clean 2-Row Split: Top Label + Bottom Unobstructed Waveform) */}
              <div className="h-[34px] sr-track-lane relative">
                {shotOffsets.map(({ shot, start }) => {
                  if (shot.sfx.preset === 'none' && !shot.sfx.audioUrl) return null;
                  const left = start * pxPerSec;
                  const width = Math.max(48, shot.duration * pxPerSec - 2);
                  return (
                    <div
                      key={`sfx-${shot.id}`}
                      style={{ left, width }}
                      onClick={() => {
                        onSelectShot(shot.id);
                        onSeek(start + 0.01);
                      }}
                      className={`absolute top-0.5 bottom-0.5 flex flex-col justify-between cursor-pointer overflow-hidden sr-clip-block ${
                        sfxEnabled ? 'text-[#C8C8D0]' : 'text-[#5A5A63] opacity-45'
                      }`}
                    >
                      <div className="px-1.5 pt-0.5 text-[9px] sr-tabular truncate leading-tight">
                        {SFX_PRESET_LABELS[shot.sfx.preset]}
                      </div>
                      <div className="h-[13px] w-full shrink-0">
                        <WaveformBars
                          seed={shot.seed + 77}
                          count={Math.floor(width / 4)}
                          color="#8E8E98"
                          audioUrl={shot.sfx.audioUrl}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* A3 Music Track (Clean 2-Row Split + Subtle Auto-Duck Envelope) */}
              <div className="h-[34px] sr-track-lane relative">
                {bgm.preset !== 'none' && (
                  <div
                    style={{ left: 0, width: Math.max(120, totalDuration * pxPerSec) }}
                    className={`absolute top-0.5 bottom-0.5 flex flex-col justify-between overflow-hidden sr-clip-block ${
                      bgmEnabled && !bgm.muted ? 'text-[#C8C8D0]' : 'text-[#5A5A63] opacity-45'
                    }`}
                  >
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
                          className="absolute inset-y-0 sr-duck-envelope pointer-events-none"
                        />
                      ))}
                    <div className="relative z-10 px-1.5 pt-0.5 flex items-center gap-2 text-[9px] sr-tabular leading-tight">
                      <span className="truncate">
                        BGM: {bgm.title} ({Math.round(bgm.volume * 100)}%)
                      </span>
                      {(bgm.autoDucking ?? true) && (
                        <span className="text-[8px] text-[#8E8E98] shrink-0">AUTO-DUCK</span>
                      )}
                    </div>
                    <div className="h-[13px] w-full shrink-0">
                      <WaveformBars
                        seed={99102}
                        count={Math.floor((totalDuration * pxPerSec) / 5)}
                        color="#7D7D87"
                        audioUrl={bgm.audioUrl}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Broadcast Crimson Playhead Needle */}
              <div
                style={{ left: playheadLeft }}
                className="absolute top-0 bottom-0 sr-playhead-needle pointer-events-none z-20"
              >
                <div className="sr-playhead-cap -translate-x-[3.75px]" />
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

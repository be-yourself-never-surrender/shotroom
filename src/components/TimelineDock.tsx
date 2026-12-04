import React, { useMemo, useRef, useState } from 'react';
import {
  Captions,
  ChevronLeft,
  ChevronRight,
  Copy,
  Film,
  Mic,
  Pause,
  Play,
  Plus,
  Repeat,
  SkipBack,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import type { Locale, Shot, TransitionType } from '../types/studio';
import { formatTimecode } from '../lib/continuityEngine';
import { SFX_PRESET_LABELS } from '../lib/foleyAudio';
import { t } from '../lib/i18n';

interface TimelineDockProps {
  shots: Shot[];
  selectedShotId: string;
  onSelectShot: (shotId: string) => void;
  currentTime: number;
  totalDuration: number;
  fps: 24 | 30;
  isPlaying: boolean;
  loop: boolean;
  onTogglePlay: () => void;
  onSeek: (timeSec: number) => void;
  onToggleLoop: () => void;
  onPrevShot: () => void;
  onNextShot: () => void;
  onJumpStart: () => void;
  voiceEnabled: boolean;
  sfxEnabled: boolean;
  subtitlesEnabled: boolean;
  masterVolume: number;
  onToggleVoice: () => void;
  onToggleSfx: () => void;
  onToggleSubtitles: () => void;
  onMasterVolumeChange: (vol: number) => void;
  onResizeShotDuration: (shotId: string, duration: number) => void;
  onCycleTransition: (shotId: string, next: TransitionType) => void;
  onAddShot: () => void;
  onDuplicateShot: (shotId: string) => void;
  onDeleteShot: (shotId: string) => void;
  onPauseAndFix: () => void;
  locale: Locale;
}

const TRANSITION_ORDER: TransitionType[] = ['cut', 'dissolve', 'fade-black'];

export const TimelineDock: React.FC<TimelineDockProps> = ({
  shots,
  selectedShotId,
  onSelectShot,
  currentTime,
  totalDuration,
  fps,
  isPlaying,
  loop,
  onTogglePlay,
  onSeek,
  onToggleLoop,
  onPrevShot,
  onNextShot,
  onJumpStart,
  voiceEnabled,
  sfxEnabled,
  subtitlesEnabled,
  masterVolume,
  onToggleVoice,
  onToggleSfx,
  onToggleSubtitles,
  onMasterVolumeChange,
  onResizeShotDuration,
  onCycleTransition,
  onAddShot,
  onDuplicateShot,
  onDeleteShot,
  onPauseAndFix,
  locale,
}) => {
  const tracksRef = useRef<HTMLDivElement>(null);
  const [pxPerSec, setPxPerSec] = useState(56);
  const [scrubbing, setScrubbing] = useState(false);

  const shotOffsets = useMemo(() => {
    let cursor = 0;
    return shots.map((shot) => {
      const start = cursor;
      cursor += shot.duration;
      return { shot, start, end: cursor };
    });
  }, [shots]);

  const timelineWidth = Math.max(720, Math.ceil((totalDuration + 2) * pxPerSec));
  const playheadLeft = currentTime * pxPerSec;

  const seekFromClientX = (clientX: number) => {
    const el = tracksRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = clientX - rect.left + el.scrollLeft;
    const nextSec = Math.max(0, Math.min(totalDuration, x / pxPerSec));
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
    e.stopPropagation();
    const startX = e.clientX;
    const startDur = shot.duration;
    const onMove = (ev: MouseEvent) => {
      const deltaSec = (ev.clientX - startX) / pxPerSec;
      const clamped = Math.max(1.5, Math.min(15, Math.round((startDur + deltaSec) * 2) / 2));
      onResizeShotDuration(shot.id, clamped);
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
    for (let s = 0; s <= maxSec; s += 1) ticks.push(s);
    return ticks;
  }, [totalDuration]);

  return (
    <section className="h-[224px] shrink-0 bg-[#111317] border-t border-[#232730] flex flex-col select-none z-20">
      {/* Transport Bar directly beneath Canvas */}
      <div className="h-10 shrink-0 px-3 border-b border-[#21252E] bg-[#14171D] flex items-center justify-between gap-3">
        {/* Left: Playback Transport */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={onJumpStart}
            title="Start (Home)"
            className="p-1.5 rounded text-[#9BA3B0] hover:text-[#F0F2F5] hover:bg-[#20242E]"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onPrevShot}
            title="Previous Shot (Left Arrow)"
            className="p-1.5 rounded text-[#9BA3B0] hover:text-[#F0F2F5] hover:bg-[#20242E]"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            onClick={onTogglePlay}
            title={`${isPlaying ? t(locale, 'pause') : t(locale, 'play')} (Space)`}
            className={`flex items-center gap-1.5 px-3 py-1 rounded font-medium text-[12px] transition-colors ${
              isPlaying
                ? 'bg-[#E5484D] hover:bg-[#EE585D] text-white'
                : 'bg-[#E5A93B] hover:bg-[#EEB64D] text-[#0B0C0E]'
            }`}
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            <span>{isPlaying ? t(locale, 'pause') : t(locale, 'play')}</span>
          </button>

          <button
            onClick={onNextShot}
            title="Next Shot (Right Arrow)"
            className="p-1.5 rounded text-[#9BA3B0] hover:text-[#F0F2F5] hover:bg-[#20242E]"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            onClick={onToggleLoop}
            title={t(locale, 'loop')}
            className={`p-1.5 rounded transition-colors ${
              loop
                ? 'bg-[#222731] text-[#E5A93B]'
                : 'text-[#7C8494] hover:text-[#D5DAE3] hover:bg-[#20242E]'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>

          {/* Precision SMPTE Timecode */}
          <div className="ml-2 px-2.5 py-1 rounded bg-[#0B0C0E] border border-[#232730] font-mono text-[11px] tabular-nums flex items-center gap-1.5">
            <span className="text-[#E5A93B] font-semibold">
              {formatTimecode(currentTime, fps)}
            </span>
            <span className="text-[#4E5664]">/</span>
            <span className="text-[#8B93A1]">
              {formatTimecode(totalDuration, fps)}
            </span>
            <span className="text-[#596170] text-[10px] pl-1 border-l border-[#222630]">
              {fps}fps
            </span>
          </div>
        </div>

        {/* Center: Live Pause-and-Box-Fix CTA when playing, or quick shot tools */}
        <div className="hidden md:flex items-center gap-2">
          {isPlaying ? (
            <button
              onClick={onPauseAndFix}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#E5484D]/15 hover:bg-[#E5484D]/25 border border-[#E5484D]/40 text-[#FF8A8E] text-[11px] font-medium transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {locale === 'id'
                  ? 'Jeda & Blok Area untuk Perbaiki AI'
                  : 'Pause & Box Area for AI Fix'}
              </span>
            </button>
          ) : (
            <div className="flex items-center gap-1">
              <button
                onClick={onAddShot}
                className="flex items-center gap-1 px-2 py-1 rounded text-[11px] bg-[#1C2029] hover:bg-[#252A36] text-[#D8DDE6] border border-[#2A303C]"
              >
                <Plus className="w-3 h-3 text-[#E5A93B]" />
                <span>{t(locale, 'addShot')}</span>
              </button>
              <button
                onClick={() => onDuplicateShot(selectedShotId)}
                title="Duplicate selected shot"
                className="p-1.5 rounded text-[#8E96A4] hover:text-[#F0F2F5] hover:bg-[#20242E]"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onDeleteShot(selectedShotId)}
                disabled={shots.length <= 1}
                title="Delete selected shot"
                className="p-1.5 rounded text-[#8E96A4] hover:text-[#E5484D] hover:bg-[#20242E] disabled:opacity-30"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Right: Audio Track Toggles, Master Volume & Timeline Zoom */}
        <div className="flex items-center gap-2">
          <button
            onClick={onToggleVoice}
            title="Toggle Voice Over Track"
            className={`px-2 py-1 rounded text-[11px] flex items-center gap-1 border ${
              voiceEnabled
                ? 'bg-[#172432] border-[#264665] text-[#7CC2F5]'
                : 'bg-[#171A20] border-[#242933] text-[#5E6675]'
            }`}
          >
            <Mic className="w-3 h-3" />
            <span className="hidden sm:inline">VO</span>
          </button>

          <button
            onClick={onToggleSfx}
            title="Toggle SFX & Foley Track"
            className={`px-2 py-1 rounded text-[11px] flex items-center gap-1 border ${
              sfxEnabled
                ? 'bg-[#261E15] border-[#4A3823] text-[#E6AC63]'
                : 'bg-[#171A20] border-[#242933] text-[#5E6675]'
            }`}
          >
            <Waves className="w-3 h-3" />
            <span className="hidden sm:inline">SFX</span>
          </button>

          <button
            onClick={onToggleSubtitles}
            title="Toggle Subtitles"
            className={`px-2 py-1 rounded text-[11px] flex items-center gap-1 border ${
              subtitlesEnabled
                ? 'bg-[#1C212A] border-[#313949] text-[#E3E7EF]'
                : 'bg-[#171A20] border-[#242933] text-[#5E6675]'
            }`}
          >
            <Captions className="w-3 h-3" />
            <span className="hidden sm:inline">CC</span>
          </button>

          <div className="hidden sm:flex items-center gap-1.5 pl-1.5 border-l border-[#232730]">
            <button
              onClick={() => onMasterVolumeChange(masterVolume > 0 ? 0 : 0.85)}
              className="text-[#8F97A6] hover:text-[#F0F2F5]"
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
              className="studio-slider w-16"
            />
          </div>

          <div className="hidden lg:flex items-center gap-1 pl-1.5 border-l border-[#232730]">
            <span className="text-[10px] font-mono text-[#68707E]">ZOOM</span>
            <input
              type="range"
              min={32}
              max={110}
              value={pxPerSec}
              onChange={(e) => setPxPerSec(Number(e.target.value))}
              className="studio-slider w-14"
            />
          </div>
        </div>
      </div>

      {/* Multi-Track NLE Area */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Track Headers */}
        <div className="w-32 shrink-0 bg-[#12151A] border-r border-[#222630] flex flex-col text-[11px]">
          <div className="h-6 border-b border-[#1E222B] px-2.5 flex items-center text-[10px] font-mono text-[#636B78]">
            TIMELINE
          </div>
          <div className="h-[62px] border-b border-[#1E222B] px-2.5 flex items-center gap-1.5 text-[#D5DAE3]">
            <Film className="w-3.5 h-3.5 text-[#E5A93B]" />
            <span className="font-medium truncate">V1 {t(locale, 'visualTrack')}</span>
          </div>
          <div className="h-[38px] border-b border-[#1E222B] px-2.5 flex items-center gap-1.5 text-[#87BDE8]">
            <Mic className="w-3.5 h-3.5" />
            <span className="truncate">A1 {t(locale, 'voiceTrack')}</span>
          </div>
          <div className="h-[34px] border-b border-[#1E222B] px-2.5 flex items-center gap-1.5 text-[#DCA460]">
            <Waves className="w-3.5 h-3.5" />
            <span className="truncate">A2 {t(locale, 'sfxTrack')}</span>
          </div>
          <div className="h-[24px] px-2.5 flex items-center gap-1.5 text-[#8A92A0]">
            <Captions className="w-3 h-3" />
            <span className="truncate text-[10px]">T1 {t(locale, 'subtitleTrack')}</span>
          </div>
        </div>

        {/* Scrollable Tracks Canvas */}
        <div
          ref={tracksRef}
          className={`flex-1 overflow-x-auto overflow-y-hidden relative bg-[#0D0F12] ${
            scrubbing ? 'cursor-ew-resize' : ''
          }`}
        >
          <div style={{ width: timelineWidth }} className="relative h-full">
            {/* Time Ruler */}
            <div
              onMouseDown={handleRulerMouseDown}
              className="h-6 border-b border-[#21252E] bg-[#13161C] relative cursor-pointer"
            >
              {rulerTicks.map((sec) => (
                <div
                  key={sec}
                  style={{ left: sec * pxPerSec }}
                  className="absolute top-0 bottom-0 border-l border-[#262B35] pl-1 text-[10px] font-mono text-[#656D7B] pointer-events-none"
                >
                  {sec}s
                </div>
              ))}
            </div>

            {/* V1 Visual Track */}
            <div className="h-[62px] border-b border-[#1A1E26] relative">
              {shotOffsets.map(({ shot, start }) => {
                const left = start * pxPerSec;
                const width = Math.max(44, shot.duration * pxPerSec - 2);
                const selected = shot.id === selectedShotId;
                const openNotes = shot.annotations.filter((a) => a.status === 'open').length;

                return (
                  <div
                    key={shot.id}
                    style={{ left, width }}
                    onClick={() => {
                      onSelectShot(shot.id);
                      onSeek(start + 0.01);
                    }}
                    className={`absolute top-1.5 bottom-1.5 rounded overflow-hidden cursor-pointer group border transition-colors ${
                      selected
                        ? 'border-[#E5A93B] ring-1 ring-[#E5A93B]/40 z-10'
                        : 'border-[#2D3340] hover:border-[#495266]'
                    }`}
                  >
                    <img
                      src={shot.mediaUrl}
                      alt={shot.code}
                      className="w-full h-full object-cover opacity-80 group-hover:opacity-95"
                      draggable={false}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-black/45 p-1 flex flex-col justify-between">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] font-mono font-semibold text-[#F4F6F9] bg-black/55 px-1 rounded">
                          {shot.code}
                        </span>
                        <div className="flex items-center gap-1">
                          {shot.revisions.length > 1 && (
                            <span className="text-[9px] font-mono px-1 rounded bg-[#34B37E]/25 text-[#6EE2AF] border border-[#34B37E]/40">
                              V{shot.revisions.length}
                            </span>
                          )}
                          {openNotes > 0 && (
                            <span className="text-[9px] font-mono px-1 rounded bg-[#E5484D]/80 text-white">
                              {openNotes}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-1 text-[10px]">
                        <span className="truncate text-[#DCE1EA] font-medium">
                          {shot.title}
                        </span>
                        <span className="font-mono text-[#A6AEBC] shrink-0">
                          {shot.duration.toFixed(1)}s
                        </span>
                      </div>
                    </div>

                    {/* Transition badge on left edge */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        const nextIdx =
                          (TRANSITION_ORDER.indexOf(shot.transition) + 1) %
                          TRANSITION_ORDER.length;
                        onCycleTransition(shot.id, TRANSITION_ORDER[nextIdx]);
                      }}
                      title={`Transition: ${shot.transition} (click to cycle)`}
                      className="absolute left-0 top-1/2 -translate-y-1/2 px-1 py-0.5 text-[8px] font-mono uppercase bg-black/75 text-[#C5CCD8] hover:text-[#E5A93B] opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      {shot.transition === 'cut' ? 'CUT' : shot.transition === 'dissolve' ? 'XFD' : 'BLK'}
                    </button>

                    {/* Right edge trim handle */}
                    <div
                      onMouseDown={(e) => startResizeDuration(e, shot)}
                      title="Drag to adjust shot duration"
                      className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-[#E5A93B]/60"
                    />
                  </div>
                );
              })}
            </div>

            {/* A1 Voice Over / Dialogue Track */}
            <div className="h-[38px] border-b border-[#1A1E26] relative">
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
                    className={`absolute top-1 bottom-1 rounded px-2 flex items-center justify-between gap-1.5 border cursor-pointer overflow-hidden ${
                      voiceEnabled
                        ? 'bg-[#132538] border-[#24496D] text-[#A9D4F7]'
                        : 'bg-[#15181E] border-[#232832] text-[#5B6372] opacity-60'
                    }`}
                  >
                    <div className="min-w-0 truncate text-[10px]">
                      <span className="font-mono font-semibold text-[#64B3F2] mr-1">
                        {shot.voice.speakerName}:
                      </span>
                      <span>{shot.voice.text}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* A2 SFX / Foley Track */}
            <div className="h-[34px] border-b border-[#1A1E26] relative">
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
                    className={`absolute top-1 bottom-1 rounded px-2 flex items-center border cursor-pointer overflow-hidden ${
                      sfxEnabled
                        ? 'bg-[#261D13] border-[#4B3820] text-[#E4B274]'
                        : 'bg-[#15181E] border-[#232832] text-[#5B6372] opacity-60'
                    }`}
                  >
                    <span className="truncate text-[10px] font-mono">
                      {SFX_PRESET_LABELS[shot.sfx.preset]}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* T1 Subtitles Track */}
            <div className="h-[24px] relative">
              {shotOffsets.map(({ shot, start }) => {
                if (!shot.subtitle.trim()) return null;
                const left = start * pxPerSec;
                const width = Math.max(40, shot.duration * pxPerSec - 2);
                return (
                  <div
                    key={`cc-${shot.id}`}
                    style={{ left, width }}
                    onClick={() => onSelectShot(shot.id)}
                    className={`absolute top-0.5 bottom-0.5 rounded px-1.5 flex items-center text-[10px] truncate border cursor-pointer ${
                      subtitlesEnabled
                        ? 'bg-[#1B1F28] border-[#2E3442] text-[#C8CFD9]'
                        : 'bg-[#14171D] border-[#20242D] text-[#555C69]'
                    }`}
                  >
                    {shot.subtitle}
                  </div>
                );
              })}
            </div>

            {/* Active Amber Playhead Needle */}
            <div
              style={{ left: playheadLeft }}
              className="absolute top-0 bottom-0 w-[1.5px] bg-[#E5A93B] pointer-events-none z-20"
            >
              <div className="w-2.5 h-2.5 bg-[#E5A93B] -translate-x-[4px] rotate-45 -mt-1 rounded-[1px]" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

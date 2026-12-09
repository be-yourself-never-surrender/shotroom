import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Film,
  Image as ImageIcon,
  Lock,
  MessageSquare,
  Mic,
  Play,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Video,
  Volume2,
  Wand2,
} from 'lucide-react';
import type {
  CameraMotion,
  ColorGrade,
  ContinuityBibleData,
  FrameTransform,
  KeyframeEasing,
  Locale,
  LutPreset,
  RegionAnnotation,
  SfxPreset,
  Shot,
  ShotKeyframes,
} from '../types/studio';
import { compileShotPrompt, LUT_PRESET_INFO } from '../lib/continuityEngine';
import { SFX_PRESET_LABELS, studioAudio } from '../lib/foleyAudio';
import { KEYFRAME_PRESETS } from '../lib/nleEngine';
import { t } from '../lib/i18n';
import { ColorScopeHistogram } from './studio/ColorScopeHistogram';

type InspectorTab = 'generate' | 'grade' | 'audio' | 'notes';

interface ShotInspectorProps {
  shot: Shot | null;
  previousShot?: Shot;
  bible: ContinuityBibleData;
  width: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onUpdateShot: (shotId: string, updater: (prev: Shot) => Shot) => void;
  onGenerateImage: (shotId: string) => Promise<void>;
  onGenerateVideo: (shotId: string, mode: 'img2vid' | 'direct') => Promise<void>;
  onGenerateVoice: (shotId: string) => Promise<void>;
  onGenerateSfx: (shotId: string) => Promise<void>;
  onUploadMedia: (shotId: string, file: File) => void;
  onSelectRevision: (shotId: string, revisionId: string) => void;
  onRerunAnnotation: (shotId: string, ann: RegionAnnotation) => Promise<void>;
  onResolveAnnotation: (shotId: string, annId: string) => void;
  onDeleteAnnotation: (shotId: string, annId: string) => void;
  onOpenFrameEditor: () => void;
  onNotify?: (msg: string) => void;
  isBusy: boolean;
  locale: Locale;
}

const CAMERA_MOTIONS: { id: CameraMotion; label: string }[] = [
  { id: 'static', label: 'Static Tripod' },
  { id: 'push-in', label: 'Slow Push-In' },
  { id: 'pull-out', label: 'Slow Pull-Out' },
  { id: 'pan-left', label: 'Pan Left' },
  { id: 'pan-right', label: 'Pan Right' },
  { id: 'tilt-up', label: 'Tilt Up' },
  { id: 'handheld', label: 'Subtle Handheld' },
];

export const ShotInspector: React.FC<ShotInspectorProps> = ({
  shot,
  previousShot,
  bible,
  width,
  collapsed,
  onToggleCollapse,
  onUpdateShot,
  onGenerateImage,
  onGenerateVideo,
  onGenerateVoice,
  onGenerateSfx,
  onUploadMedia,
  onSelectRevision,
  onRerunAnnotation,
  onResolveAnnotation,
  onDeleteAnnotation,
  onOpenFrameEditor,
  onNotify,
  isBusy,
  locale,
}) => {
  const [tab, setTab] = useState<InspectorTab>('generate');
  const [showCompiledPrompt, setShowCompiledPrompt] = useState(false);
  const [isRecordingMic, setIsRecordingMic] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const voUploadRef = useRef<HTMLInputElement>(null);
  const sfxUploadRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const handleToggleMicRecord = async () => {
    if (isRecordingMic) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      setIsRecordingMic(false);
      if (recordTimerRef.current) {
        window.clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      onNotify?.('Microphone recording requires a secure browser context (localhost or HTTPS).');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recordChunksRef.current = [];
      const targetShotId = shot?.id;
      if (!targetShotId) {
        stream.getTracks().forEach((tr) => tr.stop());
        return;
      }

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(recordChunksRef.current, {
          type: mimeType || 'audio/webm',
        });
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          if (!dataUrl) return;
          onUpdateShot(targetShotId, (prev) => ({
            ...prev,
            voice: {
              ...prev.voice,
              audioUrl: dataUrl,
              status: 'ready',
            },
          }));
          onNotify?.('Saved live mic Voice-Over onto A1 Voice (ready for MP4 export).');
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecordingMic(true);
      setRecordSeconds(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      onNotify?.('Microphone access denied or no mic detected. You can still upload MP3/WAV audio.');
    }
  };

  const handleUploadAudioFile = (kind: 'voice' | 'sfx', file: File) => {
    if (!shot) return;
    const targetId = shot.id;
    const targetCode = shot.code;
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === 'string' ? reader.result : '';
      if (!url) return;
      if (kind === 'voice') {
        onUpdateShot(targetId, (prev) => ({
          ...prev,
          voice: { ...prev.voice, audioUrl: url, status: 'ready' },
        }));
        onNotify?.(`Attached Voice-Over "${file.name}" to ${targetCode}.`);
      } else {
        onUpdateShot(targetId, (prev) => ({
          ...prev,
          sfx: { ...prev.sfx, preset: 'custom', audioUrl: url, status: 'ready' },
        }));
        onNotify?.(`Attached SFX "${file.name}" to ${targetCode}.`);
      }
    };
    reader.readAsDataURL(file);
  };

  const compiled = useMemo(
    () => (shot ? compileShotPrompt(shot, bible, undefined, previousShot) : null),
    [shot, bible, previousShot]
  );

  if (collapsed) {
    return (
      <aside className="w-9 shrink-0 bg-[#121214] border-l border-[#232327] flex flex-col items-center py-2.5">
        <button
          onClick={onToggleCollapse}
          title="Expand Inspector"
          className="p-1.5 rounded text-[#7A7A84] hover:text-[#ECECEF] hover:bg-white/[0.05]"
        >
          <ChevronRight className="w-4 h-4 rotate-180" />
        </button>
      </aside>
    );
  }

  if (!shot || !compiled) {
    return (
      <aside
        style={{ width }}
        className="shrink-0 bg-[#121214] border-l border-white/[0.07] flex flex-col min-h-0"
      >
        <div className="h-10 shrink-0 px-3 border-b border-white/[0.06] flex items-center justify-between bg-[#141416]">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9BA3B0]">
            Inspector
          </span>
          <button
            onClick={onToggleCollapse}
            title="Collapse Inspector"
            className="p-1 rounded-md text-[#7F8796] hover:text-white hover:bg-white/[0.07]"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-2">
          <Sliders className="w-6 h-6 text-[#4A5364]" />
          <div className="text-[12px] font-medium text-[#C8CFD9]">No Clip Selected</div>
          <div className="text-[11px] text-[#788192] leading-relaxed">
            Import a photo/video, add a shot, or build from Script to edit AI prompts, color grading, keyframes, and audio here.
          </div>
        </div>
      </aside>
    );
  }

  const toggleCharacter = (charId: string) => {
    onUpdateShot(shot.id, (prev) => {
      const exists = prev.characterIds.includes(charId);
      return {
        ...prev,
        characterIds: exists
          ? prev.characterIds.filter((id) => id !== charId)
          : [...prev.characterIds, charId],
      };
    });
  };

  const toggleProp = (propId: string) => {
    onUpdateShot(shot.id, (prev) => {
      const exists = prev.propIds.includes(propId);
      return {
        ...prev,
        propIds: exists
          ? prev.propIds.filter((id) => id !== propId)
          : [...prev.propIds, propId],
      };
    });
  };

  const updateGrade = (patch: Partial<ColorGrade>) => {
    onUpdateShot(shot.id, (prev) => ({
      ...prev,
      grade: { ...prev.grade, ...patch },
    }));
  };

  const updateTransform = (patch: Partial<FrameTransform>) => {
    onUpdateShot(shot.id, (prev) => ({
      ...prev,
      transform: { ...prev.transform, ...patch },
    }));
  };

  const defaultKeyframes: ShotKeyframes = {
    enabled: false,
    startScale: shot.transform.scale,
    startX: shot.transform.offsetX,
    startY: shot.transform.offsetY,
    endScale: Math.min(2, Number((shot.transform.scale + 0.16).toFixed(2))),
    endX: shot.transform.offsetX,
    endY: shot.transform.offsetY,
    easing: 'ease-in-out',
  };
  const activeKeyframes = shot.keyframes || defaultKeyframes;

  const updateKeyframes = (patch: Partial<ShotKeyframes>) => {
    onUpdateShot(shot.id, (prev) => ({
      ...prev,
      keyframes: { ...(prev.keyframes || defaultKeyframes), ...patch },
    }));
  };

  const openNotesCount = shot.annotations.filter((a) => a.status === 'open').length;

  const tabs: { id: InspectorTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'generate', label: 'AI Gen', icon: <Wand2 className="w-3.5 h-3.5" /> },
    { id: 'grade', label: 'Grade', icon: <Sliders className="w-3.5 h-3.5" /> },
    { id: 'audio', label: 'Audio', icon: <Volume2 className="w-3.5 h-3.5" /> },
    {
      id: 'notes',
      label: 'Fixes',
      icon: <MessageSquare className="w-3.5 h-3.5" />,
      badge: openNotesCount > 0 ? openNotesCount : undefined,
    },
  ];

  return (
    <aside
      style={{ width }}
      className="shrink-0 bg-[#121214] border-l border-[#232327] flex flex-col min-h-0"
    >
      {/* Flush 34px Inspector Tab Strip (Swiss underline discipline) */}
      <div className="h-[34px] shrink-0 px-2 border-b border-[#232327] flex items-center justify-between gap-1 bg-[#141416]">
        <div className="flex items-center h-full flex-1">
          {tabs.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`flex-1 h-full flex items-center justify-center gap-1 px-1 text-[11px] font-medium sr-nav-tab ${
                  active ? 'sr-nav-tab-active' : ''
                }`}
              >
                <span>{item.label}</span>
                {item.badge && (
                  <span className="px-1 rounded-full bg-[#DC3E3E] text-white sr-tabular text-[9px]">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <button
          onClick={onToggleCollapse}
          title="Collapse Inspector"
          className="p-1 rounded text-[#6A6A73] hover:text-[#ECECEF] hover:bg-white/[0.05]"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {/* ======================== TAB 1: AI GENERATE & CONTINUITY ======================== */}
        {tab === 'generate' && (
          <>
            {/* Shot Identity */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-semibold text-[#E5A93B]">
                  {shot.code} / SCENE {shot.sceneNumber}
                </span>
                <button
                  onClick={onOpenFrameEditor}
                  className="text-[10px] font-mono text-[#9BA3B0] hover:text-[#E5A93B] underline underline-offset-2"
                >
                  Open Edit Monitor
                </button>
              </div>
              <input
                value={shot.title}
                onChange={(e) =>
                  onUpdateShot(shot.id, (prev) => ({ ...prev, title: e.target.value }))
                }
                placeholder="Shot Title"
                className="w-full rounded bg-[#0D0F12] border border-[#262B36] focus:border-[#E5A93B] focus:outline-none px-2.5 py-1.5 text-[12px] text-[#F0F2F5]"
              />
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  value={shot.shotType}
                  onChange={(e) =>
                    onUpdateShot(shot.id, (prev) => ({ ...prev, shotType: e.target.value }))
                  }
                  placeholder="Shot type & lens"
                  className="rounded bg-[#0D0F12] border border-[#262B36] focus:border-[#E5A93B] focus:outline-none px-2 py-1 text-[11px] text-[#CFD5E0]"
                />
                <select
                  value={shot.cameraMotion}
                  disabled={Boolean(shot.keyframes?.enabled)}
                  title={
                    shot.keyframes?.enabled
                      ? 'Controlled by Keyframe Motion in Grade tab'
                      : 'Select camera motion preset'
                  }
                  onChange={(e) =>
                    onUpdateShot(shot.id, (prev) => ({
                      ...prev,
                      cameraMotion: e.target.value as CameraMotion,
                    }))
                  }
                  className="rounded bg-[#0D0F12] border border-[#262B36] px-2 py-1 text-[11px] text-[#CFD5E0] disabled:opacity-55"
                >
                  {CAMERA_MOTIONS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {shot.keyframes?.enabled ? `KF: ${m.label}` : m.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Action / Visual Prompt */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-[#B8C0CE] flex items-center justify-between">
                <span>Visual Direction &amp; Action</span>
                <span className="font-mono text-[10px] text-[#6B7382]">SEED #{compiled.lockedSeed}</span>
              </label>
              <textarea
                rows={4}
                value={shot.actionPrompt}
                onChange={(e) =>
                  onUpdateShot(shot.id, (prev) => ({ ...prev, actionPrompt: e.target.value }))
                }
                className="w-full rounded bg-[#0D0F12] border border-[#262B36] focus:border-[#E5A93B] focus:outline-none p-2 text-[12px] text-[#E6EAF0] resize-none leading-relaxed"
              />
            </div>

            {/* Continuity Lock Tagging */}
            <div className="space-y-2 p-2.5 rounded-md bg-[#161619] border border-[#26262C]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#DCE1EA]">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#34B37E]" />
                  <span>{t(locale, 'continuityLock')}</span>
                </div>
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#14261E] text-[#6EE2AF] border border-[#254A39]">
                  {compiled.consistencyScore}% LOCK
                </span>
              </div>

              {/* Characters */}
              <div>
                <div className="text-[10px] font-mono text-[#7C8594] mb-1">CHARACTERS</div>
                <div className="flex flex-wrap gap-1">
                  {bible.characters.length === 0 && (
                    <span className="text-[10px] text-[#626A78]">Add characters in Continuity Bible</span>
                  )}
                  {bible.characters.map((ch) => {
                    const active = shot.characterIds.includes(ch.id);
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => toggleCharacter(ch.id)}
                        className={`px-2 py-0.5 rounded text-[11px] font-mono border flex items-center gap-1 transition-colors ${
                          active
                            ? 'bg-[#2A2215] border-[#E5A93B] text-[#F5CC75]'
                            : 'bg-[#101012] border-[#262B36] text-[#808896] hover:text-[#D5DAE3]'
                        }`}
                      >
                        <Lock className="w-2.5 h-2.5" />
                        <span>{ch.handle}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Props */}
              {bible.props.length > 0 && (
                <div>
                  <div className="text-[10px] font-mono text-[#7C8594] mb-1">PROPS &amp; OBJECTS</div>
                  <div className="flex flex-wrap gap-1">
                    {bible.props.map((pr) => {
                      const active = shot.propIds.includes(pr.id);
                      return (
                        <button
                          key={pr.id}
                          type="button"
                          onClick={() => toggleProp(pr.id)}
                          className={`px-2 py-0.5 rounded text-[11px] font-mono border flex items-center gap-1 transition-colors ${
                            active
                              ? 'bg-[#13261E] border-[#34B37E] text-[#6EE2AF]'
                              : 'bg-[#101012] border-[#262B36] text-[#808896] hover:text-[#D5DAE3]'
                          }`}
                        >
                          <Lock className="w-2.5 h-2.5" />
                          <span>{pr.handle}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Location */}
              <div>
                <div className="text-[10px] font-mono text-[#7C8594] mb-1">LOCATION / SET</div>
                <select
                  value={shot.locationId || ''}
                  onChange={(e) =>
                    onUpdateShot(shot.id, (prev) => ({
                      ...prev,
                      locationId: e.target.value || undefined,
                    }))
                  }
                  className="w-full rounded bg-[#101012] border border-[#262B36] px-2 py-1 text-[11px] text-[#D8DDE6]"
                >
                  <option value="">No Location Lock</option>
                  {bible.locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.handle} - {loc.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Expandable Prompt Compiler Audit */}
              <button
                type="button"
                onClick={() => setShowCompiledPrompt((v) => !v)}
                className="w-full flex items-center justify-between pt-1.5 border-t border-[#222732] text-[10px] font-mono text-[#8F98A8] hover:text-[#E5A93B]"
              >
                <span>{t(locale, 'promptCompiler')} &amp; Audit</span>
                {showCompiledPrompt ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>

              {showCompiledPrompt && (
                <div className="space-y-2 pt-1">
                  <div className="space-y-1">
                    {compiled.checks.map((ck) => (
                      <div key={ck.label} className="flex items-start gap-1.5 text-[10px]">
                        <CheckCircle2
                          className={`w-3 h-3 mt-0.5 shrink-0 ${
                            ck.passed ? 'text-[#34B37E]' : 'text-[#666E7C]'
                          }`}
                        />
                        <div>
                          <span className="text-[#D8DDE6] font-medium">{ck.label}:</span>{' '}
                          <span className="text-[#868E9C]">{ck.detail}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <pre className="p-2 rounded bg-[#0A0A0B] border border-[#242429] text-[10px] font-mono text-[#9BA3B0] whitespace-pre-wrap max-h-36 overflow-y-auto">
                    {compiled.fullPrompt}
                  </pre>
                </div>
              )}
            </div>

            {/* AI Generation Action Buttons */}
            <div className="space-y-1.5">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void onGenerateImage(shot.id)}
                className="w-full flex items-center justify-center gap-2 py-2 rounded font-semibold text-[12px] bg-[#E5A93B] hover:bg-[#EEB64D] text-[#0A0A0B] transition-colors disabled:opacity-50"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>{t(locale, 'generateImage')}</span>
              </button>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void onGenerateVideo(shot.id, 'img2vid')}
                  className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded text-[11px] font-medium bg-[#1A222E] hover:bg-[#232F40] text-[#95CAF5] border border-[#2A3B52] disabled:opacity-50"
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>{t(locale, 'imgToVideo')}</span>
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void onGenerateVideo(shot.id, 'direct')}
                  className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded text-[11px] font-medium bg-[#1C2029] hover:bg-[#26262C] text-[#DCE1EA] border border-[#2C3342] disabled:opacity-50"
                >
                  <Film className="w-3.5 h-3.5" />
                  <span>{t(locale, 'directVideo')}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded text-[11px] text-[#9BA3B0] hover:text-[#F0F2F5] bg-[#161619] hover:bg-[#1E222B] border border-[#26262C]"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{t(locale, 'uploadMedia')} (PNG/JPG/MP4/WebM)</span>
              </button>
              <input
                ref={uploadInputRef}
                type="file"
                accept="image/*,video/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadMedia(shot.id, f);
                  e.target.value = '';
                }}
              />
            </div>
          </>
        )}

        {/* ======================== TAB 2: HUMAN COLOR GRADE & FRAMING ======================== */}
        {tab === 'grade' && (
          <>
            <ColorScopeHistogram
              mediaUrl={shot.mediaUrl}
              mediaType={shot.mediaType}
              grade={shot.grade}
            />

            {/* Film LUT 3x2 Visual Swatch Grid (DaVinci Resolve / Baselight look) */}
            <div className="space-y-2 pb-3 border-b border-[#232327]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-[#DFDFE4]">Film LUT</span>
                <button
                  type="button"
                  onClick={() =>
                    updateGrade({
                      lut: bible.look.defaultLut,
                      exposure: 0,
                      contrast: 4,
                      saturation: 0,
                      temperature: 0,
                      vignette: 25,
                      grain: 18,
                      letterbox: false,
                    })
                  }
                  className="text-[10px] text-[#76767F] hover:text-[#ECECEF] flex items-center gap-1 transition-colors"
                >
                  <RotateCcw className="w-2.5 h-2.5" />
                  Reset
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['neutral', 'Rec.709', 'linear-gradient(90deg, #1c1c1e 0%, #6a6a72 52%, #e4e4e8 100%)'],
                    ['kodak-2383', 'Kodak 2383', 'linear-gradient(90deg, #1b3446 0%, #4d5f5b 48%, #d99f4c 100%)'],
                    ['neo-noir', 'Neo-Noir', 'linear-gradient(90deg, #0f2936 0%, #2b5466 55%, #c98a42 100%)'],
                    ['bleach-bypass', 'Bleach', 'linear-gradient(90deg, #141618 0%, #5e666e 50%, #cfd6de 100%)'],
                    ['golden-hour', 'Tungsten', 'linear-gradient(90deg, #2b1d14 0%, #996534 52%, #e8bc6e 100%)'],
                    ['mono-35mm', 'Tri-X 400', 'linear-gradient(90deg, #0d0d0e 0%, #626266 50%, #f0f0f2 100%)'],
                  ] as [LutPreset, string, string][]
                ).map(([lutKey, shortName, swatchGrad]) => {
                  const active = shot.grade.lut === lutKey;
                  return (
                    <button
                      key={lutKey}
                      type="button"
                      onClick={() => updateGrade({ lut: lutKey })}
                      title={LUT_PRESET_INFO[lutKey].name}
                      className={`sr-lut-tile p-1 flex flex-col gap-1 text-center ${
                        active ? 'sr-lut-tile-active' : ''
                      }`}
                    >
                      <div className="w-full h-7 rounded-[3px] bg-[#0B0B0D] flex flex-col justify-end overflow-hidden border border-white/[0.04]">
                        <div style={{ background: swatchGrad }} className="w-full h-2" />
                      </div>
                      <span
                        className={`text-[9.5px] truncate w-full ${
                          active ? 'text-[#F2F2F4] font-medium' : 'text-[#8A8A93]'
                        }`}
                      >
                        {shortName}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Precision Center-Zero Grading Faders (Double-click label/value to reset) */}
            <div className="space-y-3 pb-3 border-b border-[#232327]">
              <span className="text-[11px] font-medium text-[#DFDFE4] block">Grading</span>
              {(
                [
                  ['Exposure', 'exposure', -40, 40, true],
                  ['Contrast', 'contrast', -40, 40, true],
                  ['Saturation', 'saturation', -100, 60, true],
                  ['Temp', 'temperature', -40, 40, true],
                  ['Vignette', 'vignette', 0, 100, false],
                  ['Film Grain', 'grain', 0, 100, false],
                ] as const
              ).map(([label, key, min, max, isBipolar]) => {
                const val = shot.grade[key];
                const formatted = isBipolar && val > 0 ? `+${val}` : String(val);
                return (
                  <div key={key} className="space-y-1">
                    <div className="flex justify-between items-center text-[11px]">
                      <button
                        type="button"
                        title="Click to reset to 0"
                        onDoubleClick={() => updateGrade({ [key]: 0 })}
                        className="text-[#9E9EA7] hover:text-[#ECECEF] transition-colors"
                      >
                        {label}
                      </button>
                      <span className="sr-tabular text-[10.5px] text-[#DFDFE4]">{formatted}</span>
                    </div>
                    <div className={`sr-fader-wrap ${isBipolar ? 'sr-bipolar' : ''}`}>
                      <input
                        type="range"
                        min={min}
                        max={max}
                        value={val}
                        onDoubleClick={() => updateGrade({ [key]: 0 })}
                        onChange={(e) => updateGrade({ [key]: Number(e.target.value) })}
                        className="sr-fader w-full relative z-10"
                      />
                    </div>
                  </div>
                );
              })}

              <label className="flex items-center justify-between pt-2 text-[11px] text-[#A8A8B2] cursor-pointer">
                <span>Anamorphic Letterbox (2.39:1)</span>
                <input
                  type="checkbox"
                  checked={shot.grade.letterbox}
                  onChange={(e) => updateGrade({ letterbox: e.target.checked })}
                  className="accent-[#ECECEF]"
                />
              </label>
            </div>

            {/* Reframing & Transform */}
            <div className="space-y-2.5 pb-3 border-b border-[#232327]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[#DCE1EA]">
                  Manual Framing &amp; Crop
                </span>
                <button
                  type="button"
                  onClick={() =>
                    updateTransform({ scale: 1, offsetX: 0, offsetY: 0, flipX: false })
                  }
                  className="text-[10px] text-[#8B93A1] hover:text-[#E5A93B]"
                >
                  Reset
                </button>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[#AEB6C4]">Zoom Scale</span>
                  <span className="font-mono text-[10px] text-[#E5A93B]">
                    {shot.transform.scale.toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={2}
                  step={0.02}
                  value={shot.transform.scale}
                  onChange={(e) => updateTransform({ scale: parseFloat(e.target.value) })}
                  className="studio-slider w-full"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] text-[#9BA3B0]">
                    <span>Pan X</span>
                    <span className="font-mono">{shot.transform.offsetX}%</span>
                  </div>
                  <input
                    type="range"
                    min={-25}
                    max={25}
                    value={shot.transform.offsetX}
                    onChange={(e) => updateTransform({ offsetX: Number(e.target.value) })}
                    className="studio-slider w-full"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] text-[#9BA3B0]">
                    <span>Tilt Y</span>
                    <span className="font-mono">{shot.transform.offsetY}%</span>
                  </div>
                  <input
                    type="range"
                    min={-25}
                    max={25}
                    value={shot.transform.offsetY}
                    onChange={(e) => updateTransform({ offsetY: Number(e.target.value) })}
                    className="studio-slider w-full"
                  />
                </div>
              </div>
              <label className="flex items-center justify-between text-[11px] text-[#CFD5E0] cursor-pointer">
                <span>Flip Horizontal (180-deg Rule)</span>
                <input
                  type="checkbox"
                  checked={shot.transform.flipX}
                  onChange={(e) => updateTransform({ flipX: e.target.checked })}
                  className="accent-[#E5A93B]"
                />
              </label>

              {/* Clip Speed (NLE Rate Control) */}
              <div className="space-y-1 pt-2 border-t border-[#242429]">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[#AEB6C4]">Clip Speed</span>
                  <span className="font-mono text-[10px] text-[#E5A93B]">
                    {(shot.playbackRate ?? 1).toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={2}
                  step={0.1}
                  value={shot.playbackRate ?? 1}
                  onChange={(e) =>
                    onUpdateShot(shot.id, (prev) => ({
                      ...prev,
                      playbackRate: parseFloat(e.target.value),
                    }))
                  }
                  className="studio-slider w-full"
                />
                <div className="flex items-center justify-between gap-1 pt-0.5">
                  {[0.5, 0.75, 1, 1.5, 2].map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() =>
                        onUpdateShot(shot.id, (prev) => ({ ...prev, playbackRate: spd }))
                      }
                      className={`flex-1 py-0.5 rounded font-mono text-[9.5px] border transition-colors ${
                        Math.abs((shot.playbackRate ?? 1) - spd) < 0.05
                          ? 'bg-[#241E14] border-[#E5A93B] text-[#F5CB74]'
                          : 'bg-[#101012] border-[#26262C] text-[#848C9B] hover:text-white'
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Keyframe Animation (Start -> End Framing) */}
            <div className="space-y-2.5 p-2.5 rounded-md bg-[#161619] border border-[#26262C]">
              <label className="flex items-center justify-between text-[11px] font-semibold text-[#DCE1EA] cursor-pointer">
                <span>Keyframe Motion (Start -&gt; End)</span>
                <input
                  type="checkbox"
                  checked={activeKeyframes.enabled}
                  onChange={(e) => updateKeyframes({ enabled: e.target.checked })}
                  className="accent-[#E5A93B]"
                />
              </label>

              {activeKeyframes.enabled ? (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-1">
                    {KEYFRAME_PRESETS.map((kp) => (
                      <button
                        key={kp.id}
                        type="button"
                        onClick={() => updateKeyframes(kp.config)}
                        className="px-2 py-1 rounded bg-[#101012] hover:bg-[#1E1E22] border border-[#26262C] text-[10px] text-[#C8CFD9] text-left truncate"
                      >
                        {kp.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        ['ease-in-out', 'Smooth'],
                        ['punch', 'Punch'],
                        ['linear', 'Linear'],
                      ] as [KeyframeEasing, string][]
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => updateKeyframes({ easing: id })}
                        className={`py-1 rounded text-[10px] border ${
                          activeKeyframes.easing === id
                            ? 'bg-[#241E14] border-[#E5A93B] text-[#F5CB74]'
                            : 'bg-[#101012] border-[#26262C] text-[#848C9B]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {/* Start Keyframe (0%) */}
                  <div className="p-2 rounded bg-[#101012] border border-[#242429] space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-mono text-[#7CC2F5]">
                      <span>KEYFRAME A (START 0%)</span>
                      <span>{activeKeyframes.startScale.toFixed(2)}x</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={1.8}
                      step={0.02}
                      value={activeKeyframes.startScale}
                      onChange={(e) =>
                        updateKeyframes({ startScale: parseFloat(e.target.value) })
                      }
                      className="studio-slider w-full"
                    />
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="range"
                        min={-20}
                        max={20}
                        value={activeKeyframes.startX}
                        onChange={(e) =>
                          updateKeyframes({ startX: Number(e.target.value) })
                        }
                        title="Start Pan X"
                        className="studio-slider w-full"
                      />
                      <input
                        type="range"
                        min={-20}
                        max={20}
                        value={activeKeyframes.startY}
                        onChange={(e) =>
                          updateKeyframes({ startY: Number(e.target.value) })
                        }
                        title="Start Tilt Y"
                        className="studio-slider w-full"
                      />
                    </div>
                  </div>

                  {/* End Keyframe (100%) */}
                  <div className="p-2 rounded bg-[#101012] border border-[#242429] space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-mono text-[#E5A93B]">
                      <span>KEYFRAME B (END 100%)</span>
                      <span>{activeKeyframes.endScale.toFixed(2)}x</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={1.8}
                      step={0.02}
                      value={activeKeyframes.endScale}
                      onChange={(e) =>
                        updateKeyframes({ endScale: parseFloat(e.target.value) })
                      }
                      className="studio-slider w-full"
                    />
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="range"
                        min={-20}
                        max={20}
                        value={activeKeyframes.endX}
                        onChange={(e) =>
                          updateKeyframes({ endX: Number(e.target.value) })
                        }
                        title="End Pan X"
                        className="studio-slider w-full"
                      />
                      <input
                        type="range"
                        min={-20}
                        max={20}
                        value={activeKeyframes.endY}
                        onChange={(e) =>
                          updateKeyframes({ endY: Number(e.target.value) })
                        }
                        title="End Tilt Y"
                        className="studio-slider w-full"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-[10px] text-[#7A8392]">
                  Enable to animate smooth zoom &amp; pan from Start (0%) to End (100%). Replaces basic camera preset automatically.
                </div>
              )}
            </div>
          </>
        )}

        {/* ======================== TAB 3: VOICE OVER & SFX ======================== */}
        {tab === 'audio' && (
          <>
            {/* Voice Over / Dialogue */}
            <div className="space-y-2 p-2.5 rounded-md bg-[#161619] border border-[#26262C]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#87C4F5]">
                  <Mic className="w-3.5 h-3.5" />
                  <span>Voice Over / Dialogue</span>
                </div>
                <button
                  type="button"
                  onClick={() => studioAudio.playVoice(shot, 0.9)}
                  className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#18283A] hover:bg-[#223952] text-[10px] text-[#9BD0FA]"
                >
                  <Play className="w-2.5 h-2.5 fill-current" />
                  <span>{t(locale, 'previewAudio')}</span>
                </button>
              </div>

              <select
                value={shot.voice.characterId || ''}
                onChange={(e) => {
                  const char = bible.characters.find((c) => c.id === e.target.value);
                  onUpdateShot(shot.id, (prev) => ({
                    ...prev,
                    voice: {
                      ...prev.voice,
                      characterId: char?.id,
                      speakerName: char?.name || 'Narrator',
                      voiceId: char?.voiceProfile.providerVoiceId,
                      pitch: char?.voiceProfile.pitch ?? 1.0,
                      rate: char?.voiceProfile.rate ?? 0.96,
                    },
                  }));
                }}
                className="w-full rounded bg-[#0D0F12] border border-[#262B36] px-2 py-1 text-[11px] text-[#D8DDE6]"
              >
                <option value="">Narrator (Custom)</option>
                {bible.characters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.handle}) - Locked Voice
                  </option>
                ))}
              </select>

              <textarea
                rows={3}
                value={shot.voice.text}
                onChange={(e) =>
                  onUpdateShot(shot.id, (prev) => ({
                    ...prev,
                    voice: { ...prev.voice, text: e.target.value },
                    subtitle: e.target.value,
                  }))
                }
                placeholder="Write dialogue or voice-over line..."
                className="w-full rounded bg-[#0D0F12] border border-[#262B36] focus:border-[#7CC2F5] focus:outline-none p-2 text-[12px] text-[#E6EAF0] resize-none"
              />

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] text-[#8B93A1]">
                    <span>Pitch</span>
                    <span className="font-mono">{shot.voice.pitch.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.65}
                    max={1.35}
                    step={0.02}
                    value={shot.voice.pitch}
                    onChange={(e) =>
                      onUpdateShot(shot.id, (prev) => ({
                        ...prev,
                        voice: { ...prev.voice, pitch: parseFloat(e.target.value) },
                      }))
                    }
                    className="studio-slider w-full"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] text-[#8B93A1]">
                    <span>Pacing</span>
                    <span className="font-mono">{shot.voice.rate.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.75}
                    max={1.25}
                    step={0.02}
                    value={shot.voice.rate}
                    onChange={(e) =>
                      onUpdateShot(shot.id, (prev) => ({
                        ...prev,
                        voice: { ...prev.voice, rate: parseFloat(e.target.value) },
                      }))
                    }
                    className="studio-slider w-full"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={isBusy || !shot.voice.text.trim()}
                onClick={() => void onGenerateVoice(shot.id)}
                className="w-full py-1.5 rounded text-[11px] font-medium bg-[#182B40] hover:bg-[#213B57] text-[#9ED1FA] border border-[#28486B] disabled:opacity-40"
              >
                {t(locale, 'generateVoice')}
              </button>

              {/* Live Mic VO Recorder & Local MP3/WAV Upload */}
              <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => void handleToggleMicRecord()}
                  className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded text-[10.5px] font-medium border transition-colors ${
                    isRecordingMic
                      ? 'bg-[#E5484D] border-[#FF7B7F] text-white animate-pulse'
                      : 'bg-[#121620] hover:bg-[#1A202D] border-[#293142] text-[#DCE1EA]'
                  }`}
                >
                  {isRecordingMic ? (
                    <>
                      <Square className="w-2.5 h-2.5 fill-current" />
                      <span>Stop ({recordSeconds}s)</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-3 h-3 text-[#E5484D]" />
                      <span>Record Mic</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => voUploadRef.current?.click()}
                  className="flex items-center justify-center gap-1 py-1.5 px-2 rounded text-[10.5px] font-medium bg-[#121620] hover:bg-[#1A202D] border border-[#293142] text-[#B8C4D6]"
                >
                  <Upload className="w-3 h-3" />
                  <span>Upload VO</span>
                </button>
                <input
                  ref={voUploadRef}
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadAudioFile('voice', f);
                    e.target.value = '';
                  }}
                />
              </div>

              {shot.voice.audioUrl && (
                <div className="flex items-center justify-between px-2 py-1 rounded bg-[#10241C] border border-[#23523F] text-[10px] font-mono text-[#7AE8B8]">
                  <span>Audio Clip Attached (MP4 Ready)</span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateShot(shot.id, (prev) => ({
                        ...prev,
                        voice: { ...prev.voice, audioUrl: undefined },
                      }))
                    }
                    className="text-[#8FA89C] hover:text-[#E5484D]"
                    title="Clear recorded/uploaded audio"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>

            {/* SFX & Cinema Foley */}
            <div className="space-y-2 p-2.5 rounded-md bg-[#161619] border border-[#26262C]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#E5B06B]">
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>SFX &amp; Foley Ambience</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    studioAudio.playSfxPreset(
                      shot.sfx.preset,
                      Math.min(3.5, shot.duration),
                      shot.sfx.volume,
                      shot.sfx.audioUrl
                    )
                  }
                  className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#2D2216] hover:bg-[#3E2F1E] text-[10px] text-[#F1C588]"
                >
                  <Play className="w-2.5 h-2.5 fill-current" />
                  <span>{t(locale, 'previewAudio')}</span>
                </button>
              </div>

              <select
                value={shot.sfx.preset}
                onChange={(e) =>
                  onUpdateShot(shot.id, (prev) => ({
                    ...prev,
                    sfx: { ...prev.sfx, preset: e.target.value as SfxPreset },
                  }))
                }
                className="w-full rounded bg-[#0D0F12] border border-[#262B36] px-2 py-1 text-[11px] text-[#D8DDE6]"
              >
                {(Object.keys(SFX_PRESET_LABELS) as SfxPreset[]).map((key) => (
                  <option key={key} value={key}>
                    {SFX_PRESET_LABELS[key]}
                  </option>
                ))}
              </select>

              <input
                value={shot.sfx.prompt}
                onChange={(e) =>
                  onUpdateShot(shot.id, (prev) => ({
                    ...prev,
                    sfx: { ...prev.sfx, prompt: e.target.value },
                  }))
                }
                placeholder="AI Sound Effect prompt (for ElevenLabs / Fal)..."
                className="w-full rounded bg-[#0D0F12] border border-[#262B36] px-2 py-1.5 text-[11px] text-[#D8DDE6]"
              />

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void onGenerateSfx(shot.id)}
                  className="py-1.5 rounded text-[11px] font-medium bg-[#2C2215] hover:bg-[#3A2D1C] text-[#F2C382] border border-[#4D3B23] disabled:opacity-40"
                >
                  {t(locale, 'generateSfx')}
                </button>
                <button
                  type="button"
                  onClick={() => sfxUploadRef.current?.click()}
                  className="flex items-center justify-center gap-1 py-1.5 rounded text-[10.5px] font-medium bg-[#121620] hover:bg-[#1A202D] border border-[#293142] text-[#D8B98D]"
                >
                  <Upload className="w-3 h-3" />
                  <span>Upload SFX</span>
                </button>
                <input
                  ref={sfxUploadRef}
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadAudioFile('sfx', f);
                    e.target.value = '';
                  }}
                />
              </div>
            </div>
          </>
        )}

        {/* ======================== TAB 4: REGION FIXES & REVISION HISTORY ======================== */}
        {tab === 'notes' && (
          <>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[#DCE1EA]">
                  {t(locale, 'regionNotes')} ({shot.annotations.length})
                </span>
                <button
                  onClick={onOpenFrameEditor}
                  className="text-[10px] font-mono text-[#E5A93B] hover:underline"
                >
                  + Box Area on Frame
                </button>
              </div>

              {shot.annotations.length === 0 ? (
                <div className="p-3 rounded bg-[#161619] border border-[#26262C] text-[11px] text-[#838B99] leading-relaxed">
                  {locale === 'id'
                    ? 'Belum ada komentar area pada shot ini. Buka Frame Editor lalu tarik kotak di atas area yang ingin diperbaiki dan klik kanan.'
                    : 'No region fixes on this shot yet. Open Frame Editor, drag a box over any detail, and right-click to instruct AI.'}
                </div>
              ) : (
                <div className="space-y-2">
                  {shot.annotations.map((ann) => (
                    <div
                      key={ann.id}
                      className="p-2.5 rounded bg-[#161619] border border-[#262B36] space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#E5484D]/20 text-[#FF9296]">
                            #{ann.index}
                          </span>
                          <span className="text-[10px] font-medium text-[#C8CFD9]">
                            {ann.tag}
                          </span>
                        </div>
                        <span
                          className={`font-mono text-[9px] uppercase px-1.5 py-0.5 rounded ${
                            ann.status === 'resolved'
                              ? 'bg-[#14261E] text-[#6EE2AF]'
                              : ann.status === 'applied'
                                ? 'bg-[#292213] text-[#E5A93B]'
                                : 'bg-[#2D1719] text-[#FF8A8E]'
                          }`}
                        >
                          {ann.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#DCE1EA] leading-relaxed">{ann.comment}</p>
                      <div className="flex items-center justify-between pt-1 border-t border-[#222732]">
                        <span className="font-mono text-[9px] text-[#6C7484]">
                          BOX {Math.round(ann.box.x * 100)}%,{Math.round(ann.box.y * 100)}%
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void onRerunAnnotation(shot.id, ann)}
                            className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#272115] hover:bg-[#382F1C] text-[#E5A93B] text-[10px]"
                          >
                            <Sparkles className="w-2.5 h-2.5" />
                            Fix AI
                          </button>
                          <button
                            type="button"
                            onClick={() => onResolveAnnotation(shot.id, ann.id)}
                            className="p-1 rounded hover:bg-[#1E232D] text-[#6EE2AF]"
                            title="Resolve"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteAnnotation(shot.id, ann.id)}
                            className="p-1 rounded hover:bg-[#1E232D] text-[#8B93A1] hover:text-[#E5484D]"
                            title="Delete"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Revision Take History */}
            <div className="space-y-2 pt-2 border-t border-[#242429]">
              <span className="text-[11px] font-semibold text-[#DCE1EA]">
                {t(locale, 'revisions')} ({shot.revisions.length})
              </span>
              <div className="space-y-1.5">
                {[...shot.revisions].reverse().map((rev) => {
                  const active = rev.id === shot.activeRevisionId;
                  return (
                    <button
                      key={rev.id}
                      type="button"
                      onClick={() => onSelectRevision(shot.id, rev.id)}
                      className={`w-full flex items-center gap-2 p-1.5 rounded border text-left transition-colors ${
                        active
                          ? 'bg-[#1A2029] border-[#34B37E]'
                          : 'bg-[#161619] border-[#26262C] hover:border-[#3A4252]'
                      }`}
                    >
                      <img
                        src={rev.mediaUrl}
                        alt={`V${rev.version}`}
                        className="w-16 h-10 object-cover rounded bg-black shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] font-semibold text-[#F0F2F5]">
                            V{rev.version} {active ? '(Active)' : ''}
                          </span>
                          <span className="font-mono text-[9px] text-[#78808F]">
                            {rev.mediaType.toUpperCase()}
                          </span>
                        </div>
                        <div className="text-[10px] text-[#9BA3B0] truncate">{rev.note}</div>
                        <div className="text-[9px] font-mono text-[#626A78] truncate">
                          {rev.providerUsed}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </aside>
  );
};

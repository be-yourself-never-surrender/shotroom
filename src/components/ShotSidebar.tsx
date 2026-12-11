import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Film,
  Image as ImageIcon,
  Layers,
  Lock,
  Mic,
  Music,
  Package,
  Play,
  Plus,
  Sparkles,
  Square,
  Trash2,
  Type,
  Upload,
  Users,
  Video,
  Waves,
} from 'lucide-react';
import type {
  BatchPipelineState,
  BatchProductionMode,
  BgmPresetId,
  BgmTrackConfig,
  CameraMotion,
  CaptionStyleConfig,
  CaptionStyleId,
  ContinuityBibleData,
  Locale,
  LutPreset,
  OverlayItem,
  SfxPreset,
  Shot,
  TransitionType,
} from '../types/studio';
import { LUT_PRESET_INFO } from '../lib/continuityEngine';
import { BGM_PRESET_INFO, SFX_PRESET_LABELS, studioAudio } from '../lib/foleyAudio';
import { OVERLAY_TEMPLATE_PRESETS } from '../lib/nleEngine';

type BinTab = 'media' | 'cast' | 'audio' | 'text' | 'overlay' | 'fx';

interface ShotSidebarProps {
  shots: Shot[];
  selectedShot: Shot | null;
  bible: ContinuityBibleData;
  bgm: BgmTrackConfig;
  captionStyle: CaptionStyleConfig;
  overlays: OverlayItem[];
  selectedOverlayId: string | null;
  currentTime: number;
  totalDuration: number;
  width: number;
  collapsed: boolean;
  batchState: BatchPipelineState | null;
  hasScript?: boolean;
  onBuildFromScript?: (autoProduce?: boolean) => void;
  onStartBatch: (mode: BatchProductionMode) => void;
  onCancelBatch: () => void;
  onToggleCollapse: () => void;
  onSelectShot: (shotId: string) => void;
  onDoubleClickShot: (shotId: string) => void;
  onAddShot: () => void;
  onImportMediaToShot: (shotId: string | null, file: File) => void;
  onMoveShotOrder: (shotId: string, dir: -1 | 1) => void;
  onToggleEntityOnShot: (kind: 'character' | 'prop' | 'location', entityId: string) => void;
  onUpdateBgm: (next: BgmTrackConfig) => void;
  onUpdateCaptionStyle: (next: CaptionStyleConfig) => void;
  onSelectOverlay: (id: string | null) => void;
  onAddOverlay: (item: OverlayItem) => void;
  onUpdateOverlay: (id: string, patch: Partial<OverlayItem>) => void;
  onDeleteOverlay: (id: string) => void;
  onApplyShotQuickFx: (patch: {
    lut?: LutPreset;
    transition?: TransitionType;
    cameraMotion?: CameraMotion;
    sfxPreset?: SfxPreset;
  }) => void;
  locale: Locale;
}

const CAPTION_PRESETS: {
  id: CaptionStyleId;
  name: string;
  previewClass: string;
  sample: string;
}[] = [
  {
    id: 'cinema-clean',
    name: 'Cinema Subtitle',
    previewClass: 'bg-black/75 text-[#F4F6F9] font-medium px-2.5 py-0.5 rounded',
    sample: 'Your cinema subtitle appears here.',
  },
  {
    id: 'capcut-yellow',
    name: 'CapCut Viral Bold',
    previewClass:
      'text-[#FFE14D] font-extrabold uppercase tracking-tight [text-shadow:0_2px_4px_rgba(0,0,0,0.95),0_0_2px_#000]',
    sample: 'WAJIB COBA INI SEKARANG!',
  },
  {
    id: 'tiktok-pill',
    name: 'TikTok Highlight Box',
    previewClass: 'bg-[#E5A93B] text-[#0A0A0B] font-bold px-2.5 py-0.5 rounded-md shadow',
    sample: 'STOP SCROLLING!',
  },
  {
    id: 'minimal-lower',
    name: 'Minimal Editorial',
    previewClass: 'border-l-2 border-[#E5A93B] bg-black/55 pl-2 pr-2.5 py-0.5 text-[#E8EBF1]',
    sample: 'Scene 01 - Midnight Platform',
  },
  {
    id: 'editorial-top',
    name: 'Documentary Mono',
    previewClass:
      'bg-black/80 font-mono uppercase tracking-wider text-[10px] text-[#DCE1EA] px-2 py-0.5 border border-white/15',
    sample: 'ARCHIVE RECORD 23:58',
  },
];

export const ShotSidebar: React.FC<ShotSidebarProps> = ({
  shots,
  selectedShot,
  bible,
  bgm,
  captionStyle,
  overlays,
  selectedOverlayId,
  currentTime,
  totalDuration,
  width,
  collapsed,
  batchState,
  hasScript,
  onBuildFromScript,
  onStartBatch,
  onCancelBatch,
  onToggleCollapse,
  onSelectShot,
  onDoubleClickShot,
  onAddShot,
  onImportMediaToShot,
  onMoveShotOrder,
  onToggleEntityOnShot,
  onUpdateBgm,
  onUpdateCaptionStyle,
  onSelectOverlay,
  onAddOverlay,
  onUpdateOverlay,
  onDeleteOverlay,
  onApplyShotQuickFx,
}) => {
  const [binTab, setBinTab] = useState<BinTab>('media');
  const mediaUploadRef = useRef<HTMLInputElement>(null);
  const bgmUploadRef = useRef<HTMLInputElement>(null);
  const overlayUploadRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (selectedOverlayId) {
      setBinTab('overlay');
    }
  }, [selectedOverlayId]);

  if (collapsed) {
    return (
      <aside className="w-10 shrink-0 bg-[#101012] border-r border-white/[0.07] flex flex-col items-center py-2.5 gap-2.5">
        <button
          onClick={onToggleCollapse}
          title="Expand Media & Effects Bin"
          className="p-1.5 rounded-md text-[#8B93A1] hover:text-[#F0F2F5] hover:bg-white/[0.07]"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
        {(
          [
            ['media', Film, 'Media'],
            ['cast', Users, 'Cast'],
            ['audio', Music, 'Audio'],
            ['text', Type, 'Text'],
            ['overlay', Layers, 'V2 Overlay'],
            ['fx', Sparkles, 'FX'],
          ] as const
        ).map(([id, Icon, label]) => (
          <button
            key={id}
            onClick={() => {
              setBinTab(id);
              onToggleCollapse();
            }}
            title={label}
            className={`p-1.5 rounded-md ${
              binTab === id ? 'text-[#E5A93B] bg-white/[0.08]' : 'text-[#6D7685] hover:text-white'
            }`}
          >
            <Icon className="w-4 h-4" />
          </button>
        ))}
      </aside>
    );
  }

  const totalSec = shots.reduce((acc, s) => acc + s.duration, 0);

  const railTabs: { id: BinTab; label: string; icon: React.ReactNode }[] = [
    { id: 'media', label: 'Media', icon: <Film className="w-3.5 h-3.5" /> },
    { id: 'cast', label: 'Cast', icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'audio', label: 'Audio', icon: <Music className="w-3.5 h-3.5" /> },
    { id: 'text', label: 'Text', icon: <Type className="w-3.5 h-3.5" /> },
    { id: 'overlay', label: 'Overlay', icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'fx', label: 'FX', icon: <Sparkles className="w-3.5 h-3.5" /> },
  ];

  const handleUploadOverlayImage = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === 'string' ? reader.result : '';
      if (!url) return;
      const start = Math.max(0, Math.min(Math.max(0, totalDuration - 2), Number(currentTime.toFixed(1))));
      const item: OverlayItem = {
        id: `ov-${Date.now()}`,
        kind: 'image',
        label: file.name.replace(/\.[^/.]+$/, '').slice(0, 22),
        imageUrl: url,
        accentColor: '#34B37E',
        startTime: start,
        duration: Math.min(5, Math.max(2, totalDuration - start)),
        x: 78,
        y: 22,
        scale: 1,
        opacity: 1,
      };
      onAddOverlay(item);
    };
    reader.readAsDataURL(file);
  };

  const selectedOverlay = overlays.find((o) => o.id === selectedOverlayId) || null;

  const handleUploadBgmFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === 'string' ? reader.result : '';
      if (!url) return;
      onUpdateBgm({
        preset: 'custom',
        title: file.name,
        audioUrl: url,
        volume: 0.4,
        muted: false,
      });
    };
    reader.readAsDataURL(file);
  };

  return (
    <aside
      style={{ width }}
      className="shrink-0 bg-[#121214] border-r border-[#232327] flex min-h-0 select-none"
    >
      {/* Far-Left Monochrome 42px Cinema Tool Rail */}
      <div className="w-[42px] shrink-0 bg-[#0F0F11] border-r border-[#232327] py-2 flex flex-col items-center gap-1">
        {railTabs.map((item) => {
          const active = binTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              title={item.label}
              onClick={() => setBinTab(item.id)}
              className={`w-8 h-8 rounded-[4px] flex items-center justify-center transition-colors ${
                active
                  ? 'bg-[#1F1F24] text-[#F2F2F4]'
                  : 'text-[#6A6A73] hover:text-[#D4D4DA] hover:bg-white/[0.04]'
              }`}
            >
              {item.icon}
            </button>
          );
        })}
      </div>

      {/* Bin Content Column */}
      <div className="flex-1 min-w-0 flex flex-col min-h-0">
        {/* Flush 34px Bin Header */}
        <div className="h-[34px] shrink-0 px-3 border-b border-[#232327] bg-[#141416] flex items-center justify-between gap-1">
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#B8B8C0] truncate">
            {binTab === 'media'
              ? `MEDIA POOL${shots.length > 0 ? ` (${shots.length})` : ''}`
              : binTab === 'cast'
                ? 'CAST & SETS'
                : binTab === 'audio'
                  ? 'AUDIO & SFX'
                  : binTab === 'text'
                    ? 'CAPTIONS'
                    : binTab === 'overlay'
                      ? `V2 OVERLAYS (${overlays.length})`
                      : 'LOOK & FX'}
          </span>
          <div className="flex items-center gap-0.5 shrink-0">
            {binTab === 'media' && (
              <>
                <button
                  onClick={() => mediaUploadRef.current?.click()}
                  title="Import Photo/Video"
                  className="p-1 rounded text-[#7A7A84] hover:text-[#ECECEF] hover:bg-white/[0.05]"
                >
                  <Upload className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={onAddShot}
                  title="Add New Shot"
                  className="p-1 rounded text-[#A8A8B2] hover:text-[#FFFFFF] hover:bg-white/[0.05]"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </>
            )}
            <button
              onClick={onToggleCollapse}
              title="Collapse Bin"
              className="p-1 rounded text-[#6A6A73] hover:text-[#ECECEF] hover:bg-white/[0.05]"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          </div>
          <input
            ref={mediaUploadRef}
            type="file"
            accept="image/*,video/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportMediaToShot(selectedShot?.id ?? null, f);
              e.target.value = '';
            }}
          />
        </div>

        {/* Scrollable Bin Body */}
        <div className="flex-1 overflow-y-auto p-2 space-y-2">
          {/* ===================== TAB 1: MEDIA POOL (SHOTS) ===================== */}
          {binTab === 'media' && (
            <div className="space-y-1.5">
              {shots.length === 0 && (
                <div className="p-3.5 rounded-lg bg-[#0E0E10] border border-dashed border-white/[0.08] text-center space-y-2 my-2">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-[#8A93A4]">
                    No Clips in Reel
                  </div>
                  <div className="text-[10.5px] text-[#6D7686] leading-relaxed">
                    {hasScript
                      ? 'Your script is ready. Build all shots onto the timeline or start full video autopilot.'
                      : 'Use the viewfinder controls or the header icons above to import footage or add a shot slate.'}
                  </div>
                  {hasScript && onBuildFromScript && (
                    <button
                      type="button"
                      onClick={() => onBuildFromScript(false)}
                      className="w-full py-1.5 px-2.5 rounded-md bg-[#13261E] hover:bg-[#193529] border border-[#27513E] text-[#7CF0BE] text-[10.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Build Shots from Script</span>
                    </button>
                  )}
                  <div className="flex items-center justify-center gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => mediaUploadRef.current?.click()}
                      className="sr-btn-console py-1 px-2.5 rounded-md text-[10px] font-medium flex items-center gap-1 text-[#D8DEE8]"
                    >
                      <Upload className="w-3 h-3 text-[#E5A93B]" />
                      <span>Import</span>
                    </button>
                    <button
                      type="button"
                      onClick={onAddShot}
                      className="sr-btn-console py-1 px-2.5 rounded-md text-[10px] font-medium flex items-center gap-1 text-[#D8DEE8]"
                    >
                      <Plus className="w-3 h-3 text-[#E5A93B]" />
                      <span>Slate</span>
                    </button>
                  </div>
                </div>
              )}
              {shots.map((shot, idx) => {
                const active = shot.id === selectedShot?.id;
                const openFixes = shot.annotations.filter((a) => a.status === 'open').length;

                return (
                  <div
                    key={shot.id}
                    onClick={() => onSelectShot(shot.id)}
                    onDoubleClick={() => onDoubleClickShot(shot.id)}
                    className={`rounded-[4px] p-1.5 cursor-pointer group transition-colors ${
                      active
                        ? 'bg-[#1D1D21] ring-1 ring-[#ECECEF]/60'
                        : 'bg-transparent hover:bg-[#18181B]'
                    }`}
                  >
                    <div className="relative aspect-video rounded-[3px] overflow-hidden bg-black mb-1.5 border border-[#242429]">
                      {shot.mediaType === 'video' ? (
                        <video
                          src={shot.mediaUrl}
                          muted
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <img
                          src={shot.mediaUrl}
                          alt={shot.code}
                          className="w-full h-full object-cover"
                          draggable={false}
                        />
                      )}
                      <span
                        className={`absolute bottom-1 left-1 px-1 py-0.5 rounded sr-tabular text-[8px] font-semibold border ${
                          shot.mediaType === 'video'
                            ? 'bg-[#122D21]/90 border-[#34B37E]/70 text-[#7CF0BE]'
                            : 'bg-black/80 border-white/10 text-[#8E96A4]'
                        }`}
                      >
                        {shot.mediaType === 'video' ? 'MP4 VIDEO' : 'STILL'}
                      </span>
                      {shot.revisions.length > 1 && (
                        <span className="absolute top-1 left-1 px-1 py-0.5 rounded bg-black/80 sr-tabular text-[8.5px] text-[#C8C8D0]">
                          V{shot.revisions.length}
                        </span>
                      )}
                      <div className="absolute top-1 right-1 flex flex-col gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            onMoveShotOrder(shot.id, -1);
                          }}
                          className="p-0.5 rounded bg-black/80 text-[#C8C8D0] hover:text-white disabled:opacity-30"
                        >
                          <ArrowUp className="w-2.5 h-2.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === shots.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            onMoveShotOrder(shot.id, 1);
                          }}
                          className="p-0.5 rounded bg-black/80 text-[#C8C8D0] hover:text-white disabled:opacity-30"
                        >
                          <ArrowDown className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-1 sr-tabular text-[10.5px]">
                      <span className={active ? 'text-[#F2F2F4] font-medium' : 'text-[#B8B8C0]'}>
                        {shot.code}
                      </span>
                      <span className="text-[#6E6E77]">{shot.duration.toFixed(1)}s</span>
                    </div>
                    <div className="flex items-center justify-between gap-1 mt-0.5">
                      <span className="text-[10.5px] text-[#787882] truncate">{shot.title}</span>
                      <div className="flex items-center gap-1 shrink-0 text-[#6E6E77]">
                        {shot.characterIds.length > 0 && <Lock className="w-2.5 h-2.5" />}
                        {shot.voice.text.trim() && <Mic className="w-2.5 h-2.5" />}
                        {openFixes > 0 && <span className="w-1.5 h-1.5 rounded-full bg-[#DC3E3E]" />}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ===================== TAB 2: CAST, SETS & PROPS BIN ===================== */}
          {binTab === 'cast' && (
            <div className="space-y-3">
              <div className="text-[10px] text-[#7D8696]">
                Click any asset to attach or detach its Continuity Lock on{' '}
                <strong className="text-[#E5A93B]">{selectedShot?.code || 'No Clip'}</strong>:
              </div>

              <div className="space-y-1.5">
                <div className="text-[9.5px] font-mono uppercase text-[#7C8594]">Characters</div>
                {bible.characters.length === 0 && (
                  <div className="text-[10px] text-[#666E7C]">No characters in Bible yet.</div>
                )}
                {bible.characters.map((ch) => {
                  const linked = Boolean(selectedShot?.characterIds.includes(ch.id));
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => onToggleEntityOnShot('character', ch.id)}
                      className={`w-full p-1.5 rounded-lg border flex items-center gap-2 text-left transition-colors ${
                        linked
                          ? 'bg-[#241E13] border-[#E5A93B]/75'
                          : 'bg-[#161619] border-white/[0.06] hover:border-white/20'
                      }`}
                    >
                      {ch.referenceImageUrl && (
                        <img
                          src={ch.referenceImageUrl}
                          alt={ch.name}
                          className="w-10 h-10 rounded object-cover shrink-0 bg-black"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-medium text-[#EEF0F4] truncate">
                          {ch.name}
                        </div>
                        <div className="text-[9.5px] font-mono text-[#8A93A3]">{ch.handle}</div>
                      </div>
                      {linked && <Check className="w-3.5 h-3.5 text-[#E5A93B] shrink-0" />}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1.5">
                <div className="text-[9.5px] font-mono uppercase text-[#7C8594] flex items-center gap-1">
                  <Building2 className="w-3 h-3 text-[#4EC4DB]" />
                  <span>Rooms &amp; Buildings (Sets)</span>
                </div>
                {bible.locations.map((loc) => {
                  const linked = selectedShot?.locationId === loc.id;
                  return (
                    <button
                      key={loc.id}
                      type="button"
                      onClick={() => onToggleEntityOnShot('location', loc.id)}
                      className={`w-full p-1.5 rounded-lg border flex items-center gap-2 text-left transition-colors ${
                        linked
                          ? 'bg-[#12242E] border-[#4EC4DB]/75'
                          : 'bg-[#161619] border-white/[0.06] hover:border-white/20'
                      }`}
                    >
                      {loc.referenceImageUrl && (
                        <img
                          src={loc.referenceImageUrl}
                          alt={loc.name}
                          className="w-12 h-8 rounded object-cover shrink-0 bg-black"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-[10.5px] font-medium text-[#EEF0F4] truncate">
                          {loc.name}
                        </div>
                        <div className="text-[9px] font-mono text-[#7DE6F8]">{loc.handle}</div>
                      </div>
                      {linked && <Check className="w-3.5 h-3.5 text-[#4EC4DB] shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {bible.props.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[9.5px] font-mono uppercase text-[#7C8594] flex items-center gap-1">
                    <Package className="w-3 h-3 text-[#34B37E]" />
                    <span>Props &amp; Products</span>
                  </div>
                  {bible.props.map((pr) => {
                    const linked = Boolean(selectedShot?.propIds.includes(pr.id));
                    return (
                      <button
                        key={pr.id}
                        type="button"
                        onClick={() => onToggleEntityOnShot('prop', pr.id)}
                        className={`w-full p-1.5 rounded-lg border flex items-center gap-2 text-left transition-colors ${
                          linked
                            ? 'bg-[#12251D] border-[#34B37E]/75'
                            : 'bg-[#161619] border-white/[0.06] hover:border-white/20'
                        }`}
                      >
                        {pr.referenceImageUrl && (
                          <img
                            src={pr.referenceImageUrl}
                            alt={pr.name}
                            className="w-10 h-10 rounded object-cover shrink-0 bg-black"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-medium text-[#EEF0F4] truncate">
                            {pr.name}
                          </div>
                          <div className="text-[9.5px] font-mono text-[#6EE2AF]">{pr.handle}</div>
                        </div>
                        {linked && <Check className="w-3.5 h-3.5 text-[#34B37E] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ===================== TAB 3: AUDIO (BGM MUSIC + FOLEY SFX) ===================== */}
          {binTab === 'audio' && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[9.5px] font-mono uppercase text-[#6EE2AF]">
                    A3 Background Score (BGM)
                  </span>
                  <button
                    type="button"
                    onClick={() => bgmUploadRef.current?.click()}
                    className="text-[9.5px] font-mono text-[#E5A93B] hover:underline flex items-center gap-0.5"
                  >
                    <Upload className="w-2.5 h-2.5" />
                    MP3/WAV
                  </button>
                  <input
                    ref={bgmUploadRef}
                    type="file"
                    accept="audio/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadBgmFile(f);
                      e.target.value = '';
                    }}
                  />
                </div>

                {(Object.keys(BGM_PRESET_INFO) as BgmPresetId[])
                  .filter((k) => k !== 'custom' || bgm.audioUrl)
                  .map((key) => {
                    const info = BGM_PRESET_INFO[key];
                    const active = bgm.preset === key;
                    return (
                      <div
                        key={key}
                        onClick={() =>
                          onUpdateBgm({
                            ...bgm,
                            preset: key,
                            title: key === 'custom' ? bgm.title : info.label,
                            muted: key === 'none',
                          })
                        }
                        className={`p-2 rounded-lg border cursor-pointer flex items-center justify-between gap-2 transition-colors ${
                          active
                            ? 'bg-[#12261E] border-[#34B37E] text-[#F0F2F5]'
                            : 'bg-[#161619] border-white/[0.06] text-[#B8C0CE] hover:border-white/20'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium truncate">
                            {key === 'custom' ? bgm.title : info.label}
                          </div>
                          <div className="text-[9px] font-mono text-[#7C8594]">
                            {info.mood}
                            {info.bpm ? ` · ${info.bpm} BPM` : ''}
                          </div>
                        </div>
                        {key !== 'none' && (
                          <button
                            type="button"
                            title="Preview BGM"
                            onClick={(e) => {
                              e.stopPropagation();
                              studioAudio.startBgm(
                                { ...bgm, preset: key, muted: false },
                                0.85,
                                5
                              );
                            }}
                            className="p-1.5 rounded-md bg-white/[0.06] hover:bg-[#34B37E] text-[#6EE2AF] hover:text-[#07150E]"
                          >
                            <Play className="w-2.5 h-2.5 fill-current" />
                          </button>
                        )}
                      </div>
                    );
                  })}

                {bgm.preset !== 'none' && (
                  <div className="pt-1.5 space-y-2 p-2 rounded-lg bg-[#161619] border border-white/[0.06]">
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px] text-[#8A93A3]">
                        <span>BGM Base Volume</span>
                        <span className="font-mono text-[#6EE2AF]">
                          {Math.round(bgm.volume * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={bgm.volume}
                        onChange={(e) =>
                          onUpdateBgm({ ...bgm, volume: parseFloat(e.target.value) })
                        }
                        className="studio-slider w-full"
                      />
                    </div>

                    <label className="flex items-center justify-between pt-1.5 border-t border-white/[0.06] text-[10.5px] text-[#D4DAE5] cursor-pointer">
                      <span>Auto-Duck on Voice (A1)</span>
                      <input
                        type="checkbox"
                        checked={bgm.autoDucking ?? true}
                        onChange={(e) =>
                          onUpdateBgm({ ...bgm, autoDucking: e.target.checked })
                        }
                        className="accent-[#34B37E]"
                      />
                    </label>

                    {(bgm.autoDucking ?? true) && (
                      <div className="space-y-1">
                        <div className="flex justify-between text-[9.5px] text-[#7D8696]">
                          <span>Duck Level During Speech</span>
                          <span className="font-mono text-[#6EE2AF]">
                            {Math.round((bgm.duckLevel ?? 0.32) * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.15}
                          max={0.75}
                          step={0.05}
                          value={bgm.duckLevel ?? 0.32}
                          onChange={(e) =>
                            onUpdateBgm({ ...bgm, duckLevel: parseFloat(e.target.value) })
                          }
                          className="studio-slider w-full"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-1.5 pt-2 border-t border-white/[0.06]">
                <div className="text-[9.5px] font-mono uppercase text-[#E5B06B]">
                  A2 Foley SFX for {selectedShot?.code || 'Selected Clip'}
                </div>
                {(Object.keys(SFX_PRESET_LABELS) as SfxPreset[])
                  .filter((k) => k !== 'custom')
                  .map((key) => {
                    const active = selectedShot?.sfx.preset === key;
                    return (
                      <div
                        key={key}
                        onClick={() => onApplyShotQuickFx({ sfxPreset: key })}
                        className={`px-2 py-1.5 rounded-md border cursor-pointer flex items-center justify-between text-[10.5px] ${
                          active
                            ? 'bg-[#261E13] border-[#E5A93B]/70 text-[#F5CC75]'
                            : 'bg-[#161619] border-white/[0.06] text-[#B8C0CE] hover:border-white/20'
                        }`}
                      >
                        <span className="truncate">{SFX_PRESET_LABELS[key]}</span>
                        {key !== 'none' && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              studioAudio.playSfxPreset(key, 2.2, 0.7);
                            }}
                            className="p-1 text-[#E5A93B] hover:text-white"
                          >
                            <Play className="w-2.5 h-2.5 fill-current" />
                          </button>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* ===================== TAB 4: CAPCUT / CINEMA TEXT & CAPTION STYLES ===================== */}
          {binTab === 'text' && (
            <div className="space-y-3">
              <div className="text-[10px] text-[#7D8696]">
                Choose a live caption template rendered on the Monitor &amp; burned into exported video:
              </div>

              <div className="space-y-2">
                {CAPTION_PRESETS.map((cp) => {
                  const active = captionStyle.preset === cp.id;
                  return (
                    <button
                      key={cp.id}
                      type="button"
                      onClick={() =>
                        onUpdateCaptionStyle({ ...captionStyle, preset: cp.id })
                      }
                      className={`w-full p-2.5 rounded-lg border text-left space-y-1.5 transition-colors ${
                        active
                          ? 'bg-[#1C212C] border-[#E5A93B]'
                          : 'bg-[#161619] border-white/[0.07] hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono text-[#9BA3B0]">
                        <span>{cp.name}</span>
                        {active && <Check className="w-3 h-3 text-[#E5A93B]" />}
                      </div>
                      <div className="h-9 rounded bg-[#0A0A0B] flex items-center justify-center px-2 overflow-hidden">
                        <span className={`text-[11px] truncate ${cp.previewClass}`}>
                          {cp.sample}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="p-2.5 rounded-lg bg-[#161619] border border-white/[0.07] space-y-2">
                <div className="space-y-1">
                  <div className="text-[10px] font-mono text-[#8A93A3]">POSITION</div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['top', 'middle', 'bottom'] as const).map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        onClick={() =>
                          onUpdateCaptionStyle({ ...captionStyle, position: pos })
                        }
                        className={`py-1 rounded text-[10px] capitalize border ${
                          captionStyle.position === pos
                            ? 'bg-[#262013] border-[#E5A93B] text-[#F5CC75]'
                            : 'bg-[#0D0F14] border-white/[0.07] text-[#9BA3B0]'
                        }`}
                      >
                        {pos}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] text-[#8A93A3]">
                    <span>Font Size</span>
                    <span className="font-mono text-[#E5A93B]">{captionStyle.fontSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={12}
                    max={24}
                    value={captionStyle.fontSize}
                    onChange={(e) =>
                      onUpdateCaptionStyle({
                        ...captionStyle,
                        fontSize: Number(e.target.value),
                      })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                {/* CapCut Word-by-Word Karaoke Highlight */}
                <div className="pt-2 border-t border-white/[0.06] space-y-2">
                  <label className="flex items-center justify-between text-[10.5px] text-[#DCE1EA] cursor-pointer">
                    <span>Word-by-Word Karaoke</span>
                    <input
                      type="checkbox"
                      checked={Boolean(captionStyle.karaokeHighlight)}
                      onChange={(e) =>
                        onUpdateCaptionStyle({
                          ...captionStyle,
                          karaokeHighlight: e.target.checked,
                        })
                      }
                      className="accent-[#E5A93B]"
                    />
                  </label>
                  {captionStyle.karaokeHighlight && (
                    <div className="flex items-center justify-between">
                      <span className="text-[9.5px] font-mono text-[#7C8594]">ACTIVE WORD</span>
                      <div className="flex items-center gap-1.5">
                        {['#FFE44D', '#34B37E', '#7CC2F5', '#FF6B81'].map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() =>
                              onUpdateCaptionStyle({ ...captionStyle, highlightColor: hex })
                            }
                            style={{ backgroundColor: hex }}
                            className={`w-4 h-4 rounded-full border-2 transition-transform ${
                              (captionStyle.highlightColor || '#FFE44D') === hex
                                ? 'border-white scale-110'
                                : 'border-transparent opacity-70 hover:opacity-100'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ===================== TAB 5: V2 OVERLAYS (STICKERS, LOGO, FLOATING PRODUCT) ===================== */}
          {binTab === 'overlay' && (
            <div className="space-y-3">
              <div className="text-[10px] text-[#7D8696] leading-relaxed">
                Add floating product cards, brand logos, or promo stickers onto Track <span className="font-mono text-[#B794F6]">V2</span>. Drag directly on the Edit Monitor to reposition.
              </div>

              {/* Upload Logo / Product PNG */}
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => overlayUploadRef.current?.click()}
                  className="w-full py-1.5 px-2.5 rounded-lg bg-[#1A1629] hover:bg-[#231E38] border border-[#6C52B5]/60 text-[#D4C4FA] text-[10.5px] font-medium flex items-center justify-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Logo / Product PNG to V2</span>
                </button>
                <input
                  ref={overlayUploadRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadOverlayImage(f);
                    e.target.value = '';
                  }}
                />

                {/* Quick Pin Locked Bible Props/Products */}
                {bible.props.filter((p) => p.referenceImageUrl).length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[9.5px] font-mono uppercase text-[#6EE2AF]">
                      Pin Locked Product / Prop to V2
                    </div>
                    {bible.props
                      .filter((p) => p.referenceImageUrl)
                      .map((pr) => (
                        <button
                          key={pr.id}
                          type="button"
                          onClick={() => {
                            const start = Math.max(0, Math.min(Math.max(0, totalDuration - 2), Number(currentTime.toFixed(1))));
                            onAddOverlay({
                              id: `ov-prop-${Date.now()}`,
                              kind: 'image',
                              label: pr.name.slice(0, 22),
                              imageUrl: pr.referenceImageUrl,
                              accentColor: '#34B37E',
                              startTime: start,
                              duration: Math.min(4.5, Math.max(2, totalDuration - start)),
                              x: 80,
                              y: 24,
                              scale: 1,
                              opacity: 1,
                            });
                          }}
                          className="w-full p-1.5 rounded-lg bg-[#161619] hover:bg-[#1B202B] border border-white/[0.07] flex items-center gap-2 text-left"
                        >
                          <img
                            src={pr.referenceImageUrl}
                            alt={pr.name}
                            className="w-8 h-8 rounded object-cover bg-black shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-[10.5px] text-[#EEF0F4] truncate">{pr.name}</div>
                            <div className="text-[9px] font-mono text-[#6EE2AF]">+ Pin on V2 at {currentTime.toFixed(1)}s</div>
                          </div>
                        </button>
                      ))}
                  </div>
                )}
              </div>

              {/* Promo Stickers & Cinema Callouts */}
              <div className="space-y-1.5 pt-2 border-t border-white/[0.06]">
                <div className="text-[9.5px] font-mono uppercase text-[#B794F6]">
                  Promo Stickers &amp; Badges
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {OVERLAY_TEMPLATE_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        const start = Math.max(0, Math.min(Math.max(0, totalDuration - 2), Number(currentTime.toFixed(1))));
                        onAddOverlay({
                          id: `ov-${Date.now()}`,
                          kind: preset.kind,
                          label: preset.label,
                          text: preset.text,
                          accentColor: preset.accentColor,
                          startTime: start,
                          duration: Math.min(4.5, Math.max(2, totalDuration - start)),
                          x: preset.x,
                          y: preset.y,
                          scale: 1,
                          opacity: 1,
                        });
                      }}
                      className="p-2 rounded-lg bg-[#161619] hover:bg-[#1B1F29] border border-white/[0.07] flex items-center justify-between text-left"
                    >
                      <div className="min-w-0">
                        <div className="text-[10.5px] font-medium text-[#EEF0F4] truncate">
                          {preset.label}
                        </div>
                        <div
                          style={{ color: preset.accentColor }}
                          className="text-[9px] font-mono truncate"
                        >
                          {preset.text}
                        </div>
                      </div>
                      <Plus className="w-3.5 h-3.5 text-[#B794F6] shrink-0" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Active V2 Overlays List & Editor */}
              {overlays.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-white/[0.06]">
                  <div className="text-[9.5px] font-mono uppercase text-[#9BA3B0]">
                    Active V2 Layers ({overlays.length})
                  </div>
                  <div className="space-y-1">
                    {overlays.map((ov) => {
                      const active = ov.id === selectedOverlayId;
                      return (
                        <div
                          key={ov.id}
                          onClick={() => onSelectOverlay(ov.id)}
                          className={`px-2 py-1.5 rounded-md border cursor-pointer flex items-center justify-between gap-1.5 ${
                            active
                              ? 'bg-[#1D1830] border-[#9B7BF7] text-[#F2F4F8]'
                              : 'bg-[#161619] border-white/[0.06] text-[#B8C0CE] hover:border-white/20'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-[10.5px] font-medium truncate">{ov.label}</div>
                            <div className="text-[9px] font-mono text-[#8A93A3]">
                              {ov.startTime.toFixed(1)}s - {(ov.startTime + ov.duration).toFixed(1)}s
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteOverlay(ov.id);
                            }}
                            title="Remove overlay"
                            className="p-1 text-[#7A8392] hover:text-[#E5484D]"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {selectedOverlay && (
                    <div className="p-2.5 rounded-lg bg-[#161619] border border-[#9B7BF7]/45 space-y-2">
                      <div className="text-[9.5px] font-mono text-[#C8B2FA] uppercase">
                        Edit: {selectedOverlay.label}
                      </div>
                      {selectedOverlay.kind !== 'image' && (
                        <input
                          value={selectedOverlay.text || ''}
                          onChange={(e) =>
                            onUpdateOverlay(selectedOverlay.id, {
                              text: e.target.value,
                              label: e.target.value.slice(0, 22) || selectedOverlay.label,
                            })
                          }
                          placeholder="Badge / callout text..."
                          className="w-full rounded bg-[#0D0F14] border border-white/[0.1] px-2 py-1 text-[11px] text-[#F0F2F5]"
                        />
                      )}

                      <div className="grid grid-cols-2 gap-1.5">
                        <div className="space-y-0.5">
                          <span className="text-[9px] font-mono text-[#8A93A3]">
                            START ({selectedOverlay.startTime.toFixed(1)}s)
                          </span>
                          <input
                            type="range"
                            min={0}
                            max={Math.max(0.5, totalDuration - 0.5)}
                            step={0.2}
                            value={selectedOverlay.startTime}
                            onChange={(e) =>
                              onUpdateOverlay(selectedOverlay.id, {
                                startTime: parseFloat(e.target.value),
                              })
                            }
                            className="studio-slider w-full"
                          />
                        </div>
                        <div className="space-y-0.5">
                          <span className="text-[9px] font-mono text-[#8A93A3]">
                            DUR ({selectedOverlay.duration.toFixed(1)}s)
                          </span>
                          <input
                            type="range"
                            min={0.8}
                            max={Math.max(2, totalDuration)}
                            step={0.2}
                            value={selectedOverlay.duration}
                            onChange={(e) =>
                              onUpdateOverlay(selectedOverlay.id, {
                                duration: parseFloat(e.target.value),
                              })
                            }
                            className="studio-slider w-full"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <div className="space-y-0.5">
                          <span className="text-[9px] font-mono text-[#8A93A3]">
                            SCALE ({selectedOverlay.scale.toFixed(2)}x)
                          </span>
                          <input
                            type="range"
                            min={0.5}
                            max={1.8}
                            step={0.05}
                            value={selectedOverlay.scale}
                            onChange={(e) =>
                              onUpdateOverlay(selectedOverlay.id, {
                                scale: parseFloat(e.target.value),
                              })
                            }
                            className="studio-slider w-full"
                          />
                        </div>
                        <div className="space-y-0.5">
                          <span className="text-[9px] font-mono text-[#8A93A3]">
                            OPACITY ({Math.round(selectedOverlay.opacity * 100)}%)
                          </span>
                          <input
                            type="range"
                            min={0.2}
                            max={1}
                            step={0.05}
                            value={selectedOverlay.opacity}
                            onChange={(e) =>
                              onUpdateOverlay(selectedOverlay.id, {
                                opacity: parseFloat(e.target.value),
                              })
                            }
                            className="studio-slider w-full"
                          />
                        </div>
                      </div>

                      {selectedOverlay.kind !== 'image' && (
                        <div className="flex items-center justify-between pt-0.5">
                          <span className="text-[9px] font-mono text-[#8A93A3]">ACCENT</span>
                          <div className="flex items-center gap-1.5">
                            {['#E5A93B', '#E5484D', '#34B37E', '#7CC2F5', '#9B7BF7'].map((c) => (
                              <button
                                key={c}
                                type="button"
                                onClick={() =>
                                  onUpdateOverlay(selectedOverlay.id, { accentColor: c })
                                }
                                style={{ backgroundColor: c }}
                                className={`w-3.5 h-3.5 rounded-full border ${
                                  selectedOverlay.accentColor === c
                                    ? 'border-white scale-110'
                                    : 'border-transparent opacity-70'
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ===================== TAB 5: EFFECTS, LUTS & TRANSITIONS BIN ===================== */}
          {binTab === 'fx' && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <div className="text-[9.5px] font-mono uppercase text-[#E5A93B]">
                  Color LUTs ({selectedShot?.code || 'No Clip'})
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(Object.keys(LUT_PRESET_INFO) as LutPreset[]).map((k) => {
                    const active = selectedShot?.grade.lut === k;
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => onApplyShotQuickFx({ lut: k })}
                        className={`p-2 rounded-lg border text-left text-[10.5px] transition-colors ${
                          active
                            ? 'bg-[#262013] border-[#E5A93B] text-[#F6CC76]'
                            : 'bg-[#161619] border-white/[0.07] text-[#B8C0CE] hover:border-white/20'
                        }`}
                      >
                        {LUT_PRESET_INFO[k].name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-white/[0.06]">
                <div className="text-[9.5px] font-mono uppercase text-[#7CC2F5]">
                  Clip Transitions
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['cut', 'Hard Cut'],
                      ['dissolve', 'Dissolve'],
                      ['fade-black', 'Fade Blk'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onApplyShotQuickFx({ transition: id })}
                      className={`py-1.5 rounded-md text-[10px] border ${
                        selectedShot?.transition === id
                          ? 'bg-[#142536] border-[#7CC2F5] text-[#A9D7FB]'
                          : 'bg-[#161619] border-white/[0.07] text-[#9BA3B0]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-white/[0.06]">
                <div className="text-[9.5px] font-mono uppercase text-[#6EE2AF]">
                  Camera Choreography
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {(
                    [
                      ['static', 'Static'],
                      ['push-in', 'Push-In'],
                      ['pull-out', 'Pull-Out'],
                      ['pan-left', 'Pan Left'],
                      ['pan-right', 'Pan Right'],
                      ['tilt-up', 'Tilt Up'],
                      ['handheld', 'Handheld'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onApplyShotQuickFx({ cameraMotion: id })}
                      className={`py-1.5 px-2 rounded-md text-[10px] text-left border ${
                        selectedShot?.cameraMotion === id
                          ? 'bg-[#12261E] border-[#34B37E] text-[#6EE2AF]'
                          : 'bg-[#161619] border-white/[0.07] text-[#9BA3B0]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Autonomous Full-Film + Per-Stage Batch Production Footer */}
        <div className="px-2 py-2 border-t border-[#232327] bg-[#141416] space-y-1.5">
          {batchState?.running ? (
            <div className="p-1.5 rounded bg-[#121D17] border border-[#264C3B] space-y-1.5">
              <div className="flex items-center justify-between text-[10px] sr-tabular">
                <span className="text-[#7CF0BE] font-medium truncate">{batchState.label}</span>
                <button
                  type="button"
                  onClick={onCancelBatch}
                  className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#DC3E3E] text-white text-[9px] shrink-0"
                >
                  <Square className="w-2 h-2 fill-current" />
                  Stop
                </button>
              </div>
              <div className="h-1 rounded-full bg-black/60 overflow-hidden">
                <div
                  style={{
                    width: `${Math.round(
                      (batchState.completedUnits / Math.max(1, batchState.totalUnits)) * 100
                    )}%`,
                  }}
                  className="h-full bg-[#34B37E] transition-all"
                />
              </div>
              <div className="flex items-center justify-between text-[9px] sr-tabular text-[#8A93A3]">
                <span>{batchState.shotCode}</span>
                <span>
                  {batchState.current}/{batchState.total} (total {batchState.completedUnits}/{batchState.totalUnits})
                </span>
              </div>
            </div>
          ) : (
            <>
              <button
                type="button"
                disabled={shots.length === 0 && !hasScript}
                onClick={() =>
                  shots.length > 0
                    ? onStartBatch('full-auto')
                    : onBuildFromScript
                      ? onBuildFromScript(true)
                      : onStartBatch('full-auto')
                }
                title="Automatically generate Image Keyframes -> Image-to-Video -> Voice -> SFX across all shots"
                className="w-full py-1.5 px-2 rounded bg-[#34B37E] hover:bg-[#3EC28B] text-[#07150E] font-semibold text-[10.5px] flex items-center justify-center gap-1.5 transition-colors disabled:opacity-30 disabled:pointer-events-none"
              >
                <Sparkles className="w-3 h-3" />
                <span>
                  {shots.length > 0
                    ? `Generate Full Video (${shots.length})`
                    : hasScript
                      ? 'Build & Generate Video'
                      : 'Generate Full Video (0)'}
                </span>
              </button>
              <div className="flex items-center justify-between gap-1 text-[10px] text-[#8E8E96]">
                <button
                  type="button"
                  disabled={shots.length === 0}
                  onClick={() => onStartBatch('image')}
                  title="Batch generate AI frames only"
                  className="flex-1 py-0.5 rounded hover:bg-white/[0.06] hover:text-[#ECECEF] transition-colors disabled:opacity-30 disabled:pointer-events-none"
                >
                  Frames
                </button>
                <span className="text-[#2B2B32]">·</span>
                <button
                  type="button"
                  disabled={shots.length === 0}
                  onClick={() => onStartBatch('video')}
                  title="Batch animate Img2Vid only"
                  className="flex-1 py-0.5 rounded hover:bg-white/[0.06] hover:text-[#ECECEF] transition-colors disabled:opacity-30 disabled:pointer-events-none"
                >
                  Videos
                </button>
                <span className="text-[#2B2B32]">·</span>
                <button
                  type="button"
                  disabled={shots.length === 0}
                  onClick={() => onStartBatch('voice')}
                  title="Batch synthesize Voice-Over only"
                  className="flex-1 py-0.5 rounded hover:bg-white/[0.06] hover:text-[#ECECEF] transition-colors disabled:opacity-30 disabled:pointer-events-none"
                >
                  Voices
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </aside>
  );
};

import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Lock,
  Mic,
  Plus,
  Waves,
} from 'lucide-react';
import type { ContinuityBibleData, Locale, Shot } from '../types/studio';
import { t } from '../lib/i18n';

interface ShotSidebarProps {
  shots: Shot[];
  selectedShotId: string;
  bible: ContinuityBibleData;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onSelectShot: (shotId: string) => void;
  onDoubleClickShot: (shotId: string) => void;
  onAddShot: () => void;
  onMoveShotOrder: (shotId: string, dir: -1 | 1) => void;
  locale: Locale;
}

export const ShotSidebar: React.FC<ShotSidebarProps> = ({
  shots,
  selectedShotId,
  bible,
  collapsed,
  onToggleCollapse,
  onSelectShot,
  onDoubleClickShot,
  onAddShot,
  onMoveShotOrder,
  locale,
}) => {
  if (collapsed) {
    return (
      <aside className="w-9 shrink-0 bg-[#111317] border-r border-[#232730] flex flex-col items-center py-2 gap-2">
        <button
          onClick={onToggleCollapse}
          title="Expand Shots Sidebar"
          className="p-1.5 rounded text-[#8B93A1] hover:text-[#F0F2F5] hover:bg-[#1C2029]"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
        <div className="text-[10px] font-mono text-[#626A78] [writing-mode:vertical-rl] tracking-widest mt-2">
          {shots.length} SHOTS
        </div>
      </aside>
    );
  }

  const totalSec = shots.reduce((acc, s) => acc + s.duration, 0);

  return (
    <aside className="w-[224px] shrink-0 bg-[#111317] border-r border-[#232730] flex flex-col min-h-0 select-none">
      {/* Header */}
      <div className="h-10 shrink-0 px-3 border-b border-[#222630] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#C6CDD9]">
            {t(locale, 'shots')}
          </span>
          <span className="font-mono text-[10px] text-[#7A8291] bg-[#191D25] px-1.5 py-0.5 rounded">
            {shots.length} / {totalSec.toFixed(1)}s
          </span>
        </div>
        <div className="flex items-center gap-0.5">
          <button
            onClick={onAddShot}
            title={t(locale, 'addShot')}
            className="p-1 rounded text-[#E5A93B] hover:bg-[#1D212A]"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onToggleCollapse}
            title="Collapse Sidebar"
            className="p-1 rounded text-[#7F8796] hover:text-[#F0F2F5] hover:bg-[#1D212A]"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Shot List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {shots.map((shot, idx) => {
          const active = shot.id === selectedShotId;
          const charCount = shot.characterIds.length;
          const openFixes = shot.annotations.filter((a) => a.status === 'open').length;

          return (
            <div
              key={shot.id}
              onClick={() => onSelectShot(shot.id)}
              onDoubleClick={() => onDoubleClickShot(shot.id)}
              className={`rounded-md p-1.5 border cursor-pointer group transition-colors ${
                active
                  ? 'bg-[#1A1E27] border-[#E5A93B]/80'
                  : 'bg-[#15181E] border-[#222630] hover:border-[#343B4A]'
              }`}
            >
              <div className="relative aspect-video rounded overflow-hidden bg-black mb-1.5">
                <img
                  src={shot.mediaUrl}
                  alt={shot.code}
                  className="w-full h-full object-cover"
                  draggable={false}
                />
                <div className="absolute top-1 left-1 flex items-center gap-1">
                  <span className="px-1 py-0.5 rounded bg-black/75 font-mono text-[9px] font-semibold text-[#F4F6F9]">
                    {shot.code}
                  </span>
                  {shot.revisions.length > 1 && (
                    <span className="px-1 py-0.5 rounded bg-[#34B37E]/25 border border-[#34B37E]/40 font-mono text-[9px] text-[#6EE2AF]">
                      V{shot.revisions.length}
                    </span>
                  )}
                </div>
                <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/75 font-mono text-[9px] text-[#CFD5E0]">
                  {shot.duration.toFixed(1)}s
                </span>

                {/* Reorder buttons on hover */}
                <div className="absolute top-1 right-1 flex flex-col gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={(e) => {
                      e.stopPropagation();
                      onMoveShotOrder(shot.id, -1);
                    }}
                    className="p-0.5 rounded bg-black/80 text-[#CFD5E0] hover:text-[#E5A93B] disabled:opacity-30"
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
                    className="p-0.5 rounded bg-black/80 text-[#CFD5E0] hover:text-[#E5A93B] disabled:opacity-30"
                  >
                    <ArrowDown className="w-2.5 h-2.5" />
                  </button>
                </div>
              </div>

              <div className="text-[11px] font-medium text-[#E5E9F0] truncate">
                {shot.title}
              </div>
              <div className="mt-1 flex items-center justify-between text-[10px] text-[#7D8696]">
                <span className="truncate max-w-[110px]">{shot.shotType.split(',')[0]}</span>
                <div className="flex items-center gap-1 shrink-0">
                  {charCount > 0 && (
                    <span
                      title={`${charCount} Continuity character(s) locked`}
                      className="flex items-center gap-0.5 text-[#34B37E] font-mono text-[9px]"
                    >
                      <Lock className="w-2.5 h-2.5" />
                      {charCount}
                    </span>
                  )}
                  {shot.voice.text.trim() && <Mic className="w-2.5 h-2.5 text-[#7CC2F5]" />}
                  {shot.sfx.preset !== 'none' && <Waves className="w-2.5 h-2.5 text-[#DCA460]" />}
                  {openFixes > 0 && (
                    <span className="w-2 h-2 rounded-full bg-[#E5484D]" title={`${openFixes} open AI fix`} />
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Continuity Summary Bar */}
      <div className="p-2.5 border-t border-[#222630] bg-[#13161C] text-[10px] font-mono text-[#7C8594] flex items-center justify-between">
        <span>{bible.characters.length} CHAR / {bible.props.length} PROP</span>
        <span className="text-[#34B37E]">BIBLE LOCKED</span>
      </div>
    </aside>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Command,
  FilePlus2,
  FolderKanban,
  FolderOpen,
  Globe,
  Keyboard,
  LayoutList,
  Redo2,
  Undo2,
} from 'lucide-react';
import type { Locale, WorkspaceTab } from '../types/studio';
import { t } from '../lib/i18n';

interface TopBarProps {
  title: string;
  onTitleChange: (title: string) => void;
  activeTab: WorkspaceTab;
  onTabChange: (tab: WorkspaceTab) => void;
  locale: Locale;
  onLocaleToggle: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onNewProject: () => void;
  onImportProjectFile: (file: File) => void;
  onOpenProjects: () => void;
  projectCount: number;
  onOpenExport: () => void;
  onOpenShortcuts: () => void;
  onOpenCommandPalette: () => void;
  activeProviderBadge: string;
  nodeCount?: number;
}

export const TopBar: React.FC<TopBarProps> = ({
  title,
  onTitleChange,
  activeTab,
  onTabChange,
  locale,
  onLocaleToggle,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onNewProject,
  onImportProjectFile,
  onOpenProjects,
  projectCount,
  onOpenExport,
  onOpenShortcuts,
  onOpenCommandPalette,
  activeProviderBadge,
  nodeCount = 0,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  const navItems: { id: WorkspaceTab; label: string; shortLabel?: string }[] = [
    { id: 'script', label: t(locale, 'script') },
    { id: 'casting', label: t(locale, 'casting'), shortLabel: 'Casting' },
    { id: 'ugc', label: 'UGC Affiliate', shortLabel: 'UGC' },
    { id: 'studio', label: t(locale, 'studio') },
    { id: 'bible', label: 'Bible' },
    { id: 'providers', label: locale === 'id' ? 'AI' : 'Providers' },
  ];

  return (
    <header className="h-[42px] shrink-0 bg-[#121214] border-b border-[#232327] px-3 flex items-center justify-between gap-4 select-none z-30">
      {/* Left: Minimalist Brand Aperture Mark + Project Menu + Clean Title */}
      <div className="flex items-center gap-2 min-w-0">
        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="flex items-center gap-2 py-1 px-1.5 rounded hover:bg-white/[0.05] transition-colors"
            title="Project & Studio Menu"
          >
            <img
              src="/shotroom-mark.jpg"
              alt="Shotroom"
              className="w-5 h-5 rounded-[4px] object-cover border border-white/[0.14] shrink-0"
              draggable={false}
            />
            <ChevronDown
              className={`w-3 h-3 text-[#6E6E77] transition-transform ${
                menuOpen ? 'rotate-180 text-[#ECECEF]' : ''
              }`}
            />
          </button>

          {menuOpen && (
            <div className="absolute left-0 top-full mt-1.5 w-56 rounded-md studio-glass py-1.5 z-50 text-[12px]">
              <div className="px-3 py-1 font-mono text-[9.5px] uppercase tracking-[0.12em] text-[#66666F]">
                Shotroom Studio
              </div>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenProjects();
                }}
                className="w-full px-3 py-1.5 flex items-center justify-between text-[#ECECEF] hover:bg-white/[0.06] text-left"
              >
                <span className="flex items-center gap-2.5">
                  <FolderKanban className="w-3.5 h-3.5 text-[#A0A0A8]" />
                  <span>Project Library</span>
                </span>
                <span className="sr-tabular text-[10px] px-1.5 py-0.5 rounded bg-white/[0.06] text-[#B4B4BC]">
                  {projectCount}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onNewProject();
                }}
                className="w-full px-3 py-1.5 flex items-center gap-2.5 text-[#D2D2D8] hover:bg-white/[0.06] text-left"
              >
                <FilePlus2 className="w-3.5 h-3.5 text-[#8E8E96]" />
                <span>{t(locale, 'newProject')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  fileInputRef.current?.click();
                }}
                className="w-full px-3 py-1.5 flex items-center gap-2.5 text-[#D2D2D8] hover:bg-white/[0.06] text-left"
              >
                <FolderOpen className="w-3.5 h-3.5 text-[#8E8E96]" />
                <span>{t(locale, 'importJson')} (.shotroom.json)</span>
              </button>

              <div className="my-1.5 border-t border-[#242429]" />

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onLocaleToggle();
                }}
                className="w-full px-3 py-1.5 flex items-center justify-between text-[#D2D2D8] hover:bg-white/[0.06]"
              >
                <span className="flex items-center gap-2.5">
                  <Globe className="w-3.5 h-3.5 text-[#8E8E96]" />
                  <span>Language</span>
                </span>
                <span className="sr-tabular text-[10px] text-[#9A9AA2]">
                  {locale.toUpperCase()}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenShortcuts();
                }}
                className="w-full px-3 py-1.5 flex items-center justify-between text-[#D2D2D8] hover:bg-white/[0.06]"
              >
                <span className="flex items-center gap-2.5">
                  <Keyboard className="w-3.5 h-3.5 text-[#8E8E96]" />
                  <span>{t(locale, 'shortcuts')}</span>
                </span>
                <kbd className="sr-tabular text-[10px] text-[#6E6E77]">?</kbd>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenCommandPalette();
                }}
                className="w-full px-3 py-1.5 flex items-center justify-between text-[#D2D2D8] hover:bg-white/[0.06]"
              >
                <span className="flex items-center gap-2.5">
                  <Command className="w-3.5 h-3.5 text-[#8E8E96]" />
                  <span>Command Palette</span>
                </span>
                <kbd className="sr-tabular text-[10px] text-[#6E6E77]">Ctrl+K</kbd>
              </button>
            </div>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,.shotroom.json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onImportProjectFile(f);
            e.target.value = '';
          }}
        />

        <input
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          aria-label="Film project title"
          className="bg-transparent text-[11.5px] font-medium tracking-[0.05em] uppercase text-[#ECECEF] hover:bg-white/[0.04] focus:bg-[#19191D] focus:outline-none rounded px-2 py-1 w-32 md:w-40 xl:w-48 truncate transition-colors"
        />

        <span className="hidden lg:inline-block w-px h-3.5 bg-[#25252B]" />

        <button
          type="button"
          onClick={() => onTabChange('casting')}
          title="Open Asset Management (Characters, Sets & Props)"
          className={`hidden lg:flex items-center gap-1.5 px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
            activeTab === 'casting' || activeTab === 'bible'
              ? 'bg-white/[0.08] text-[#F2F2F4]'
              : 'text-[#A0A0AA] hover:text-[#F2F2F4] hover:bg-white/[0.04]'
          }`}
        >
          <LayoutList className="w-3.5 h-3.5 text-[#8E8E98]" />
          <span>Asset management</span>
        </button>

        <span className="hidden 2xl:inline-flex items-center gap-1.5 text-[10.5px] sr-tabular text-[#6A6A74] whitespace-nowrap">
          <span>{nodeCount} nodes</span>
          <span className="text-[#34343C]">|</span>
          <span>Auto saved</span>
        </span>
      </div>

      {/* Center: Swiss Flat Underline Workspace Navigation (DaVinci / Linear discipline) */}
      <nav className="flex items-center h-full shrink-0 gap-1">
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onTabChange(item.id)}
              className={`h-full px-3 flex items-center text-[12px] font-medium whitespace-nowrap sr-nav-tab ${
                active ? 'sr-nav-tab-active' : ''
              }`}
            >
              <span className="hidden xl:inline">{item.label}</span>
              <span className="xl:hidden">{item.shortLabel || item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Right: Quiet Engine Status + Subtle Utility Icons + Matte Off-White Export CTA */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={() => onTabChange('providers')}
          title="Configure AI Connections & 9router"
          className="hidden xl:flex items-center gap-1.5 px-2 py-1 rounded text-[10.5px] sr-tabular text-[#8E8E96] hover:text-[#ECECEF] hover:bg-white/[0.04] whitespace-nowrap transition-colors"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#58B88A] shrink-0" />
          <span className="max-w-[140px] truncate uppercase tracking-[0.04em]">
            {activeProviderBadge}
          </span>
        </button>

        <div className="hidden xl:block h-3.5 w-[1px] bg-[#242428]" />

        <div className="flex items-center gap-0.5">
          <button
            onClick={onOpenCommandPalette}
            title="Quick Command Palette (Ctrl+K)"
            className="hidden md:flex items-center gap-0.5 px-1.5 py-1 rounded sr-btn-ghost sr-tabular text-[10.5px]"
          >
            <Command className="w-3 h-3" />
            <span>K</span>
          </button>
          <button
            onClick={onUndo}
            disabled={!canUndo}
            title={`${t(locale, 'undo')} (Ctrl+Z)`}
            className="p-1.5 rounded sr-btn-ghost disabled:opacity-25 disabled:pointer-events-none"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo}
            title={`${t(locale, 'redo')} (Ctrl+Shift+Z)`}
            className="p-1.5 rounded sr-btn-ghost disabled:opacity-25 disabled:pointer-events-none"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          onClick={onOpenExport}
          className="sr-btn-primary px-3.5 py-1 rounded-[4px] text-[11.5px] font-semibold tracking-tight"
        >
          {t(locale, 'exportFilm')}
        </button>
      </div>
    </header>
  );
};

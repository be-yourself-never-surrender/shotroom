import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  Command,
  Cpu,
  Download,
  FilePlus2,
  FileText,
  Film,
  FolderKanban,
  FolderOpen,
  Globe,
  Keyboard,
  Redo2,
  RotateCcw,
  ShoppingBag,
  Undo2,
  Users,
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
  onLoadDemo: () => void;
  onImportProjectFile: (file: File) => void;
  onOpenProjects: () => void;
  projectCount: number;
  onOpenExport: () => void;
  onOpenShortcuts: () => void;
  onOpenCommandPalette: () => void;
  activeProviderBadge: string;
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
  onLoadDemo,
  onImportProjectFile,
  onOpenProjects,
  projectCount,
  onOpenExport,
  onOpenShortcuts,
  onOpenCommandPalette,
  activeProviderBadge,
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

  const navItems: {
    id: WorkspaceTab;
    label: string;
    shortLabel?: string;
    icon: React.ReactNode;
  }[] = [
    { id: 'script', label: t(locale, 'script'), icon: <FileText className="w-3.5 h-3.5" /> },
    { id: 'casting', label: t(locale, 'casting'), shortLabel: 'Casting', icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'ugc', label: 'UGC Affiliate', shortLabel: 'UGC', icon: <ShoppingBag className="w-3.5 h-3.5" /> },
    { id: 'studio', label: t(locale, 'studio'), icon: <Film className="w-3.5 h-3.5" /> },
    { id: 'bible', label: 'Bible', icon: <BookOpen className="w-3.5 h-3.5" /> },
    { id: 'providers', label: locale === 'id' ? 'AI' : 'Providers', icon: <Cpu className="w-3.5 h-3.5" /> },
  ];

  return (
    <header className="h-12 shrink-0 bg-[#101217] border-b border-white/[0.07] px-3 flex items-center justify-between gap-3 select-none z-30">
      {/* Left: Brand + Consolidated Project Menu + Clean Editable Title */}
      <div className="flex items-center gap-2 min-w-0">
        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/[0.05] transition-colors"
            title="Project & Studio Menu"
          >
            <svg className="w-5 h-5 shrink-0" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <rect x="3" y="7" width="26" height="18" rx="3" stroke="#E5A93B" strokeWidth="2" />
              <path d="M3 12.5H29" stroke="#E5A93B" strokeWidth="1.6" />
              <path d="M9 7L12 12.5M16 7L19 12.5M23 7L26 12.5" stroke="#E5A93B" strokeWidth="1.6" />
            </svg>
            <span className="font-semibold tracking-tight text-[13px] text-[#F2F4F8]">
              Shotroom
            </span>
            <ChevronDown className={`w-3.5 h-3.5 text-[#7C8594] transition-transform ${menuOpen ? 'rotate-180' : ''}`} />
          </button>

          {menuOpen && (
            <div className="absolute left-0 top-full mt-1.5 w-56 rounded-xl studio-glass py-1.5 z-50 text-[12px]">
              <div className="px-3 py-1 text-[10px] font-mono uppercase tracking-wider text-[#6D7685]">
                Project Workspace
              </div>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenProjects();
                }}
                className="w-full px-3 py-1.5 flex items-center justify-between text-[#F2F4F8] hover:bg-white/[0.06] text-left"
              >
                <span className="flex items-center gap-2.5">
                  <FolderKanban className="w-3.5 h-3.5 text-[#E5A93B]" />
                  <span>Project Library</span>
                </span>
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/[0.07] text-[#E5A93B]">
                  {projectCount}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onNewProject();
                }}
                className="w-full px-3 py-1.5 flex items-center gap-2.5 text-[#DCE1EA] hover:bg-white/[0.06] text-left"
              >
                <FilePlus2 className="w-3.5 h-3.5 text-[#9BA3B0]" />
                <span>{t(locale, 'newProject')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onLoadDemo();
                }}
                className="w-full px-3 py-1.5 flex items-center gap-2.5 text-[#DCE1EA] hover:bg-white/[0.06] text-left"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#9BA3B0]" />
                <span>{t(locale, 'loadDemo')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  fileInputRef.current?.click();
                }}
                className="w-full px-3 py-1.5 flex items-center gap-2.5 text-[#DCE1EA] hover:bg-white/[0.06] text-left"
              >
                <FolderOpen className="w-3.5 h-3.5 text-[#9BA3B0]" />
                <span>{t(locale, 'importJson')} (.shotroom.json)</span>
              </button>

              <div className="my-1.5 border-t border-white/[0.07]" />

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onLocaleToggle();
                }}
                className="w-full px-3 py-1.5 flex items-center justify-between text-[#DCE1EA] hover:bg-white/[0.06]"
              >
                <span className="flex items-center gap-2.5">
                  <Globe className="w-3.5 h-3.5 text-[#9BA3B0]" />
                  <span>Language</span>
                </span>
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/[0.07] text-[#E5A93B]">
                  {locale.toUpperCase()}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenShortcuts();
                }}
                className="w-full px-3 py-1.5 flex items-center justify-between text-[#DCE1EA] hover:bg-white/[0.06]"
              >
                <span className="flex items-center gap-2.5">
                  <Keyboard className="w-3.5 h-3.5 text-[#9BA3B0]" />
                  <span>{t(locale, 'shortcuts')}</span>
                </span>
                <kbd className="font-mono text-[10px] text-[#7A8291]">?</kbd>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenCommandPalette();
                }}
                className="w-full px-3 py-1.5 flex items-center justify-between text-[#DCE1EA] hover:bg-white/[0.06]"
              >
                <span className="flex items-center gap-2.5">
                  <Command className="w-3.5 h-3.5 text-[#9BA3B0]" />
                  <span>Command Palette</span>
                </span>
                <kbd className="font-mono text-[10px] text-[#7A8291]">Ctrl+K</kbd>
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

        <div className="h-4 w-[1px] bg-white/[0.08]" />

        <input
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          aria-label="Film project title"
          className="bg-transparent text-[12.5px] font-medium text-[#E8EBF1] hover:bg-white/[0.04] focus:bg-[#161922] focus:outline-none focus:ring-1 focus:ring-[#E5A93B]/60 rounded-md px-2 py-1 w-32 md:w-44 xl:w-52 truncate transition-colors"
        />
      </div>

      {/* Center: Sleek Unified Studio Pipeline Switcher */}
      <nav className="flex items-center bg-[#0A0B0E] p-1 rounded-lg border border-white/[0.07] shrink-0 gap-0.5">
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onTabChange(item.id)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-medium whitespace-nowrap transition-all ${
                active
                  ? 'bg-[#1C202A] text-[#F5F7FA] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                  : 'text-[#8790A0] hover:text-[#DCE1EA] hover:bg-white/[0.03]'
              }`}
            >
              <span className={active ? 'text-[#E5A93B]' : 'text-[#666F7E]'}>
                {item.icon}
              </span>
              <span className="hidden xl:inline">{item.label}</span>
              <span className="xl:hidden">{item.shortLabel || item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Right: AI Pipeline Status + Command K + Undo/Redo + Export */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          onClick={() => onTabChange('providers')}
          title="Configure AI Connections & 9router"
          className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono bg-[#151820] hover:bg-[#1C202B] text-[#A2AAB8] border border-white/[0.07] transition-colors"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#34B37E] shadow-[0_0_6px_#34B37E]" />
          <span className="max-w-[125px] truncate">{activeProviderBadge}</span>
        </button>

        <button
          onClick={onOpenCommandPalette}
          title="Quick Command Palette (Ctrl+K)"
          className="hidden md:flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-mono text-[#8A93A3] hover:text-[#ECEFF4] bg-[#151820] hover:bg-[#1D222D] border border-white/[0.07] transition-colors"
        >
          <Command className="w-3 h-3" />
          <span>K</span>
        </button>

        <div className="flex items-center bg-[#14171E] rounded-md border border-white/[0.06] p-0.5">
          <button
            onClick={onUndo}
            disabled={!canUndo}
            title={`${t(locale, 'undo')} (Ctrl+Z)`}
            className="p-1 rounded text-[#9BA3B0] hover:text-[#F0F2F5] hover:bg-white/[0.06] disabled:opacity-30 disabled:pointer-events-none"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo}
            title={`${t(locale, 'redo')} (Ctrl+Shift+Z)`}
            className="p-1 rounded text-[#9BA3B0] hover:text-[#F0F2F5] hover:bg-white/[0.06] disabled:opacity-30 disabled:pointer-events-none"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          onClick={onOpenExport}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-semibold bg-[#E5A93B] hover:bg-[#F0B84D] active:scale-[0.98] text-[#0B0C0E] shadow-[0_1px_10px_rgba(229,169,59,0.22)] transition-all"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{t(locale, 'exportFilm')}</span>
        </button>
      </div>
    </header>
  );
};

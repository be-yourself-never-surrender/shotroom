import React, { useRef } from 'react';
import {
  BookOpen,
  Cpu,
  Download,
  FilePlus2,
  FileText,
  Film,
  FolderOpen,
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
  onOpenExport: () => void;
  onOpenShortcuts: () => void;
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
  onOpenExport,
  onOpenShortcuts,
  activeProviderBadge,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const navItems: { id: WorkspaceTab; label: string; icon: React.ReactNode }[] = [
    { id: 'script', label: t(locale, 'script'), icon: <FileText className="w-3.5 h-3.5" /> },
    { id: 'casting', label: t(locale, 'casting'), icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'ugc', label: 'UGC Affiliate', icon: <ShoppingBag className="w-3.5 h-3.5" /> },
    { id: 'studio', label: t(locale, 'studio'), icon: <Film className="w-3.5 h-3.5" /> },
    { id: 'bible', label: t(locale, 'bible'), icon: <BookOpen className="w-3.5 h-3.5" /> },
    { id: 'providers', label: t(locale, 'providers'), icon: <Cpu className="w-3.5 h-3.5" /> },
  ];

  return (
    <header className="h-11 shrink-0 bg-[#111317] border-b border-[#232730] px-3 flex items-center justify-between gap-3 select-none z-30">
      {/* Left: Brand Slate + Project Title */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center gap-2 pr-2 border-r border-[#232730]">
          <svg
            className="w-5 h-5 shrink-0"
            viewBox="0 0 32 32"
            fill="none"
            aria-hidden="true"
          >
            <rect
              x="3"
              y="7"
              width="26"
              height="18"
              rx="2.5"
              stroke="#E5A93B"
              strokeWidth="2"
            />
            <path d="M3 12.5H29" stroke="#E5A93B" strokeWidth="1.6" />
            <path
              d="M9 7L12 12.5M16 7L19 12.5M23 7L26 12.5"
              stroke="#E5A93B"
              strokeWidth="1.6"
            />
          </svg>
          <span className="font-semibold tracking-tight text-[13px] text-[#F0F2F5]">
            Shotroom
          </span>
          <span className="hidden xl:inline-block text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#1B1F27] text-[#8A919E] border border-[#272C36]">
            OSS
          </span>
        </div>

        <input
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          aria-label="Film project title"
          className="bg-transparent text-[13px] font-medium text-[#E6E9EF] hover:bg-[#191C23] focus:bg-[#191C23] focus:outline-none focus:ring-1 focus:ring-[#E5A93B]/60 rounded px-2 py-1 w-44 sm:w-52 truncate"
        />
      </div>

      {/* Center: Primary Workspace Tabs */}
      <nav className="flex items-center bg-[#0B0C0E] p-0.5 rounded-md border border-[#222630] shrink-0">
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onTabChange(item.id)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-[12px] font-medium whitespace-nowrap transition-colors ${
                active
                  ? 'bg-[#1D212A] text-[#F4F6F9] shadow-sm'
                  : 'text-[#8C94A3] hover:text-[#D5DAE3]'
              }`}
            >
              <span className={active ? 'text-[#E5A93B]' : 'text-[#6D7584]'}>
                {item.icon}
              </span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Right: Actions & Utilities */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={() => onTabChange('providers')}
          title="Active AI Pipeline"
          className="hidden lg:flex items-center gap-1.5 px-2 py-1 rounded text-[11px] font-mono bg-[#161920] hover:bg-[#1E222B] text-[#9BA3B0] border border-[#252A34]"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#34B37E]" />
          <span className="max-w-[130px] truncate">{activeProviderBadge}</span>
        </button>

        <div className="flex items-center border-r border-[#232730] pr-1.5 mr-0.5 gap-0.5">
          <button
            onClick={onUndo}
            disabled={!canUndo}
            title={`${t(locale, 'undo')} (Ctrl+Z)`}
            className="p-1.5 rounded text-[#9BA3B0] hover:text-[#F0F2F5] hover:bg-[#1B1F27] disabled:opacity-30 disabled:pointer-events-none"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo}
            title={`${t(locale, 'redo')} (Ctrl+Shift+Z)`}
            className="p-1.5 rounded text-[#9BA3B0] hover:text-[#F0F2F5] hover:bg-[#1B1F27] disabled:opacity-30 disabled:pointer-events-none"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          onClick={onNewProject}
          title={t(locale, 'newProject')}
          className="hidden md:flex items-center gap-1 px-2 py-1 rounded text-[11px] text-[#9BA3B0] hover:text-[#F0F2F5] hover:bg-[#1B1F27]"
        >
          <FilePlus2 className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">{t(locale, 'newProject')}</span>
        </button>

        <button
          onClick={onLoadDemo}
          title={t(locale, 'loadDemo')}
          className="hidden md:flex items-center gap-1 px-2 py-1 rounded text-[11px] text-[#9BA3B0] hover:text-[#F0F2F5] hover:bg-[#1B1F27]"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">{t(locale, 'loadDemo')}</span>
        </button>

        <button
          onClick={() => fileInputRef.current?.click()}
          title={t(locale, 'importJson')}
          className="p-1.5 rounded text-[#9BA3B0] hover:text-[#F0F2F5] hover:bg-[#1B1F27]"
        >
          <FolderOpen className="w-3.5 h-3.5" />
        </button>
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

        <button
          onClick={onLocaleToggle}
          title="Switch UI Language (EN / ID)"
          className="px-2 py-1 rounded text-[11px] font-mono font-medium bg-[#181B22] hover:bg-[#222731] text-[#C8CFD9] border border-[#272C36]"
        >
          {locale.toUpperCase()}
        </button>

        <button
          onClick={onOpenShortcuts}
          title={t(locale, 'shortcuts')}
          className="p-1.5 rounded text-[#9BA3B0] hover:text-[#F0F2F5] hover:bg-[#1B1F27]"
        >
          <Keyboard className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={onOpenExport}
          className="flex items-center gap-1.5 px-3 py-1 rounded text-[12px] font-medium bg-[#E5A93B] hover:bg-[#EEB64D] text-[#0B0C0E] transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{t(locale, 'exportFilm')}</span>
        </button>
      </div>
    </header>
  );
};

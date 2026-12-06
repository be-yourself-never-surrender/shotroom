import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Cpu,
  Download,
  FileText,
  Film,
  FolderKanban,
  Globe,
  LayoutGrid,
  Maximize2,
  Play,
  Search,
  ShoppingBag,
  Users,
  X,
} from 'lucide-react';
import type { CanvasMode, Locale, Shot, WorkspaceTab } from '../types/studio';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  shots: Shot[];
  locale: Locale;
  onNavigateTab: (tab: WorkspaceTab) => void;
  onSelectShot: (shotId: string) => void;
  onSwitchCanvasMode: (mode: CanvasMode) => void;
  onTogglePlay: () => void;
  onTidyGraph: () => void;
  onToggleZen: () => void;
  onOpenProjects: () => void;
  onOpenExport: () => void;
  onToggleLocale: () => void;
}

interface ActionItem {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: React.ReactNode;
  run: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  shots,
  locale,
  onNavigateTab,
  onSelectShot,
  onSwitchCanvasMode,
  onTogglePlay,
  onTidyGraph,
  onToggleZen,
  onOpenProjects,
  onOpenExport,
  onToggleLocale,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [open]);

  const actions = useMemo<ActionItem[]>(() => {
    const base: ActionItem[] = [
      {
        id: 'go-studio',
        group: 'Workspaces',
        label: 'Open Studio (Edit Monitor, Node Graph & NLE Timeline)',
        icon: <Film className="w-3.5 h-3.5 text-[#E5A93B]" />,
        run: () => onNavigateTab('studio'),
      },
      {
        id: 'go-script',
        group: 'Workspaces',
        label: 'Open Script Workspace (Unlimited Duration)',
        icon: <FileText className="w-3.5 h-3.5 text-[#E5A93B]" />,
        run: () => onNavigateTab('script'),
      },
      {
        id: 'go-casting',
        group: 'Workspaces',
        label: 'Open Character Casting & Look Review',
        icon: <Users className="w-3.5 h-3.5 text-[#E5A93B]" />,
        run: () => onNavigateTab('casting'),
      },
      {
        id: 'go-ugc',
        group: 'Workspaces',
        label: 'Open UGC & Affiliate AI Video Studio (9:16)',
        icon: <ShoppingBag className="w-3.5 h-3.5 text-[#34B37E]" />,
        run: () => onNavigateTab('ugc'),
      },
      {
        id: 'go-bible',
        group: 'Workspaces',
        label: 'Open Continuity Bible (World Lock)',
        icon: <BookOpen className="w-3.5 h-3.5 text-[#7CC2F5]" />,
        run: () => onNavigateTab('bible'),
      },
      {
        id: 'go-providers',
        group: 'Workspaces',
        label: 'Open AI Providers & 9router Custom Key Setup',
        icon: <Cpu className="w-3.5 h-3.5 text-[#9BA3B0]" />,
        run: () => onNavigateTab('providers'),
      },
      {
        id: 'act-play',
        group: 'Studio Actions',
        label: 'Play / Pause Film Sequence',
        hint: 'Space',
        icon: <Play className="w-3.5 h-3.5 text-[#E5A93B]" />,
        run: () => {
          onNavigateTab('studio');
          onTogglePlay();
        },
      },
      {
        id: 'act-frame',
        group: 'Studio Actions',
        label: 'Switch to Edit Monitor (Program View & AI Region Fix)',
        icon: <Maximize2 className="w-3.5 h-3.5 text-[#E5484D]" />,
        run: () => {
          onNavigateTab('studio');
          onSwitchCanvasMode('frame');
        },
      },
      {
        id: 'act-graph',
        group: 'Studio Actions',
        label: 'Switch to Node Graph (Continuity Wiring & Takes)',
        icon: <LayoutGrid className="w-3.5 h-3.5 text-[#E5A93B]" />,
        run: () => {
          onNavigateTab('studio');
          onSwitchCanvasMode('graph');
        },
      },
      {
        id: 'act-tidy',
        group: 'Studio Actions',
        label: 'Tidy & Auto-Align Node Graph Columns',
        icon: <LayoutGrid className="w-3.5 h-3.5 text-[#9BA3B0]" />,
        run: () => {
          onNavigateTab('studio');
          onTidyGraph();
        },
      },
      {
        id: 'act-zen',
        group: 'Studio Actions',
        label: 'Toggle Focus Canvas Mode (Hide Side Panels)',
        hint: 'F',
        icon: <Maximize2 className="w-3.5 h-3.5 text-[#9BA3B0]" />,
        run: () => {
          onNavigateTab('studio');
          onToggleZen();
        },
      },
      {
        id: 'act-projects',
        group: 'Studio Actions',
        label: 'Open Project Library (Switch / Duplicate / Delete Films)',
        icon: <FolderKanban className="w-3.5 h-3.5 text-[#E5A93B]" />,
        run: onOpenProjects,
      },
      {
        id: 'act-export',
        group: 'Studio Actions',
        label: 'Export Deliverables (MP4 H.264/AAC, WebM, Fountain, SRT, PDF)',
        icon: <Download className="w-3.5 h-3.5 text-[#E5A93B]" />,
        run: onOpenExport,
      },
      {
        id: 'act-lang',
        group: 'Studio Actions',
        label: `Switch UI Language (Current: ${locale.toUpperCase()})`,
        icon: <Globe className="w-3.5 h-3.5 text-[#9BA3B0]" />,
        run: onToggleLocale,
      },
    ];

    const shotItems: ActionItem[] = shots.slice(0, 14).map((s) => ({
      id: `shot-${s.id}`,
      group: 'Jump to Shot',
      label: `${s.code} - ${s.title}`,
      hint: `${s.duration.toFixed(1)}s`,
      icon: <Film className="w-3.5 h-3.5 text-[#7A8392]" />,
      run: () => {
        onNavigateTab('studio');
        onSelectShot(s.id);
      },
    }));

    return [...base, ...shotItems];
  }, [
    shots,
    locale,
    onNavigateTab,
    onSelectShot,
    onSwitchCanvasMode,
    onTogglePlay,
    onTidyGraph,
    onToggleZen,
    onOpenProjects,
    onOpenExport,
    onToggleLocale,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) || a.group.toLowerCase().includes(q)
    );
  }, [actions, query]);

  if (!open) return null;

  const runSelected = (item?: ActionItem) => {
    const target = item || filtered[activeIndex];
    if (!target) return;
    target.run();
    onClose();
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-black/65 backdrop-blur-[3px] flex items-start justify-center pt-[14vh] p-4 z-50"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-xl studio-glass overflow-hidden"
      >
        <div className="px-3.5 py-2.5 border-b border-white/[0.08] flex items-center gap-2.5">
          <Search className="w-4 h-4 text-[#7C8594] shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((i) => Math.min(filtered.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                runSelected();
              }
            }}
            placeholder="Jump to workspace, shot, or studio action..."
            className="flex-1 bg-transparent text-[13px] text-[#F2F4F8] placeholder:text-[#656E7D] focus:outline-none"
          />
          <button onClick={onClose} className="text-[#6F7888] hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto py-1.5">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-[12px] text-[#7A8392]">
              No matching command found.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => runSelected(item)}
                  className={`w-full px-3.5 py-2 flex items-center justify-between gap-3 text-left transition-colors ${
                    active ? 'bg-white/[0.08] text-[#F5F7FA]' : 'text-[#C2C9D6]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="shrink-0">{item.icon}</span>
                    <span className="text-[12.5px] truncate">{item.label}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-mono text-[#6B7483]">{item.group}</span>
                    {item.hint && (
                      <kbd className="px-1.5 py-0.5 rounded bg-black/50 border border-white/10 font-mono text-[10px] text-[#E5A93B]">
                        {item.hint}
                      </kbd>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

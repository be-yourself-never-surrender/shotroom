import React, { useRef } from 'react';
import {
  Clock,
  Copy,
  FilePlus2,
  Film,
  FolderKanban,
  FolderOpen,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type { ProjectSummary } from '../lib/storage';

interface ProjectsModalProps {
  open: boolean;
  onClose: () => void;
  projects: ProjectSummary[];
  activeProjectId: string;
  onOpenProject: (id: string) => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onNewProject: () => void;
  onLoadDemo: () => void;
  onImportProjectFile: (file: File) => void;
}

function formatUpdated(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const ProjectsModal: React.FC<ProjectsModalProps> = ({
  open,
  onClose,
  projects,
  activeProjectId,
  onOpenProject,
  onDuplicateProject,
  onDeleteProject,
  onNewProject,
  onLoadDemo,
  onImportProjectFile,
}) => {
  const importRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4 z-50"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-xl studio-glass overflow-hidden flex flex-col max-h-[82vh]"
      >
        <div className="px-4 py-3 bg-[#181C24] border-b border-[#252A34] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FolderKanban className="w-4 h-4 text-[#E5A93B]" />
            <span className="font-semibold text-[13px] text-[#F2F4F8]">
              Project Library ({projects.length})
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onNewProject();
                onClose();
              }}
              className="flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-[#E5A93B] hover:bg-[#F0B84D] text-[#0B0C0E]"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>New Film</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onLoadDemo();
                onClose();
              }}
              className="flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] bg-white/[0.06] hover:bg-white/[0.11] text-[#DCE1EA]"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Demo</span>
            </button>
            <button
              type="button"
              onClick={() => importRef.current?.click()}
              className="flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] bg-white/[0.06] hover:bg-white/[0.11] text-[#DCE1EA]"
            >
              <FolderOpen className="w-3 h-3" />
              <span>Import</span>
            </button>
            <input
              ref={importRef}
              type="file"
              accept=".json,.shotroom.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  onImportProjectFile(f);
                  onClose();
                }
                e.target.value = '';
              }}
            />
            <button onClick={onClose} className="p-1 text-[#808896] hover:text-white ml-1">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 overflow-y-auto space-y-2.5">
          <div className="text-[11px] text-[#858E9D]">
            Every film and UGC campaign is auto-saved separately in your browser library. Switching or creating a new project will never overwrite previous work.
          </div>

          {projects.length === 0 ? (
            <div className="py-12 text-center text-[12px] text-[#7D8696]">
              No saved projects yet. Click New Film or Load Demo to get started.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {projects.map((proj) => {
                const isActive = proj.id === activeProjectId;
                return (
                  <div
                    key={proj.id}
                    onClick={() => {
                      if (!isActive) onOpenProject(proj.id);
                      onClose();
                    }}
                    className={`rounded-lg border overflow-hidden cursor-pointer transition-all group ${
                      isActive
                        ? 'bg-[#1B202A] border-[#E5A93B] ring-1 ring-[#E5A93B]/35'
                        : 'bg-[#12151C] border-white/[0.08] hover:border-white/[0.22]'
                    }`}
                  >
                    <div className="relative h-28 bg-black overflow-hidden">
                      {proj.thumbnailUrl ? (
                        <img
                          src={proj.thumbnailUrl}
                          alt={proj.title}
                          className="w-full h-full object-cover opacity-85 group-hover:opacity-100 transition-opacity"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#4C5463]">
                          <Film className="w-7 h-7" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30" />
                      <div className="absolute top-2 left-2 flex items-center gap-1">
                        <span className="px-1.5 py-0.5 rounded bg-black/75 font-mono text-[9.5px] text-[#E6EAF0]">
                          {proj.aspectRatio}
                        </span>
                        {isActive && (
                          <span className="px-1.5 py-0.5 rounded bg-[#E5A93B] text-[#0B0C0E] font-mono text-[9.5px] font-semibold">
                            ACTIVE
                          </span>
                        )}
                      </div>
                      <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          title="Duplicate Project"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDuplicateProject(proj.id);
                          }}
                          className="p-1 rounded bg-black/80 text-[#DCE1EA] hover:text-[#E5A93B]"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        {projects.length > 1 && (
                          <button
                            type="button"
                            title="Delete Project"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteProject(proj.id);
                            }}
                            className="p-1 rounded bg-black/80 text-[#DCE1EA] hover:text-[#E5484D]"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      <div className="absolute bottom-2 inset-x-2.5 flex items-center justify-between text-[10px] font-mono text-[#D5DBE5]">
                        <span>{proj.shotCount} shots</span>
                        <span>{proj.totalDuration.toFixed(1)}s</span>
                      </div>
                    </div>

                    <div className="p-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[12px] font-semibold text-[#F2F4F8] truncate">
                          {proj.title}
                        </div>
                        <div className="text-[10px] text-[#7D8696] truncate">{proj.genre}</div>
                      </div>
                      <div className="flex items-center gap-1 text-[9.5px] font-mono text-[#6F7888] shrink-0">
                        <Clock className="w-3 h-3" />
                        <span>{formatUpdated(proj.updatedAt)}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

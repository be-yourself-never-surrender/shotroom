import React, { useState } from 'react';
import {
  Captions,
  Download,
  FileCode2,
  FileText,
  Film,
  Printer,
  X,
} from 'lucide-react';
import type { FilmProject, Locale } from '../types/studio';
import {
  exportFilmToMp4,
  exportFilmToWebM,
  exportFountainScript,
  exportSrtSubtitles,
  openPrintableStoryboard,
  type VideoExportFormat,
} from '../lib/exporter';
import { exportProjectJson } from '../lib/storage';
import { t } from '../lib/i18n';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  project: FilmProject;
  locale: Locale;
  onNotify: (msg: string) => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onClose,
  project,
  locale,
  onNotify,
}) => {
  const [burnSubtitles, setBurnSubtitles] = useState(true);
  const [format, setFormat] = useState<VideoExportFormat>('mp4');
  const [rendering, setRendering] = useState(false);
  const [progress, setProgress] = useState(0);

  if (!open) return null;

  const handleRenderVideo = async () => {
    setRendering(true);
    setProgress(0);
    try {
      if (format === 'mp4') {
        const res = await exportFilmToMp4(project, {
          burnSubtitles,
          onProgress: (p) => setProgress(p),
        });
        onNotify(
          res.actualFormat === 'mp4'
            ? 'MP4 (H.264/AAC) video rendered and downloaded successfully.'
            : 'Browser WebCodecs unavailable; exported cleanly as WebM video.'
        );
      } else {
        await exportFilmToWebM(project, {
          burnSubtitles,
          onProgress: (p) => setProgress(p),
        });
        onNotify('WebM film rendered and downloaded successfully.');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Video export failed');
    } finally {
      setRendering(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4 z-50"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-xl studio-glass overflow-hidden"
      >
        <div className="px-4 py-3 bg-[#181C24] border-b border-[#252A34] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Download className="w-4 h-4 text-[#E5A93B]" />
            <span className="font-semibold text-[13px] text-[#F2F4F8]">
              Export Production Deliverables
            </span>
          </div>
          <button onClick={onClose} className="text-[#808896] hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {/* Primary Video Render */}
          <div className="p-3.5 rounded-md bg-[#0E1014] border border-[#282E3B] space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <Film className="w-4 h-4 text-[#E5A93B] mt-0.5 shrink-0" />
                <div>
                  <div className="text-[12px] font-semibold text-[#F0F2F5]">
                    {format === 'mp4' ? 'Render Video (.mp4 - H.264 / AAC)' : t(locale, 'exportVideo')}
                  </div>
                  <div className="text-[11px] text-[#858E9D]">
                    Renders all {project.shots.length} shots at {project.bible.look.aspectRatio} with keyframes, LUTs, V2 overlays ({(project.overlays || []).length}), karaoke captions, voice, SFX, and auto-ducked A3 music.
                  </div>
                </div>
              </div>
            </div>

            {/* Output Format Picker (MP4 H.264/AAC vs WebM VP9/Opus) */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={rendering}
                onClick={() => setFormat('mp4')}
                className={`p-2 rounded-lg border text-left transition-colors ${
                  format === 'mp4'
                    ? 'bg-[#241E14] border-[#E5A93B] text-[#F5CB74]'
                    : 'bg-[#14171E] border-[#262C38] text-[#9BA3B0] hover:text-white'
                }`}
              >
                <div className="text-[11px] font-semibold">MP4 (H.264 / AAC)</div>
                <div className="text-[9.5px] opacity-80">TikTok, Shopee, Reels, iOS</div>
              </button>
              <button
                type="button"
                disabled={rendering}
                onClick={() => setFormat('webm')}
                className={`p-2 rounded-lg border text-left transition-colors ${
                  format === 'webm'
                    ? 'bg-[#241E14] border-[#E5A93B] text-[#F5CB74]'
                    : 'bg-[#14171E] border-[#262C38] text-[#9BA3B0] hover:text-white'
                }`}
              >
                <div className="text-[11px] font-semibold">WebM (VP9 / Opus)</div>
                <div className="text-[9.5px] opacity-80">Open Web / Desktop Backup</div>
              </button>
            </div>

            <label className="flex items-center gap-2 text-[11px] text-[#C8CFD9] cursor-pointer">
              <input
                type="checkbox"
                checked={burnSubtitles}
                onChange={(e) => setBurnSubtitles(e.target.checked)}
                className="accent-[#E5A93B]"
              />
              <span>Burn styled / karaoke captions into video</span>
            </label>

            {rendering && (
              <div className="space-y-1">
                <div className="h-1.5 rounded bg-[#1E222B] overflow-hidden">
                  <div
                    style={{ width: `${progress}%` }}
                    className="h-full bg-[#E5A93B] transition-all"
                  />
                </div>
                <div className="text-[10px] font-mono text-[#E5A93B] text-right">
                  ENCODING {format.toUpperCase()} {progress}%
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={rendering}
              onClick={() => void handleRenderVideo()}
              className="w-full py-2 rounded text-[12px] font-semibold bg-[#E5A93B] hover:bg-[#EEB64D] text-[#0B0C0E] disabled:opacity-50"
            >
              {rendering
                ? `Encoding ${format.toUpperCase()} (${progress}%)...`
                : format === 'mp4'
                  ? 'Render & Download MP4 (H.264 / AAC)'
                  : t(locale, 'exportVideo')}
            </button>
          </div>

          {/* Secondary Deliverables */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                exportFountainScript(project);
                onNotify('Exported Fountain screenplay.');
              }}
              className="flex items-center gap-2 p-2.5 rounded bg-[#181C24] hover:bg-[#202530] border border-[#262C38] text-left"
            >
              <FileText className="w-4 h-4 text-[#9BA3B0] shrink-0" />
              <div>
                <div className="text-[11px] font-medium text-[#ECEFF4]">
                  {t(locale, 'exportFountain')}
                </div>
                <div className="text-[10px] text-[#7D8696]">Final Draft / Highland</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                exportSrtSubtitles(project);
                onNotify('Exported SRT subtitles.');
              }}
              className="flex items-center gap-2 p-2.5 rounded bg-[#181C24] hover:bg-[#202530] border border-[#262C38] text-left"
            >
              <Captions className="w-4 h-4 text-[#9BA3B0] shrink-0" />
              <div>
                <div className="text-[11px] font-medium text-[#ECEFF4]">
                  {t(locale, 'exportSrt')}
                </div>
                <div className="text-[10px] text-[#7D8696]">Timecoded captions</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => openPrintableStoryboard(project)}
              className="flex items-center gap-2 p-2.5 rounded bg-[#181C24] hover:bg-[#202530] border border-[#262C38] text-left"
            >
              <Printer className="w-4 h-4 text-[#9BA3B0] shrink-0" />
              <div>
                <div className="text-[11px] font-medium text-[#ECEFF4]">
                  {t(locale, 'exportStoryboard')}
                </div>
                <div className="text-[10px] text-[#7D8696]">Shot cards &amp; notes</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                exportProjectJson(project);
                onNotify('Saved portable .shotroom.json project archive.');
              }}
              className="flex items-center gap-2 p-2.5 rounded bg-[#181C24] hover:bg-[#202530] border border-[#262C38] text-left"
            >
              <FileCode2 className="w-4 h-4 text-[#9BA3B0] shrink-0" />
              <div>
                <div className="text-[11px] font-medium text-[#ECEFF4]">
                  {t(locale, 'exportProject')}
                </div>
                <div className="text-[10px] text-[#7D8696]">Open-source project JSON</div>
              </div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const ShortcutsModal: React.FC<{ open: boolean; onClose: () => void }> = ({
  open,
  onClose,
}) => {
  if (!open) return null;
  const keys = [
    ['Ctrl + K', 'Open Quick Command Palette'],
    ['Space', 'Play / Pause sequence'],
    ['S', 'Razor Split clip at Playhead'],
    [', / .', 'Step Backward / Forward 1 frame'],
    ['F', 'Toggle Focus Monitor (hide side panels)'],
    ['B', 'Box-Select tool on Node Graph'],
    ['V', 'Select / Drag Nodes tool'],
    ['H', 'Pan infinite canvas tool'],
    ['Shift + Drag', 'Quick marquee box-select over any nodes'],
    ['Right-Click (inside box)', 'Open AI Revision Comment Popover'],
    ['Double-Click Shot Node', 'Open pixel-level Edit Monitor'],
    ['Left / Right Arrow', 'Previous / Next Shot'],
    ['Ctrl + Z / Ctrl + Shift + Z', 'Undo / Redo studio edits'],
    ['Esc', 'Cancel active box selection or popover'],
  ];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4 z-50"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl studio-glass overflow-hidden"
      >
        <div className="px-4 py-3 bg-[#181C24] border-b border-[#252A34] flex items-center justify-between">
          <span className="font-semibold text-[13px] text-[#F2F4F8]">
            Studio Keyboard Shortcuts
          </span>
          <button onClick={onClose} className="text-[#808896] hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 divide-y divide-[#20242D]">
          {keys.map(([k, desc]) => (
            <div key={k} className="py-2 flex items-center justify-between text-[12px]">
              <span className="text-[#AEB6C4]">{desc}</span>
              <kbd className="px-2 py-0.5 rounded bg-[#0D0F12] border border-[#2A303D] font-mono text-[10px] text-[#E5A93B]">
                {k}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Clock,
  FileText,
  Loader2,
  Sparkles,
  Upload,
  Users,
  Wand2,
  XCircle,
} from 'lucide-react';
import type { AIProvidersConfig, DurationUnit, Locale } from '../types/studio';
import { formatHumanDuration, generateScriptWithAI } from '../lib/aiProviders';
import { t } from '../lib/i18n';

interface ScriptWorkspaceProps {
  scriptText: string;
  genre: string;
  logline: string;
  targetDurationSeconds: number;
  providers: AIProvidersConfig;
  locale: Locale;
  onScriptChange: (text: string) => void;
  onMetaChange: (patch: {
    genre?: string;
    logline?: string;
    targetDurationSeconds?: number;
  }) => void;
  onAnalyzeCharactersAndCast: (scriptText: string, targetDurationSeconds: number) => Promise<void>;
  onApplyBreakdown: (scriptText: string, targetDurationSeconds: number) => void;
  onNotify: (msg: string, kind?: 'info' | 'error') => void;
}

const GENRES = [
  'Neo-Noir Sci-Fi',
  'Anime Action / Fantasy',
  'Psychological Thriller',
  'Intimate Drama',
  'Documentary Essay',
  'Historical Epic',
  'Commercial Film',
  'Horror / Mystery',
];

const DURATION_PRESETS: { label: string; value: number; unit: DurationUnit }[] = [
  { label: '30s', value: 30, unit: 'seconds' },
  { label: '2 min', value: 2, unit: 'minutes' },
  { label: '10 min', value: 10, unit: 'minutes' },
  { label: '30 min', value: 30, unit: 'minutes' },
  { label: '1 hr', value: 1, unit: 'hours' },
  { label: '2 hr', value: 2, unit: 'hours' },
];

function unitMultiplier(unit: DurationUnit): number {
  if (unit === 'hours') return 3600;
  if (unit === 'minutes') return 60;
  return 1;
}

export const ScriptWorkspace: React.FC<ScriptWorkspaceProps> = ({
  scriptText,
  genre,
  logline,
  targetDurationSeconds,
  providers,
  locale,
  onScriptChange,
  onMetaChange,
  onAnalyzeCharactersAndCast,
  onApplyBreakdown,
  onNotify,
}) => {
  const [premise, setPremise] = useState(logline || '');

  // Derive initial value + unit from saved targetDurationSeconds
  const initialSplit = useMemo(() => {
    if (targetDurationSeconds >= 3600 && targetDurationSeconds % 3600 === 0) {
      return { val: targetDurationSeconds / 3600, unit: 'hours' as DurationUnit };
    }
    if (targetDurationSeconds >= 60 && targetDurationSeconds % 60 === 0) {
      return { val: targetDurationSeconds / 60, unit: 'minutes' as DurationUnit };
    }
    return { val: Math.max(5, targetDurationSeconds || 30), unit: 'seconds' as DurationUnit };
  }, []);

  const [durationVal, setDurationVal] = useState<string>(String(initialSplit.val));
  const [durationUnit, setDurationUnit] = useState<DurationUnit>(initialSplit.unit);
  const [avgBeatSeconds, setAvgBeatSeconds] = useState<number>(6);
  const [visualStyle, setVisualStyle] = useState('');
  const [generating, setGenerating] = useState(false);
  const [scanningCast, setScanningCast] = useState(false);
  const [scriptError, setScriptError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const computedTotalSeconds = useMemo(() => {
    const parsed = parseFloat(durationVal);
    if (!Number.isFinite(parsed) || parsed <= 0) return 30;
    return Math.max(5, Math.round(parsed * unitMultiplier(durationUnit)));
  }, [durationVal, durationUnit]);

  const estimatedShots = Math.max(1, Math.round(computedTotalSeconds / Math.max(2, avgBeatSeconds)));

  const syncDuration = (nextVal: string, nextUnit: DurationUnit) => {
    setDurationVal(nextVal);
    setDurationUnit(nextUnit);
    const num = parseFloat(nextVal);
    if (Number.isFinite(num) && num > 0) {
      onMetaChange({ targetDurationSeconds: Math.max(5, Math.round(num * unitMultiplier(nextUnit))) });
    }
  };

  const handleGenerate = async () => {
    if (!premise.trim()) return;
    setGenerating(true);
    setScriptError(null);
    try {
      const result = await generateScriptWithAI(
        {
          premise: premise.trim(),
          genre,
          targetDurationSeconds: computedTotalSeconds,
          avgBeatSeconds,
          visualStyle,
          language: locale,
        },
        providers
      );
      onScriptChange(result.scriptText);
      onMetaChange({
        logline: premise.trim(),
        genre,
        targetDurationSeconds: computedTotalSeconds,
      });
      onNotify(
        `Script drafted for ${formatHumanDuration(computedTotalSeconds)} via ${result.providerUsed}. Next: click "Read & Cast Characters".`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Script generation failed';
      setScriptError(msg);
      onNotify(msg, 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleScanCharacters = async () => {
    if (!scriptText.trim()) return;
    setScanningCast(true);
    try {
      await onAnalyzeCharactersAndCast(scriptText, computedTotalSeconds);
    } finally {
      setScanningCast(false);
    }
  };

  const handleFileUpload = async (file: File) => {
    const text = await file.text();
    onScriptChange(text);
    onNotify(
      `Imported "${file.name}". Click "Read & Cast Characters" so AI detects every character and generates their reference portraits.`
    );
  };

  return (
    <div className="flex-1 min-h-0 flex sr-workspace-shell overflow-hidden">
      {/* Left: AI Screenplay Generator Panel with Unlimited Video Duration */}
      <div className="w-[376px] shrink-0 bg-[#111113] border-r border-white/[0.07] p-5 overflow-y-auto space-y-4">
        <div>
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[#F2F4F8]">
            <Sparkles className="w-4 h-4 text-[#E5A93B]" />
            <span>{t(locale, 'aiScriptGen')}</span>
          </div>
          <p className="text-[11px] text-[#8A92A0] mt-1 leading-relaxed">
            {locale === 'id'
              ? 'Tentukan target durasi video bebas tanpa batas (30 detik, 30 menit, 1 jam, atau lebih). Setelah naskah siap, AI akan membaca karakter di dalamnya untuk tahap Casting foto.'
              : 'Set any target video duration with zero upper limit (30 seconds, 30 minutes, 1 hour, or feature length). Next, AI scans the script to cast & generate every character.'}
          </p>
        </div>

        <div className="space-y-3">
          <div className="space-y-1">
            <label className="text-[11px] font-medium text-[#C2C9D6]">
              Story Premise / Logline
            </label>
            <textarea
              rows={4}
              value={premise}
              onChange={(e) => setPremise(e.target.value)}
              placeholder="Describe your film concept, characters, conflict, and arc..."
              className="w-full rounded-lg studio-input p-2.5 text-[12px] text-[#ECEFF4] resize-none leading-relaxed"
            />
          </div>

          {/* Unlimited Target Video Duration Control */}
          <div className="p-3 sr-panel-card space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-[#E5E9F0] flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#E5A93B]" />
                <span>{locale === 'id' ? 'Target Durasi Video (Bebas)' : 'Target Video Duration (Unlimited)'}</span>
              </label>
              <span className="font-mono text-[10px] text-[#6EE2AF] bg-[#12221B] px-1.5 py-0.5 rounded border border-[#244837]">
                NO CAP
              </span>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              <input
                type="number"
                min={1}
                step="any"
                value={durationVal}
                onChange={(e) => syncDuration(e.target.value, durationUnit)}
                aria-label="Target duration amount"
                className="col-span-3 rounded bg-[#0A0A0B] border border-[#2D2D34] focus:border-[#E5A93B] focus:outline-none px-2.5 py-1.5 font-mono text-[13px] text-[#F2F4F8]"
              />
              <select
                value={durationUnit}
                onChange={(e) => syncDuration(durationVal, e.target.value as DurationUnit)}
                className="col-span-2 rounded bg-[#0A0A0B] border border-[#2D2D34] px-2 py-1.5 text-[12px] text-[#DCE1EA]"
              >
                <option value="seconds">{locale === 'id' ? 'Detik' : 'Seconds'}</option>
                <option value="minutes">{locale === 'id' ? 'Menit' : 'Minutes'}</option>
                <option value="hours">{locale === 'id' ? 'Jam' : 'Hours'}</option>
              </select>
            </div>

            {/* Quick Duration Presets (30s -> 2h+) */}
            <div className="flex flex-wrap gap-1">
              {DURATION_PRESETS.map((p) => {
                const presetSec = p.value * unitMultiplier(p.unit);
                const active = computedTotalSeconds === presetSec;
                return (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => syncDuration(String(p.value), p.unit)}
                    className={`px-2 py-0.5 rounded font-mono text-[10px] border transition-colors ${
                      active
                        ? 'bg-[#292213] border-[#E5A93B] text-[#F5CC75]'
                        : 'bg-[#0E1117] border-[#26262C] text-[#9BA3B0] hover:text-white'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            {/* Pacing & Runtime Telemetry */}
            <div className="pt-1.5 border-t border-[#222733] flex items-center justify-between text-[10px] font-mono text-[#8A93A3]">
              <span>
                Runtime: <strong className="text-[#E5A93B]">{formatHumanDuration(computedTotalSeconds)}</strong>
              </span>
              <span>~{estimatedShots.toLocaleString()} beats @ {avgBeatSeconds}s</span>
            </div>

            <div className="flex items-center justify-between gap-2 text-[10px] text-[#7D8696]">
              <span>Shot Pacing</span>
              <input
                type="range"
                min={3}
                max={12}
                value={avgBeatSeconds}
                onChange={(e) => setAvgBeatSeconds(Number(e.target.value))}
                className="studio-slider flex-1"
              />
              <span className="font-mono text-[#CFD5E0] w-8 text-right">{avgBeatSeconds}s</span>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-[#C2C9D6]">Genre</label>
            <select
              value={genre}
              onChange={(e) => onMetaChange({ genre: e.target.value })}
              className="w-full rounded bg-[#0A0A0B] border border-[#28282E] px-2.5 py-1.5 text-[12px] text-[#DCE1EA]"
            >
              {GENRES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-[#C2C9D6]">
              Cinematography &amp; Look Direction
            </label>
            <input
              value={visualStyle}
              onChange={(e) => setVisualStyle(e.target.value)}
              className="w-full rounded bg-[#0A0A0B] border border-[#28282E] focus:border-[#E5A93B] focus:outline-none px-2.5 py-1.5 text-[12px] text-[#DCE1EA]"
            />
          </div>

          <button
            type="button"
            disabled={generating || !premise.trim()}
            onClick={() => void handleGenerate()}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded font-semibold text-[12px] bg-[#E5A93B] hover:bg-[#EEB64D] text-[#0A0A0B] transition-colors disabled:opacity-50"
          >
            {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
            <span>
              {generating
                ? 'Drafting Screenplay with AI...'
                : `${t(locale, 'aiScriptGen')} (${formatHumanDuration(computedTotalSeconds)})`}
            </span>
          </button>

          {scriptError && (
            <div className="flex items-start gap-2 rounded bg-[#2A1315] border border-[#E5484D]/60 p-2.5 text-[11px] text-[#FFB4B8]">
              <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#FF6B70]" />
              <span className="break-all font-mono">{scriptError}</span>
            </div>
          )}

          <div className="text-[10px] font-mono text-[#767F8E] bg-[#161619] border border-[#242429] rounded p-2.5 space-y-1">
            <div>
              Script AI:{' '}
              <span className="text-[#DCE1EA]">
                {providers.script.provider === 'demo'
                  ? 'Local Parser (No Key)'
                  : `${providers.script.provider === 'custom' ? '9router / Custom' : providers.script.provider} (${providers.script.model})`}
              </span>
            </div>
            <div>
              Image AI:{' '}
              <span className={providers.image.provider === 'demo' ? 'text-[#9BA3B0]' : 'text-[#6EE2AF]'}>
                {providers.image.provider === 'demo'
                  ? 'Local Mock (No Key)'
                  : `${providers.image.provider === 'custom' ? '9router / Custom' : providers.image.provider} (${providers.image.model})`}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Manual / Imported Fountain Screenplay Editor + Casting Pipeline CTA */}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="h-12 shrink-0 px-5 border-b border-[#242429] bg-[#141416] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-4 h-4 text-[#E5A93B] shrink-0" />
            <span className="text-[12px] font-semibold text-[#ECEFF4] truncate">
              {t(locale, 'manualScript')} (Fountain / Plain Text)
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded text-[11px] font-medium bg-[#1B1F28] hover:bg-[#242A36] text-[#DCE1EA] border border-[#2B313F]"
            >
              <Upload className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Import .fountain / .txt</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".txt,.fountain,.md"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFileUpload(f);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={() => onApplyBreakdown(scriptText, computedTotalSeconds)}
              className="hidden xl:flex items-center gap-1 px-2.5 py-1.5 rounded text-[11px] text-[#B8C0CE] hover:text-white bg-[#191D26] hover:bg-[#232936] border border-[#2A303E]"
            >
              <span>Direct to Timeline</span>
            </button>

            <button
              type="button"
              disabled={scanningCast || !scriptText.trim()}
              onClick={() => void handleScanCharacters()}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded text-[11px] font-semibold bg-[#34B37E] hover:bg-[#3EC28B] text-[#07150E] transition-colors disabled:opacity-50"
            >
              {scanningCast ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Users className="w-3.5 h-3.5" />
              )}
              <span>
                {scanningCast
                  ? providers.script.provider === 'demo'
                    ? 'Reading Characters...'
                    : 'AI Analyzing Script...'
                  : locale === 'id'
                    ? 'Baca & Casting Karakter'
                    : 'Next: Read & Cast Characters'}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 p-5 overflow-hidden flex flex-col gap-2">
          <textarea
            value={scriptText}
            onChange={(e) => onScriptChange(e.target.value)}
            spellCheck={false}
            className="flex-1 w-full max-w-4xl mx-auto rounded-xl bg-[#141416] border border-white/[0.08] focus:border-[#E5A93B]/70 focus:outline-none p-6 font-mono text-[13px] leading-[1.75] text-[#E6EAF0] resize-none shadow-inner"
            placeholder="Write, paste, or generate your screenplay here. Then click 'Read & Cast Characters' to extract every character and generate their visual portraits..."
          />
          <div className="w-full max-w-4xl mx-auto px-1 flex items-center justify-between text-[10.5px] font-mono text-[#6F7889]">
            <span>
              {scriptText.split(/\r?\n/).length} lines ·{' '}
              {scriptText.trim() ? scriptText.trim().split(/\s+/).length : 0} words
            </span>
            <span>
              Target: {formatHumanDuration(computedTotalSeconds)} (~{estimatedShots} beats)
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

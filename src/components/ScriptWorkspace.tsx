import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  FileText,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import type { AIProvidersConfig, Locale } from '../types/studio';
import { generateScriptWithAI } from '../lib/aiProviders';
import { t } from '../lib/i18n';

interface ScriptWorkspaceProps {
  scriptText: string;
  genre: string;
  logline: string;
  providers: AIProvidersConfig;
  locale: Locale;
  onScriptChange: (text: string) => void;
  onMetaChange: (patch: { genre?: string; logline?: string }) => void;
  onApplyBreakdown: (scriptText: string) => void;
  onNotify: (msg: string) => void;
}

const GENRES = [
  'Neo-Noir Sci-Fi',
  'Psychological Thriller',
  'Intimate Drama',
  'Documentary Essay',
  'Historical Epic',
  'Commercial Film',
  'Cyberpunk Action',
  'Horror / Mystery',
];

export const ScriptWorkspace: React.FC<ScriptWorkspaceProps> = ({
  scriptText,
  genre,
  logline,
  providers,
  locale,
  onScriptChange,
  onMetaChange,
  onApplyBreakdown,
  onNotify,
}) => {
  const [premise, setPremise] = useState(
    logline ||
      'A lonely sound archivist discovers a subway platform that only opens at 11:58 PM on rainy nights.'
  );
  const [shotCount, setShotCount] = useState(6);
  const [visualStyle, setVisualStyle] = useState(
    'ARRI Alexa Mini LF, 40mm anamorphic, tungsten practicals against wet nocturnal shadows'
  );
  const [generating, setGenerating] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleGenerate = async () => {
    if (!premise.trim()) return;
    setGenerating(true);
    try {
      const result = await generateScriptWithAI(
        {
          premise: premise.trim(),
          genre,
          shotCount,
          visualStyle,
          language: locale,
        },
        providers
      );
      onScriptChange(result.scriptText);
      onMetaChange({ logline: premise.trim(), genre });
      onNotify(`Script generated via ${result.providerUsed}. Ready to break down into shots.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Script generation failed');
    } finally {
      setGenerating(false);
    }
  };

  const handleFileUpload = async (file: File) => {
    const text = await file.text();
    onScriptChange(text);
    onNotify(`Imported script "${file.name}". Click "Break Down into Shots & Bible" to build your graph.`);
  };

  return (
    <div className="flex-1 min-h-0 flex bg-[#0E1014] overflow-hidden">
      {/* Left: AI Screenplay Generator Panel */}
      <div className="w-[360px] shrink-0 bg-[#111317] border-r border-[#232730] p-5 overflow-y-auto space-y-5">
        <div>
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[#F2F4F8]">
            <Sparkles className="w-4 h-4 text-[#E5A93B]" />
            <span>{t(locale, 'aiScriptGen')}</span>
          </div>
          <p className="text-[11px] text-[#8A92A0] mt-1 leading-relaxed">
            {locale === 'id'
              ? 'Buat naskah terstruktur lengkap dengan arahan kamera, dialog, dan SFX menggunakan AI, atau langsung tulis/impor naskah milikmu di sebelah kanan.'
              : 'Generate a production Fountain screenplay with shot tags, dialogue, and SFX cues, or write and import your own script on the right.'}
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
              placeholder="Describe your film idea, main character, conflict, and emotional ending..."
              className="w-full rounded bg-[#0B0C0E] border border-[#272D38] focus:border-[#E5A93B] focus:outline-none p-2.5 text-[12px] text-[#ECEFF4] resize-none leading-relaxed"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[#C2C9D6]">Genre</label>
              <select
                value={genre}
                onChange={(e) => onMetaChange({ genre: e.target.value })}
                className="w-full rounded bg-[#0B0C0E] border border-[#272D38] px-2.5 py-1.5 text-[12px] text-[#DCE1EA]"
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
                Target Shots ({shotCount})
              </label>
              <input
                type="range"
                min={3}
                max={12}
                value={shotCount}
                onChange={(e) => setShotCount(Number(e.target.value))}
                className="studio-slider w-full mt-2.5"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-[#C2C9D6]">
              Cinematography &amp; Look Direction
            </label>
            <input
              value={visualStyle}
              onChange={(e) => setVisualStyle(e.target.value)}
              className="w-full rounded bg-[#0B0C0E] border border-[#272D38] focus:border-[#E5A93B] focus:outline-none px-2.5 py-1.5 text-[12px] text-[#DCE1EA]"
            />
          </div>

          <button
            type="button"
            disabled={generating || !premise.trim()}
            onClick={() => void handleGenerate()}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded font-semibold text-[12px] bg-[#E5A93B] hover:bg-[#EEB64D] text-[#0B0C0E] transition-colors disabled:opacity-50"
          >
            <Wand2 className="w-4 h-4" />
            <span>
              {generating ? 'Drafting Screenplay...' : t(locale, 'aiScriptGen')}
            </span>
          </button>

          <div className="text-[10px] font-mono text-[#767F8E] bg-[#151820] border border-[#232833] rounded p-2.5">
            Active Script AI:{' '}
            <span className="text-[#DCE1EA]">
              {providers.script.provider === 'demo'
                ? 'Built-in Local Screenplay Engine'
                : `${providers.script.provider} (${providers.script.model})`}
            </span>
          </div>
        </div>

        {/* Fountain Format Cheat Sheet */}
        <div className="p-3 rounded bg-[#14171D] border border-[#232833] space-y-1.5">
          <div className="text-[11px] font-semibold text-[#CFD5E0]">
            Screenplay Syntax Supported
          </div>
          <div className="font-mono text-[10px] text-[#868E9D] space-y-1 leading-relaxed">
            <div><span className="text-[#E5A93B]">INT. / EXT.</span> auto-creates Location Set</div>
            <div><span className="text-[#E5A93B]">CHARACTER NAME</span> auto-creates Character &amp; Voice</div>
            <div><span className="text-[#E5A93B]">[SHOT: ... | MOTION: ... | SFX: ...]</span> locks lens &amp; foley</div>
          </div>
        </div>
      </div>

      {/* Right: Manual / Imported Fountain Screenplay Editor */}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="h-12 shrink-0 px-5 border-b border-[#222630] bg-[#13161C] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#E5A93B]" />
            <span className="text-[12px] font-semibold text-[#ECEFF4]">
              {t(locale, 'manualScript')} (Fountain / Plain Text)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded text-[11px] font-medium bg-[#1B1F28] hover:bg-[#242A36] text-[#DCE1EA] border border-[#2B313F]"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import .fountain / .txt</span>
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
              onClick={() => onApplyBreakdown(scriptText)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded text-[11px] font-semibold bg-[#34B37E] hover:bg-[#3EC28B] text-[#07150E] transition-colors"
            >
              <span>{t(locale, 'breakdownToTimeline')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 p-5 overflow-hidden flex flex-col">
          <textarea
            value={scriptText}
            onChange={(e) => onScriptChange(e.target.value)}
            spellCheck={false}
            className="flex-1 w-full max-w-4xl mx-auto rounded-lg bg-[#12151B] border border-[#242934] focus:border-[#E5A93B]/70 focus:outline-none p-6 font-mono text-[13px] leading-[1.7] text-[#E6EAF0] resize-none shadow-inner"
            placeholder="Write or paste your screenplay here..."
          />
        </div>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  FileText,
  Image as ImageIcon,
  KeyRound,
  Mic,
  Shield,
  Video,
  Waves,
  XCircle,
} from 'lucide-react';
import type { AIProvidersConfig, Locale } from '../types/studio';
import { PROVIDER_CATALOG, testProviderConnection } from '../lib/aiProviders';
import { t } from '../lib/i18n';

interface ProvidersWorkspaceProps {
  config: AIProvidersConfig;
  onChange: (next: AIProvidersConfig) => void;
  locale: Locale;
}

const CATEGORIES: {
  key: keyof AIProvidersConfig;
  title: string;
  desc: string;
  icon: React.ReactNode;
}[] = [
  {
    key: 'script',
    title: 'Script & Screenplay Generator (LLM)',
    desc: 'Generates structured Fountain screenplays, dialogue, and scene breakdowns.',
    icon: <FileText className="w-4 h-4 text-[#E5A93B]" />,
  },
  {
    key: 'image',
    title: 'Image Generation & Region Inpainting',
    desc: 'Generates cinema key frames and executes localized right-click canvas fixes.',
    icon: <ImageIcon className="w-4 h-4 text-[#6EE2AF]" />,
  },
  {
    key: 'video',
    title: 'Image-to-Video & Direct Video Generator',
    desc: 'Animates key frames or synthesizes direct video shots with camera motion.',
    icon: <Video className="w-4 h-4 text-[#7CC2F5]" />,
  },
  {
    key: 'voice',
    title: 'Voice Over & Character Acting (TTS)',
    desc: 'Generates character-locked dialogue and narration synced to the timeline.',
    icon: <Mic className="w-4 h-4 text-[#B69CF5]" />,
  },
  {
    key: 'sfx',
    title: 'SFX & Cinema Foley Soundscapes',
    desc: 'Generates synchronized ambient sound effects and foley beats per shot.',
    icon: <Waves className="w-4 h-4 text-[#E6AC63]" />,
  },
];

export const ProvidersWorkspace: React.FC<ProvidersWorkspaceProps> = ({
  config,
  onChange,
  locale,
}) => {
  const [statusMap, setStatusMap] = useState<
    Record<string, { ok: boolean; message: string }>
  >({});

  const updateCategory = (
    key: keyof AIProvidersConfig,
    patch: Partial<AIProvidersConfig[typeof key]>
  ) => {
    onChange({
      ...config,
      [key]: {
        ...config[key],
        ...patch,
      },
    });
  };

  const handleTest = async (key: keyof AIProvidersConfig) => {
    const res = await testProviderConnection(key, config);
    setStatusMap((prev) => ({ ...prev, [key]: res }));
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-[#0E1014] p-6">
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Privacy & BYOK Header Banner */}
        <div className="rounded-lg bg-[#14171D] border border-[#252A34] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded bg-[#1B202A] text-[#E5A93B] shrink-0">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-[14px] font-semibold text-[#F2F4F8]">
                Multi-AI Pipeline Connections (BYOK &amp; Local Models)
              </h1>
              <p className="text-[11px] text-[#8B93A1] mt-0.5 leading-relaxed">
                Mix and match any AI provider per role: OpenAI, Google Gemini/Imagen/Veo, Fal.ai (Flux/Kling/Wan), Runway, Luma, ElevenLabs, Replicate, Stability, Ollama, or local ComfyUI. All API keys stay strictly inside your browser storage.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#12211A] border border-[#234535] text-[#6EE2AF] text-[11px] font-mono shrink-0">
            <Shield className="w-3.5 h-3.5" />
            <span>LOCAL KEYS ONLY</span>
          </div>
        </div>

        {/* 5 Provider Category Cards */}
        <div className="grid grid-cols-1 gap-4">
          {CATEGORIES.map(({ key, title, desc, icon }) => {
            const current = config[key];
            const catalog = PROVIDER_CATALOG[key];
            const meta = catalog.find((item) => item.id === current.provider) || catalog[0];
            const status = statusMap[key];

            return (
              <div
                key={key}
                className="rounded-lg bg-[#14171D] border border-[#242934] p-4 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="p-1.5 rounded bg-[#1C2029] border border-[#282E3A]">
                      {icon}
                    </div>
                    <div>
                      <div className="text-[13px] font-semibold text-[#F0F2F5]">{title}</div>
                      <div className="text-[11px] text-[#858E9D]">{desc}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleTest(key)}
                    className="px-3 py-1 rounded text-[11px] font-medium bg-[#1C212B] hover:bg-[#252B37] text-[#DCE1EA] border border-[#2C3342] self-start sm:self-auto"
                  >
                    {t(locale, 'testConnection')}
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {/* Provider Select */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono uppercase text-[#7C8594]">
                      Provider
                    </label>
                    <select
                      value={current.provider}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        const nextMeta =
                          catalog.find((c) => c.id === nextId) || catalog[0];
                        updateCategory(key, {
                          provider: nextId as never,
                          model: nextMeta.defaultModel,
                          baseUrl: nextMeta.defaultBaseUrl || '',
                        });
                      }}
                      className="w-full rounded bg-[#0D0F12] border border-[#262B36] px-2.5 py-1.5 text-[12px] text-[#ECEFF4]"
                    >
                      {catalog.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Model Input / Selector */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono uppercase text-[#7C8594]">
                      Model ID
                    </label>
                    <input
                      list={`models-${key}`}
                      value={current.model}
                      onChange={(e) => updateCategory(key, { model: e.target.value })}
                      className="w-full rounded bg-[#0D0F12] border border-[#262B36] px-2.5 py-1.5 font-mono text-[11px] text-[#ECEFF4]"
                    />
                    <datalist id={`models-${key}`}>
                      {meta.models.map((m) => (
                        <option key={m} value={m} />
                      ))}
                    </datalist>
                  </div>

                  {/* API Key or Local Base URL */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono uppercase text-[#7C8594] flex items-center gap-1">
                      <KeyRound className="w-3 h-3" />
                      <span>
                        {meta.needsKey ? 'API Key (Browser Local)' : 'Endpoint URL (Optional)'}
                      </span>
                    </label>
                    {meta.needsKey ? (
                      <input
                        type="password"
                        value={current.apiKey}
                        onChange={(e) => updateCategory(key, { apiKey: e.target.value })}
                        placeholder={`Paste ${meta.label.split(' ')[0]} API key...`}
                        className="w-full rounded bg-[#0D0F12] border border-[#262B36] focus:border-[#E5A93B] focus:outline-none px-2.5 py-1.5 font-mono text-[11px] text-[#ECEFF4]"
                      />
                    ) : (
                      <input
                        value={current.baseUrl || ''}
                        onChange={(e) => updateCategory(key, { baseUrl: e.target.value })}
                        placeholder={meta.defaultBaseUrl || 'Built-in engine (no endpoint needed)'}
                        disabled={current.provider === 'demo'}
                        className="w-full rounded bg-[#0D0F12] border border-[#262B36] px-2.5 py-1.5 font-mono text-[11px] text-[#ECEFF4] disabled:opacity-45"
                      />
                    )}
                  </div>
                </div>

                {/* Footer Row: Provider Note + Local Proxy Toggle */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-[11px] text-[#7D8696]">
                  <span>{meta.note}</span>
                  {current.provider !== 'demo' && (
                    <label className="flex items-center gap-1.5 text-[11px] text-[#B8C0CE] cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={current.useLocalProxy}
                        onChange={(e) =>
                          updateCategory(key, { useLocalProxy: e.target.checked })
                        }
                        className="accent-[#E5A93B]"
                      />
                      <span>Route via local Vite CORS relay (/api/ai-proxy)</span>
                    </label>
                  )}
                </div>

                {status && (
                  <div
                    className={`flex items-center gap-2 px-3 py-1.5 rounded text-[11px] border ${
                      status.ok
                        ? 'bg-[#12221B] border-[#254A39] text-[#6EE2AF]'
                        : 'bg-[#281517] border-[#4E2428] text-[#FF9296]'
                    }`}
                  >
                    {status.ok ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{status.message}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

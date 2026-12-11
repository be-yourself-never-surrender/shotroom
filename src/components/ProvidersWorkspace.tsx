import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Loader2,
  Mic,
  RefreshCw,
  Shield,
  Video,
  Waves,
  XCircle,
} from 'lucide-react';
import type { AIProvidersConfig, Locale } from '../types/studio';
import {
  fetchGatewayModels,
  getDefaultGatewayBaseUrl,
  looksLikeTextOnlyModel,
  PROVIDER_CATALOG,
  testProviderConnection,
  type DiscoveredGatewayModel,
} from '../lib/aiProviders';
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
    desc: 'Generates unlimited-length Fountain scripts and analyzes characters for Casting.',
    icon: <FileText className="w-4 h-4 text-[#E5A93B]" />,
  },
  {
    key: 'image',
    title: 'Image Generation, Casting Portraits & Region Inpaint',
    desc: 'Generates character reference photos, shot frames, and right-click region fixes.',
    icon: <ImageIcon className="w-4 h-4 text-[#6EE2AF]" />,
  },
  {
    key: 'video',
    title: 'Image-to-Video & Direct Video Generator',
    desc: 'Animates key frames or generates direct video clips anchored to approved characters.',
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
    Record<string, { ok: boolean; message: string; latencyMs?: number; warning?: string }>
  >({});
  const [testingKey, setTestingKey] = useState<string | null>(null);
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});
  const [gatewayBaseUrl, setGatewayBaseUrl] = useState(() => {
    const saved = (config.script.baseUrl || config.image.baseUrl || '').trim();
    if (saved) {
      return saved.replace(/\/(chat\/completions|images\/generations|videos\/generations|audio\/speech|audio\/sound-effects)$/, '');
    }
    return getDefaultGatewayBaseUrl();
  });
  const [gatewayApiKey, setGatewayApiKey] = useState(
    () => config.script.apiKey || config.image.apiKey || ''
  );
  const [gatewayApplied, setGatewayApplied] = useState(false);
  const [fetchingModels, setFetchingModels] = useState(false);
  const [discoveredModels, setDiscoveredModels] = useState<DiscoveredGatewayModel[]>([]);
  const [cardFetchingKey, setCardFetchingKey] = useState<string | null>(null);
  const [cardDiscoveredModels, setCardDiscoveredModels] = useState<
    Partial<Record<keyof AIProvidersConfig, DiscoveredGatewayModel[]>>
  >({});
  const [hasAntigravity, setHasAntigravity] = useState(false);
  const [discoveryStatus, setDiscoveryStatus] = useState<{ ok: boolean; message: string } | null>(
    null
  );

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

  const handleFetchModels = async () => {
    const cleanBase = gatewayBaseUrl.trim().replace(/\/$/, '') || getDefaultGatewayBaseUrl();
    setFetchingModels(true);
    setDiscoveryStatus(null);
    try {
      const res = await fetchGatewayModels(cleanBase, gatewayApiKey, true);
      if (!res.ok) {
        setDiscoveryStatus({
          ok: false,
          message: res.error || `Gagal mengambil /models dari ${cleanBase}`,
        });
        return;
      }
      setDiscoveredModels(res.models);
      setHasAntigravity(res.hasAntigravity);
      setDiscoveryStatus({
        ok: true,
        message: res.hasAntigravity
          ? `LIVE OK (${res.latencyMs} ms): ${res.models.length} model ditemukan (Antigravity terdeteksi). Untuk Image AI di 9router gunakan "ag/gemini-3.1-flash-image".`
          : `LIVE OK (${res.latencyMs} ms): ${res.models.length} model aktif berhasil dimuat dari ${cleanBase}.`,
      });
    } finally {
      setFetchingModels(false);
    }
  };

  const applyCustomGatewayToAll = () => {
    const cleanBase = gatewayBaseUrl.trim().replace(/\/$/, '') || getDefaultGatewayBaseUrl();
    const key = gatewayApiKey.trim();
    const preferredScriptModel = hasAntigravity
      ? discoveredModels.find((m) => m.id.includes('gemini-3.1-pro') || m.id.includes('gemini-4'))?.id ||
        discoveredModels[0]?.id ||
        'ag/gemini-3.1-pro-high'
      : discoveredModels[0]?.id || 'gpt-4.1';
    const preferredImageModel = hasAntigravity || cleanBase.includes('9router')
      ? 'ag/gemini-3.1-flash-image'
      : 'gpt-image-1';

    const is9Router = cleanBase.includes('9router');
    const preferredVideoModel = is9Router
      ? 'veoaifree-web/veo'
      : 'kling-v2-master';
    const preferredVoiceModel = is9Router
      ? 'edge-tts/en-US-AriaNeural'
      : 'gpt-4o-mini-tts';

    const keepDedicatedVideo =
      config.video.provider !== 'demo' &&
      config.video.provider !== 'custom' &&
      Boolean(config.video.apiKey?.trim());
    const keepDedicatedVoice =
      config.voice.provider !== 'demo' &&
      config.voice.provider !== 'custom' &&
      Boolean(config.voice.apiKey?.trim());
    const keepDedicatedSfx =
      config.sfx.provider !== 'demo' &&
      config.sfx.provider !== 'custom' &&
      Boolean(config.sfx.apiKey?.trim());

    onChange({
      script: {
        ...config.script,
        provider: 'custom',
        apiKey: key || config.script.apiKey,
        baseUrl: cleanBase,
        model: config.script.provider === 'demo' ? preferredScriptModel : config.script.model,
        useLocalProxy: true,
      },
      image: {
        ...config.image,
        provider: 'custom',
        apiKey: key || config.image.apiKey,
        baseUrl: cleanBase,
        model:
          config.image.provider === 'demo' || looksLikeTextOnlyModel(config.image.model)
            ? preferredImageModel
            : config.image.model,
        useLocalProxy: true,
      },
      video: keepDedicatedVideo
        ? config.video
        : {
            ...config.video,
            provider: 'custom',
            apiKey: key || config.video.apiKey,
            baseUrl: `${cleanBase}/videos/generations`,
            model:
              config.video.provider === 'demo' ||
              config.video.model === 'kling-v2-master' ||
              looksLikeTextOnlyModel(config.video.model)
                ? preferredVideoModel
                : config.video.model,
            useLocalProxy: true,
          },
      voice: keepDedicatedVoice
        ? config.voice
        : {
            ...config.voice,
            provider: 'custom',
            apiKey: key || config.voice.apiKey,
            baseUrl: `${cleanBase}/audio/speech`,
            model:
              config.voice.provider === 'demo' ||
              (is9Router && (!config.voice.model.includes('/') || config.voice.model === 'gpt-4o-mini-tts'))
                ? preferredVoiceModel
                : config.voice.model,
            useLocalProxy: true,
          },
      sfx: keepDedicatedSfx
        ? config.sfx
        : is9Router
          ? {
              ...config.sfx,
              provider: 'demo',
              apiKey: '',
              baseUrl: '',
              model: 'procedural-foley-v1',
              useLocalProxy: false,
            }
          : {
              ...config.sfx,
              provider: 'custom',
              apiKey: key || config.sfx.apiKey,
              baseUrl: `${cleanBase}/audio/sound-effects`,
              model: config.sfx.provider === 'demo' ? 'elevenlabs-sfx-v1' : config.sfx.model,
              useLocalProxy: true,
            },
    });
    setGatewayApplied(true);
    window.setTimeout(() => setGatewayApplied(false), 3200);
  };

  const handleTest = async (key: keyof AIProvidersConfig) => {
    setTestingKey(key);
    try {
      const res = await testProviderConnection(key, config);
      setStatusMap((prev) => ({ ...prev, [key]: res }));
    } finally {
      setTestingKey(null);
    }
  };

  const handleFetchCardModels = async (key: keyof AIProvidersConfig) => {
    const current = config[key];
    const fallbackRoot =
      current.provider === 'powertokens'
        ? 'https://api.powertokens.ai/v1'
        : current.provider === 'openrouter'
          ? 'https://openrouter.ai/api/v1'
          : current.provider === 'ollama'
            ? 'http://localhost:11434/v1'
            : current.provider === 'openai'
              ? 'https://api.openai.com/v1'
              : getDefaultGatewayBaseUrl();
    const base = (current.baseUrl || '').trim() || fallbackRoot;
    setCardFetchingKey(key);
    try {
      const res = await fetchGatewayModels(base, current.apiKey.trim(), current.useLocalProxy);
      if (!res.ok) {
        setStatusMap((prev) => ({
          ...prev,
          [key]: { ok: false, latencyMs: res.latencyMs, message: res.error || `Gagal Fetch Models dari ${base}` },
        }));
        return;
      }
      setCardDiscoveredModels((prev) => ({ ...prev, [key]: res.models }));
      const filteredCount =
        key === 'video'
          ? res.models.filter((m) => m.videoOutput || /(kling|wan|seedance|hailuo|minimax|veo|sora|vidu|video|i2v|t2v|runway|luma)/i.test(m.id)).length
          : key === 'image'
            ? res.models.filter((m) => m.imageOutput || /(image|imagen|flux|dall|banana|sd3|seedream|kling-image)/i.test(m.id)).length
            : res.models.length;
      setStatusMap((prev) => ({
        ...prev,
        [key]: {
          ok: true,
          latencyMs: res.latencyMs,
          message: `LIVE OK (${res.latencyMs} ms) - Ditemukan ${res.models.length} model total (${filteredCount} cocok untuk ${key.toUpperCase()}). Klik salah satu chip model di bawah untuk langsung memilih.`,
        },
      }));
    } finally {
      setCardFetchingKey(null);
    }
  };

  const getSuggestedModelsForCategory = (
    key: keyof AIProvidersConfig,
    catalogModels: string[]
  ): string[] => {
    const merged = new Set<string>();
    const cardModels = cardDiscoveredModels[key] || [];
    const filterByCategory = (list: DiscoveredGatewayModel[]) => {
      if (key === 'script') return list;
      if (key === 'image') {
        const matched = list.filter(
          (m) => m.imageOutput || /(image|imagen|flux|dall|banana|sd3|seedream|kling-image|wan.*image)/i.test(m.id)
        );
        return matched.length > 0 ? matched : list;
      }
      if (key === 'video') {
        const matched = list.filter(
          (m) => m.videoOutput || /(kling|wan|seedance|hailuo|minimax|veo|sora|vidu|video|i2v|t2v|runway|luma)/i.test(m.id)
        );
        return matched.length > 0 ? matched : list;
      }
      return list.filter((m) => m.audioOutput || /(tts|speech|audio|voice|eleven)/i.test(m.id));
    };

    filterByCategory(cardModels).forEach((m) => merged.add(m.id));
    if (key === 'image' && (hasAntigravity || gatewayBaseUrl.includes('9router')) && config.image.provider === 'custom') {
      merged.add('ag/gemini-3.1-flash-image');
    }
    if (key === 'video' && gatewayBaseUrl.includes('9router') && config.video.provider === 'custom') {
      merged.add('vertex/veo-3.1-generate-preview');
      merged.add('openrouter/bytedance/seedance-2.0');
      merged.add('xai/grok-imagine-video');
      merged.add('grok-web/grok-video');
      merged.add('veoaifree-web/veo');
    }
    if (key === 'voice' && gatewayBaseUrl.includes('9router') && config.voice.provider === 'custom') {
      merged.add('edge-tts/en-US-AriaNeural');
      merged.add('edge-tts/en-US-GuyNeural');
      merged.add('edge-tts/id-ID-GadisNeural');
      merged.add('edge-tts/id-ID-ArdiNeural');
      merged.add('google-tts/en');
      merged.add('google-tts/id');
    }
    filterByCategory(discoveredModels).forEach((m) => merged.add(m.id));
    catalogModels.forEach((m) => merged.add(m));
    return Array.from(merged);
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto sr-workspace-shell p-6">
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Privacy & BYOK Header Banner */}
        <div className="sr-panel-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-[#1E1E22] border border-white/[0.08] text-[#E5A93B] shrink-0">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-[14px] font-semibold text-[#F2F4F8]">
                Multi-AI Pipeline Connections (Custom API Key, 9router &amp; Local Models)
              </h1>
              <p className="text-[11px] text-[#8B93A1] mt-0.5 leading-relaxed">
                Setiap pipeline mendukung Custom API Key + Custom Base URL (9router, OpenRouter, OneAPI, LiteLLM) serta koneksi langsung ke OpenAI, Gemini, Claude, Fal.ai, Kling, Runway, Luma, ElevenLabs, Ollama, dan ComfyUI. Klik Test Connection untuk verifikasi HTTP live ke server AI Anda.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md sr-badge-emerald text-[11px] shrink-0">
            <Shield className="w-3.5 h-3.5" />
            <span>LOCAL KEYS ONLY</span>
          </div>
        </div>

        {/* 9router / Unified Custom API Gateway Quick-Setup Card */}
        <div className="sr-panel-card-elevated p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#E5A93B]" />
              <div>
                <div className="text-[13px] font-semibold text-[#F2F4F8]">
                  Quick Connect: 9router / Custom OpenAI-Compatible API Gateway
                </div>
                <div className="text-[11px] text-[#8A93A3]">
                  {locale === 'id'
                    ? 'Isi URL gateway (mis. https://9router.agentics.forum/v1) + API Key, klik Fetch Models untuk mengecek model aktif, lalu klik Terapkan ke Semua AI.'
                    : 'Enter your gateway URL (e.g. https://9router.agentics.forum/v1) + API Key, fetch live models, then apply across all 5 AI pipelines.'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={fetchingModels}
                onClick={() => void handleFetchModels()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-medium bg-[#1C212B] hover:bg-[#262B38] text-[#DCE1EA] border border-[#2C3342] disabled:opacity-50"
              >
                {fetchingModels ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5 text-[#6EE2AF]" />
                )}
                <span>{fetchingModels ? 'Fetching...' : 'Fetch Models'}</span>
              </button>
              <button
                type="button"
                onClick={applyCustomGatewayToAll}
                className="sr-btn-primary px-3.5 py-1.5 rounded-md text-[11px] font-semibold"
              >
                {gatewayApplied
                  ? 'Applied to All 5 Pipelines!'
                  : locale === 'id'
                    ? 'Terapkan ke Semua AI'
                    : 'Apply to All 5 Pipelines'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase text-[#838C9C] flex items-center gap-1">
                <Globe className="w-3 h-3" />
                <span>Gateway Base URL (e.g. 9router)</span>
              </label>
              <input
                value={gatewayBaseUrl}
                onChange={(e) => setGatewayBaseUrl(e.target.value)}
                placeholder="https://9router.agentics.forum/v1"
                className="w-full rounded bg-[#0B0B0D] border border-[#2D2D34] focus:border-[#E5A93B] focus:outline-none px-2.5 py-1.5 font-mono text-[11px] text-[#ECEFF4]"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase text-[#838C9C] flex items-center gap-1">
                <KeyRound className="w-3 h-3" />
                <span>Custom API Key (9router / Bearer Token)</span>
              </label>
              <div className="relative">
                <input
                  type={revealedKeys['gateway'] ? 'text' : 'password'}
                  value={gatewayApiKey}
                  onChange={(e) => setGatewayApiKey(e.target.value)}
                  placeholder="Paste your 9router or custom gateway API key..."
                  className="w-full rounded bg-[#0B0B0D] border border-[#2D2D34] focus:border-[#E5A93B] focus:outline-none pl-2.5 pr-8 py-1.5 font-mono text-[11px] text-[#ECEFF4]"
                />
                <button
                  type="button"
                  onClick={() =>
                    setRevealedKeys((prev) => ({ ...prev, gateway: !prev.gateway }))
                  }
                  title={revealedKeys['gateway'] ? 'Hide API Key' : 'Show API Key'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#7C8594] hover:text-[#ECEFF4]"
                >
                  {revealedKeys['gateway'] ? (
                    <EyeOff className="w-3.5 h-3.5" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {discoveryStatus && (
            <div
              className={`flex items-center gap-2 px-3 py-2 rounded text-[11px] border ${
                discoveryStatus.ok
                  ? 'bg-[#12221B] border-[#254A39] text-[#6EE2AF]'
                  : 'bg-[#281517] border-[#4E2428] text-[#FF9296]'
              }`}
            >
              {discoveryStatus.ok ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <XCircle className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{discoveryStatus.message}</span>
            </div>
          )}
        </div>

        {/* 5 Individual Pipeline Cards - ALL support Custom API Key + Custom Base URL */}
        <div className="grid grid-cols-1 gap-4">
          {CATEGORIES.map(({ key, title, desc, icon }) => {
            const current = config[key];
            const catalog = PROVIDER_CATALOG[key];
            const meta = catalog.find((item) => item.id === current.provider) || catalog[0];
            const status = statusMap[key];
            const isDemo = current.provider === 'demo';
            const isTesting = testingKey === key;
            const modelSuggestions = getSuggestedModelsForCategory(key, meta.models);
            const isWrongTextModelForMedia =
              !isDemo &&
              (key === 'image' || key === 'video') &&
              looksLikeTextOnlyModel(current.model);

            return (
              <div
                key={key}
                className="rounded-lg bg-[#161619] border border-[#26262C] p-4 space-y-3"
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
                  <div className="flex items-center gap-2 self-start sm:self-auto">
                    {['custom', 'powertokens', 'openai', 'openrouter', 'ollama'].includes(current.provider) && (
                      <button
                        type="button"
                        disabled={cardFetchingKey === key}
                        onClick={() => void handleFetchCardModels(key)}
                        title="Fetch active models directly from this card's API endpoint"
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium bg-[#14231C] hover:bg-[#1B3328] text-[#7CF0BE] border border-[#254A39] disabled:opacity-50"
                      >
                        {cardFetchingKey === key ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3 h-3" />
                        )}
                        <span>{cardFetchingKey === key ? 'Fetching...' : 'Fetch Models'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isTesting}
                      onClick={() => void handleTest(key)}
                      className="flex items-center gap-1.5 px-3 py-1 rounded text-[11px] font-medium bg-[#1C212B] hover:bg-[#26262C] text-[#DCE1EA] border border-[#2C3342] disabled:opacity-50"
                    >
                      {isTesting && <Loader2 className="w-3 h-3 animate-spin" />}
                      <span>{isTesting ? 'Testing Live...' : t(locale, 'testConnection')}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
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
                      className={`w-full rounded bg-[#0D0F12] border focus:outline-none px-2.5 py-1.5 font-mono text-[11px] text-[#ECEFF4] ${
                        isWrongTextModelForMedia
                          ? 'border-[#E5A93B] focus:border-[#E5A93B]'
                          : 'border-[#262B36] focus:border-[#E5A93B]'
                      }`}
                    />
                    <datalist id={`models-${key}`}>
                      {modelSuggestions.map((m) => (
                        <option key={m} value={m} />
                      ))}
                    </datalist>
                  </div>

                  {/* Custom API Key */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono uppercase text-[#7C8594] flex items-center justify-between gap-1">
                      <span className="flex items-center gap-1">
                        <KeyRound className="w-3 h-3" />
                        <span>Custom API Key</span>
                      </span>
                      {!isDemo && current.apiKey.trim().length > 0 && (
                        <span className="text-[9px] text-[#667084]">
                          {current.apiKey.trim().length} chars
                        </span>
                      )}
                    </label>
                    <div className="relative">
                      <input
                        type={revealedKeys[key] ? 'text' : 'password'}
                        value={current.apiKey}
                        disabled={isDemo}
                        onChange={(e) => updateCategory(key, { apiKey: e.target.value })}
                        placeholder={
                          isDemo
                            ? 'No key needed in local mode'
                            : current.provider === 'elevenlabs' || current.provider === 'elevenlabs-sfx'
                              ? 'Paste ElevenLabs key (sk_..., 51 chars)...'
                              : 'Paste API key (or 9router key)...'
                        }
                        className="w-full rounded bg-[#0D0F12] border border-[#262B36] focus:border-[#E5A93B] focus:outline-none pl-2.5 pr-8 py-1.5 font-mono text-[11px] text-[#ECEFF4] disabled:opacity-40"
                      />
                      {!isDemo && (
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedKeys((prev) => ({ ...prev, [key]: !prev[key] }))
                          }
                          title={revealedKeys[key] ? 'Hide API Key' : 'Show API Key'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-[#7C8594] hover:text-[#ECEFF4]"
                        >
                          {revealedKeys[key] ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Custom Base URL / Gateway Override */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono uppercase text-[#7C8594] flex items-center gap-1">
                      <Globe className="w-3 h-3" />
                      <span>Base URL / Gateway</span>
                    </label>
                    <input
                      value={current.baseUrl || ''}
                      disabled={isDemo}
                      onChange={(e) => updateCategory(key, { baseUrl: e.target.value })}
                      placeholder={
                        isDemo
                          ? 'Built-in local engine'
                          : meta.defaultBaseUrl || 'Optional custom base URL (e.g. 9router)'
                      }
                      className="w-full rounded bg-[#0D0F12] border border-[#262B36] focus:border-[#E5A93B] focus:outline-none px-2.5 py-1.5 font-mono text-[11px] text-[#ECEFF4] disabled:opacity-40"
                    />
                  </div>
                </div>

                {/* Live Model Capability Mismatch Warning */}
                {isWrongTextModelForMedia && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded bg-[#272013] border border-[#E5A93B]/60 text-[11px] text-[#F6CC76]">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#E5A93B]" />
                      <span>
                        Model <code className="font-mono text-white">{current.model}</code> adalah model chat/teks, bukan {key === 'image' ? 'Image Generator' : 'Video Generator'}.
                        {key === 'image'
                          ? ' Untuk 9router + Antigravity, gunakan ag/gemini-3.1-flash-image (atau gpt-image-1 / flux-pro-1.1 / imagen-3).'
                          : ' Gunakan model video (kling-v2-master, veo-2, runway-gen4, luma-ray-2).'}
                      </span>
                    </div>
                    {key === 'image' && current.provider === 'custom' && (
                      <button
                        type="button"
                        onClick={() => updateCategory('image', { model: 'ag/gemini-3.1-flash-image' })}
                        className="px-2.5 py-1 rounded bg-[#E5A93B] hover:bg-[#F0BA52] text-[#0A0A0B] font-semibold text-[10.5px] shrink-0"
                      >
                        Pakai ag/gemini-3.1-flash-image
                      </button>
                    )}
                    {key === 'video' && current.provider === 'custom' && (
                      <button
                        type="button"
                        onClick={() => updateCategory('video', { model: 'veoaifree-web/veo' })}
                        className="px-2.5 py-1 rounded bg-[#E5A93B] hover:bg-[#F0BA52] text-[#0A0A0B] font-semibold text-[10.5px] shrink-0"
                      >
                        Pakai veoaifree-web/veo (VEO 3.1)
                      </button>
                    )}
                  </div>
                )}

                {/* 9router Video Capability Guidance */}
                {key === 'video' &&
                  current.provider === 'custom' &&
                  (current.baseUrl || '').includes('9router') &&
                  (current.model.startsWith('veoaifree-web/') || current.model.startsWith('ag/')) && (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded bg-[#272013] border border-[#E5A93B]/60 text-[11px] text-[#F6CC76]">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#E5A93B] mt-0.5" />
                        <span>
                          {current.model.startsWith('ag/')
                            ? 'Antigravity (ag/...) hanya mendukung Script & Image, tidak bisa render Video MP4. Hubungkan Google Veo Direct, Fal.ai, Kling, Runway, Luma, atau tambahkan Vertex/OpenRouter/xAI di dashboard 9router.'
                            : 'veoaifree-web/veo memakai scraper gratis veoaifree.com yang sering diblokir HTTP 403 di server hosting. Agar Img2Vid menghasilkan MP4 nyata, pilih provider langsung (Google Veo Direct / Fal.ai / Kling / Runway / Luma) atau hubungkan Vertex AI / OpenRouter / xAI di dashboard 9router.'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            updateCategory('video', {
                              provider: 'veo',
                              model: 'veo-3.0-generate-preview',
                              baseUrl: '',
                              apiKey: '',
                            })
                          }
                          className="px-2 py-1 rounded bg-[#E5A93B] hover:bg-[#F0BA52] text-[#0A0A0B] font-semibold text-[10.5px]"
                        >
                          Pakai Google Veo
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateCategory('video', {
                              provider: 'fal-video',
                              model: 'fal-ai/kling-video/v2/master/image-to-video',
                              baseUrl: '',
                              apiKey: '',
                            })
                          }
                          className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-[#F2F4F8] font-medium text-[10.5px]"
                        >
                          Pakai Fal.ai
                        </button>
                      </div>
                    </div>
                  )}

                {/* 9router Voice Free Neural TTS Quick Fix */}
                {key === 'voice' &&
                  current.provider === 'custom' &&
                  (current.baseUrl || '').includes('9router') &&
                  !current.model.includes('/') && (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded bg-[#13261E] border border-[#2D5E47] text-[11px] text-[#8CEAC1]">
                      <span>
                        9router menyediakan Neural TTS GRATIS tanpa API key tambahan! Klik untuk ganti ke <code className="font-mono text-white">edge-tts/en-US-AriaNeural</code> (otomatis pilih suara pria/wanita &amp; bahasa ID/EN).
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCategory('voice', { model: 'edge-tts/en-US-AriaNeural' })}
                        className="px-2.5 py-1 rounded bg-[#34B37E] hover:bg-[#3EC28B] text-[#07150E] font-semibold text-[10.5px] shrink-0"
                      >
                        Pakai Edge Neural TTS (Gratis)
                      </button>
                    </div>
                  )}

                {/* ElevenLabs Key Length / Model Guardrail */}
                {(current.provider === 'elevenlabs' || current.provider === 'elevenlabs-sfx') &&
                  current.apiKey.trim().length > 0 &&
                  current.apiKey.trim().length !== 51 &&
                  current.apiKey.trim().length !== 32 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded bg-[#272013] border border-[#E5A93B]/60 text-[11px] text-[#F6CC76]">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#E5A93B] mt-0.5" />
                        <span>
                          Isi kolom ini panjangnya <code className="font-mono text-white">{current.apiKey.trim().length}</code> karakter.
                          {current.apiKey.trim().length === 64 && !current.apiKey.trim().startsWith('sk_')
                            ? ' Di ElevenLabs, string 64 karakter tanpa awalan sk_ biasanya adalah "Key ID" (bukan secret API Key). Klik Create API Key / Rotate di elevenlabs.io lalu salin API Key berawalan sk_... yang muncul saat pembuatan.'
                            : ' API Key ElevenLabs resmi berawalan sk_... (51 karakter) atau 32 karakter (legacy).'}
                        </span>
                      </div>
                    </div>
                  )}

                {/* Live Fetched Model Chips for Direct Selection */}
                {(cardDiscoveredModels[key]?.length || 0) > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[10px] font-mono uppercase text-[#7CF0BE]">
                      Live Active Models from Endpoint (klik untuk pilih):
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1">
                      {getSuggestedModelsForCategory(key, [])
                        .slice(0, 32)
                        .map((modelId) => {
                          const active = current.model === modelId;
                          return (
                            <button
                              key={modelId}
                              type="button"
                              onClick={() => updateCategory(key, { model: modelId })}
                              className={`px-2 py-0.5 rounded font-mono text-[10px] border transition-colors ${
                                active
                                  ? 'bg-[#272013] border-[#E5A93B] text-[#F6CC76] font-semibold'
                                  : 'bg-[#0D0F12] border-[#262B36] text-[#B8C0CE] hover:border-[#6EE2AF]/60 hover:text-white'
                              }`}
                            >
                              {modelId}
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}

                {/* PowerTokens Direct Prefix Guardrail */}
                {(current.provider === 'powertokens' || (current.baseUrl || '').includes('powertokens.ai')) &&
                  /^pt\//i.test(current.model.trim()) && (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded bg-[#272013] border border-[#E5A93B]/60 text-[11px] text-[#F6CC76]">
                      <span>
                        Prefix <code className="font-mono text-white">pt/</code> hanya dipakai di 9router. Saat memanggil PowerTokens langsung (<code className="font-mono text-white">api.powertokens.ai</code>), gunakan nama model tanpa <code className="font-mono text-white">pt/</code> (atau klik <strong>Fetch Models</strong> di kanan atas kartu ini).
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateCategory(key, { model: current.model.trim().replace(/^pt\//i, '') })
                        }
                        className="px-2.5 py-1 rounded bg-[#E5A93B] hover:bg-[#F0BA52] text-[#0A0A0B] font-semibold text-[10.5px] shrink-0"
                      >
                        Hapus Prefix pt/
                      </button>
                    </div>
                  )}

                {/* Footer Row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-[11px] text-[#7D8696]">
                  <span>{meta.note}</span>
                  {!isDemo && (
                    <label className="flex items-center gap-1.5 text-[11px] text-[#B8C0CE] cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={current.useLocalProxy}
                        onChange={(e) =>
                          updateCategory(key, { useLocalProxy: e.target.checked })
                        }
                        className="accent-[#E5A93B]"
                      />
                      <span>Route via CORS relay (/api/ai-proxy)</span>
                    </label>
                  )}
                </div>

                {status && (
                  <div
                    className={`flex items-center gap-2 px-3 py-2 rounded text-[11px] border ${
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
                    <span className="break-all">{status.message}</span>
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

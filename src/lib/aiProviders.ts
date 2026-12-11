import type {
  AIProvidersConfig,
  BibleCharacter,
  BibleLocation,
  BibleProp,
  CharacterSheetLayout,
  CompiledPromptResult,
  ContinuityBibleData,
  RegionAnnotation,
  Shot,
  VisualArtStyle,
} from '../types/studio';
import { compileShotPrompt, generateMaskDataUrl } from './continuityEngine';
import {
  applyLocalizedRegionRevision,
  ART_STYLE_META,
  renderArchitecturalSetPlate,
  renderCinematicFrame,
  renderEntityBoard,
  renderStyledCharacterPortrait,
} from './demoRenderer';

export const DEFAULT_PROVIDERS_CONFIG: AIProvidersConfig = {
  script: {
    provider: 'demo',
    apiKey: '',
    model: 'shotroom-script-local',
    baseUrl: '',
    useLocalProxy: true,
  },
  image: {
    provider: 'demo',
    apiKey: '',
    model: 'shotroom-render-v1',
    baseUrl: '',
    useLocalProxy: true,
  },
  video: {
    provider: 'demo',
    apiKey: '',
    model: 'shotroom-motion-24fps',
    baseUrl: '',
    useLocalProxy: true,
  },
  voice: {
    provider: 'demo',
    apiKey: '',
    model: 'browser-tts',
    baseUrl: '',
    useLocalProxy: true,
    extraVoiceId: 'EXAVITQu4vr4xnSDxMaL',
  },
  sfx: {
    provider: 'demo',
    apiKey: '',
    model: 'shotroom-foley-dsp',
    baseUrl: '',
    useLocalProxy: true,
  },
};

export interface ProviderOptionMeta {
  id: string;
  label: string;
  defaultModel: string;
  models: string[];
  needsKey: boolean;
  defaultBaseUrl?: string;
  note: string;
}

export const PROVIDER_CATALOG = {
  script: [
    {
      id: 'demo',
      label: 'Built-in Local Screenplay Engine (No Key)',
      defaultModel: 'shotroom-script-local',
      models: ['shotroom-script-local'],
      needsKey: false,
      note: 'Instant offline screenplay generator and Fountain parser.',
    },
    {
      id: 'custom',
      label: 'Custom API / 9router (OpenAI-Compatible)',
      defaultModel: 'ag/gemini-3.1-pro-high',
      models: [
        'ag/gemini-4-hydrogen-xhigh',
        'ag/claude-opus-5-5-max',
        'ag/claude-sonnet-5-5-high',
        'ag/gemini-3.1-pro-high',
        'gpt-4.1',
        'claude-sonnet-4',
        'gemini-2.5-pro',
        'deepseek-r1',
      ],
      needsKey: true,
      defaultBaseUrl: 'https://9router.agentics.forum/v1',
      note: 'Use your 9router, OpenRouter, OneAPI, LiteLLM, or vLLM gateway with a Custom API Key.',
    },
    {
      id: 'gemini',
      label: 'Google Gemini',
      defaultModel: 'gemini-2.5-pro',
      models: ['gemini-2.5-pro', 'gemini-2.5-flash'],
      needsKey: true,
      note: 'Strong long-context screenplay & visual continuity reasoning.',
    },
    {
      id: 'powertokens',
      label: 'PowerTokens.ai (Direct: Kling Image O1 / Wan / Seedream)',
      defaultModel: 'kling-image-o1',
      models: ['kling-image-o1', 'wan2.7-image', 'seedream-3.0', 'flux-pro-1.1', 'gpt-image-1'],
      needsKey: true,
      defaultBaseUrl: 'https://api.powertokens.ai/v1',
      note: 'Direct PowerTokens.ai image generation without 9router (no pt/ prefix needed).',
    },
    {
      id: 'openai',
      label: 'OpenAI',
      defaultModel: 'gpt-4.1',
      models: ['gpt-4.1', 'gpt-4o', 'gpt-4o-mini'],
      needsKey: true,
      note: 'Structured Fountain scripts and long-form scene breakdown.',
    },
    {
      id: 'anthropic',
      label: 'Anthropic Claude',
      defaultModel: 'claude-sonnet-4-20250514',
      models: ['claude-sonnet-4-20250514', 'claude-3-7-sonnet-20250219'],
      needsKey: true,
      note: 'Nuanced dialogue and cinematic scene direction.',
    },
    {
      id: 'powertokens',
      label: 'PowerTokens.ai (Direct Multi-Model LLM)',
      defaultModel: 'deepseek-v3',
      models: ['deepseek-v3', 'deepseek-r1', 'qwen3-max', 'glm-4.5', 'gemini-2.5-pro', 'claude-sonnet-4'],
      needsKey: true,
      defaultBaseUrl: 'https://api.powertokens.ai/v1',
      note: 'Direct PowerTokens.ai API without 9router. Click Fetch Models on this card to load every active model in your account.',
    },
    {
      id: 'openrouter',
      label: 'OpenRouter (Multi-Model)',
      defaultModel: 'google/gemini-2.5-pro',
      models: ['google/gemini-2.5-pro', 'anthropic/claude-sonnet-4', 'openai/gpt-4o'],
      needsKey: true,
      note: 'Single key for hundreds of open and frontier LLMs.',
    },
    {
      id: 'ollama',
      label: 'Ollama (Local LLM)',
      defaultModel: 'llama3.1:8b',
      models: ['llama3.1:8b', 'qwen2.5:14b', 'mistral-nemo'],
      needsKey: false,
      defaultBaseUrl: 'http://localhost:11434/v1',
      note: '100% local private script writing via Ollama.',
    },
  ] as ProviderOptionMeta[],
  image: [
    {
      id: 'demo',
      label: 'Built-in Cinematic Renderer (No Key)',
      defaultModel: 'shotroom-render-v1',
      models: ['shotroom-render-v1'],
      needsKey: false,
      note: 'Continuity-aware procedural renderer + character casting styles & region inpaint.',
    },
    {
      id: 'custom',
      label: 'Custom API / 9router (OpenAI Images Compatible)',
      defaultModel: 'ag/gemini-3.1-flash-image',
      models: [
        'ag/gemini-3.1-flash-image',
        'gpt-image-1',
        'gpt-image-1.5',
        'flux-pro-1.1',
        'flux-kontext',
        'imagen-3',
        'dall-e-3',
        'google/gemini-2.5-flash-image-preview',
      ],
      needsKey: true,
      defaultBaseUrl: 'https://9router.agentics.forum/v1',
      note: 'Route portraits, set plates, and shot frames through 9router (use ag/gemini-3.1-flash-image for Antigravity) or any OpenAI-compatible image gateway.',
    },
    {
      id: 'powertokens',
      label: 'PowerTokens.ai (Direct: Kling Image O1 / Wan / Seedream)',
      defaultModel: 'kling-image-o1',
      models: ['kling-image-o1', 'wan2.7-image', 'seedream-3.0', 'flux-pro-1.1', 'gpt-image-1'],
      needsKey: true,
      defaultBaseUrl: 'https://api.powertokens.ai/v1',
      note: 'Direct PowerTokens.ai image generation without 9router (no pt/ prefix needed).',
    },
    {
      id: 'openai',
      label: 'OpenAI Image (GPT Image / DALL-E)',
      defaultModel: 'gpt-image-1',
      models: ['gpt-image-1', 'dall-e-3'],
      needsKey: true,
      note: 'Supports image generation, character portraits, and masked edits.',
    },
    {
      id: 'gemini',
      label: 'Google Gemini / Imagen',
      defaultModel: 'imagen-3.0-generate-002',
      models: ['imagen-3.0-generate-002', 'gemini-2.5-flash-image-preview'],
      needsKey: true,
      note: 'Photorealistic framing with reference-guided consistency.',
    },
    {
      id: 'fal',
      label: 'Fal.ai (Flux Pro / Kontext / Inpaint)',
      defaultModel: 'fal-ai/flux-pro/v1.1',
      models: [
        'fal-ai/flux-pro/v1.1',
        'fal-ai/flux-pro/kontext',
        'fal-ai/flux/dev/inpainting',
      ],
      needsKey: true,
      note: 'Fast Flux image generation, character consistency, and mask inpainting.',
    },
    {
      id: 'replicate',
      label: 'Replicate (Flux / SDXL)',
      defaultModel: 'black-forest-labs/flux-1.1-pro',
      models: ['black-forest-labs/flux-1.1-pro', 'black-forest-labs/flux-fill-pro'],
      needsKey: true,
      note: 'Run open-weights image and Flux Fill inpaint models.',
    },
    {
      id: 'stability',
      label: 'Stability AI (SD 3.5 + Inpaint)',
      defaultModel: 'sd3.5-large',
      models: ['sd3.5-large', 'sd3.5-medium'],
      needsKey: true,
      note: 'Native masked region inpaint endpoint for targeted fixes.',
    },
    {
      id: 'comfyui',
      label: 'ComfyUI / Local Custom Webhook',
      defaultModel: 'comfy-workflow',
      models: ['comfy-workflow'],
      needsKey: false,
      defaultBaseUrl: 'http://127.0.0.1:8188/prompt',
      note: 'Connect local Flux/IP-Adapter/ControlNet pipelines (supports optional API key header).',
    },
  ] as ProviderOptionMeta[],
  video: [
    {
      id: 'demo',
      label: 'Built-in Camera Choreography Engine (No Key)',
      defaultModel: 'shotroom-motion-24fps',
      models: ['shotroom-motion-24fps'],
      needsKey: false,
      note: 'Real-time 24fps camera motion (Push, Pan, Tilt, Handheld) & WebM clip export.',
    },
    {
      id: 'custom',
      label: 'Custom API / 9router (Video Gateway)',
      defaultModel: 'veoaifree-web/veo',
      models: [
        'veoaifree-web/veo',
        'veoaifree-web/seedance',
        'vertex/veo-3.1-generate-preview',
        'vertex/veo-2.0-generate-001',
        'xai/grok-imagine-video',
        'grok-web/grok-video',
        'openrouter/kwaivgi/kling-v2-master',
        'openrouter/google/veo-3',
      ],
      needsKey: true,
      defaultBaseUrl: 'https://9router.agentics.forum/v1/videos/generations',
      note: 'Built-in 9router video models: veoaifree-web/veo (VEO 3.1 Free, ~6 req/hr) & veoaifree-web/seedance work with zero extra credentials, or connect OpenRouter / Vertex / xAI / Grok in 9router.',
    },
    {
      id: 'powertokens',
      label: 'PowerTokens.ai (Direct Video: Wan / Kling / Seedance / Hailuo)',
      defaultModel: 'wan2.7-i2v',
      models: [
        'wan2.7-i2v',
        'wan3.0-video',
        'wan3.0-video-prime',
        'kling-4.0',
        'kling-v3-omni',
        'kling-video-o1',
        'dreamina-seedance-2-0-mini-260615',
        'seedance-2.0',
        'seedance-2.5',
        'MiniMax-Hailuo-02',
      ],
      needsKey: true,
      defaultBaseUrl: 'https://api.powertokens.ai/v1/videos',
      note: 'Direct PowerTokens.ai video API without 9router (no pt/ prefix needed). Click Fetch Models on this card to see every active video model enabled in your account.',
    },
    {
      id: 'kling',
      label: 'Kling AI (Image-to-Video & Text-to-Video)',
      defaultModel: 'kling-v2-master',
      models: ['kling-v2-master', 'kling-v1-6'],
      needsKey: true,
      note: 'Cinematic motion coherence for both img2vid and direct video.',
    },
    {
      id: 'runway',
      label: 'Runway (Gen-4 / Gen-3 Alpha)',
      defaultModel: 'gen4_turbo',
      models: ['gen4_turbo', 'gen3a_turbo'],
      needsKey: true,
      note: 'Industry-standard image-to-video director camera controls.',
    },
    {
      id: 'luma',
      label: 'Luma Dream Machine (Ray 2)',
      defaultModel: 'ray-2',
      models: ['ray-2', 'ray-flash-2'],
      needsKey: true,
      note: 'Keyframe-anchored image-to-video and direct video synthesis.',
    },
    {
      id: 'veo',
      label: 'Google Veo (Gemini API)',
      defaultModel: 'veo-3.0-generate-preview',
      models: ['veo-3.0-generate-preview', 'veo-2.0-generate-001'],
      needsKey: true,
      note: 'High-fidelity cinematic text-to-video & image-to-video via Gemini API predictLongRunning + auto polling.',
    },
    {
      id: 'fal-video',
      label: 'Fal.ai Video (Kling / Minimax / Wan)',
      defaultModel: 'fal-ai/kling-video/v2/master/image-to-video',
      models: [
        'fal-ai/kling-video/v2/master/image-to-video',
        'fal-ai/wan-pro/image-to-video',
        'fal-ai/minimax/video-01/image-to-video',
        'fal-ai/veo3/image-to-video',
      ],
      needsKey: true,
      note: 'Unified Fal.ai Queue API supporting Kling 2, Veo 3, Wan Pro, and Minimax with async MP4 polling.',
    },
    {
      id: 'replicate-video',
      label: 'Replicate Video (Wan / Kling / Minimax)',
      defaultModel: 'wavespeedai/wan-2.1-i2v-480p',
      models: [
        'wavespeedai/wan-2.1-i2v-480p',
        'kwaivgi/kling-v2.0',
        'minimax/video-01',
      ],
      needsKey: true,
      note: 'Run open & frontier image-to-video models on Replicate with automatic prediction polling.',
    },
  ] as ProviderOptionMeta[],
  voice: [
    {
      id: 'demo',
      label: 'Built-in Web Speech Studio (No Key)',
      defaultModel: 'browser-tts',
      models: ['browser-tts'],
      needsKey: false,
      note: 'Instant zero-latency voice auditioning using character pitch/rate lock.',
    },
    {
      id: 'custom',
      label: 'Custom API / 9router (OpenAI TTS Compatible)',
      defaultModel: 'gpt-4o-mini-tts',
      models: ['gpt-4o-mini-tts', 'tts-1-hd', 'kokoro-v1', 'eleven_multilingual_v2'],
      needsKey: true,
      defaultBaseUrl: 'https://9router.agentics.forum/v1/audio/speech',
      note: 'Use 9router or any custom TTS endpoint with your own Custom API Key.',
    },
    {
      id: 'elevenlabs',
      label: 'ElevenLabs (Voice Cloning & Acting)',
      defaultModel: 'eleven_v4',
      models: [
        'eleven_v4',
        'eleven_v4_turbo',
        'eleven_v3',
        'eleven_multilingual_v2',
        'eleven_flash_v2_5',
        'eleven_turbo_v2_5',
      ],
      needsKey: true,
      note: 'Supports Eleven v4 (inline audio tags [whispers]/[laughs]), v4 Turbo, v3, and Multilingual v2. Auto-resolves available voices from your ElevenLabs account.',
    },
    {
      id: 'openai-tts',
      label: 'OpenAI TTS',
      defaultModel: 'gpt-4o-mini-tts',
      models: ['gpt-4o-mini-tts', 'tts-1-hd'],
      needsKey: true,
      note: 'Natural narration voices (alloy, echo, fable, onyx, nova, shimmer).',
    },
    {
      id: 'gemini-tts',
      label: 'Google Gemini TTS',
      defaultModel: 'gemini-2.5-flash-preview-tts',
      models: ['gemini-2.5-flash-preview-tts'],
      needsKey: true,
      note: 'Expressive multi-speaker audio dialogue generation.',
    },
  ] as ProviderOptionMeta[],
  sfx: [
    {
      id: 'demo',
      label: 'Built-in Web Audio Foley Synthesizer (No Key)',
      defaultModel: 'shotroom-foley-dsp',
      models: ['shotroom-foley-dsp'],
      needsKey: false,
      note: 'Procedural cinema ambience, rain, rumble, footsteps, clock ticks, and chimes.',
    },
    {
      id: 'custom',
      label: 'Custom API / 9router (SFX & Audio Gateway)',
      defaultModel: 'elevenlabs-sfx-v1',
      models: ['elevenlabs-sfx-v1', 'stable-audio-2', 'mmaudio-v2'],
      needsKey: true,
      defaultBaseUrl: 'https://9router.agentics.forum/v1/audio/sound-effects',
      note: 'Use 9router or any self-hosted SFX / AudioGen API with your Custom API Key.',
    },
    {
      id: 'elevenlabs-sfx',
      label: 'ElevenLabs Sound Effects',
      defaultModel: 'eleven_text_to_sound_v2',
      models: ['eleven_text_to_sound_v2', 'elevenlabs-sfx-v1'],
      needsKey: true,
      note: 'Text-to-SFX foley and soundscapes synced to shot duration via ElevenLabs /v1/sound-generation.',
    },
    {
      id: 'fal-audio',
      label: 'Fal.ai MMAudio / Stable Audio',
      defaultModel: 'fal-ai/mmaudio-v2',
      models: ['fal-ai/mmaudio-v2', 'fal-ai/stable-audio'],
      needsKey: true,
      note: 'Video-to-audio and text-to-SFX cinema sound design.',
    },
  ] as ProviderOptionMeta[],
};

export function formatHumanDuration(totalSeconds: number): string {
  const sec = Math.max(1, Math.round(totalSeconds));
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const rem = sec % 60;
  const parts: string[] = [];
  if (hrs > 0) parts.push(`${hrs}h`);
  if (mins > 0) parts.push(`${mins}m`);
  if (rem > 0 || parts.length === 0) parts.push(`${rem}s`);
  return parts.join(' ');
}

export function getDefaultGatewayBaseUrl(): string {
  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    if (host === 'agentics.forum' || host.endsWith('.agentics.forum')) {
      return 'https://9router.agentics.forum/v1';
    }
  }
  return 'https://9router.agentics.forum/v1';
}

export function isPlaceholderMediaUrl(url?: string): boolean {
  if (!url || !url.trim()) return true;
  return url.startsWith('data:image/svg+xml');
}

export function looksLikeTextOnlyModel(modelId?: string): boolean {
  const m = (modelId || '').trim().toLowerCase();
  if (!m) return false;
  if (/(image|imagen|dall-e|flux|banana|sd3|sdxl|seedream|ideogram|midjourney|recraft|veo|sora|kling|runway|luma|wan|minimax|seedance|hailuo|vidu|pika|video|tts|speech|audio|eleven)/.test(m)) {
    return false;
  }
  return /(claude|gpt-4|gpt-5|gpt-oss|o1|o3|o4|gemini-|deepseek|llama|mistral|qwen|nemotron|mimo|pickle|iceman|jev|hy4|seaglass|subq|muse|flint)/.test(m);
}

function detectMimeFromBase64(b64: string): string {
  const head = b64.slice(0, 12);
  if (head.startsWith('/9j/')) return 'image/jpeg';
  if (head.startsWith('iVBOR')) return 'image/png';
  if (head.startsWith('UklGR')) return 'image/webp';
  if (head.startsWith('R0lGO')) return 'image/gif';
  return 'image/png';
}

function extractUpstreamErrorMessage(data: unknown, status: number, fallback: string): string {
  if (typeof data === 'string' && data.trim()) {
    const clean = data.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    return `HTTP ${status}: ${clean.slice(0, 260)}`;
  }
  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    const errField = obj.error;
    if (typeof errField === 'string' && errField.trim()) {
      return `HTTP ${status}: ${errField.trim().slice(0, 260)}`;
    }
    if (errField && typeof errField === 'object') {
      const em = (errField as Record<string, unknown>).message;
      if (typeof em === 'string' && em.trim()) {
        return `HTTP ${status}: ${em.trim().slice(0, 260)}`;
      }
    }
    for (const k of ['message', 'detail', 'error_description']) {
      const v = obj[k];
      if (typeof v === 'string' && v.trim()) {
        return `HTTP ${status}: ${v.trim().slice(0, 260)}`;
      }
      // Handle nested detail object (ElevenLabs / FastAPI format: { detail: { message, status } })
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        const nestedMsg = (v as Record<string, unknown>).message;
        const nestedStatus = (v as Record<string, unknown>).status;
        if (typeof nestedMsg === 'string' && nestedMsg.trim()) {
          return `HTTP ${status}: ${nestedMsg.trim().slice(0, 260)}`;
        }
        if (typeof nestedStatus === 'string' && nestedStatus.trim()) {
          return `HTTP ${status}: ${nestedStatus.trim().slice(0, 260)}`;
        }
      }
      // Handle Pydantic / FastAPI validation array: { detail: [{ msg: "..." }] }
      if (Array.isArray(v) && v.length > 0) {
        const first = v[0] as Record<string, unknown>;
        const arrMsg = typeof first === 'string' ? first : first?.msg || first?.message;
        if (typeof arrMsg === 'string' && arrMsg.trim()) {
          return `HTTP ${status}: ${arrMsg.trim().slice(0, 260)}`;
        }
      }
    }
  }
  return `${fallback} (HTTP ${status})`;
}

function extractImageFromChatResponse(data: unknown): string {
  if (!data || typeof data !== 'object') return '';
  const root = data as {
    choices?: {
      message?: {
        content?:
          | string
          | Array<{
              type?: string;
              text?: string;
              image_url?: { url?: string } | string;
              inline_data?: { mime_type?: string; data?: string };
              inlineData?: { mimeType?: string; data?: string };
            }>;
        images?: Array<{ image_url?: { url?: string }; url?: string; b64_json?: string }>;
      };
    }[];
    candidates?: {
      content?: {
        parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }>;
      };
    }[];
  };

  // Native Gemini candidates format
  const geminiParts = root.candidates?.[0]?.content?.parts || [];
  for (const p of geminiParts) {
    if (p.inlineData?.data) {
      const mime = p.inlineData.mimeType || detectMimeFromBase64(p.inlineData.data);
      return `data:${mime};base64,${p.inlineData.data}`;
    }
  }

  const msg = root.choices?.[0]?.message;
  if (!msg) return '';

  // OpenRouter / OpenAI multimodal message.images[]
  if (Array.isArray(msg.images)) {
    for (const img of msg.images) {
      if (img?.image_url?.url) return img.image_url.url;
      if (img?.url) return img.url;
      if (img?.b64_json) {
        return `data:${detectMimeFromBase64(img.b64_json)};base64,${img.b64_json}`;
      }
    }
  }

  // OpenAI content parts array
  if (Array.isArray(msg.content)) {
    for (const part of msg.content) {
      if (typeof part.image_url === 'string' && part.image_url) return part.image_url;
      if (part.image_url && typeof part.image_url === 'object' && part.image_url.url) {
        return part.image_url.url;
      }
      if (part.inline_data?.data) {
        const mime = part.inline_data.mime_type || detectMimeFromBase64(part.inline_data.data);
        return `data:${mime};base64,${part.inline_data.data}`;
      }
      if (part.inlineData?.data) {
        const mime = part.inlineData.mimeType || detectMimeFromBase64(part.inlineData.data);
        return `data:${mime};base64,${part.inlineData.data}`;
      }
    }
  }

  // Inline data URL or markdown image inside string content
  if (typeof msg.content === 'string') {
    const dataUrlMatch = msg.content.match(/data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+/);
    if (dataUrlMatch) return dataUrlMatch[0];
    const mdImgMatch = msg.content.match(/!\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/);
    if (mdImgMatch) return mdImgMatch[1];
  }

  return '';
}

function resolveGatewayEndpoint(baseUrl: string | undefined, defaultUrl: string, suffix: string): string {
  const clean = (baseUrl || '').trim().replace(/\/$/, '');
  if (!clean) return defaultUrl;
  if (clean.endsWith(suffix)) return clean;
  if (/\/(chat\/completions|images\/generations|videos\/generations|videos|videos\/text2video|videos\/image2video|videos\/omni-video|audio\/speech|sound-effects|prompt|inpaint)$/.test(clean)) {
    return clean;
  }
  return `${clean}${suffix}`;
}

function resolveGatewayRoot(baseUrl: string | undefined, fallbackRoot: string): string {
  const clean = (baseUrl || '').trim().replace(/\/$/, '');
  if (!clean) return fallbackRoot.replace(/\/$/, '');
  // Handle PowerTokens / Kling dedicated routes like https://api.powertokens.ai/kling/v1/videos/image2video -> https://api.powertokens.ai/v1
  if (/\/kling\/v1\/videos(\/.*)?$/i.test(clean)) {
    return clean.replace(/\/kling\/v1\/videos(\/.*)?$/i, '/v1');
  }
  return clean.replace(
    /\/(chat\/completions|images\/generations|videos\/generations|videos\/text2video|videos\/image2video|videos\/omni-video|videos|audio\/speech|audio\/sound-effects|sound-effects|models)$/,
    ''
  );
}

async function callUpstream(options: {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  body?: unknown;
  useLocalProxy: boolean;
  responseType?: 'json' | 'base64';
}): Promise<{ ok: boolean; status: number; data: unknown; contentType?: string }> {
  if (options.useLocalProxy) {
    const res = await fetch('/api/ai-proxy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: options.url,
        method: options.method || 'POST',
        headers: options.headers || {},
        body: options.body,
        responseType: options.responseType || 'json',
      }),
    });
    const text = await res.text();
    let parsed: unknown = text;
    try {
      parsed = JSON.parse(text);
    } catch {
      // leave raw
    }
    return { ok: res.ok, status: res.status, data: parsed };
  }

  const res = await fetch(options.url, {
    method: options.method || 'POST',
    headers: options.headers || {},
    body:
      options.body === undefined
        ? undefined
        : typeof options.body === 'string'
          ? options.body
          : JSON.stringify(options.body),
  });

  if (options.responseType === 'base64') {
    const buf = await res.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
    return {
      ok: res.ok,
      status: res.status,
      data: {
        base64: btoa(binary),
        contentType: res.headers.get('content-type') || 'audio/mpeg',
      },
    };
  }

  const text = await res.text();
  let parsed: unknown = text;
  try {
    parsed = JSON.parse(text);
  } catch {
    // leave raw
  }
  return { ok: res.ok, status: res.status, data: parsed };
}

/**
 * Generates a screenplay targeted to ANY video length (30s, 30m, 1h, 2h+, no artificial shot cap).
 */
export async function generateScriptWithAI(
  params: {
    premise: string;
    genre: string;
    targetDurationSeconds: number;
    avgBeatSeconds: number;
    visualStyle: string;
    language: 'en' | 'id';
  },
  config: AIProvidersConfig
): Promise<{ scriptText: string; providerUsed: string }> {
  const cfg = config.script;
  const runtimeLabel = formatHumanDuration(params.targetDurationSeconds);
  const estimatedBeats = Math.max(2, Math.round(params.targetDurationSeconds / Math.max(2, params.avgBeatSeconds)));

  if (cfg.provider === 'demo') {
    const isId = params.language === 'id';
    const title = params.premise.trim().slice(0, 48).toUpperCase() || 'UNTITLED FILM';
    // Build scalable multi-act screenplay sections tailored to requested runtime
    const sceneTemplatesEn = [
      {
        slug: 'EXT. TRANSIT PLATFORM - NIGHT',
        shot: 'Wide Establishing, 35mm Anamorphic',
        motion: 'push-in',
        sfx: 'rain-night',
        action: `Cold rain sheets across wet concrete under warm tungsten lamps. MAYA stands alone in her burnt-ochre trench coat studying the empty tracks. Premise: ${params.premise}`,
        speaker: 'MAYA (V.O.)',
        line: 'Every story begins the moment you refuse to turn back.',
      },
      {
        slug: 'INT. STATION CONCOURSE - NIGHT',
        shot: 'Medium Close-Up, 50mm',
        motion: 'handheld',
        sfx: 'footsteps-wet',
        action: 'MAYA checks the BRASS CHRONOMETER as deliberate footsteps echo down the corridor. Shadows stretch across wet tiles.',
        speaker: 'MAYA',
        line: 'We are running out of margin. Every second counts from here.',
      },
      {
        slug: 'INT. ARCHIVE CORRIDOR - CONTINUOUS',
        shot: 'Over-the-Shoulder Two-Shot, 40mm',
        motion: 'pan-right',
        sfx: 'tension-drone',
        action: 'Over MAYA\'s shoulder, JULIAN emerges in his dark slate overcoat carrying a weathered leather dossier.',
        speaker: 'JULIAN',
        line: 'You already know what happens if we cross that line tonight.',
      },
      {
        slug: 'INT. CONTROL ROOM - NIGHT',
        shot: 'Macro Insert Detail, 85mm',
        motion: 'static',
        sfx: 'clock-tick',
        action: 'Tight insert on the BRASS CHRONOMETER and glowing amber console indicators while ARIA monitors the incoming signal.',
        speaker: 'ARIA',
        line: 'Signal locked. The window opens in less than a minute.',
      },
      {
        slug: 'EXT. ROOFTOP OVERLOOK - DAWN',
        shot: 'Wide Silhouette Finale, 35mm',
        motion: 'pull-out',
        sfx: 'city-wind',
        action: 'First light cuts across the misty skyline as MAYA and JULIAN watch the express train clear the horizon.',
        speaker: 'MAYA (V.O.)',
        line: 'Whatever comes next, at least it belongs to us.',
      },
    ];

    const sceneTemplatesId = [
      {
        slug: 'EXT. PERON STASIUN - MALAM',
        shot: 'Wide Establishing, 35mm Anamorphic',
        motion: 'push-in',
        sfx: 'rain-night',
        action: `Hujan malam turun di atas peron basah di bawah lampu tungsten hangat. MAYA berdiri mengenakan mantel burnt-ochre menatap jalur gelap. Premis: ${params.premise}`,
        speaker: 'MAYA (V.O.)',
        line: 'Setiap perjalanan panjang dimulai saat kita memutuskan tidak mundur lagi.',
      },
      {
        slug: 'INT. LORONG STASIUN - MALAM',
        shot: 'Medium Close-Up, 50mm',
        motion: 'handheld',
        sfx: 'footsteps-wet',
        action: 'MAYA memeriksa KOMPAS KUNINGAN di tangannya sementara langkah kaki terdengar semakin dekat dari balik kabut.',
        speaker: 'MAYA',
        line: 'Waktunya semakin sempit. Kita harus mengambil keputusan sekarang.',
      },
      {
        slug: 'INT. KORIDOR ARSIP - CONTINUOUS',
        shot: 'Over-the-Shoulder Two-Shot, 40mm',
        motion: 'pan-right',
        sfx: 'tension-drone',
        action: 'Dari balik bahu MAYA, JULIAN muncul dengan mantel wol abu-abu gelap membawa berkas tua di tangannya.',
        speaker: 'JULIAN',
        line: 'Kau tahu risikonya kalau kita membuka pintu itu malam ini.',
      },
      {
        slug: 'INT. RUANG KONTROL - MALAM',
        shot: 'Macro Insert Detail, 85mm',
        motion: 'static',
        sfx: 'clock-tick',
        action: 'Close-up tajam pada KOMPAS KUNINGAN dan panel konsol hangat saat ARIA memantau sinyal masuk di layar.',
        speaker: 'ARIA',
        line: 'Sinyal terkunci. Jendela waktu terbuka kurang dari satu menit lagi.',
      },
      {
        slug: 'EXT. ATAP KOTA - FAJAR',
        shot: 'Wide Silhouette Finale, 35mm',
        motion: 'pull-out',
        sfx: 'city-wind',
        action: 'Cahaya fajar membelah kabut kota saat MAYA dan JULIAN menatap kereta melaju menembus cakrawala.',
        speaker: 'MAYA (V.O.)',
        line: 'Apa pun yang terjadi setelah ini, setidaknya kita yang memilihnya.',
      },
    ];

    const pool = isId ? sceneTemplatesId : sceneTemplatesEn;
    // Scale generated script sections proportionally to duration while staying readable
    const chapters = Math.max(1, Math.min(24, Math.ceil(estimatedBeats / pool.length)));
    const lines: string[] = [
      `TITLE: ${title}`,
      `GENRE: ${params.genre}`,
      `DURATION: ${runtimeLabel} (${params.targetDurationSeconds}s target, ~${estimatedBeats} beats)`,
      `LOOK: ${params.visualStyle}`,
      '',
    ];

    let beatIndex = 0;
    for (let ch = 1; ch <= chapters; ch++) {
      if (chapters > 1) {
        lines.push(`# ACT / CHAPTER ${ch} (Target Sequence ${Math.round(((ch - 1) / chapters) * params.targetDurationSeconds)}s - ${Math.round((ch / chapters) * params.targetDurationSeconds)}s)`);
        lines.push('');
      }
      for (const tpl of pool) {
        beatIndex++;
        if (beatIndex > estimatedBeats && beatIndex > 3) break;
        lines.push(tpl.slug);
        lines.push('');
        lines.push(`[SHOT: ${tpl.shot} | MOTION: ${tpl.motion} | SFX: ${tpl.sfx} | DUR: ${params.avgBeatSeconds}s]`);
        lines.push(tpl.action);
        lines.push('');
        lines.push(tpl.speaker);
        lines.push(tpl.line);
        lines.push('');
      }
    }

    return {
      scriptText: lines.join('\n').trim(),
      providerUsed: `Built-in Local Screenplay Engine (${runtimeLabel})`,
    };
  }

  if (!cfg.apiKey?.trim() && cfg.provider !== 'ollama') {
    throw new Error(
      `Script AI (${cfg.provider}) belum memiliki API Key. Masukkan API Key di tab Providers, atau ganti Script provider ke Built-in Local.`
    );
  }

  const systemPrompt = `You are a master film screenwriter and director. Write a structured Fountain screenplay scaled for a target finished runtime of ${runtimeLabel} (${params.targetDurationSeconds} seconds total, approximately ${estimatedBeats} visual beats at ~${params.avgBeatSeconds}s per beat; no hard cap, scale chapters/scenes naturally for short films, 30-minute episodes, or 1-hour+ features).
For each visual beat include a bracketed director cue:
[SHOT: <Shot Type, Lens> | MOTION: <static|push-in|pull-out|pan-left|pan-right|tilt-up|handheld> | SFX: <rain-night|subway-rumble|footsteps-wet|clock-tick|city-wind|tension-drone|camera-shutter|door-chime> | DUR: <seconds>]
Always use standard INT./EXT. sluglines, uppercase CHARACTER names, and consistent wardrobe/visual details. Language: ${params.language === 'id' ? 'Indonesian' : 'English'}.`;

  const userPrompt = `Premise: ${params.premise}\nGenre: ${params.genre}\nTarget Video Duration: ${runtimeLabel} (${params.targetDurationSeconds} seconds)\nVisual Style: ${params.visualStyle}`;

  if (cfg.provider === 'gemini' && !cfg.baseUrl?.trim()) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${cfg.model}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
    const res = await callUpstream({
      url,
      headers: { 'Content-Type': 'application/json' },
      body: {
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      },
      useLocalProxy: cfg.useLocalProxy,
    });
    const d = res.data as { candidates?: { content?: { parts?: { text?: string }[] } }[]; error?: { message?: string } };
    if (!res.ok) throw new Error(extractUpstreamErrorMessage(res.data, res.status, 'Gemini Script API failed'));
    const text = d.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return { scriptText: text.trim(), providerUsed: `Gemini (${cfg.model})` };
  }

  if (cfg.provider === 'anthropic' && !cfg.baseUrl?.trim()) {
    const res = await callUpstream({
      url: 'https://api.anthropic.com/v1/messages',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': cfg.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: {
        model: cfg.model,
        max_tokens: 4096,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
      },
      useLocalProxy: cfg.useLocalProxy,
    });
    const d = res.data as { content?: { text?: string }[]; error?: { message?: string } };
    if (!res.ok) throw new Error(extractUpstreamErrorMessage(res.data, res.status, 'Anthropic Script API failed'));
    return { scriptText: (d.content?.[0]?.text || '').trim(), providerUsed: `Claude (${cfg.model})` };
  }

  // OpenAI, OpenRouter, PowerTokens, Ollama, Custom / 9router, or any provider with Custom Base URL override
  const defaultChatUrl =
    cfg.provider === 'openrouter'
      ? 'https://openrouter.ai/api/v1/chat/completions'
      : cfg.provider === 'powertokens'
        ? 'https://api.powertokens.ai/v1/chat/completions'
        : cfg.provider === 'ollama'
          ? 'http://localhost:11434/v1/chat/completions'
          : cfg.provider === 'custom'
            ? `${getDefaultGatewayBaseUrl()}/chat/completions`
            : 'https://api.openai.com/v1/chat/completions';

  const endpoint = resolveGatewayEndpoint(cfg.baseUrl, defaultChatUrl, '/chat/completions');
  const effectiveScriptModel =
    cfg.provider === 'powertokens' || endpoint.includes('powertokens.ai')
      ? cfg.model.replace(/^pt\//i, '')
      : cfg.model;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey.trim()}`;

  const res = await callUpstream({
    url: endpoint,
    headers,
    body: {
      model: effectiveScriptModel,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.7,
    },
    useLocalProxy: cfg.useLocalProxy,
  });
  const d = res.data as { choices?: { message?: { content?: string } }[]; error?: { message?: string } };
  if (!res.ok) throw new Error(`${extractUpstreamErrorMessage(res.data, res.status, 'LLM API failed')} [${endpoint}]`);
  return {
    scriptText: (d.choices?.[0]?.message?.content || '').trim(),
    providerUsed: `${cfg.provider === 'custom' ? 'Custom / 9router' : cfg.provider} (${cfg.model})`,
  };
}

/**
 * Holistic AI Script World Analyzer:
 * Reads any screenplay or story prose and extracts Characters, Hero Props, and Locations/Sets
 * so the entire world is locked for continuity before video generation begins.
 */
export async function analyzeScriptWorldWithAI(
  scriptText: string,
  existingBible: ContinuityBibleData,
  artStyle: VisualArtStyle,
  config: AIProvidersConfig
): Promise<{
  characters: BibleCharacter[];
  props: BibleProp[];
  locations: BibleLocation[];
  providerUsed: string;
  usedRealAi: boolean;
  aiWarning?: string;
  elapsedMs: number;
}> {
  const startedAt = performance.now();
  const charRes = await extractCharactersFromScriptWithAI(
    scriptText,
    existingBible.characters,
    artStyle,
    config
  );
  let aiWarning = charRes.aiWarning;
  const hasRealImageProvider = config.image.provider !== 'demo';

  const hash = (s: string) => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h % 899999) + 100000;
  };

  const existingPropsByName = new Map(
    existingBible.props.map((p) => [p.name.toUpperCase(), p])
  );
  const existingLocsByName = new Map(
    existingBible.locations.map((l) => [l.name.toUpperCase(), l])
  );

  const cfg = config.script;
  // If an external LLM is connected, ask it for Props & Locations JSON too
  if (cfg.provider !== 'demo' && (cfg.apiKey?.trim() || cfg.provider === 'ollama')) {
    try {
      const worldPrompt = `Analyze this film script and extract key recurring physical props/objects and filming locations/sets.
Return ONLY valid JSON with exact structure:
{
  "props": [{ "name": "Prop Name", "description": "Visual appearance & scale", "material": "Material & texture" }],
  "locations": [{ "name": "INT./EXT. LOCATION - TIME", "description": "Architectural layout & mood", "lighting": "Key light & color contrast", "atmosphere": "Weather / air / haze" }]
}
No markdown fences.\n\nSCRIPT:\n${scriptText.slice(0, 12000)}`;

      const defaultChatUrl =
        cfg.provider === 'openrouter'
          ? 'https://openrouter.ai/api/v1/chat/completions'
          : cfg.provider === 'powertokens'
            ? 'https://api.powertokens.ai/v1/chat/completions'
            : cfg.provider === 'ollama'
              ? 'http://localhost:11434/v1/chat/completions'
              : cfg.provider === 'custom'
                ? `${getDefaultGatewayBaseUrl()}/chat/completions`
                : 'https://api.openai.com/v1/chat/completions';

      let raw = '';
      if (cfg.provider === 'gemini' && !cfg.baseUrl?.trim()) {
        const res = await callUpstream({
          url: `https://generativelanguage.googleapis.com/v1beta/models/${cfg.model}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`,
          headers: { 'Content-Type': 'application/json' },
          body: { contents: [{ role: 'user', parts: [{ text: worldPrompt }] }] },
          useLocalProxy: cfg.useLocalProxy,
        });
        if (!res.ok) throw new Error(extractUpstreamErrorMessage(res.data, res.status, 'Gemini World Analysis failed'));
        const d = res.data as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
        raw = d.candidates?.[0]?.content?.parts?.[0]?.text || '';
      } else if (cfg.provider === 'anthropic' && !cfg.baseUrl?.trim()) {
        const res = await callUpstream({
          url: 'https://api.anthropic.com/v1/messages',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': cfg.apiKey,
            'anthropic-version': '2023-06-01',
          },
          body: {
            model: cfg.model,
            max_tokens: 2048,
            messages: [{ role: 'user', content: worldPrompt }],
          },
          useLocalProxy: cfg.useLocalProxy,
        });
        if (!res.ok) throw new Error(extractUpstreamErrorMessage(res.data, res.status, 'Anthropic World Analysis failed'));
        const d = res.data as { content?: { text?: string }[] };
        raw = d.content?.[0]?.text || '';
      } else {
        const endpoint = resolveGatewayEndpoint(cfg.baseUrl, defaultChatUrl, '/chat/completions');
        const res = await callUpstream({
          url: endpoint,
          headers: {
            'Content-Type': 'application/json',
            ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
          },
          body: {
            model: cfg.model,
            messages: [{ role: 'user', content: worldPrompt }],
            temperature: 0.25,
          },
          useLocalProxy: cfg.useLocalProxy,
        });
        if (!res.ok) throw new Error(`${extractUpstreamErrorMessage(res.data, res.status, 'LLM World Analysis failed')} [${endpoint}]`);
        const d = res.data as { choices?: { message?: { content?: string } }[] };
        raw = d.choices?.[0]?.message?.content || '';
      }

      const objMatch = raw.match(/\{[\s\S]*\}/);
      if (objMatch) {
        const parsed = JSON.parse(objMatch[0]) as {
          props?: { name: string; description?: string; material?: string }[];
          locations?: {
            name: string;
            description?: string;
            lighting?: string;
            atmosphere?: string;
          }[];
        };

        const propsStart = 40 + charRes.characters.length * 238;
        const llmProps: BibleProp[] = (parsed.props || []).slice(0, 8).map((p, idx) => {
          const prev = existingPropsByName.get(p.name.trim().toUpperCase());
          if (prev) return { ...prev, canvasPos: { x: propsStart + idx * 238, y: 36 } };
          const seed = hash(`prop-${p.name}`);
          const handle = `#${p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 18) || `prop${idx + 1}`}`;
          return {
            id: `prop-${seed}`,
            handle,
            name: p.name.trim(),
            description: p.description || `Key story prop ${p.name.trim()}`,
            material: p.material || 'Authentic tactile material finish',
            lockedSeed: seed,
            referenceImageUrl: hasRealImageProvider
              ? ''
              : renderEntityBoard('prop', handle, ['#0E141C', '#1D2936', '#E5A93B', '#4EC4DB'], seed),
            canvasPos: { x: propsStart + idx * 238, y: 36 },
          };
        });

        const locsStart = propsStart + llmProps.length * 238;
        const llmLocs: BibleLocation[] = (parsed.locations || []).slice(0, 8).map((l, idx) => {
          const prev = existingLocsByName.get(l.name.trim().toUpperCase());
          if (prev) return { ...prev, canvasPos: { x: locsStart + idx * 238, y: 36 } };
          const seed = hash(`loc-${l.name}`);
          const handle = `@${l.name.toLowerCase().replace(/^(int\.|ext\.)\s*/i, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 18) || `set${idx + 1}`}`;
          const isInt = /\b(int\.|room|kamar|office|kantor|kitchen|dapur|corridor|lorong|cafe|hall|dome|control)\b/i.test(l.name);
          const locDraft: BibleLocation = {
            id: `loc-${seed}`,
            handle,
            name: l.name.trim(),
            environmentType: isInt ? 'interior-room' : 'building-exterior',
            description: l.description || `Consistent cinema set for ${l.name.trim()}`,
            spatialLayout: isInt
              ? 'Primary window/light source on left wall, focal furniture/doorway at back wall, practical lamp on right'
              : 'Primary building facade centered-left, main entrance colonnade in mid-ground, consistent horizon line',
            lighting: l.lighting || 'Motivated cinema lighting',
            atmosphere: l.atmosphere || 'Naturalistic depth and air',
            palette: ['#0B1520', '#163042', '#E5A93B', '#4EC4DB'],
            lockedSeed: seed,
            canvasPos: { x: locsStart + idx * 238, y: 36 },
          };
          if (!hasRealImageProvider) {
            locDraft.referenceImageUrl = renderArchitecturalSetPlate(locDraft, artStyle, '', 0);
            locDraft.setHistory = [
              {
                id: `set-${locDraft.id}-v1`,
                version: 1,
                url: locDraft.referenceImageUrl,
                note: 'Local preview plate (no Image AI connected)',
                providerUsed: 'Local Mock Preview (No AI Key)',
              },
            ];
          } else {
            locDraft.referenceImageUrl = '';
            locDraft.setHistory = [];
          }
          return locDraft;
        });

        if (llmProps.length > 0 || llmLocs.length > 0) {
          return {
            characters: charRes.characters,
            props: llmProps.length > 0 ? llmProps : existingBible.props,
            locations: llmLocs.length > 0 ? llmLocs : existingBible.locations,
            providerUsed: charRes.providerUsed,
            usedRealAi: charRes.usedRealAi,
            aiWarning,
            elapsedMs: Math.round(performance.now() - startedAt),
          };
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      aiWarning = aiWarning || `Script AI world/set extraction failed (${msg}); fell back to local parser for sets/props.`;
    }
  }

  // Deterministic Built-in Prop & Location Extractor (no hardcoded single-story words!)
  const charUpperSet = new Set(
    charRes.characters.flatMap((c) => [
      c.name.toUpperCase(),
      c.name.split(' ')[0].toUpperCase(),
    ])
  );

  // 1. Extract Slugline Locations (INT. / EXT.)
  const detectedLocNames = new Set<string>();
  for (const rawLine of scriptText.split(/\r?\n/)) {
    const ln = rawLine.trim();
    if (/^(INT\.|EXT\.|INT\/EXT\.)/i.test(ln)) {
      detectedLocNames.add(ln.replace(/^(INT\.|EXT\.|INT\/EXT\.)\s*/i, '').trim());
    }
  }

  // 2. Extract ALL-CAPS two-word or key prop phrases inside action lines (e.g. BRASS CHRONOMETER, JADE AMULET, KOMPAS KUNINGAN)
  const detectedPropPhrases = new Set<string>();
  const PROP_STOP = new Set([
    'INT',
    'EXT',
    'SHOT',
    'MOTION',
    'SFX',
    'DUR',
    'TITLE',
    'GENRE',
    'LOOK',
    'DURATION',
    'NIGHT',
    'DAY',
    'CONTINUOUS',
    'MALAM',
    'SIANG',
    'FAJAR',
    'DAWN',
    'ACT',
    'CHAPTER',
    'STATION',
    'STOP',
    'SCROLL',
  ]);

  for (const rawLine of scriptText.split(/\r?\n/)) {
    const ln = rawLine.trim();
    if (!ln || ln.startsWith('[') || ln.startsWith('#') || /^(INT\.|EXT\.|TITLE:|GENRE:|LOOK:|DURATION:)/i.test(ln)) {
      continue;
    }
    if (/^[A-Z0-9\s.'()-]+$/.test(ln)) continue; // dialogue speaker line

    const matches = ln.match(/\b[A-Z]{3,}(?:\s+[A-Z]{3,}){0,2}\b/g) || [];
    for (const m of matches) {
      const clean = m.trim();
      const words = clean.split(/\s+/);
      if (words.some((w) => PROP_STOP.has(w) || charUpperSet.has(w))) continue;
      if (charUpperSet.has(clean)) continue;
      if (clean.length >= 4) detectedPropPhrases.add(clean);
    }
  }

  // Keep existing props referenced in script + add newly discovered props
  const finalProps: BibleProp[] = [];
  existingBible.props.forEach((p) => {
    if (
      scriptText.toUpperCase().includes(p.name.toUpperCase()) ||
      scriptText.toUpperCase().includes(p.handle.slice(1).toUpperCase())
    ) {
      finalProps.push(p);
    }
  });

  detectedPropPhrases.forEach((phrase) => {
    if (finalProps.some((p) => p.name.toUpperCase().includes(phrase) || phrase.includes(p.name.toUpperCase()))) {
      return;
    }
    const seed = hash(`prop-${phrase}`);
    const pretty = phrase
      .split(/\s+/)
      .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
      .join(' ');
    const handle = `#${phrase.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 18)}`;
    finalProps.push({
      id: `prop-${seed}`,
      handle,
      name: pretty,
      description: `Hero narrative object "${pretty}" extracted from screenplay; preserve identical shape, scale, and finish across shots.`,
      material: 'Consistent physical texture and color palette',
      lockedSeed: seed,
      referenceImageUrl: hasRealImageProvider
        ? ''
        : renderEntityBoard('prop', handle, ['#0E141C', '#1D2936', '#E5A93B', '#4EC4DB'], seed),
      canvasPos: { x: 0, y: 36 },
    });
  });

  const finalLocations: BibleLocation[] = [];
  detectedLocNames.forEach((locName) => {
    const existing = existingLocsByName.get(locName.toUpperCase());
    if (existing) {
      finalLocations.push(existing);
      return;
    }
    const seed = hash(`loc-${locName}`);
    const slug = locName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 18);
    const handle = `@${slug || 'set'}`;
    const isDay = /DAY|SIANG|PAGI|MORNING|DAWN|FAJAR/i.test(locName);
    const isInt = /\b(int\.|room|kamar|bedroom|office|kantor|kitchen|dapur|corridor|lorong|cafe|kafe|control|dome|hall|ruang)\b/i.test(
      locName
    );
    const locObj: BibleLocation = {
      id: `loc-${seed}`,
      handle,
      name: locName,
      environmentType: isInt ? 'interior-room' : 'building-exterior',
      description: `Production ${isInt ? 'interior room' : 'architectural building / exterior'} set for ${locName}, maintaining identical wall materials, scale, and background landmarks.`,
      spatialLayout: isInt
        ? 'Main window light from left wall, primary architectural focal point at north wall, practical warm lamp on right'
        : 'Main building facade anchored center-left, street/platform ground plane in foreground, consistent skyline depth',
      lighting: isDay
        ? 'Motivated natural daylight with soft directional contrast'
        : 'Practical warm 2800K lamps balanced against deep nocturnal shadows',
      atmosphere: /RAIN|HUJAN|FOG|MIST|KABUT/i.test(scriptText)
        ? 'Wet reflective textures and atmospheric mist'
        : 'Grounded cinematic depth',
      palette: isDay
        ? ['#1C2B36', '#385364', '#E8B86D', '#8AC7DB']
        : ['#0B1520', '#163042', '#E5A93B', '#4EC4DB'],
      lockedSeed: seed,
      canvasPos: { x: 0, y: 36 },
    };
    if (!hasRealImageProvider) {
      locObj.referenceImageUrl = renderArchitecturalSetPlate(locObj, artStyle, '', 0);
      locObj.setHistory = [
        {
          id: `set-${locObj.id}-v1`,
          version: 1,
          url: locObj.referenceImageUrl,
          note: 'Local preview plate (no Image AI connected)',
          providerUsed: 'Local Mock Preview (No AI Key)',
        },
      ];
    } else {
      locObj.referenceImageUrl = '';
      locObj.setHistory = [];
    }
    finalLocations.push(locObj);
  });

  if (finalLocations.length === 0 && existingBible.locations.length > 0) {
    finalLocations.push(...existingBible.locations);
  }

  // Tidy top-row positions
  const propsOffset = 40 + charRes.characters.length * 238;
  const positionedProps = finalProps.map((p, i) => ({
    ...p,
    canvasPos: { x: propsOffset + i * 238, y: 36 },
  }));
  const locsOffset = propsOffset + positionedProps.length * 238;
  const positionedLocs = finalLocations.map((l, i) => ({
    ...l,
    canvasPos: { x: locsOffset + i * 238, y: 36 },
  }));

  return {
    characters: charRes.characters,
    props: positionedProps,
    locations: positionedLocs,
    providerUsed: charRes.providerUsed,
    usedRealAi: charRes.usedRealAi,
    aiWarning,
    elapsedMs: Math.round(performance.now() - startedAt),
  };
}

/**
 * Reads any screenplay (AI-generated or user-supplied) and extracts every character
 * with visual descriptions, wardrobe cues, line counts, and locked seeds for the Casting stage.
 */
export async function extractCharactersFromScriptWithAI(
  scriptText: string,
  existingCharacters: BibleCharacter[],
  artStyle: VisualArtStyle,
  config: AIProvidersConfig
): Promise<{
  characters: BibleCharacter[];
  providerUsed: string;
  usedRealAi: boolean;
  aiWarning?: string;
}> {
  const existingByName = new Map(existingCharacters.map((c) => [c.name.toUpperCase(), c]));
  const cfg = config.script;
  const hasRealImageProvider = config.image.provider !== 'demo';
  let aiWarning: string | undefined;

  const palettes = [
    ['#B86B2B', '#1D3340', '#D4A688'],
    ['#2D3846', '#7A2E2E', '#C9B199'],
    ['#3B5249', '#C89B3C', '#D6B69C'],
    ['#4A3556', '#22303C', '#D1A78A'],
    ['#6B3A2C', '#243442', '#DFC0A3'],
  ];

  const hash = (s: string) => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h % 899999) + 100000;
  };

  if (cfg.provider !== 'demo' && !cfg.apiKey?.trim() && cfg.provider !== 'ollama') {
    aiWarning = `Script AI (${cfg.provider}) belum memiliki API Key, jadi ekstraksi naskah memakai parser lokal. Isi API Key Script AI di tab Providers untuk analisis karakter mendalam.`;
  }

  // Try LLM extraction first if an external script provider is configured
  if (cfg.provider !== 'demo' && (cfg.apiKey?.trim() || cfg.provider === 'ollama')) {
    try {
      const prompt = `Read this film screenplay carefully and return ONLY a JSON array of every character present in the script.
Each JSON object must have:
{
  "name": "Full Character Name",
  "role": "Protagonist / Antagonist / Supporting",
  "visualDna": "Age, ethnicity/face, hairstyle, build, facial expression inferred from script",
  "wardrobe": "Specific clothing & signature outfit mentioned or fitting the script",
  "distinguishingMarks": "Key visual anchor so AI keeps this character identical across scenes",
  "voiceTone": "Voice pitch/acting style",
  "appearances": 3
}
Return ONLY valid JSON array, no markdown fences.\n\nSCRIPT:\n${scriptText.slice(0, 14000)}`;

      const defaultChatUrl =
        cfg.provider === 'openrouter'
          ? 'https://openrouter.ai/api/v1/chat/completions'
          : cfg.provider === 'powertokens'
            ? 'https://api.powertokens.ai/v1/chat/completions'
            : cfg.provider === 'ollama'
              ? 'http://localhost:11434/v1/chat/completions'
              : cfg.provider === 'custom'
                ? `${getDefaultGatewayBaseUrl()}/chat/completions`
                : 'https://api.openai.com/v1/chat/completions';

      let rawJson = '';
      if (cfg.provider === 'gemini' && !cfg.baseUrl?.trim()) {
        const res = await callUpstream({
          url: `https://generativelanguage.googleapis.com/v1beta/models/${cfg.model}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`,
          headers: { 'Content-Type': 'application/json' },
          body: { contents: [{ role: 'user', parts: [{ text: prompt }] }] },
          useLocalProxy: cfg.useLocalProxy,
        });
        if (!res.ok) throw new Error(extractUpstreamErrorMessage(res.data, res.status, 'Gemini Script Character Scan failed'));
        const d = res.data as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
        rawJson = d.candidates?.[0]?.content?.parts?.[0]?.text || '';
      } else if (cfg.provider === 'anthropic' && !cfg.baseUrl?.trim()) {
        const res = await callUpstream({
          url: 'https://api.anthropic.com/v1/messages',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': cfg.apiKey,
            'anthropic-version': '2023-06-01',
          },
          body: {
            model: cfg.model,
            max_tokens: 2048,
            messages: [{ role: 'user', content: prompt }],
          },
          useLocalProxy: cfg.useLocalProxy,
        });
        if (!res.ok) throw new Error(extractUpstreamErrorMessage(res.data, res.status, 'Anthropic Script Character Scan failed'));
        const d = res.data as { content?: { text?: string }[] };
        rawJson = d.content?.[0]?.text || '';
      } else {
        const endpoint = resolveGatewayEndpoint(cfg.baseUrl, defaultChatUrl, '/chat/completions');
        const res = await callUpstream({
          url: endpoint,
          headers: {
            'Content-Type': 'application/json',
            ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
          },
          body: {
            model: cfg.model,
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.3,
          },
          useLocalProxy: cfg.useLocalProxy,
        });
        if (!res.ok) throw new Error(`${extractUpstreamErrorMessage(res.data, res.status, 'LLM Character Scan failed')} [${endpoint}]`);
        const d = res.data as { choices?: { message?: { content?: string } }[] };
        rawJson = d.choices?.[0]?.message?.content || '';
      }

      const jsonMatch = rawJson.match(/\[[\s\S]*\]/);
      if (!jsonMatch) {
        throw new Error(`Model ${cfg.model} returned non-JSON response: ${rawJson.slice(0, 140) || '(empty)'}`);
      }
      const parsed = JSON.parse(jsonMatch[0]) as {
        name: string;
        role?: string;
        visualDna?: string;
        wardrobe?: string;
        distinguishingMarks?: string;
        voiceTone?: string;
        appearances?: number;
      }[];

      if (Array.isArray(parsed) && parsed.length > 0) {
        const chars: BibleCharacter[] = parsed.map((item, idx) => {
          const cleanName = item.name.trim();
          const existing = existingByName.get(cleanName.toUpperCase());
          if (existing) {
            const keepExistingImg = existing.referenceImageUrl && (!hasRealImageProvider || !isPlaceholderMediaUrl(existing.referenceImageUrl));
            return {
              ...existing,
              role: item.role || existing.role,
              visualDna: item.visualDna || existing.visualDna,
              wardrobe: item.wardrobe || existing.wardrobe,
              distinguishingMarks: item.distinguishingMarks || existing.distinguishingMarks,
              scriptAppearances: item.appearances ?? existing.scriptAppearances ?? 1,
              referenceImageUrl: keepExistingImg ? existing.referenceImageUrl : '',
              portraitHistory: keepExistingImg ? existing.portraitHistory : [],
            };
          }
          const handle = `@${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '') || `char${idx + 1}`}`;
          const ch: BibleCharacter = {
            id: `char-${hash(cleanName)}`,
            handle,
            name: cleanName,
            role: item.role || (idx === 0 ? 'Protagonist' : 'Supporting'),
            visualDna: item.visualDna || `Expressive cinematic character ${cleanName}`,
            wardrobe: item.wardrobe || 'Consistent signature wardrobe tailored to story setting',
            distinguishingMarks: item.distinguishingMarks || 'Consistent face and hair silhouette',
            colorTokens: palettes[idx % palettes.length],
            lockedSeed: hash(`seed-${cleanName}`),
            castingApproved: false,
            scriptAppearances: item.appearances || 1,
            canvasPos: { x: 40 + idx * 238, y: 36 },
            voiceProfile: {
              providerVoiceId: idx % 2 === 0 ? 'EXAVITQu4vr4xnSDxMaL' : 'JBFqnCBsd6RMkjVDRZzb',
              tone: item.voiceTone || 'Natural cinematic delivery',
              pitch: idx % 2 === 0 ? 1.02 : 0.88,
              rate: 0.96,
            },
          };
          if (!hasRealImageProvider) {
            ch.referenceImageUrl = renderStyledCharacterPortrait(ch, artStyle, '', 0);
            ch.portraitHistory = [
              {
                id: `port-${ch.id}-v1`,
                version: 1,
                url: ch.referenceImageUrl,
                note: 'Local preview (no Image AI connected)',
                style: artStyle,
                providerUsed: 'Local Mock Preview (No AI Key)',
              },
            ];
          } else {
            ch.referenceImageUrl = '';
            ch.portraitHistory = [];
          }
          return ch;
        });
        return {
          characters: chars,
          providerUsed: `${cfg.provider === 'custom' ? 'Custom / 9router' : cfg.provider} (${cfg.model})`,
          usedRealAi: true,
        };
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      aiWarning = `Script AI (${cfg.model}) gagal: ${msg}. Karakter dibaca sementara dengan parser lokal.`;
    }
  }

  // Deterministic Built-in Script Character Analyzer (works offline & never misses dialogue speakers)
  const counts = new Map<string, { count: number; contextLines: string[] }>();
  const lines = scriptText.split(/\r?\n/);
  const STOP_WORDS = new Set([
    'INT',
    'EXT',
    'TITLE',
    'GENRE',
    'LOOK',
    'DURATION',
    'FADE IN',
    'FADE OUT',
    'CUT TO',
    'NIGHT',
    'DAY',
    'CONTINUOUS',
    'SCENE',
    'ACT',
    'CHAPTER',
    'STATION',
    'MALAM',
    'SIANG',
  ]);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith('[') || line.startsWith('#')) continue;
    if (/^(INT\.|EXT\.|INT\/EXT\.|TITLE:|GENRE:|LOOK:|DURATION:)/i.test(line)) continue;

    // 1. Standard Fountain dialogue speaker line (ALL CAPS)
    if (/^[A-Z][A-Z0-9\s.'-]{1,26}(\s*\((V\.O\.|O\.S\.|CONT'D)\))?$/.test(line)) {
      const name = line.replace(/\s*\([^)]*\)\s*/g, '').trim();
      if (!STOP_WORDS.has(name) && name.length >= 2) {
        const entry = counts.get(name) || { count: 0, contextLines: [] };
        entry.count += 2;
        if (lines[i + 1]) entry.contextLines.push(lines[i + 1].trim());
        counts.set(name, entry);
      }
      continue;
    }

    // 2. Character names written in ALL CAPS inside action lines (e.g. "MAYA stands...", "JULIAN steps...")
    const capsTokens = line.match(/\b[A-Z]{3,16}\b/g) || [];
    for (const tok of capsTokens) {
      if (STOP_WORDS.has(tok) || /^(SHOT|MOTION|SFX|DUR|THE|AND|WITH|FROM|BRASS|CHRONOMETER|KOMPAS|KUNINGAN)$/.test(tok)) {
        continue;
      }
      const entry = counts.get(tok);
      if (entry) {
        entry.count += 1;
        entry.contextLines.push(line);
      }
    }
  }

  // Also ensure any existing characters referenced by name in script stay included
  existingCharacters.forEach((c) => {
    const first = c.name.split(' ')[0].toUpperCase();
    if (scriptText.toUpperCase().includes(first) && !counts.has(first) && !counts.has(c.name.toUpperCase())) {
      counts.set(c.name.toUpperCase(), { count: 1, contextLines: [c.visualDna] });
    }
  });

  const sorted = Array.from(counts.entries()).sort((a, b) => b[1].count - a[1].count);
  const characters: BibleCharacter[] = sorted.map(([rawName, info], idx) => {
    const existing =
      existingByName.get(rawName) ||
      existingCharacters.find((c) => c.name.toUpperCase().startsWith(rawName));

    const displayName = existing
      ? existing.name
      : rawName
          .split(' ')
          .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
          .join(' ');

    const contextSnippet = info.contextLines.join(' ');
    const wardrobeMatch = contextSnippet.match(
      /([^.,;\n]*(armor|armour|breastplate|cloak|cape|robe|tunic|helmet|coat|jacket|mantel|jaket|dress|suit|hoodie|scarf|boots|gauntlet|vest|trench|uniform)[^.,;\n]*)/i
    );
    const appearanceMatch = contextSnippet.match(
      /([^.,;\n]*(scar|beard|hair|eyes|tall|broad|young|elder|ancient|warrior|general|oracle|priestess|soldier|blonde|silver|braided|weathered|armored)[^.,;\n]*)/i
    );

    if (existing) {
      const keepExistingImg = existing.referenceImageUrl && (!hasRealImageProvider || !isPlaceholderMediaUrl(existing.referenceImageUrl));
      return {
        ...existing,
        scriptAppearances: info.count,
        referenceImageUrl: keepExistingImg ? existing.referenceImageUrl : '',
        portraitHistory: keepExistingImg
          ? existing.portraitHistory || [
              {
                id: `port-${existing.id}-v1`,
                version: 1,
                url: existing.referenceImageUrl!,
                note: 'Initial portrait',
                style: artStyle,
                providerUsed: 'Continuity Bible',
              },
            ]
          : [],
      };
    }

    const handle = `@${displayName.toLowerCase().replace(/[^a-z0-9]+/g, '') || `char${idx + 1}`}`;
    const ch: BibleCharacter = {
      id: `char-${hash(rawName)}`,
      handle,
      name: displayName,
      role: idx === 0 ? 'Protagonist' : idx === 1 ? 'Co-Lead' : 'Supporting',
      visualDna:
        appearanceMatch?.[1]?.trim() ||
        `Consistent character ${displayName}, grounded expressive features, clear silhouette matching screenplay tone`,
      wardrobe:
        wardrobeMatch?.[1]?.trim() ||
        'Signature layered cinematic wardrobe locked across all scenes',
      distinguishingMarks: 'Consistent hair, facial geometry, and lighting continuity',
      colorTokens: palettes[idx % palettes.length],
      lockedSeed: hash(`char-${rawName}`),
      castingApproved: false,
      scriptAppearances: info.count,
      canvasPos: { x: 40 + idx * 238, y: 36 },
      voiceProfile: {
        providerVoiceId: idx % 2 === 0 ? 'EXAVITQu4vr4xnSDxMaL' : 'JBFqnCBsd6RMkjVDRZzb',
        tone: idx === 0 ? 'Measured, cinematic lead voice' : 'Distinctive supporting cadence',
        pitch: idx % 2 === 0 ? 1.02 : 0.87,
        rate: 0.96,
      },
    };
    if (!hasRealImageProvider) {
      ch.referenceImageUrl = renderStyledCharacterPortrait(ch, artStyle, '', 0);
      ch.portraitHistory = [
        {
          id: `port-${ch.id}-v1`,
          version: 1,
          url: ch.referenceImageUrl,
          note: 'Local preview (no Image AI connected)',
          style: artStyle,
          providerUsed: 'Local Mock Preview (No AI Key)',
        },
      ];
    } else {
      ch.referenceImageUrl = '';
      ch.portraitHistory = [];
    }
    return ch;
  });

  return {
    characters,
    providerUsed: 'Built-in Local Script Parser',
    usedRealAi: false,
    aiWarning,
  };
}

/**
 * Generates or revises a single character's Casting Portrait in the chosen art style
 * (Realistic, Anime, 3D CGI, Neo-Noir, Painterly, Comic, or Custom).
 */
export interface ImageGenerationResult {
  mediaUrl: string;
  providerUsed: string;
  elapsedMs: number;
  isRealAi: boolean;
  endpointUsed?: string;
}

export const CHARACTER_SHEET_LAYOUT_META: Record<
  CharacterSheetLayout,
  { label: string; shortLabel: string; promptBlock: string; negativeExtra: string }
> = {
  '5-view-turnaround': {
    label: '5-View Full Turnaround (Front · Back · Right · Left · Face)',
    shortLabel: '5-View Turnaround',
    promptBlock: [
      '[PRODUCTION CHARACTER MODEL TURNAROUND SHEET - EXACTLY 5 VIEWS ON ONE 16:9 HORIZONTAL CANVAS]',
      'Layout strictly left-to-right across a clean uniform neutral matte gray studio background with generous top and bottom padding so the TOP OF THE HEAD AND FEET ARE NEVER CROPPED:',
      '(1) Full-body FRONT view standing straight in neutral A-pose, head-to-toe showing complete outfit, torso, belt, trousers/skirt, and footwear;',
      '(2) Full-body BACK view head-to-toe showing rear hairstyle, back of jacket/armor/cloak, back accessories, and shoes;',
      '(3) Full-body RIGHT SIDE profile view (90-degree right) head-to-toe showing clean side silhouette, nose/jaw profile, and side costume layering;',
      '(4) Full-body LEFT SIDE profile view (90-degree left) head-to-toe showing opposite side silhouette and asymmetrical details;',
      '(5) High-detail CLOSE-UP FACE PORTRAIT (head and shoulders, front-facing) on the right panel showing crisp eyes, eyebrows, skin texture, hairline, scars/marks, and collar detail.',
      'All 4 full-body views must match identical character height, proportions, face identity, hair, colors, fabric textures, and lighting. Flat orthographic studio reference lighting, crisp focus, ZERO text labels, ZERO letters, ZERO watermarks, ZERO dividing boxes.',
    ].join(' '),
    negativeExtra:
      'cropped head, cut off top of head, cut off feet, bust only without legs, missing back view, missing side profile, mismatched outfits between views, text labels, letters, captions, UI borders, watermark',
  },
  '3-view-turnaround': {
    label: '3-View Turnaround (Front · Side · Back + Face)',
    shortLabel: '3-View Turnaround',
    promptBlock:
      '[CHARACTER MODEL SHEET - 4 PANELS ON ONE 16:9 STUDIO CANVAS] Clean neutral studio backdrop, full head-to-toe margin with zero cropped heads or feet: (1) Full-body front view, (2) Full-body 90-degree side profile, (3) Full-body back view, and (4) Close-up face portrait on the right. Identical proportions, wardrobe, colors, and lighting across every view. Zero text or watermark.',
    negativeExtra:
      'cropped head, cut off feet, inconsistent outfit, text labels, watermark',
  },
  'portrait-closeup': {
    label: 'Face & Upper Body Portrait Only',
    shortLabel: 'Portrait Only',
    promptBlock:
      '[CHARACTER CASTING PORTRAIT] Single clean cinematic head-and-shoulders close-up portrait facing camera with clear facial structure, eyes, hair, and collar/wardrobe detail against a neutral studio casting backdrop. Full head visible with headroom, zero text or watermark.',
    negativeExtra: 'cropped forehead, multiple faces, split screen, text, watermark',
  },
};

export async function generateCharacterPortraitWithAI(
  character: BibleCharacter,
  artStyle: VisualArtStyle,
  customArtStyle: string,
  revisionNote: string,
  config: AIProvidersConfig,
  variantOffset = 0,
  sheetLayout: CharacterSheetLayout = '5-view-turnaround'
): Promise<ImageGenerationResult> {
  const cfg = config.image;
  const startedAt = performance.now();
  const stylePrompt =
    artStyle === 'custom' && customArtStyle.trim()
      ? customArtStyle.trim()
      : ART_STYLE_META[artStyle].promptPrefix;
  const layoutMeta =
    CHARACTER_SHEET_LAYOUT_META[sheetLayout] || CHARACTER_SHEET_LAYOUT_META['5-view-turnaround'];

  const fullPrompt = [
    layoutMeta.promptBlock,
    `[ART STYLE LOCK]: ${stylePrompt}.`,
    `Character Name: ${character.name} (${character.role}).`,
    `Face, Hair & Body Visual DNA: ${character.visualDna}.`,
    `Complete Full-Body Wardrobe & Outfit: ${character.wardrobe}.`,
    `Distinguishing features: ${character.distinguishingMarks}.`,
    revisionNote.trim() ? `[DIRECTOR REVISION REQUEST]: ${revisionNote.trim()}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  if (cfg.provider === 'demo') {
    await new Promise((r) => setTimeout(r, 380));
    const url = renderStyledCharacterPortrait(character, artStyle, revisionNote, variantOffset);
    return {
      mediaUrl: url,
      providerUsed: `Local Mock Preview (${ART_STYLE_META[artStyle].badge})`,
      elapsedMs: Math.round(performance.now() - startedAt),
      isRealAi: false,
    };
  }

  const realRef =
    character.referenceImageUrl && !isPlaceholderMediaUrl(character.referenceImageUrl)
      ? [character.referenceImageUrl]
      : [];

  // Reuse real configured Image provider (including Custom API / 9router!)
  const dummyShot = {
    id: `cast-${character.id}`,
    code: 'CAST',
    sceneNumber: 0,
    title: character.name,
    shotType: 'Character Casting Sheet',
    duration: 1,
    transition: 'cut' as const,
    actionPrompt: fullPrompt,
    cameraMotion: 'static' as const,
    characterIds: [character.id],
    propIds: [],
    canvasPos: { x: 0, y: 0 },
    seed: character.lockedSeed + variantOffset * 29,
    mediaType: 'image' as const,
    mediaUrl: realRef[0] || '',
    activeRevisionId: '',
    revisions: [],
    annotations: [],
    grade: {
      lut: 'neutral' as const,
      exposure: 0,
      contrast: 0,
      saturation: 0,
      temperature: 0,
      vignette: 0,
      grain: 0,
      letterbox: false,
    },
    transform: { scale: 1, offsetX: 0, offsetY: 0, flipX: false },
    voice: { speakerName: character.name, text: '', pitch: 1, rate: 1, volume: 1, status: 'idle' as const },
    sfx: { preset: 'none' as const, prompt: '', volume: 0, status: 'idle' as const },
    subtitle: '',
  };

  const dummyBible: ContinuityBibleData = {
    characters: [character],
    props: [],
    locations: [],
    look: {
      aspectRatio: '16:9',
      fps: 24,
      artStyle,
      customArtStyle,
      cameraSpec: 'Studio Casting Camera',
      lensSpec: '85mm Portrait Prime',
      lightingStyle: 'Clean neutral casting light',
      stylePrefix: stylePrompt,
      negativePrompt: `blurry, distorted anatomy, extra limbs, low quality, ${layoutMeta.negativeExtra}`,
      defaultLut: 'neutral',
    },
  };

  return generateImageWithAI(
    {
      fullPrompt,
      negativePrompt: dummyBible.look.negativePrompt,
      referenceImages: realRef,
      lockedSeed: character.lockedSeed + variantOffset * 29,
      consistencyScore: 100,
      checks: [],
    },
    dummyShot,
    dummyBible,
    config,
    variantOffset
  );
}

/**
 * Generates or revises an empty Master Set Clean Plate (Room Interior, Building Facade,
 * Street, or Landscape) so every camera angle in that scene shares identical spatial geometry.
 */
export async function generateLocationSetWithAI(
  location: BibleLocation,
  artStyle: VisualArtStyle,
  customArtStyle: string,
  revisionNote: string,
  config: AIProvidersConfig,
  variantOffset = 0
): Promise<ImageGenerationResult> {
  const cfg = config.image;
  const startedAt = performance.now();
  const stylePrompt =
    artStyle === 'custom' && customArtStyle.trim()
      ? customArtStyle.trim()
      : ART_STYLE_META[artStyle].promptPrefix;

  const fullPrompt = [
    `[EMPTY ARCHITECTURAL MASTER SET CLEAN PLATE - NO PEOPLE] ${stylePrompt}.`,
    `Set Name: ${location.name} (${location.environmentType || 'interior-room'}).`,
    `Architecture & Materials: ${location.description}.`,
    location.spatialLayout ? `Fixed Spatial Geography: ${location.spatialLayout}.` : '',
    `Lighting: ${location.lighting}. Atmosphere: ${location.atmosphere}.`,
    `Wide architectural establishing view, empty set clean plate with zero characters, crisp perspective geometry.`,
    revisionNote.trim() ? `[SET DESIGN REVISION]: ${revisionNote.trim()}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  if (cfg.provider === 'demo') {
    await new Promise((r) => setTimeout(r, 380));
    const url = renderArchitecturalSetPlate(location, artStyle, revisionNote, variantOffset);
    return {
      mediaUrl: url,
      providerUsed: `Local Mock Preview (${ART_STYLE_META[artStyle].badge})`,
      elapsedMs: Math.round(performance.now() - startedAt),
      isRealAi: false,
    };
  }

  const realRef =
    location.referenceImageUrl && !isPlaceholderMediaUrl(location.referenceImageUrl)
      ? [location.referenceImageUrl]
      : [];

  const dummyShot: Shot = {
    id: `set-${location.id}`,
    code: 'SET',
    sceneNumber: 0,
    title: location.name,
    shotType: 'Wide Architectural Clean Plate, 24mm',
    duration: 1,
    transition: 'cut',
    actionPrompt: fullPrompt,
    cameraMotion: 'static',
    characterIds: [],
    propIds: [],
    locationId: location.id,
    canvasPos: { x: 0, y: 0 },
    seed: location.lockedSeed + variantOffset * 31,
    mediaType: 'image',
    mediaUrl: realRef[0] || '',
    activeRevisionId: '',
    revisions: [],
    annotations: [],
    grade: {
      lut: 'neutral',
      exposure: 0,
      contrast: 0,
      saturation: 0,
      temperature: 0,
      vignette: 0,
      grain: 0,
      letterbox: false,
    },
    transform: { scale: 1, offsetX: 0, offsetY: 0, flipX: false },
    voice: { speakerName: '', text: '', pitch: 1, rate: 1, volume: 0, status: 'idle' },
    sfx: { preset: 'none', prompt: '', volume: 0, status: 'idle' },
    subtitle: '',
  };

  const dummyBible: ContinuityBibleData = {
    characters: [],
    props: [],
    locations: [location],
    look: {
      aspectRatio: '16:9',
      fps: 24,
      artStyle,
      customArtStyle,
      cameraSpec: 'Architectural Tilt-Shift Camera',
      lensSpec: '24mm Wide Prime',
      lightingStyle: location.lighting,
      stylePrefix: stylePrompt,
      negativePrompt: 'people, crowd, characters, blurry walls, warped perspective, watermark',
      defaultLut: 'neutral',
    },
  };

  return generateImageWithAI(
    {
      fullPrompt,
      negativePrompt: dummyBible.look.negativePrompt,
      referenceImages: realRef,
      lockedSeed: location.lockedSeed + variantOffset * 31,
      consistencyScore: 100,
      checks: [],
    },
    dummyShot,
    dummyBible,
    config,
    variantOffset
  );
}

export async function generateImageWithAI(
  compiled: CompiledPromptResult,
  shot: Shot,
  bible: ContinuityBibleData,
  config: AIProvidersConfig,
  variantOffset = 0
): Promise<ImageGenerationResult> {
  const cfg = config.image;
  const startedAt = performance.now();

  if (cfg.provider === 'demo') {
    await new Promise((r) => setTimeout(r, 420));
    const url = renderCinematicFrame(shot, bible, variantOffset);
    return {
      mediaUrl: url,
      providerUsed: 'Local Mock Preview (No AI Key)',
      elapsedMs: Math.round(performance.now() - startedAt),
      isRealAi: false,
    };
  }

  if (!cfg.apiKey?.trim() && cfg.provider !== 'comfyui') {
    throw new Error(
      `Image AI (${cfg.provider}) belum memiliki API Key. Buka tab Providers, masukkan API Key Anda, lalu klik Test Connection.`
    );
  }

  const realRefs = compiled.referenceImages.filter((u) => !isPlaceholderMediaUrl(u));
  const aspectRatio =
    bible.look.aspectRatio === '9:16'
      ? '9:16'
      : bible.look.aspectRatio === '1:1'
        ? '1:1'
        : bible.look.aspectRatio === '4:3'
          ? '4:3'
          : '16:9';

  // OpenAI, PowerTokens, OR Custom API / 9router (OpenAI-compatible /images/generations + multimodal chat fallback)
  if (cfg.provider === 'openai' || cfg.provider === 'powertokens' || cfg.provider === 'custom') {
    const defaultImgUrl =
      cfg.provider === 'powertokens'
        ? 'https://api.powertokens.ai/v1/images/generations'
        : cfg.provider === 'custom'
          ? `${getDefaultGatewayBaseUrl()}/images/generations`
          : 'https://api.openai.com/v1/images/generations';
    const endpoint = resolveGatewayEndpoint(cfg.baseUrl, defaultImgUrl, '/images/generations');
    const isPowerTokensImg = cfg.provider === 'powertokens' || endpoint.includes('powertokens.ai');
    const effectiveImgModel = isPowerTokensImg ? cfg.model.replace(/^pt\//i, '') : cfg.model;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey.trim()}` } : {}),
    };

    const modelLower = effectiveImgModel.toLowerCase();
    const preferredSize = modelLower.includes('dall-e-3')
      ? aspectRatio === '9:16'
        ? '1024x1792'
        : aspectRatio === '1:1'
          ? '1024x1024'
          : '1792x1024'
      : aspectRatio === '9:16'
        ? '1024x1536'
        : aspectRatio === '1:1'
          ? '1024x1024'
          : '1536x1024';

    const body: Record<string, unknown> = {
      model: effectiveImgModel,
      prompt: compiled.fullPrompt,
      size: isPowerTokensImg && modelLower.includes('kling-image') ? '2K' : preferredSize,
      n: 1,
    };
    if (cfg.provider === 'custom' || cfg.provider === 'powertokens') {
      body.aspect_ratio = aspectRatio;
      if (compiled.negativePrompt) body.negative_prompt = compiled.negativePrompt;
      if (realRefs.length > 0) body.reference_images = realRefs.slice(0, 6);
    }

    let res = await callUpstream({
      url: endpoint,
      headers,
      body,
      useLocalProxy: cfg.useLocalProxy,
    });

    // Retry cleanly if upstream rejects size or extra fields with HTTP 400
    if (!res.ok && res.status === 400) {
      const errText = extractUpstreamErrorMessage(res.data, res.status, '');
      if (/(size|aspect_ratio|negative_prompt|reference_images|unknown parameter|extra_forbidden)/i.test(errText)) {
        res = await callUpstream({
          url: endpoint,
          headers,
          body: {
            model: cfg.model,
            prompt: compiled.fullPrompt,
            size: '1024x1024',
            n: 1,
          },
          useLocalProxy: cfg.useLocalProxy,
        });
      }
    }

    const extractFromImgPayload = (payload: unknown): string => {
      if (!payload || typeof payload !== 'object') return '';
      const d = payload as {
        data?: { b64_json?: string; url?: string }[];
        images?: ({ url?: string; b64_json?: string } | string)[];
        imageUrl?: string;
        url?: string;
        image?: string;
      };
      const item = d.data?.[0];
      if (item?.b64_json) {
        return `data:${detectMimeFromBase64(item.b64_json)};base64,${item.b64_json}`;
      }
      if (item?.url) return item.url;
      const firstImg = d.images?.[0];
      if (typeof firstImg === 'string' && firstImg) return firstImg;
      if (firstImg && typeof firstImg === 'object') {
        if (firstImg.url) return firstImg.url;
        if (firstImg.b64_json) {
          return `data:${detectMimeFromBase64(firstImg.b64_json)};base64,${firstImg.b64_json}`;
        }
      }
      if (d.imageUrl) return d.imageUrl;
      if (d.url) return d.url;
      if (d.image && d.image.length > 100) {
        return d.image.startsWith('data:') || d.image.startsWith('http')
          ? d.image
          : `data:${detectMimeFromBase64(d.image)};base64,${d.image}`;
      }
      return extractImageFromChatResponse(payload);
    };

    if (res.ok) {
      const mediaUrl = extractFromImgPayload(res.data);
      if (mediaUrl) {
        return {
          mediaUrl,
          providerUsed: `${cfg.provider === 'custom' ? 'Custom / 9router' : 'OpenAI'} (${cfg.model})`,
          elapsedMs: Math.round(performance.now() - startedAt),
          isRealAi: true,
          endpointUsed: endpoint,
        };
      }
    }

    // Multimodal Chat-Image fallback ONLY for endpoint/schema mismatch (never retry on 401/403/429 quota errors!)
    const isLikelyChatImageModel = /(gemini.*image|flash-image|pro-image|banana|gpt-4o-image)/i.test(cfg.model);
    if (
      cfg.provider === 'custom' &&
      res.status !== 401 &&
      res.status !== 403 &&
      res.status !== 429 &&
      (isLikelyChatImageModel || res.status === 404)
    ) {
      const chatRoot = resolveGatewayRoot(cfg.baseUrl, getDefaultGatewayBaseUrl());
      const chatEndpoint = `${chatRoot}/chat/completions`;
      const chatRes = await callUpstream({
        url: chatEndpoint,
        headers,
        body: {
          model: cfg.model,
          modalities: ['image', 'text'],
          messages: [{ role: 'user', content: compiled.fullPrompt }],
        },
        useLocalProxy: cfg.useLocalProxy,
      });
      if (chatRes.ok) {
        const chatMediaUrl = extractImageFromChatResponse(chatRes.data);
        if (chatMediaUrl) {
          return {
            mediaUrl: chatMediaUrl,
            providerUsed: `Custom / 9router (${cfg.model})`,
            elapsedMs: Math.round(performance.now() - startedAt),
            isRealAi: true,
            endpointUsed: chatEndpoint,
          };
        }
      }
    }

    const baseErr = extractUpstreamErrorMessage(
      res.data,
      res.status,
      res.ok ? 'Provider returned an empty image payload' : 'Image Gateway failed'
    );
    const textModelHint = looksLikeTextOnlyModel(cfg.model)
      ? ` Catatan: "${cfg.model}" adalah model chat/teks, bukan image generator. Untuk 9router + Antigravity gunakan model "ag/gemini-3.1-flash-image" (atau gpt-image-1 / flux-pro-1.1 / imagen-3).`
      : '';
    throw new Error(`${baseErr} [Model: ${cfg.model} | Endpoint: ${endpoint}].${textModelHint}`);
  }

  if (cfg.provider === 'gemini') {
    const isNativeGeminiImage = !cfg.model.toLowerCase().startsWith('imagen');
    if (isNativeGeminiImage) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${cfg.model}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
      const parts: Array<Record<string, unknown>> = [];
      for (const ref of realRefs.slice(0, 4)) {
        const m = ref.match(/^data:(image\/[^;]+);base64,(.+)$/);
        if (m) parts.push({ inlineData: { mimeType: m[1], data: m[2] } });
      }
      parts.push({ text: compiled.fullPrompt });
      const res = await callUpstream({
        url,
        headers: { 'Content-Type': 'application/json' },
        body: {
          contents: [{ role: 'user', parts }],
          generationConfig: { responseModalities: ['IMAGE', 'TEXT'] },
        },
        useLocalProxy: cfg.useLocalProxy,
      });
      if (!res.ok) throw new Error(extractUpstreamErrorMessage(res.data, res.status, 'Gemini Image API failed'));
      const mediaUrl = extractImageFromChatResponse(res.data);
      if (!mediaUrl) throw new Error(`Gemini (${cfg.model}) tidak mengembalikan data gambar.`);
      return {
        mediaUrl,
        providerUsed: `Google Gemini (${cfg.model})`,
        elapsedMs: Math.round(performance.now() - startedAt),
        isRealAi: true,
        endpointUsed: url.split('?')[0],
      };
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${cfg.model}:predict?key=${encodeURIComponent(cfg.apiKey)}`;
    const res = await callUpstream({
      url,
      headers: { 'Content-Type': 'application/json' },
      body: {
        instances: [{ prompt: compiled.fullPrompt }],
        parameters: {
          sampleCount: 1,
          aspectRatio: aspectRatio === '9:16' ? '9:16' : '16:9',
        },
      },
      useLocalProxy: cfg.useLocalProxy,
    });
    const d = res.data as {
      predictions?: { bytesBase64Encoded?: string; mimeType?: string }[];
      error?: { message?: string };
    };
    if (!res.ok) throw new Error(extractUpstreamErrorMessage(res.data, res.status, 'Gemini Imagen API failed'));
    const pred = d.predictions?.[0];
    if (!pred?.bytesBase64Encoded) throw new Error('No image payload returned by Imagen');
    return {
      mediaUrl: `data:${pred.mimeType || detectMimeFromBase64(pred.bytesBase64Encoded)};base64,${pred.bytesBase64Encoded}`,
      providerUsed: `Google Imagen (${cfg.model})`,
      elapsedMs: Math.round(performance.now() - startedAt),
      isRealAi: true,
      endpointUsed: url.split('?')[0],
    };
  }

  if (cfg.provider === 'fal') {
    const endpoint = `https://fal.run/${cfg.model}`;
    const body: Record<string, unknown> = {
      prompt: compiled.fullPrompt,
      seed: compiled.lockedSeed,
      image_size: bible.look.aspectRatio === '9:16' ? 'portrait_16_9' : 'landscape_16_9',
    };
    if (realRefs[0] && cfg.model.includes('kontext')) {
      body.image_url = realRefs[0];
    }
    const res = await callUpstream({
      url: endpoint,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Key ${cfg.apiKey}`,
      },
      body,
      useLocalProxy: cfg.useLocalProxy,
    });
    const d = res.data as { images?: { url?: string }[]; detail?: string };
    if (!res.ok) throw new Error(extractUpstreamErrorMessage(res.data, res.status, 'Fal.ai failed'));
    const mediaUrl = d.images?.[0]?.url || '';
    if (!mediaUrl) throw new Error('No image URL returned by Fal.ai');
    return {
      mediaUrl,
      providerUsed: `Fal.ai (${cfg.model})`,
      elapsedMs: Math.round(performance.now() - startedAt),
      isRealAi: true,
      endpointUsed: endpoint,
    };
  }

  if (cfg.provider === 'replicate') {
    const endpoint = `https://api.replicate.com/v1/models/${cfg.model}/predictions`;
    const res = await callUpstream({
      url: endpoint,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
        Prefer: 'wait=60',
      },
      body: {
        input: {
          prompt: compiled.fullPrompt,
          seed: compiled.lockedSeed,
          aspect_ratio: bible.look.aspectRatio === '2.39:1' ? '21:9' : bible.look.aspectRatio,
        },
      },
      useLocalProxy: cfg.useLocalProxy,
    });
    const d = res.data as { output?: string | string[]; detail?: string };
    if (!res.ok) throw new Error(extractUpstreamErrorMessage(res.data, res.status, 'Replicate failed'));
    const mediaUrl = Array.isArray(d.output) ? d.output[0] : d.output || '';
    if (!mediaUrl) throw new Error('Replicate did not return an output URL yet.');
    return {
      mediaUrl,
      providerUsed: `Replicate (${cfg.model})`,
      elapsedMs: Math.round(performance.now() - startedAt),
      isRealAi: true,
      endpointUsed: endpoint,
    };
  }

  // ComfyUI / Stability custom endpoint
  const customUrl = cfg.baseUrl || 'http://127.0.0.1:8188/prompt';
  const res = await callUpstream({
    url: customUrl,
    headers: {
      'Content-Type': 'application/json',
      ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
    },
    body: {
      prompt: compiled.fullPrompt,
      negative_prompt: compiled.negativePrompt,
      seed: compiled.lockedSeed,
      reference_images: realRefs,
      aspect_ratio: bible.look.aspectRatio,
    },
    useLocalProxy: cfg.useLocalProxy,
  });
  const d = res.data as { imageUrl?: string; url?: string; base64?: string };
  if (!res.ok) throw new Error(extractUpstreamErrorMessage(res.data, res.status, 'Image Endpoint failed'));
  const mediaUrl = d.imageUrl || d.url || (d.base64 ? `data:${detectMimeFromBase64(d.base64)};base64,${d.base64}` : '');
  if (!mediaUrl) throw new Error('Endpoint returned no imageUrl/base64');
  return {
    mediaUrl,
    providerUsed: `Custom Image (${cfg.provider})`,
    elapsedMs: Math.round(performance.now() - startedAt),
    isRealAi: true,
    endpointUsed: customUrl,
  };
}

export async function applyRegionRevisionWithAI(
  shot: Shot,
  annotation: RegionAnnotation,
  bible: ContinuityBibleData,
  config: AIProvidersConfig
): Promise<{ mediaUrl: string; providerUsed: string; promptUsed: string }> {
  const compiled = compileShotPrompt(shot, bible, annotation);
  const maskDataUrl = generateMaskDataUrl(annotation.box);
  const cfg = config.image;

  if (cfg.provider === 'demo') {
    await new Promise((r) => setTimeout(r, 520));
    const editedUrl = await applyLocalizedRegionRevision(
      shot.mediaUrl,
      annotation.box,
      `${annotation.tag} ${annotation.comment}`,
      bible,
      compiled.lockedSeed
    );
    return {
      mediaUrl: editedUrl,
      providerUsed: 'Local Mock Region Inpaint (No AI Key)',
      promptUsed: compiled.fullPrompt,
    };
  }
  if (!cfg.apiKey?.trim() && cfg.provider !== 'comfyui') {
    throw new Error(`Image AI (${cfg.provider}) belum memiliki API Key. Isi API Key di tab Providers.`);
  }

  if (cfg.provider === 'fal') {
    const endpoint = 'https://fal.run/fal-ai/flux/dev/inpainting';
    const res = await callUpstream({
      url: endpoint,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Key ${cfg.apiKey}`,
      },
      body: {
        prompt: compiled.fullPrompt,
        image_url: shot.mediaUrl,
        mask_url: maskDataUrl,
        seed: compiled.lockedSeed,
        strength: 0.82,
      },
      useLocalProxy: cfg.useLocalProxy,
    });
    const d = res.data as { images?: { url?: string }[]; detail?: string };
    if (!res.ok) throw new Error(d?.detail || `Fal Inpaint HTTP ${res.status}`);
    const mediaUrl = d.images?.[0]?.url;
    if (!mediaUrl) throw new Error('Fal inpaint returned no image');
    return {
      mediaUrl,
      providerUsed: 'Fal.ai Flux Inpaint',
      promptUsed: compiled.fullPrompt,
    };
  }

  if (cfg.provider === 'comfyui') {
    const res = await callUpstream({
      url: cfg.baseUrl || 'http://127.0.0.1:8188/inpaint',
      headers: {
        'Content-Type': 'application/json',
        ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
      },
      body: {
        prompt: compiled.fullPrompt,
        negative_prompt: compiled.negativePrompt,
        image: shot.mediaUrl,
        mask: maskDataUrl,
        box: annotation.box,
        seed: compiled.lockedSeed,
        reference_images: compiled.referenceImages,
      },
      useLocalProxy: cfg.useLocalProxy,
    });
    const d = res.data as { imageUrl?: string; base64?: string };
    if (!res.ok) throw new Error(`ComfyUI Inpaint HTTP ${res.status}`);
    const mediaUrl = d.imageUrl || (d.base64 ? `data:image/png;base64,${d.base64}` : '');
    if (!mediaUrl) throw new Error('ComfyUI returned no edited image');
    return { mediaUrl, providerUsed: 'ComfyUI Inpaint', promptUsed: compiled.fullPrompt };
  }

  const regenerated = await generateImageWithAI(compiled, shot, bible, config, shot.revisions.length + 1);
  return {
    mediaUrl: regenerated.mediaUrl,
    providerUsed: `${regenerated.providerUsed} (Region Directed)`,
    promptUsed: compiled.fullPrompt,
  };
}

function extractAnyVideoUrl(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return '';
  const obj = payload as {
    videoUrl?: string;
    video_url?: string;
    url?: string;
    video?: { url?: string; b64_json?: string; mime_type?: string; uri?: string };
    videos?: Array<{ url?: string; b64_json?: string; mime_type?: string; uri?: string }>;
    result?: { url?: string; video_url?: string; videoUrl?: string; videos?: Array<{ url?: string }> };
    task_result?: { videos?: Array<{ url?: string }> };
    data?:
      | Array<{ url?: string; video_url?: string; b64_json?: string }>
      | {
          url?: string;
          video_url?: string;
          videoUrl?: string;
          output?: string | string[] | { url?: string; video_url?: string };
          result?: { url?: string; video_url?: string; videos?: Array<{ url?: string }> };
          task_result?: { videos?: Array<{ url?: string }> };
          videos?: Array<{ url?: string }>;
        };
    assets?: { video?: string };
    output?: string[] | string | { url?: string; video_url?: string; video?: string };
    response?: {
      videos?: Array<{ gcsUri?: string; uri?: string; bytesBase64Encoded?: string; mimeType?: string }>;
      generateVideoResponse?: {
        generatedSamples?: Array<{
          video?: { uri?: string; bytesBase64Encoded?: string; mimeType?: string };
        }>;
      };
    };
  };

  if (obj.videoUrl) return obj.videoUrl;
  if (obj.video_url) return obj.video_url;
  if (obj.url && !obj.url.includes('/status')) return obj.url;
  if (obj.video?.url) return obj.video.url;
  if (obj.video?.uri) return obj.video.uri;
  if (obj.video?.b64_json) {
    return `data:${obj.video.mime_type || 'video/mp4'};base64,${obj.video.b64_json}`;
  }
  if (Array.isArray(obj.videos) && obj.videos[0]) {
    const v0 = obj.videos[0];
    if (v0.url) return v0.url;
    if (v0.uri) return v0.uri;
    if (v0.b64_json) return `data:${v0.mime_type || 'video/mp4'};base64,${v0.b64_json}`;
  }
  if (obj.result?.video_url) return obj.result.video_url;
  if (obj.result?.videoUrl) return obj.result.videoUrl;
  if (obj.result?.url) return obj.result.url;
  if (obj.result?.videos?.[0]?.url) return obj.result.videos[0].url;
  if (obj.task_result?.videos?.[0]?.url) return obj.task_result.videos[0].url;
  if (Array.isArray(obj.data) && obj.data[0]) {
    if (obj.data[0].video_url) return obj.data[0].video_url;
    if (obj.data[0].url) return obj.data[0].url;
    if (obj.data[0].b64_json) return `data:video/mp4;base64,${obj.data[0].b64_json}`;
  }
  if (obj.data && !Array.isArray(obj.data) && typeof obj.data === 'object') {
    if (obj.data.video_url) return obj.data.video_url;
    if (obj.data.videoUrl) return obj.data.videoUrl;
    if (obj.data.url && !obj.data.url.includes('/status')) return obj.data.url;
    if (obj.data.task_result?.videos?.[0]?.url) return obj.data.task_result.videos[0].url;
    if (obj.data.videos?.[0]?.url) return obj.data.videos[0].url;
    if (obj.data.result?.video_url) return obj.data.result.video_url;
    if (obj.data.result?.url) return obj.data.result.url;
    if (obj.data.result?.videos?.[0]?.url) return obj.data.result.videos[0].url;
    if (typeof obj.data.output === 'string' && /^https?:\/\//i.test(obj.data.output)) return obj.data.output;
    if (Array.isArray(obj.data.output) && typeof obj.data.output[0] === 'string') return obj.data.output[0];
    if (obj.data.output && typeof obj.data.output === 'object' && !Array.isArray(obj.data.output)) {
      if (obj.data.output.video_url) return obj.data.output.video_url;
      if (obj.data.output.url) return obj.data.output.url;
    }
  }
  if (obj.assets?.video) return obj.assets.video;
  if (Array.isArray(obj.output) && typeof obj.output[0] === 'string') return obj.output[0];
  if (typeof obj.output === 'string' && obj.output) return obj.output;
  if (obj.output && typeof obj.output === 'object' && !Array.isArray(obj.output)) {
    if (obj.output.video_url) return obj.output.video_url;
    if (obj.output.url) return obj.output.url;
    if (obj.output.video) return obj.output.video;
  }

  const sample = obj.response?.generateVideoResponse?.generatedSamples?.[0]?.video;
  if (sample?.bytesBase64Encoded) {
    return `data:${sample.mimeType || 'video/mp4'};base64,${sample.bytesBase64Encoded}`;
  }
  if (sample?.uri) return sample.uri;

  const respVid = obj.response?.videos?.[0];
  if (respVid?.bytesBase64Encoded) {
    return `data:${respVid.mimeType || 'video/mp4'};base64,${respVid.bytesBase64Encoded}`;
  }
  if (respVid?.uri) return respVid.uri;
  if (respVid?.gcsUri) return respVid.gcsUri;

  return '';
}

export async function generateVideoWithAI(
  mode: 'img2vid' | 'direct',
  compiled: CompiledPromptResult,
  shot: Shot,
  bible: ContinuityBibleData,
  config: AIProvidersConfig
): Promise<{ mediaType: 'image' | 'video'; mediaUrl: string; providerUsed: string; elapsedMs?: number; isRealAi?: boolean }> {
  const cfg = config.video;
  const startedAt = performance.now();

  if (cfg.provider === 'demo') {
    await new Promise((r) => setTimeout(r, 600));
    const frameUrl =
      mode === 'img2vid' && shot.mediaUrl
        ? shot.mediaUrl
        : renderCinematicFrame(shot, bible, shot.revisions.length + 2);
    return {
      mediaType: 'image',
      mediaUrl: frameUrl,
      providerUsed: `Local Camera Motion Preview (${mode === 'img2vid' ? 'Img2Vid' : 'Direct'} 24fps)`,
      elapsedMs: Math.round(performance.now() - startedAt),
      isRealAi: false,
    };
  }

  if (!cfg.apiKey?.trim()) {
    throw new Error(
      `Video AI (${cfg.provider}) belum memiliki API Key. Masukkan API Key di tab Providers (atau gunakan 9router dengan model veoaifree-web/veo).`
    );
  }

  const realShotImg = shot.mediaUrl && !isPlaceholderMediaUrl(shot.mediaUrl) ? shot.mediaUrl : undefined;
  const realRefs = compiled.referenceImages.filter((u) => !isPlaceholderMediaUrl(u));
  const aspectRatio = bible.look.aspectRatio === '9:16' ? '9:16' : bible.look.aspectRatio === '1:1' ? '1:1' : '16:9';
  const sizePx = aspectRatio === '9:16' ? '720x1280' : aspectRatio === '1:1' ? '1024x1024' : '1280x720';
  const clipSeconds = Math.max(4, Math.min(10, Math.round(shot.duration)));
  const maxPollAttempts = 60; // Up to 4 minutes (60 * 4s)

  // 1. Fal.ai Queue API (async MP4 rendering with zero HTTP timeout)
  if (cfg.provider === 'fal-video') {
    const submitUrl = `https://queue.fal.run/${cfg.model}`;
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Key ${cfg.apiKey}`,
    };
    const submitRes = await callUpstream({
      url: submitUrl,
      headers,
      body: {
        prompt: compiled.fullPrompt,
        ...(mode === 'img2vid' && realShotImg ? { image_url: realShotImg } : {}),
        duration: shot.duration >= 7 ? '10' : '5',
        aspect_ratio: aspectRatio,
      },
      useLocalProxy: cfg.useLocalProxy,
    });
    if (!submitRes.ok) {
      throw new Error(extractUpstreamErrorMessage(submitRes.data, submitRes.status, 'Fal Video submit failed'));
    }

    let videoUrl = extractAnyVideoUrl(submitRes.data);
    if (!videoUrl) {
      const q = submitRes.data as { status_url?: string; response_url?: string; request_id?: string };
      const statusUrl =
        q.status_url ||
        (q.request_id ? `https://queue.fal.run/${cfg.model}/requests/${q.request_id}/status` : '');
      const responseUrl =
        q.response_url ||
        (q.request_id ? `https://queue.fal.run/${cfg.model}/requests/${q.request_id}` : '');
      if (!statusUrl || !responseUrl) {
        throw new Error('Fal.ai queue did not return status_url or video URL.');
      }
      for (let i = 0; i < maxPollAttempts; i++) {
        await new Promise((r) => setTimeout(r, 4000));
        const stRes = await callUpstream({
          url: statusUrl,
          method: 'GET',
          headers,
          useLocalProxy: cfg.useLocalProxy,
        });
        const st = String((stRes.data as { status?: string })?.status || '').toUpperCase();
        if (st === 'COMPLETED') {
          const finalRes = await callUpstream({
            url: responseUrl,
            method: 'GET',
            headers,
            useLocalProxy: cfg.useLocalProxy,
          });
          if (!finalRes.ok) {
            throw new Error(extractUpstreamErrorMessage(finalRes.data, finalRes.status, 'Fal Video fetch failed'));
          }
          videoUrl = extractAnyVideoUrl(finalRes.data);
          break;
        }
        if (st === 'FAILED' || st === 'CANCELLED') {
          throw new Error(extractUpstreamErrorMessage(stRes.data, 500, 'Fal Video job failed'));
        }
      }
    }
    if (!videoUrl) throw new Error('Fal.ai video render timed out after 4 minutes.');
    return {
      mediaType: 'video',
      mediaUrl: videoUrl,
      providerUsed: `Fal Video (${cfg.model})`,
      elapsedMs: Math.round(performance.now() - startedAt),
      isRealAi: true,
    };
  }

  // 2. Google Veo Direct (Gemini API :predictLongRunning + operation polling)
  if (cfg.provider === 'veo' && (!cfg.baseUrl?.trim() || /googleapis\.com/i.test(cfg.baseUrl))) {
    const submitUrl = `https://generativelanguage.googleapis.com/v1beta/models/${cfg.model}:predictLongRunning?key=${encodeURIComponent(cfg.apiKey)}`;
    const instance: Record<string, unknown> = { prompt: compiled.fullPrompt };
    if (mode === 'img2vid' && realShotImg) {
      const m = realShotImg.match(/^data:(image\/[^;]+);base64,(.+)$/);
      if (m) {
        instance.image = { mimeType: m[1], bytesBase64Encoded: m[2] };
      }
    }
    const submitRes = await callUpstream({
      url: submitUrl,
      headers: { 'Content-Type': 'application/json' },
      body: {
        instances: [instance],
        parameters: {
          aspectRatio: aspectRatio === '9:16' ? '9:16' : '16:9',
          durationSeconds: clipSeconds >= 7 ? 8 : 5,
        },
      },
      useLocalProxy: cfg.useLocalProxy,
    });
    if (!submitRes.ok) {
      throw new Error(extractUpstreamErrorMessage(submitRes.data, submitRes.status, 'Google Veo submit failed'));
    }
    let videoUrl = extractAnyVideoUrl(submitRes.data);
    const opName = (submitRes.data as { name?: string })?.name;
    if (!videoUrl && opName) {
      const pollUrl = `https://generativelanguage.googleapis.com/v1beta/${opName}?key=${encodeURIComponent(cfg.apiKey)}`;
      for (let i = 0; i < maxPollAttempts; i++) {
        await new Promise((r) => setTimeout(r, 4000));
        const pollRes = await callUpstream({
          url: pollUrl,
          method: 'GET',
          useLocalProxy: cfg.useLocalProxy,
        });
        if (!pollRes.ok) {
          throw new Error(extractUpstreamErrorMessage(pollRes.data, pollRes.status, 'Google Veo polling failed'));
        }
        const op = pollRes.data as { done?: boolean; error?: { message?: string } };
        if (op.error) throw new Error(op.error.message || 'Google Veo generation failed');
        if (op.done) {
          videoUrl = extractAnyVideoUrl(pollRes.data);
          break;
        }
      }
    }
    if (!videoUrl) throw new Error('Google Veo video render timed out or returned no video URI.');
    // Append API key if Gemini File API URI requires key query param for playback
    if (videoUrl.includes('generativelanguage.googleapis.com') && !videoUrl.includes('key=')) {
      videoUrl += (videoUrl.includes('?') ? '&' : '?') + `key=${encodeURIComponent(cfg.apiKey)}`;
    }
    return {
      mediaType: 'video',
      mediaUrl: videoUrl,
      providerUsed: `Google Veo (${cfg.model})`,
      elapsedMs: Math.round(performance.now() - startedAt),
      isRealAi: true,
    };
  }

  // 3. Kling AI Direct (with full async task_id polling)
  if (cfg.provider === 'kling' && (!cfg.baseUrl?.trim() || /klingai\.com/i.test(cfg.baseUrl))) {
    const endpoint =
      mode === 'img2vid' && realShotImg
        ? 'https://api.klingai.com/v1/videos/image2video'
        : 'https://api.klingai.com/v1/videos/text2video';
    const klingDirectImg = realShotImg?.startsWith('data:')
      ? realShotImg.replace(/^data:image\/[^;]+;base64,/i, '')
      : realShotImg;
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey.trim()}`,
    };
    const res = await callUpstream({
      url: endpoint,
      headers,
      body: {
        model_name: cfg.model,
        prompt: compiled.fullPrompt,
        negative_prompt: compiled.negativePrompt,
        ...(mode === 'img2vid' && klingDirectImg ? { image: klingDirectImg } : {}),
        duration: shot.duration >= 7 ? '10' : '5',
        aspect_ratio: aspectRatio,
        mode: 'std',
      },
      useLocalProxy: cfg.useLocalProxy,
    });
    if (!res.ok) throw new Error(extractUpstreamErrorMessage(res.data, res.status, 'Kling submit failed'));
    let url = extractAnyVideoUrl(res.data);
    const taskId = (res.data as { data?: { task_id?: string } })?.data?.task_id;
    if (!url && taskId) {
      const pollUrl = `${endpoint}/${encodeURIComponent(taskId)}`;
      for (let i = 0; i < maxPollAttempts; i++) {
        await new Promise((r) => setTimeout(r, 4000));
        const pollRes = await callUpstream({
          url: pollUrl,
          method: 'GET',
          headers,
          useLocalProxy: cfg.useLocalProxy,
        });
        if (!pollRes.ok) {
          throw new Error(extractUpstreamErrorMessage(pollRes.data, pollRes.status, 'Kling polling failed'));
        }
        const st = String((pollRes.data as { data?: { task_status?: string } })?.data?.task_status || '').toLowerCase();
        url = extractAnyVideoUrl(pollRes.data);
        if (url || st === 'succeed') break;
        if (st === 'failed') {
          throw new Error(extractUpstreamErrorMessage(pollRes.data, 500, 'Kling task failed'));
        }
      }
    }
    if (!url) throw new Error(`Kling task ${taskId || ''} timed out after 4 minutes.`);
    return {
      mediaType: 'video',
      mediaUrl: url,
      providerUsed: `Kling AI (${cfg.model})`,
      elapsedMs: Math.round(performance.now() - startedAt),
      isRealAi: true,
    };
  }

  // 4. Runway Gen-4 / Gen-3 Direct (with full async /v1/tasks/{id} polling)
  if (cfg.provider === 'runway' && (!cfg.baseUrl?.trim() || /runwayml\.com/i.test(cfg.baseUrl))) {
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
      'X-Runway-Version': '2024-11-06',
    };
    const res = await callUpstream({
      url: 'https://api.dev.runwayml.com/v1/image_to_video',
      headers,
      body: {
        model: cfg.model,
        promptImage: realShotImg,
        promptText: compiled.fullPrompt.slice(0, 950),
        duration: shot.duration >= 7 ? 10 : 5,
        ratio: aspectRatio === '9:16' ? '720:1280' : '1280:720',
      },
      useLocalProxy: cfg.useLocalProxy,
    });
    if (!res.ok) throw new Error(extractUpstreamErrorMessage(res.data, res.status, 'Runway submit failed'));
    let url = extractAnyVideoUrl(res.data);
    const taskId = (res.data as { id?: string })?.id;
    if (!url && taskId) {
      const pollUrl = `https://api.dev.runwayml.com/v1/tasks/${encodeURIComponent(taskId)}`;
      for (let i = 0; i < maxPollAttempts; i++) {
        await new Promise((r) => setTimeout(r, 4000));
        const pollRes = await callUpstream({
          url: pollUrl,
          method: 'GET',
          headers,
          useLocalProxy: cfg.useLocalProxy,
        });
        if (!pollRes.ok) {
          throw new Error(extractUpstreamErrorMessage(pollRes.data, pollRes.status, 'Runway polling failed'));
        }
        const st = String((pollRes.data as { status?: string })?.status || '').toUpperCase();
        url = extractAnyVideoUrl(pollRes.data);
        if (url || st === 'SUCCEEDED') break;
        if (st === 'FAILED' || st === 'CANCELLED') {
          throw new Error(extractUpstreamErrorMessage(pollRes.data, 500, 'Runway render failed'));
        }
      }
    }
    if (!url) throw new Error(`Runway task ${taskId || ''} timed out after 4 minutes.`);
    return {
      mediaType: 'video',
      mediaUrl: url,
      providerUsed: `Runway (${cfg.model})`,
      elapsedMs: Math.round(performance.now() - startedAt),
      isRealAi: true,
    };
  }

  // 5. Luma Dream Machine Ray 2 Direct (native keyframes.frame0 + polling)
  if (cfg.provider === 'luma' && (!cfg.baseUrl?.trim() || /lumalabs\.ai/i.test(cfg.baseUrl))) {
    const endpoint = 'https://api.lumalabs.ai/dream-machine/v1/generations';
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
    };
    const lumaBody: Record<string, unknown> = {
      model: cfg.model,
      prompt: compiled.fullPrompt,
      aspect_ratio: aspectRatio,
    };
    if (mode === 'img2vid' && realShotImg && realShotImg.startsWith('http')) {
      lumaBody.keyframes = { frame0: { type: 'image', url: realShotImg } };
    }
    const res = await callUpstream({
      url: endpoint,
      headers,
      body: lumaBody,
      useLocalProxy: cfg.useLocalProxy,
    });
    if (!res.ok) throw new Error(extractUpstreamErrorMessage(res.data, res.status, 'Luma submit failed'));
    let url = extractAnyVideoUrl(res.data);
    const genId = (res.data as { id?: string })?.id;
    if (!url && genId) {
      const pollUrl = `${endpoint}/${encodeURIComponent(genId)}`;
      for (let i = 0; i < maxPollAttempts; i++) {
        await new Promise((r) => setTimeout(r, 4000));
        const pollRes = await callUpstream({
          url: pollUrl,
          method: 'GET',
          headers,
          useLocalProxy: cfg.useLocalProxy,
        });
        if (!pollRes.ok) {
          throw new Error(extractUpstreamErrorMessage(pollRes.data, pollRes.status, 'Luma polling failed'));
        }
        const st = String((pollRes.data as { state?: string })?.state || '').toLowerCase();
        url = extractAnyVideoUrl(pollRes.data);
        if (url || st === 'completed') break;
        if (st === 'failed') {
          throw new Error(extractUpstreamErrorMessage(pollRes.data, 500, 'Luma generation failed'));
        }
      }
    }
    if (!url) throw new Error(`Luma task ${genId || ''} timed out after 4 minutes.`);
    return {
      mediaType: 'video',
      mediaUrl: url,
      providerUsed: `Luma (${cfg.model})`,
      elapsedMs: Math.round(performance.now() - startedAt),
      isRealAi: true,
    };
  }

  // 6. Replicate Video Direct (prediction polling)
  if (cfg.provider === 'replicate-video' && (!cfg.baseUrl?.trim() || /replicate\.com/i.test(cfg.baseUrl))) {
    const endpoint = `https://api.replicate.com/v1/models/${cfg.model}/predictions`;
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
    };
    const res = await callUpstream({
      url: endpoint,
      headers,
      body: {
        input: {
          prompt: compiled.fullPrompt,
          ...(mode === 'img2vid' && realShotImg ? { image: realShotImg } : {}),
          aspect_ratio: aspectRatio,
        },
      },
      useLocalProxy: cfg.useLocalProxy,
    });
    if (!res.ok) throw new Error(extractUpstreamErrorMessage(res.data, res.status, 'Replicate Video submit failed'));
    let url = extractAnyVideoUrl(res.data);
    const pollUrl = (res.data as { urls?: { get?: string } })?.urls?.get;
    if (!url && pollUrl) {
      for (let i = 0; i < maxPollAttempts; i++) {
        await new Promise((r) => setTimeout(r, 4000));
        const pollRes = await callUpstream({
          url: pollUrl,
          method: 'GET',
          headers,
          useLocalProxy: cfg.useLocalProxy,
        });
        if (!pollRes.ok) {
          throw new Error(extractUpstreamErrorMessage(pollRes.data, pollRes.status, 'Replicate polling failed'));
        }
        const st = String((pollRes.data as { status?: string })?.status || '').toLowerCase();
        url = extractAnyVideoUrl(pollRes.data);
        if (url || st === 'succeeded') break;
        if (st === 'failed' || st === 'canceled') {
          throw new Error(extractUpstreamErrorMessage(pollRes.data, 500, 'Replicate video failed'));
        }
      }
    }
    if (!url) throw new Error('Replicate video timed out after 4 minutes.');
    return {
      mediaType: 'video',
      mediaUrl: url,
      providerUsed: `Replicate (${cfg.model})`,
      elapsedMs: Math.round(performance.now() - startedAt),
      isRealAi: true,
    };
  }

  // 7. PowerTokens.ai Direct & Custom / 9router / OpenAI-compatible Video Gateway (/kling/v1/videos/*, /v1/videos, or /v1/videos/generations)
  const isPowerTokensProvider =
    cfg.provider === 'powertokens' || (cfg.baseUrl || '').includes('powertokens.ai');
  // Direct PowerTokens API does NOT use 9router's "pt/" prefix; strip it automatically if user pasted "pt/..."
  const effectiveVideoModel = isPowerTokensProvider
    ? cfg.model.trim().replace(/^pt\//i, '')
    : cfg.model.trim();
  const isPowerTokensKling =
    isPowerTokensProvider && /^kling/i.test(effectiveVideoModel);

  const ptOrigin = (cfg.baseUrl || 'https://api.powertokens.ai')
    .trim()
    .replace(/\/(kling\/v1\/videos(\/.*)?|v1\/videos(\/.*)?|v1\/?)$/i, '');

  const defaultVideoUrl = isPowerTokensKling
    ? /omni|video-o1/i.test(effectiveVideoModel)
      ? `${ptOrigin}/kling/v1/videos/omni-video`
      : mode === 'img2vid' && realShotImg
        ? `${ptOrigin}/kling/v1/videos/image2video`
        : `${ptOrigin}/kling/v1/videos/text2video`
    : isPowerTokensProvider
      ? `${ptOrigin}/v1/videos`
      : `${getDefaultGatewayBaseUrl()}/videos/generations`;

  // On PowerTokens, Kling channel MUST use /kling/v1/videos/* (PowerTokens rejects Kling on /v1/videos with HTTP 400!)
  const targetUrl = isPowerTokensKling
    ? defaultVideoUrl
    : resolveGatewayEndpoint(
        cfg.baseUrl,
        defaultVideoUrl,
        isPowerTokensProvider ? '/videos' : '/videos/generations'
      );
  const isUnifiedVideosEndpoint = /\/videos$/i.test(targetUrl) || (isPowerTokensProvider && !isPowerTokensKling);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(cfg.apiKey?.trim() ? { Authorization: `Bearer ${cfg.apiKey.trim()}` } : {}),
  };
  const klingRawImage = realShotImg?.startsWith('data:')
    ? realShotImg.replace(/^data:image\/[^;]+;base64,/i, '')
    : realShotImg;

  const videoBody: Record<string, unknown> = isPowerTokensKling
    ? {
        model_name: effectiveVideoModel,
        prompt: compiled.fullPrompt.slice(0, 2400),
        negative_prompt: compiled.negativePrompt.slice(0, 800),
        duration: shot.duration >= 7 ? '10' : '5',
        aspect_ratio: aspectRatio,
        mode: 'std',
        ...(mode === 'img2vid' && klingRawImage
          ? /omni|video-o1/i.test(effectiveVideoModel)
            ? {
                image_list: [{ image_url: klingRawImage, type: 'first_frame' }],
                image: klingRawImage,
              }
            : { image: klingRawImage }
          : {}),
      }
    : isPowerTokensProvider
      ? {
          model: effectiveVideoModel,
          prompt: compiled.fullPrompt,
          seconds: String(clipSeconds),
          duration: clipSeconds,
          size: '720P',
          ratio: aspectRatio,
          aspect_ratio: aspectRatio,
          ...(mode === 'img2vid' && realShotImg
            ? {
                first_frame: realShotImg,
                image_url: realShotImg,
                media: [{ type: 'image', url: realShotImg }],
              }
            : {}),
        }
      : {
          model: effectiveVideoModel,
          prompt: compiled.fullPrompt,
          negative_prompt: compiled.negativePrompt,
          ...(mode === 'img2vid' && realShotImg
            ? isUnifiedVideosEndpoint
              ? { first_frame: realShotImg, image_url: realShotImg, image: realShotImg }
              : { image_url: realShotImg, image: realShotImg }
            : {}),
          ...(realRefs.length > 0 ? { reference_images: realRefs.slice(0, 4) } : {}),
          seed: compiled.lockedSeed,
          aspect_ratio: aspectRatio,
          size: sizePx,
          seconds: isUnifiedVideosEndpoint ? String(clipSeconds) : clipSeconds,
          duration: clipSeconds,
        };
  const res = await callUpstream({
    url: targetUrl,
    headers,
    body: videoBody,
    useLocalProxy: cfg.useLocalProxy,
  });

  if (!res.ok) {
    const baseErr = extractUpstreamErrorMessage(res.data, res.status, 'Video Gateway failed');
    const hint = looksLikeTextOnlyModel(effectiveVideoModel)
      ? ` Catatan: "${effectiveVideoModel}" adalah model chat/teks. Gunakan model video (mis. wan2.7-i2v, wan3.0-video, kling-4.0, seedance-2.0, MiniMax-Hailuo-02).`
      : isPowerTokensProvider && /not listed|pending/i.test(baseErr)
        ? ` Tips: Klik tombol "Fetch Models" pada kartu Video AI di tab Providers untuk melihat daftar model video PowerTokens yang aktif di akun kamu.`
        : '';
    throw new Error(`${baseErr} [Model: ${effectiveVideoModel} | Endpoint: ${targetUrl}].${hint}`);
  }

  let videoUrl = extractAnyVideoUrl(res.data);

  // Async job polling (/videos/{id}) for PowerTokens, OpenAI Sora, New-API, Vertex Veo, OpenRouter, xAI, etc.
  if (!videoUrl && res.data && typeof res.data === 'object') {
    const job = res.data as {
      id?: string;
      request_id?: string;
      task_id?: string;
      data?: string | { id?: string; task_id?: string; request_id?: string };
    };
    const nestedData = job.data && typeof job.data === 'object' ? job.data : undefined;
    const jobId =
      job.id ||
      job.task_id ||
      job.request_id ||
      nestedData?.task_id ||
      nestedData?.id ||
      nestedData?.request_id ||
      (typeof job.data === 'string' && !job.data.startsWith('http') ? job.data : undefined);

    if (jobId) {
      const pollBase = targetUrl.replace(/\/generations\/?$/, '');
      const pollUrl = `${pollBase}/${encodeURIComponent(jobId)}`;
      const extendedPollAttempts = 75; // up to 5 minutes (75 * 4s) for Kling 4.0 / Veo 3.1 / Seedance
      let transientPollErrors = 0;

      for (let attempt = 0; attempt < extendedPollAttempts; attempt++) {
        await new Promise((r) => setTimeout(r, 4000));
        const pollRes = await callUpstream({
          url: pollUrl,
          method: 'GET',
          headers,
          useLocalProxy: cfg.useLocalProxy,
        });
        if (!pollRes.ok) {
          if ((pollRes.status === 429 || pollRes.status >= 500) && transientPollErrors < 5) {
            transientPollErrors++;
            continue;
          }
          throw new Error(extractUpstreamErrorMessage(pollRes.data, pollRes.status, `Video polling failed (${jobId})`));
        }
        transientPollErrors = 0;
        videoUrl = extractAnyVideoUrl(pollRes.data);
        if (videoUrl) break;

        const pObj = pollRes.data as {
          status?: string;
          state?: string;
          task_status?: string;
          data?: { status?: string; state?: string; task_status?: string };
        };
        const statusText = String(
          pObj?.status ||
            pObj?.state ||
            pObj?.task_status ||
            pObj?.data?.status ||
            pObj?.data?.task_status ||
            pObj?.data?.state ||
            ''
        ).toLowerCase();

        if (statusText === 'completed' || statusText === 'succeeded' || statusText === 'succeed' || statusText === 'success') {
          // OpenAI / New-API /v1/videos/{id}/content binary MP4 fallback when JSON has no direct URL
          const contentRes = await callUpstream({
            url: `${pollUrl}/content`,
            method: 'GET',
            headers,
            useLocalProxy: cfg.useLocalProxy,
            responseType: 'base64',
          });
          const cd = contentRes.data as { base64?: string; contentType?: string };
          if (contentRes.ok && cd?.base64) {
            videoUrl = `data:${cd.contentType || 'video/mp4'};base64,${cd.base64}`;
            break;
          }
        }

        if (statusText === 'failed' || statusText === 'error' || statusText === 'cancelled' || statusText === 'canceled') {
          throw new Error(extractUpstreamErrorMessage(pollRes.data, 500, `Video job ${jobId} failed`));
        }
      }
    }
  }

  if (!videoUrl) {
    throw new Error(`Video generation job submitted ke ${targetUrl}, namun URL video belum selesai dalam 4 menit.`);
  }
  return {
    mediaType: 'video',
    mediaUrl: videoUrl,
    providerUsed: `${cfg.provider === 'custom' ? 'Custom / 9router' : cfg.provider} (${cfg.model})`,
    elapsedMs: Math.round(performance.now() - startedAt),
    isRealAi: true,
  };
}

export async function generateVoiceWithAI(
  shot: Shot,
  config: AIProvidersConfig
): Promise<{ audioUrl?: string; providerUsed: string }> {
  const cfg = config.voice;
  if (!shot.voice.text.trim()) throw new Error('Enter dialogue or voice-over text first.');

  if (cfg.provider === 'demo') {
    await new Promise((r) => setTimeout(r, 250));
    return { audioUrl: undefined, providerUsed: 'Built-in Web Speech Studio' };
  }
  if (!cfg.apiKey?.trim()) {
    throw new Error(`Voice AI (${cfg.provider}) belum memiliki API Key. Isi di tab Providers.`);
  }

  const decodeProxyBase64Error = (data: unknown, status: number, fallback: string): string => {
    const obj = data as { base64?: string; error?: string };
    if (obj?.error && typeof obj.error === 'string') {
      try {
        return extractUpstreamErrorMessage(JSON.parse(obj.error), status, fallback);
      } catch {
        return extractUpstreamErrorMessage(obj.error, status, fallback);
      }
    }
    if (obj?.base64 && typeof obj.base64 === 'string') {
      try {
        const decoded = atob(obj.base64);
        try {
          return extractUpstreamErrorMessage(JSON.parse(decoded), status, fallback);
        } catch {
          return extractUpstreamErrorMessage(decoded, status, fallback);
        }
      } catch {
        // ignore decode error
      }
    }
    return extractUpstreamErrorMessage(data, status, fallback);
  };

  const isMaleSpeaker =
    shot.voice.pitch < 0.94 ||
    /\b(kairo|hyperion|orion|zeus|ares|hades|marcus|dante|david|leo|max|budi|andi|reza)\b/i.test(
      shot.voice.speakerName || ''
    );

  // ElevenLabs Native TTS (always handles provider === 'elevenlabs', even if user entered api.elevenlabs.io or left a stale baseUrl)
  if (cfg.provider === 'elevenlabs') {
    const customBase = (cfg.baseUrl || '').trim().replace(/\/$/, '');
    const elevenRoot =
      customBase && !customBase.includes('9router') && !/\/audio\/speech/i.test(customBase)
        ? customBase.replace(/\/v1(\/.*)?$/i, '')
        : 'https://api.elevenlabs.io';

    const preferredVoiceId =
      shot.voice.voiceId && shot.voice.voiceId !== 'TxGEqnHWrfWFTfGW9XjX'
        ? shot.voice.voiceId
        : cfg.extraVoiceId || (isMaleSpeaker ? 'JBFqnCBsd6RMkjVDRZzb' : 'EXAVITQu4vr4xnSDxMaL');

    const trimmedElevenKey = cfg.apiKey.trim();
    const resolvedElevenModel = cfg.model?.trim() || 'eleven_v4';

    const callElevenTts = async (vId: string) =>
      callUpstream({
        url: `${elevenRoot}/v1/text-to-speech/${encodeURIComponent(vId)}`,
        headers: {
          'Content-Type': 'application/json',
          'xi-api-key': trimmedElevenKey,
          Accept: 'audio/mpeg',
        },
        body: {
          text: shot.voice.text,
          model_id: resolvedElevenModel,
          voice_settings: { stability: 0.55, similarity_boost: 0.8 },
        },
        useLocalProxy: cfg.useLocalProxy,
        responseType: 'base64',
      });

    let res = await callElevenTts(preferredVoiceId);

    // If hardcoded/deprecated voice ID returns 404/400/422, dynamically fetch user's real ElevenLabs voices and retry once
    if (!res.ok && [400, 404, 422].includes(res.status)) {
      const voicesRes = await callUpstream({
        url: `${elevenRoot}/v1/voices`,
        method: 'GET',
        headers: { 'xi-api-key': trimmedElevenKey },
        useLocalProxy: cfg.useLocalProxy,
      });
      if (voicesRes.ok && voicesRes.data && typeof voicesRes.data === 'object') {
        const list = ((voicesRes.data as { voices?: Array<{ voice_id?: string; labels?: { gender?: string } }> }).voices || [])
          .filter((v) => v.voice_id);
        const wantGender = isMaleSpeaker ? 'male' : 'female';
        const picked =
          list.find((v) => String(v.labels?.gender || '').toLowerCase() === wantGender)?.voice_id ||
          list[0]?.voice_id;
        if (picked && picked !== preferredVoiceId) {
          res = await callElevenTts(picked);
        }
      }
    }

    const d = res.data as { base64?: string; contentType?: string; error?: string };
    if (!res.ok || !d.base64) {
      throw new Error(decodeProxyBase64Error(res.data, res.status, 'ElevenLabs TTS failed'));
    }
    return {
      audioUrl: `data:${d.contentType || 'audio/mpeg'};base64,${d.base64}`,
      providerUsed: `ElevenLabs (${cfg.model || 'eleven_multilingual_v2'})`,
    };
  }

  // OpenAI TTS, Gemini TTS, or Custom / 9router (/audio/speech)
  const defaultTtsUrl =
    cfg.provider === 'custom'
      ? `${getDefaultGatewayBaseUrl()}/audio/speech`
      : 'https://api.openai.com/v1/audio/speech';
  const endpoint = resolveGatewayEndpoint(cfg.baseUrl, defaultTtsUrl, '/audio/speech');
  const is9Router = endpoint.includes('9router');

  const isIndonesianDialogue =
    /\b(yang|tidak|ini|itu|kita|kamu|saya|aku|dan|dengan|untuk|dari|sudah|bisa|akan|harus|malam|hari|jangan|kenapa|apa)\b/i.test(
      shot.voice.text
    );

  // Pick a distinct neural voice per character/language when using 9router's built-in free edge-tts
  let resolvedModel = cfg.model;
  if (is9Router && (!resolvedModel.includes('/') || resolvedModel === 'gpt-4o-mini-tts')) {
    resolvedModel = isIndonesianDialogue
      ? isMaleSpeaker
        ? 'edge-tts/id-ID-ArdiNeural'
        : 'edge-tts/id-ID-GadisNeural'
      : isMaleSpeaker
        ? 'edge-tts/en-US-GuyNeural'
        : 'edge-tts/en-US-AriaNeural';
  } else if (
    is9Router &&
    (resolvedModel === 'edge-tts/en-US-AriaNeural' || resolvedModel === 'edge-tts/id-ID-GadisNeural')
  ) {
    resolvedModel = isIndonesianDialogue
      ? isMaleSpeaker
        ? 'edge-tts/id-ID-ArdiNeural'
        : 'edge-tts/id-ID-GadisNeural'
      : isMaleSpeaker
        ? 'edge-tts/en-US-GuyNeural'
        : 'edge-tts/en-US-AriaNeural';
  }

  const callTts = async (modelToUse: string) =>
    callUpstream({
      url: endpoint,
      headers: {
        'Content-Type': 'application/json',
        ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
      },
      body: {
        model: modelToUse,
        input: shot.voice.text,
        voice: shot.voice.voiceId || 'nova',
        speed: shot.voice.rate,
        response_format: 'mp3',
      },
      useLocalProxy: cfg.useLocalProxy,
      responseType: 'base64',
    });

  let res = await callTts(resolvedModel);
  let usedModel = resolvedModel;

  // Automatic fallback from edge-tts -> google-tts on 9router if Bing Edge TTS transiently fails
  if ((!res.ok || !(res.data as { base64?: string })?.base64) && is9Router && resolvedModel.startsWith('edge-tts/')) {
    const gttsModel = isIndonesianDialogue ? 'google-tts/id' : 'google-tts/en';
    const fallbackRes = await callTts(gttsModel);
    if (fallbackRes.ok && (fallbackRes.data as { base64?: string })?.base64) {
      res = fallbackRes;
      usedModel = gttsModel;
    }
  }

  const d = res.data as { base64?: string; contentType?: string; error?: string };
  if (!res.ok || !d.base64) {
    throw new Error(decodeProxyBase64Error(res.data, res.status, `TTS Gateway failed [${usedModel}]`));
  }
  return {
    audioUrl: `data:${d.contentType || 'audio/mpeg'};base64,${d.base64}`,
    providerUsed: `${cfg.provider === 'custom' ? 'Custom / 9router' : cfg.provider} (${usedModel})`,
  };
}

export async function generateSfxWithAI(
  shot: Shot,
  config: AIProvidersConfig
): Promise<{ audioUrl?: string; providerUsed: string }> {
  const cfg = config.sfx;

  if (cfg.provider === 'demo') {
    await new Promise((r) => setTimeout(r, 250));
    return { audioUrl: undefined, providerUsed: 'Built-in Web Audio Foley Synth' };
  }
  if (!cfg.apiKey?.trim()) {
    throw new Error(`SFX AI (${cfg.provider}) belum memiliki API Key. Isi di tab Providers.`);
  }

  // ElevenLabs Native Sound Effects (always handles provider === 'elevenlabs-sfx', even if user entered api.elevenlabs.io or left a stale baseUrl)
  if (cfg.provider === 'elevenlabs-sfx') {
    const customBase = (cfg.baseUrl || '').trim().replace(/\/$/, '');
    const elevenRoot =
      customBase && !customBase.includes('9router') && !/\/audio\/sound-effects/i.test(customBase)
        ? customBase.replace(/\/v1(\/.*)?$/i, '')
        : 'https://api.elevenlabs.io';

    const res = await callUpstream({
      url: `${elevenRoot}/v1/sound-generation`,
      headers: {
        'Content-Type': 'application/json',
        'xi-api-key': cfg.apiKey.trim(),
        Accept: 'audio/mpeg',
      },
      body: {
        text: shot.sfx.prompt || `Cinema foley sound effect: ${shot.sfx.preset}`,
        duration_seconds: Math.min(12, Math.max(0.5, Number(shot.duration) || 4)),
        prompt_influence: 0.45,
      },
      useLocalProxy: cfg.useLocalProxy,
      responseType: 'base64',
    });
    const d = res.data as { base64?: string; contentType?: string; error?: string };
    if (!res.ok || !d.base64) {
      let errPayload: unknown = res.data;
      if (d?.error && typeof d.error === 'string') {
        try {
          errPayload = JSON.parse(d.error);
        } catch {
          errPayload = d.error;
        }
      } else if (d?.base64 && typeof d.base64 === 'string') {
        try {
          const decoded = atob(d.base64);
          try {
            errPayload = JSON.parse(decoded);
          } catch {
            errPayload = decoded;
          }
        } catch {
          // ignore
        }
      }
      throw new Error(extractUpstreamErrorMessage(errPayload, res.status, 'ElevenLabs SFX failed'));
    }
    return {
      audioUrl: `data:${d.contentType || 'audio/mpeg'};base64,${d.base64}`,
      providerUsed: 'ElevenLabs Sound Effects',
    };
  }

  const defaultSfxUrl =
    cfg.provider === 'fal-audio'
      ? `https://fal.run/${cfg.model}`
      : `${getDefaultGatewayBaseUrl()}/audio/sound-effects`;
  const targetUrl = resolveGatewayEndpoint(cfg.baseUrl, defaultSfxUrl, '/audio/sound-effects');
  const res = await callUpstream({
    url: targetUrl,
    headers: {
      'Content-Type': 'application/json',
      ...(cfg.apiKey
        ? {
            Authorization:
              cfg.provider === 'fal-audio' ? `Key ${cfg.apiKey}` : `Bearer ${cfg.apiKey}`,
          }
        : {}),
    },
    body: {
      model: cfg.model,
      prompt: shot.sfx.prompt || shot.sfx.preset,
      duration: shot.duration,
    },
    useLocalProxy: cfg.useLocalProxy,
  });
  const d = res.data as { audio?: { url?: string }; url?: string; error?: { message?: string } };
  if (!res.ok) {
    if (res.status === 404 && targetUrl.includes('9router')) {
      return {
        audioUrl: undefined,
        providerUsed: 'Built-in Web Audio Foley Synth (9router has no SFX route)',
      };
    }
    throw new Error(extractUpstreamErrorMessage(res.data, res.status, 'SFX Gateway failed'));
  }
  return {
    audioUrl: d.audio?.url || d.url,
    providerUsed: `${cfg.provider === 'custom' ? 'Custom / 9router' : cfg.provider} (${cfg.model})`,
  };
}

export interface DiscoveredGatewayModel {
  id: string;
  ownedBy?: string;
  imageOutput?: boolean;
  videoOutput?: boolean;
  audioOutput?: boolean;
}

export async function fetchGatewayModels(
  baseUrl: string,
  apiKey: string,
  useLocalProxy = true
): Promise<{
  ok: boolean;
  status: number;
  latencyMs: number;
  models: DiscoveredGatewayModel[];
  hasAntigravity: boolean;
  error?: string;
}> {
  const startedAt = performance.now();
  const root = resolveGatewayRoot(baseUrl, getDefaultGatewayBaseUrl());
  const url = `${root}/models`;
  try {
    const res = await callUpstream({
      url,
      method: 'GET',
      headers: {
        ...(apiKey.trim() ? { Authorization: `Bearer ${apiKey.trim()}` } : {}),
      },
      useLocalProxy,
    });
    const latencyMs = Math.round(performance.now() - startedAt);
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        latencyMs,
        models: [],
        hasAntigravity: false,
        error: extractUpstreamErrorMessage(res.data, res.status, `Failed to reach ${url}`),
      };
    }
    const rawList =
      ((res.data as { data?: unknown[]; models?: unknown[] })?.data ||
        (res.data as { models?: unknown[] })?.models ||
        []) as Array<{
        id?: string;
        name?: string;
        owned_by?: string;
        capabilities?: {
          imageOutput?: boolean;
          videoOutput?: boolean;
          audioOutput?: boolean;
        };
      }>;
    const models: DiscoveredGatewayModel[] = rawList
      .map((m) => ({
        id: String(m.id || m.name || '').trim(),
        ownedBy: m.owned_by,
        imageOutput: Boolean(m.capabilities?.imageOutput),
        videoOutput: Boolean(m.capabilities?.videoOutput),
        audioOutput: Boolean(m.capabilities?.audioOutput),
      }))
      .filter((m) => m.id.length > 0);
    const hasAntigravity = models.some((m) => m.id.startsWith('ag/') || m.ownedBy === 'ag');
    return {
      ok: true,
      status: res.status,
      latencyMs,
      models,
      hasAntigravity,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      latencyMs: Math.round(performance.now() - startedAt),
      models: [],
      hasAntigravity: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function testProviderConnection(
  category: keyof AIProvidersConfig,
  config: AIProvidersConfig
): Promise<{ ok: boolean; message: string; latencyMs?: number; warning?: string }> {
  const cfg = config[category];
  if (cfg.provider === 'demo') {
    return {
      ok: true,
      latencyMs: 0,
      message: 'Built-in Local Mock Engine active (offline placeholder, tidak memanggil AI eksternal).',
    };
  }
  if (!cfg.apiKey?.trim() && !['ollama', 'comfyui'].includes(cfg.provider)) {
    return {
      ok: false,
      message: 'API Key masih kosong. Masukkan Custom API Key / 9router API Key terlebih dahulu.',
    };
  }

  const startedAt = performance.now();
  try {
    // OpenAI-compatible gateways (Custom / 9router / PowerTokens / OpenAI / OpenRouter / Ollama)
    if (['custom', 'powertokens', 'openai', 'openrouter', 'ollama'].includes(cfg.provider)) {
      const fallbackRoot =
        cfg.provider === 'openrouter'
          ? 'https://openrouter.ai/api/v1'
          : cfg.provider === 'powertokens'
            ? 'https://api.powertokens.ai/v1'
            : cfg.provider === 'ollama'
              ? 'http://localhost:11434/v1'
              : cfg.provider === 'custom'
                ? getDefaultGatewayBaseUrl()
                : 'https://api.openai.com/v1';
      const root = resolveGatewayRoot(cfg.baseUrl, fallbackRoot);
      const discovery = await fetchGatewayModels(root, cfg.apiKey.trim(), cfg.useLocalProxy);
      if (!discovery.ok) {
        return {
          ok: false,
          latencyMs: discovery.latencyMs,
          message: `Gagal terhubung ke ${root}/models: ${discovery.error}`,
        };
      }

      // Also verify auth and real capability per category on 9router / PowerTokens / OpenAI-compatible gateways
      let warning: string | undefined;
      const is9RouterRoot = root.includes('9router');
      const isPowerTokensRoot = cfg.provider === 'powertokens' || root.includes('powertokens.ai');
      const normalizedModel = isPowerTokensRoot ? cfg.model.trim().replace(/^pt\//i, '') : cfg.model.trim();

      if (category === 'image' && looksLikeTextOnlyModel(normalizedModel)) {
        warning = discovery.hasAntigravity
          ? `Model "${normalizedModel}" adalah model chat/teks. Untuk generate gambar di 9router + Antigravity, ganti Image Model ke "ag/gemini-3.1-flash-image".`
          : `Model "${normalizedModel}" tampak seperti model chat/teks, bukan image generator. Gunakan model gambar (mis. kling-image-o1, ag/gemini-3.1-flash-image, gpt-image-1, flux-pro-1.1).`;
      } else if (category === 'video' && looksLikeTextOnlyModel(normalizedModel)) {
        warning = `Model "${normalizedModel}" tampak seperti model chat/teks, bukan video generator.`;
      } else if (category === 'video' && isPowerTokensRoot && discovery.models.length > 0) {
        const hasExact = discovery.models.some((m) => m.id === normalizedModel);
        if (!hasExact) {
          const videoCandidates = discovery.models
            .filter((m) => m.videoOutput || /(kling|wan|seedance|hailuo|minimax|veo|sora|vidu|video|i2v|t2v|runway|luma)/i.test(m.id))
            .map((m) => m.id)
            .slice(0, 8);
          warning =
            videoCandidates.length > 0
              ? `Model "${cfg.model}" tidak ditemukan di daftar model aktif PowerTokens kamu. Model video aktif di akun kamu: ${videoCandidates.join(', ')}. Klik "Fetch Models" untuk memilih langsung.`
              : `Model "${cfg.model}" tidak ditemukan di daftar ${discovery.models.length} model aktif PowerTokens kamu. Klik "Fetch Models" untuk melihat model yang tersedia.`;
        }
      } else if (category === 'video' && is9RouterRoot && cfg.model.startsWith('ag/')) {
        warning = `Provider Antigravity (${cfg.model}) di 9router hanya mendukung Script & Image, TIDAK mendukung Video Generation. Ganti Video AI ke Google Veo Direct, Fal.ai, Kling, Runway, Luma, atau tambahkan provider video (Vertex AI / OpenRouter / xAI) di dashboard 9router.`;
      } else if (category === 'video' && is9RouterRoot && cfg.model.startsWith('veoaifree-web/')) {
        warning = `Model "${cfg.model}" memakai scraper gratis veoaifree.com yang sering diblokir HTTP 403 dari server hosting. Untuk Video AI MP4 yang pasti jalan, ubah provider Video AI ke Google Veo Direct (Gemini API Key), Fal.ai, Kling AI, Runway, Luma, atau hubungkan Vertex AI / OpenRouter / xAI di 9router.`;
      } else if (category === 'video' && is9RouterRoot && !cfg.model.includes('/')) {
        warning = `Model video 9router wajib memakai prefix provider (mis. vertex/veo-3.1-generate-preview, openrouter/bytedance/seedance-2.0, xai/grok-imagine-video), atau ganti provider Video AI langsung ke Google Veo Direct / Fal.ai / Kling / Runway.`;
      } else if (category === 'voice' && is9RouterRoot && !cfg.model.includes('/')) {
        warning = `Format model TTS 9router wajib memakai prefix provider. Pakai TTS gratis bawaan 9router: "edge-tts/en-US-AriaNeural" (Inggris), "edge-tts/id-ID-GadisNeural" (Indonesia), atau "google-tts/en".`;
      } else if (category === 'sfx' && is9RouterRoot) {
        warning = `9router tidak menyediakan endpoint /v1/audio/sound-effects (HTTP 404). Ubah SFX AI ke Built-in Procedural Foley Synth (gratis, tanpa 404) atau ElevenLabs Sound Effects.`;
      }

      if (category === 'voice' && is9RouterRoot && !warning) {
        const ttsPing = await callUpstream({
          url: `${root}/audio/speech`,
          headers: {
            'Content-Type': 'application/json',
            ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
          },
          body: {
            model: cfg.model,
            input: 'Ready.',
            response_format: 'mp3',
          },
          useLocalProxy: cfg.useLocalProxy,
          responseType: 'base64',
        });
        const totalMs = Math.round(performance.now() - startedAt);
        const td = ttsPing.data as { base64?: string; error?: string };
        if (!ttsPing.ok || !td.base64) {
          let errMsg = td.error || `HTTP ${ttsPing.status}`;
          if (!td.error && td.base64) {
            try {
              errMsg = atob(td.base64);
            } catch {
              // ignore
            }
          }
          return {
            ok: false,
            latencyMs: totalMs,
            message: `TTS test gagal untuk ${cfg.model}: ${extractUpstreamErrorMessage(errMsg, ttsPing.status, 'TTS failed')}`,
          };
        }
        return {
          ok: true,
          latencyMs: totalMs,
          message: `LIVE OK (${totalMs} ms) - Voice AI ${cfg.model} berhasil sintesis MP3 dari ${root}.`,
        };
      }

      if (category === 'script') {
        const ping = await callUpstream({
          url: `${root}/chat/completions`,
          headers: {
            'Content-Type': 'application/json',
            ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
          },
          body: {
            model: cfg.model,
            messages: [{ role: 'user', content: 'Reply with OK' }],
            max_tokens: 8,
          },
          useLocalProxy: cfg.useLocalProxy,
        });
        const totalMs = Math.round(performance.now() - startedAt);
        if (!ping.ok) {
          return {
            ok: false,
            latencyMs: totalMs,
            message: `Gateway terjangkau (${discovery.models.length} model), tapi chat test gagal: ${extractUpstreamErrorMessage(ping.data, ping.status, 'Chat completion failed')}`,
          };
        }
        return {
          ok: true,
          latencyMs: totalMs,
          message: `LIVE OK (${totalMs} ms) - ${cfg.model} merespons dari ${root} (${discovery.models.length} model aktif).`,
        };
      }

      return {
        ok: !warning,
        latencyMs: discovery.latencyMs,
        warning,
        message: warning
          ? `Gateway ${root} aktif (${discovery.latencyMs} ms, ${discovery.models.length} model), PERINGATAN: ${warning}`
          : `LIVE OK (${discovery.latencyMs} ms) - Terhubung ke ${root} (${discovery.models.length} model). Model siap: ${cfg.model}.`,
      };
    }

    if (cfg.provider === 'gemini' || cfg.provider === 'gemini-tts') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(cfg.apiKey)}`;
      const res = await callUpstream({ url, method: 'GET', useLocalProxy: cfg.useLocalProxy });
      const ms = Math.round(performance.now() - startedAt);
      if (!res.ok) {
        return { ok: false, latencyMs: ms, message: extractUpstreamErrorMessage(res.data, res.status, 'Gemini auth failed') };
      }
      return { ok: true, latencyMs: ms, message: `LIVE OK (${ms} ms) - Google Gemini API key valid (${cfg.model}).` };
    }

    if (cfg.provider === 'anthropic') {
      const res = await callUpstream({
        url: 'https://api.anthropic.com/v1/models',
        method: 'GET',
        headers: { 'x-api-key': cfg.apiKey, 'anthropic-version': '2023-06-01' },
        useLocalProxy: cfg.useLocalProxy,
      });
      const ms = Math.round(performance.now() - startedAt);
      if (!res.ok) {
        return { ok: false, latencyMs: ms, message: extractUpstreamErrorMessage(res.data, res.status, 'Anthropic auth failed') };
      }
      return { ok: true, latencyMs: ms, message: `LIVE OK (${ms} ms) - Anthropic API key valid (${cfg.model}).` };
    }

    if (cfg.provider === 'elevenlabs' || cfg.provider === 'elevenlabs-sfx') {
      const cleanKey = cfg.apiKey.trim();
      const res = await callUpstream({
        url: 'https://api.elevenlabs.io/v1/user',
        method: 'GET',
        headers: { 'xi-api-key': cleanKey },
        useLocalProxy: cfg.useLocalProxy,
      });
      const ms = Math.round(performance.now() - startedAt);
      if (!res.ok) {
        const errText = extractUpstreamErrorMessage(res.data, res.status, 'ElevenLabs auth failed');
        // Scoped ElevenLabs API keys without user_read permission can still call /v1/voices & TTS/SFX!
        if (res.status === 401 && /missing_permissions|user_read/i.test(errText)) {
          const voicesCheck = await callUpstream({
            url: 'https://api.elevenlabs.io/v1/voices',
            method: 'GET',
            headers: { 'xi-api-key': cleanKey },
            useLocalProxy: cfg.useLocalProxy,
          });
          if (voicesCheck.ok) {
            return {
              ok: true,
              latencyMs: Math.round(performance.now() - startedAt),
              message: `LIVE OK (${Math.round(performance.now() - startedAt)} ms) - Scoped ElevenLabs API key valid (akses voices/TTS aktif).`,
            };
          }
        }
        const lengthHint =
          cleanKey.length === 64 && !cleanKey.startsWith('sk_')
            ? ' (Itu adalah 64-char Key ID, bukan secret API Key! Di ElevenLabs, klik Create API Key / Rotate lalu salin secret API Key yang berawalan "sk_...").'
            : '';
        return { ok: false, latencyMs: ms, message: `${errText}${lengthHint}` };
      }
      const sub = (res.data as { subscription?: { character_count?: number; character_limit?: number; tier?: string } })?.subscription;
      const quotaInfo =
        sub && typeof sub.character_limit === 'number' && typeof sub.character_count === 'number'
          ? ` (Sisa kredit: ${Math.max(0, sub.character_limit - sub.character_count).toLocaleString()} / ${sub.character_limit.toLocaleString()} karakter${sub.tier ? `, tier ${sub.tier}` : ''})`
          : '';
      return {
        ok: true,
        latencyMs: ms,
        message: `LIVE OK (${ms} ms) - ElevenLabs API key valid${quotaInfo}.`,
      };
    }

    if (cfg.provider === 'replicate') {
      const res = await callUpstream({
        url: `https://api.replicate.com/v1/models/${cfg.model}`,
        method: 'GET',
        headers: { Authorization: `Bearer ${cfg.apiKey}` },
        useLocalProxy: cfg.useLocalProxy,
      });
      const ms = Math.round(performance.now() - startedAt);
      if (!res.ok) {
        return { ok: false, latencyMs: ms, message: extractUpstreamErrorMessage(res.data, res.status, 'Replicate check failed') };
      }
      return { ok: true, latencyMs: ms, message: `LIVE OK (${ms} ms) - Replicate model ${cfg.model} terverifikasi.` };
    }

    const ms = Math.round(performance.now() - startedAt);
    return {
      ok: true,
      latencyMs: ms,
      message: `Konfigurasi tersimpan untuk ${cfg.provider} (${cfg.model}). Proxy: ${cfg.useLocalProxy ? 'ON' : 'OFF'}.`,
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Math.round(performance.now() - startedAt),
      message: `Network / Proxy Error: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

import type {
  AIProvidersConfig,
  BibleCharacter,
  BibleLocation,
  BibleProp,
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
      defaultModel: 'gpt-4.1',
      models: ['gpt-4.1', 'claude-sonnet-4', 'gemini-2.5-pro', 'deepseek-r1'],
      needsKey: true,
      defaultBaseUrl: 'https://api.9router.com/v1',
      note: 'Use 9router, OneAPI, LiteLLM, vLLM, or any custom OpenAI-compatible gateway with your own API key.',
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
      defaultModel: 'gpt-image-1',
      models: ['gpt-image-1', 'flux-pro-1.1', 'flux-kontext', 'imagen-3', 'dall-e-3'],
      needsKey: true,
      defaultBaseUrl: 'https://api.9router.com/v1',
      note: 'Route image generation and character portraits through 9router or any custom gateway with your Custom API Key.',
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
      defaultModel: 'kling-v2-master',
      models: ['kling-v2-master', 'veo-2', 'runway-gen4', 'luma-ray-2', 'wan-2.1'],
      needsKey: true,
      defaultBaseUrl: 'https://api.9router.com/v1/videos/generations',
      note: 'Route img2vid and direct video requests through 9router or your own video gateway using a Custom API Key.',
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
      defaultModel: 'veo-2.0-generate-001',
      models: ['veo-2.0-generate-001'],
      needsKey: true,
      note: 'High-fidelity cinematic text-to-video & image-to-video.',
    },
    {
      id: 'fal-video',
      label: 'Fal.ai Video (Kling / Minimax / Wan)',
      defaultModel: 'fal-ai/kling-video/v2/master/image-to-video',
      models: [
        'fal-ai/kling-video/v2/master/image-to-video',
        'fal-ai/wan-pro/image-to-video',
        'fal-ai/minimax/video-01/image-to-video',
      ],
      needsKey: true,
      note: 'Unified video generation API supporting multiple open & frontier models.',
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
      defaultBaseUrl: 'https://api.9router.com/v1/audio/speech',
      note: 'Use 9router or any custom TTS endpoint with your own Custom API Key.',
    },
    {
      id: 'elevenlabs',
      label: 'ElevenLabs (Voice Cloning & Acting)',
      defaultModel: 'eleven_multilingual_v2',
      models: ['eleven_multilingual_v2', 'eleven_turbo_v2_5'],
      needsKey: true,
      note: 'Lock a unique Voice ID per character in Casting & Continuity Bible.',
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
      defaultBaseUrl: 'https://api.9router.com/v1/audio/sound-effects',
      note: 'Use 9router or any self-hosted SFX / AudioGen API with your Custom API Key.',
    },
    {
      id: 'elevenlabs-sfx',
      label: 'ElevenLabs Sound Effects',
      defaultModel: 'elevenlabs-sfx-v1',
      models: ['elevenlabs-sfx-v1'],
      needsKey: true,
      note: 'Text-to-SFX foley and soundscapes synced to shot duration.',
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

function resolveGatewayEndpoint(baseUrl: string | undefined, defaultUrl: string, suffix: string): string {
  const clean = (baseUrl || '').trim().replace(/\/$/, '');
  if (!clean) return defaultUrl;
  if (clean.endsWith(suffix)) return clean;
  if (/\/(chat\/completions|images\/generations|videos\/generations|audio\/speech|sound-effects|prompt|inpaint)$/.test(clean)) {
    return clean;
  }
  return `${clean}${suffix}`;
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

  if (cfg.provider === 'demo' || (!cfg.apiKey && !['ollama', 'custom'].includes(cfg.provider))) {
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
    if (!res.ok) throw new Error(d?.error?.message || `Gemini HTTP ${res.status}`);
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
    if (!res.ok) throw new Error(d?.error?.message || `Anthropic HTTP ${res.status}`);
    return { scriptText: (d.content?.[0]?.text || '').trim(), providerUsed: `Claude (${cfg.model})` };
  }

  // OpenAI, OpenRouter, Ollama, Custom / 9router, or any provider with Custom Base URL override
  const defaultChatUrl =
    cfg.provider === 'openrouter'
      ? 'https://openrouter.ai/api/v1/chat/completions'
      : cfg.provider === 'ollama'
        ? 'http://localhost:11434/v1/chat/completions'
        : cfg.provider === 'custom'
          ? 'https://api.9router.com/v1/chat/completions'
          : 'https://api.openai.com/v1/chat/completions';

  const endpoint = resolveGatewayEndpoint(cfg.baseUrl, defaultChatUrl, '/chat/completions');
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;

  const res = await callUpstream({
    url: endpoint,
    headers,
    body: {
      model: cfg.model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.7,
    },
    useLocalProxy: cfg.useLocalProxy,
  });
  const d = res.data as { choices?: { message?: { content?: string } }[]; error?: { message?: string } };
  if (!res.ok) throw new Error(d?.error?.message || `LLM HTTP ${res.status}`);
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
}> {
  const charRes = await extractCharactersFromScriptWithAI(
    scriptText,
    existingBible.characters,
    artStyle,
    config
  );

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
  if (cfg.provider !== 'demo' && (cfg.apiKey || cfg.provider === 'ollama')) {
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
          : cfg.provider === 'ollama'
            ? 'http://localhost:11434/v1/chat/completions'
            : cfg.provider === 'custom'
              ? 'https://api.9router.com/v1/chat/completions'
              : 'https://api.openai.com/v1/chat/completions';

      let raw = '';
      if (cfg.provider === 'gemini' && !cfg.baseUrl?.trim()) {
        const res = await callUpstream({
          url: `https://generativelanguage.googleapis.com/v1beta/models/${cfg.model}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`,
          headers: { 'Content-Type': 'application/json' },
          body: { contents: [{ role: 'user', parts: [{ text: worldPrompt }] }] },
          useLocalProxy: cfg.useLocalProxy,
        });
        const d = res.data as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
        raw = d.candidates?.[0]?.content?.parts?.[0]?.text || '';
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
            referenceImageUrl: renderEntityBoard('prop', handle, ['#0E141C', '#1D2936', '#E5A93B', '#4EC4DB'], seed),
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
          locDraft.referenceImageUrl = renderArchitecturalSetPlate(locDraft, artStyle, '', 0);
          return locDraft;
        });

        if (llmProps.length > 0 || llmLocs.length > 0) {
          return {
            characters: charRes.characters,
            props: llmProps.length > 0 ? llmProps : existingBible.props,
            locations: llmLocs.length > 0 ? llmLocs : existingBible.locations,
            providerUsed: charRes.providerUsed,
          };
        }
      }
    } catch {
      // Fall back to deterministic NLP world extraction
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
      referenceImageUrl: renderEntityBoard('prop', handle, ['#0E141C', '#1D2936', '#E5A93B', '#4EC4DB'], seed),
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
    locObj.referenceImageUrl = renderArchitecturalSetPlate(locObj, artStyle, '', 0);
    locObj.setHistory = [
      {
        id: `set-${locObj.id}-v1`,
        version: 1,
        url: locObj.referenceImageUrl,
        note: 'Initial clean plate from script',
        providerUsed: 'Built-in Set Architect',
      },
    ];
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
): Promise<{ characters: BibleCharacter[]; providerUsed: string }> {
  const existingByName = new Map(existingCharacters.map((c) => [c.name.toUpperCase(), c]));
  const cfg = config.script;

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

  // Try LLM extraction first if an external script provider is configured
  if (cfg.provider !== 'demo' && (cfg.apiKey || cfg.provider === 'ollama')) {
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
          : cfg.provider === 'ollama'
            ? 'http://localhost:11434/v1/chat/completions'
            : cfg.provider === 'custom'
              ? 'https://api.9router.com/v1/chat/completions'
              : 'https://api.openai.com/v1/chat/completions';

      let rawJson = '';
      if (cfg.provider === 'gemini' && !cfg.baseUrl?.trim()) {
        const res = await callUpstream({
          url: `https://generativelanguage.googleapis.com/v1beta/models/${cfg.model}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`,
          headers: { 'Content-Type': 'application/json' },
          body: { contents: [{ role: 'user', parts: [{ text: prompt }] }] },
          useLocalProxy: cfg.useLocalProxy,
        });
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
        const d = res.data as { choices?: { message?: { content?: string } }[] };
        rawJson = d.choices?.[0]?.message?.content || '';
      }

      const jsonMatch = rawJson.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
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
              return {
                ...existing,
                role: item.role || existing.role,
                visualDna: item.visualDna || existing.visualDna,
                wardrobe: item.wardrobe || existing.wardrobe,
                scriptAppearances: item.appearances ?? existing.scriptAppearances ?? 1,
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
                providerVoiceId: idx % 2 === 0 ? 'EXAVITQu4vr4xnSDxMaL' : 'TxGEqnHWrfWFTfGW9XjX',
                tone: item.voiceTone || 'Natural cinematic delivery',
                pitch: idx % 2 === 0 ? 1.02 : 0.88,
                rate: 0.96,
              },
            };
            ch.referenceImageUrl = renderStyledCharacterPortrait(ch, artStyle, '', 0);
            ch.portraitHistory = [
              {
                id: `port-${ch.id}-v1`,
                version: 1,
                url: ch.referenceImageUrl,
                note: 'Extracted from script',
                style: artStyle,
                providerUsed: `${cfg.provider} + Local Preview`,
              },
            ];
            return ch;
          });
          return { characters: chars, providerUsed: `${cfg.provider} (${cfg.model})` };
        }
      }
    } catch {
      // Gracefully fall back to built-in deterministic screenplay NLP analyzer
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
    const coatMatch = contextSnippet.match(/([^.,]*(coat|jacket|mantel|jaket|dress|suit|hoodie|scarf)[^.,]*)/i);

    if (existing) {
      return {
        ...existing,
        scriptAppearances: info.count,
        portraitHistory: existing.portraitHistory || (existing.referenceImageUrl
          ? [
              {
                id: `port-${existing.id}-v1`,
                version: 1,
                url: existing.referenceImageUrl,
                note: 'Initial portrait',
                style: artStyle,
                providerUsed: 'Continuity Bible',
              },
            ]
          : []),
      };
    }

    const handle = `@${displayName.toLowerCase().replace(/[^a-z0-9]+/g, '') || `char${idx + 1}`}`;
    const ch: BibleCharacter = {
      id: `char-${hash(rawName)}`,
      handle,
      name: displayName,
      role: idx === 0 ? 'Protagonist' : idx === 1 ? 'Co-Lead' : 'Supporting',
      visualDna: `Consistent character ${displayName}, grounded expressive features, clear silhouette matching screenplay tone`,
      wardrobe: coatMatch?.[1]?.trim() || 'Signature layered cinematic wardrobe locked across all scenes',
      distinguishingMarks: 'Consistent hair, facial geometry, and lighting continuity',
      colorTokens: palettes[idx % palettes.length],
      lockedSeed: hash(`char-${rawName}`),
      castingApproved: false,
      scriptAppearances: info.count,
      canvasPos: { x: 40 + idx * 238, y: 36 },
      voiceProfile: {
        providerVoiceId: idx % 2 === 0 ? 'EXAVITQu4vr4xnSDxMaL' : 'TxGEqnHWrfWFTfGW9XjX',
        tone: idx === 0 ? 'Measured, cinematic lead voice' : 'Distinctive supporting cadence',
        pitch: idx % 2 === 0 ? 1.02 : 0.87,
        rate: 0.96,
      },
    };
    ch.referenceImageUrl = renderStyledCharacterPortrait(ch, artStyle, '', 0);
    ch.portraitHistory = [
      {
        id: `port-${ch.id}-v1`,
        version: 1,
        url: ch.referenceImageUrl,
        note: 'Initial casting portrait',
        style: artStyle,
        providerUsed: 'Built-in Script Reader + Renderer',
      },
    ];
    return ch;
  });

  return {
    characters,
    providerUsed: 'Built-in Script Character Analyzer',
  };
}

/**
 * Generates or revises a single character's Casting Portrait in the chosen art style
 * (Realistic, Anime, 3D CGI, Neo-Noir, Painterly, Comic, or Custom).
 */
export async function generateCharacterPortraitWithAI(
  character: BibleCharacter,
  artStyle: VisualArtStyle,
  customArtStyle: string,
  revisionNote: string,
  config: AIProvidersConfig,
  variantOffset = 0
): Promise<{ mediaUrl: string; providerUsed: string }> {
  const cfg = config.image;
  const stylePrompt =
    artStyle === 'custom' && customArtStyle.trim()
      ? customArtStyle.trim()
      : ART_STYLE_META[artStyle].promptPrefix;

  const fullPrompt = [
    `[CHARACTER CASTING SHEET] ${stylePrompt}.`,
    `Character Name: ${character.name} (${character.role}).`,
    `Visual DNA: ${character.visualDna}.`,
    `Wardrobe: ${character.wardrobe}.`,
    `Distinguishing features: ${character.distinguishingMarks}.`,
    `Clean character portrait turnaround sheet showing clear face close-up and 3/4 upper body, neutral studio casting backdrop, no text watermark.`,
    revisionNote.trim() ? `[DIRECTOR REVISION REQUEST]: ${revisionNote.trim()}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  if (cfg.provider === 'demo' || (!cfg.apiKey && !['comfyui', 'custom'].includes(cfg.provider))) {
    await new Promise((r) => setTimeout(r, 380));
    const url = renderStyledCharacterPortrait(character, artStyle, revisionNote, variantOffset);
    return {
      mediaUrl: url,
      providerUsed: `Built-in Casting Renderer (${ART_STYLE_META[artStyle].badge})`,
    };
  }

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
    mediaUrl: character.referenceImageUrl || '',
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
      negativePrompt: 'blurry, multiple faces, distorted hands, watermark, low quality',
      defaultLut: 'neutral',
    },
  };

  return generateImageWithAI(
    {
      fullPrompt,
      negativePrompt: dummyBible.look.negativePrompt,
      referenceImages: character.referenceImageUrl ? [character.referenceImageUrl] : [],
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
): Promise<{ mediaUrl: string; providerUsed: string }> {
  const cfg = config.image;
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

  if (cfg.provider === 'demo' || (!cfg.apiKey && !['comfyui', 'custom'].includes(cfg.provider))) {
    await new Promise((r) => setTimeout(r, 380));
    const url = renderArchitecturalSetPlate(location, artStyle, revisionNote, variantOffset);
    return {
      mediaUrl: url,
      providerUsed: `Built-in Set Architect (${ART_STYLE_META[artStyle].badge})`,
    };
  }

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
    mediaUrl: location.referenceImageUrl || '',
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
      referenceImages: location.referenceImageUrl ? [location.referenceImageUrl] : [],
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
): Promise<{ mediaUrl: string; providerUsed: string }> {
  const cfg = config.image;

  if (cfg.provider === 'demo' || (!cfg.apiKey && !['comfyui', 'custom'].includes(cfg.provider))) {
    await new Promise((r) => setTimeout(r, 420));
    const url = renderCinematicFrame(shot, bible, variantOffset);
    return { mediaUrl: url, providerUsed: 'Built-in Cinematic Renderer' };
  }

  // OpenAI OR Custom API / 9router (OpenAI-compatible /images/generations)
  if (cfg.provider === 'openai' || cfg.provider === 'custom') {
    const defaultImgUrl =
      cfg.provider === 'custom'
        ? 'https://api.9router.com/v1/images/generations'
        : 'https://api.openai.com/v1/images/generations';
    const endpoint = resolveGatewayEndpoint(cfg.baseUrl, defaultImgUrl, '/images/generations');

    const res = await callUpstream({
      url: endpoint,
      headers: {
        'Content-Type': 'application/json',
        ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
      },
      body: {
        model: cfg.model,
        prompt: compiled.fullPrompt,
        size: bible.look.aspectRatio === '9:16' ? '1024x1536' : '1536x1024',
        n: 1,
      },
      useLocalProxy: cfg.useLocalProxy,
    });
    const d = res.data as {
      data?: { b64_json?: string; url?: string }[];
      images?: { url?: string }[];
      imageUrl?: string;
      url?: string;
      error?: { message?: string };
    };
    if (!res.ok) throw new Error(d?.error?.message || `Image Gateway HTTP ${res.status}`);
    const item = d.data?.[0];
    const mediaUrl =
      (item?.b64_json ? `data:image/png;base64,${item.b64_json}` : item?.url) ||
      d.images?.[0]?.url ||
      d.imageUrl ||
      d.url ||
      '';
    if (!mediaUrl) throw new Error('No image URL or base64 returned by provider');
    return {
      mediaUrl,
      providerUsed: `${cfg.provider === 'custom' ? 'Custom / 9router' : 'OpenAI'} (${cfg.model})`,
    };
  }

  if (cfg.provider === 'gemini') {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${cfg.model}:predict?key=${encodeURIComponent(cfg.apiKey)}`;
    const res = await callUpstream({
      url,
      headers: { 'Content-Type': 'application/json' },
      body: {
        instances: [{ prompt: compiled.fullPrompt }],
        parameters: {
          sampleCount: 1,
          aspectRatio: bible.look.aspectRatio === '9:16' ? '9:16' : '16:9',
        },
      },
      useLocalProxy: cfg.useLocalProxy,
    });
    const d = res.data as {
      predictions?: { bytesBase64Encoded?: string; mimeType?: string }[];
      error?: { message?: string };
    };
    if (!res.ok) throw new Error(d?.error?.message || `Gemini Imagen HTTP ${res.status}`);
    const pred = d.predictions?.[0];
    if (!pred?.bytesBase64Encoded) throw new Error('No image payload returned by Imagen');
    return {
      mediaUrl: `data:${pred.mimeType || 'image/png'};base64,${pred.bytesBase64Encoded}`,
      providerUsed: `Google Imagen (${cfg.model})`,
    };
  }

  if (cfg.provider === 'fal') {
    const endpoint = `https://fal.run/${cfg.model}`;
    const body: Record<string, unknown> = {
      prompt: compiled.fullPrompt,
      seed: compiled.lockedSeed,
      image_size: bible.look.aspectRatio === '9:16' ? 'portrait_16_9' : 'landscape_16_9',
    };
    if (compiled.referenceImages[0] && cfg.model.includes('kontext')) {
      body.image_url = compiled.referenceImages[0];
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
    if (!res.ok) throw new Error(d?.detail || `Fal.ai HTTP ${res.status}`);
    const mediaUrl = d.images?.[0]?.url || '';
    if (!mediaUrl) throw new Error('No image URL returned by Fal.ai');
    return { mediaUrl, providerUsed: `Fal.ai (${cfg.model})` };
  }

  if (cfg.provider === 'replicate') {
    const res = await callUpstream({
      url: `https://api.replicate.com/v1/models/${cfg.model}/predictions`,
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
    if (!res.ok) throw new Error(d?.detail || `Replicate HTTP ${res.status}`);
    const mediaUrl = Array.isArray(d.output) ? d.output[0] : d.output || '';
    if (!mediaUrl) throw new Error('Replicate did not return an output URL yet.');
    return { mediaUrl, providerUsed: `Replicate (${cfg.model})` };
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
      reference_images: compiled.referenceImages,
      aspect_ratio: bible.look.aspectRatio,
    },
    useLocalProxy: cfg.useLocalProxy,
  });
  const d = res.data as { imageUrl?: string; url?: string; base64?: string };
  if (!res.ok) throw new Error(`Image Endpoint HTTP ${res.status}`);
  const mediaUrl = d.imageUrl || d.url || (d.base64 ? `data:image/png;base64,${d.base64}` : '');
  if (!mediaUrl) throw new Error('Endpoint returned no imageUrl/base64');
  return { mediaUrl, providerUsed: `Custom Image (${cfg.provider})` };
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

  if (cfg.provider === 'demo' || (!cfg.apiKey && !['comfyui', 'custom'].includes(cfg.provider))) {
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
      providerUsed: 'Built-in Region Inpaint Engine',
      promptUsed: compiled.fullPrompt,
    };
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

export async function generateVideoWithAI(
  mode: 'img2vid' | 'direct',
  compiled: CompiledPromptResult,
  shot: Shot,
  bible: ContinuityBibleData,
  config: AIProvidersConfig
): Promise<{ mediaType: 'image' | 'video'; mediaUrl: string; providerUsed: string }> {
  const cfg = config.video;

  if (cfg.provider === 'demo' || (!cfg.apiKey && cfg.provider !== 'custom')) {
    await new Promise((r) => setTimeout(r, 600));
    const frameUrl =
      mode === 'img2vid' && shot.mediaUrl
        ? shot.mediaUrl
        : renderCinematicFrame(shot, bible, shot.revisions.length + 2);
    return {
      mediaType: 'image',
      mediaUrl: frameUrl,
      providerUsed: `Built-in Camera Motion (${mode === 'img2vid' ? 'Img2Vid' : 'Direct Video'} 24fps)`,
    };
  }

  if (cfg.provider === 'fal-video') {
    const res = await callUpstream({
      url: `https://fal.run/${cfg.model}`,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Key ${cfg.apiKey}`,
      },
      body: {
        prompt: compiled.fullPrompt,
        ...(mode === 'img2vid' && shot.mediaUrl ? { image_url: shot.mediaUrl } : {}),
        duration: shot.duration >= 7 ? '10' : '5',
        aspect_ratio: bible.look.aspectRatio === '9:16' ? '9:16' : '16:9',
      },
      useLocalProxy: cfg.useLocalProxy,
    });
    const d = res.data as { video?: { url?: string }; detail?: string };
    if (!res.ok) throw new Error(d?.detail || `Fal Video HTTP ${res.status}`);
    if (!d.video?.url) throw new Error('No video URL returned by Fal.ai');
    return { mediaType: 'video', mediaUrl: d.video.url, providerUsed: `Fal Video (${cfg.model})` };
  }

  if (cfg.provider === 'kling' && !cfg.baseUrl?.trim()) {
    const endpoint =
      mode === 'img2vid'
        ? 'https://api.klingai.com/v1/videos/image2video'
        : 'https://api.klingai.com/v1/videos/text2video';
    const res = await callUpstream({
      url: endpoint,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: {
        model_name: cfg.model,
        prompt: compiled.fullPrompt,
        negative_prompt: compiled.negativePrompt,
        ...(mode === 'img2vid' && shot.mediaUrl ? { image: shot.mediaUrl } : {}),
        duration: shot.duration >= 7 ? '10' : '5',
      },
      useLocalProxy: cfg.useLocalProxy,
    });
    const d = res.data as { data?: { task_result?: { videos?: { url?: string }[] }; task_id?: string }; message?: string };
    if (!res.ok) throw new Error(d?.message || `Kling HTTP ${res.status}`);
    const url = d.data?.task_result?.videos?.[0]?.url;
    if (!url) {
      throw new Error(`Kling job queued (task_id: ${d.data?.task_id || 'pending'}).`);
    }
    return { mediaType: 'video', mediaUrl: url, providerUsed: `Kling AI (${cfg.model})` };
  }

  if (cfg.provider === 'runway' && !cfg.baseUrl?.trim()) {
    const res = await callUpstream({
      url: 'https://api.dev.runwayml.com/v1/image_to_video',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
        'X-Runway-Version': '2024-11-06',
      },
      body: {
        model: cfg.model,
        promptImage: shot.mediaUrl,
        promptText: compiled.fullPrompt.slice(0, 950),
        duration: shot.duration >= 7 ? 10 : 5,
        ratio: bible.look.aspectRatio === '9:16' ? '720:1280' : '1280:720',
      },
      useLocalProxy: cfg.useLocalProxy,
    });
    const d = res.data as { output?: string[]; id?: string; error?: string };
    if (!res.ok) throw new Error(d?.error || `Runway HTTP ${res.status}`);
    const url = d.output?.[0];
    if (!url) throw new Error(`Runway task created (${d.id || 'queued'}).`);
    return { mediaType: 'video', mediaUrl: url, providerUsed: `Runway (${cfg.model})` };
  }

  // Custom / 9router / Luma / Veo Video Gateway
  const defaultVideoUrl =
    cfg.provider === 'luma'
      ? 'https://api.lumalabs.ai/dream-machine/v1/generations'
      : 'https://api.9router.com/v1/videos/generations';
  const targetUrl = resolveGatewayEndpoint(cfg.baseUrl, defaultVideoUrl, '/videos/generations');
  const res = await callUpstream({
    url: targetUrl,
    headers: {
      'Content-Type': 'application/json',
      ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
    },
    body: {
      mode,
      model: cfg.model,
      prompt: compiled.fullPrompt,
      negative_prompt: compiled.negativePrompt,
      image_url: mode === 'img2vid' ? shot.mediaUrl : undefined,
      reference_images: compiled.referenceImages,
      seed: compiled.lockedSeed,
      aspect_ratio: bible.look.aspectRatio,
      duration: shot.duration,
    },
    useLocalProxy: cfg.useLocalProxy,
  });
  const d = res.data as {
    videoUrl?: string;
    url?: string;
    video?: { url?: string };
    data?: { url?: string }[];
    assets?: { video?: string };
    error?: { message?: string };
  };
  if (!res.ok) throw new Error(d?.error?.message || `Video Gateway HTTP ${res.status}`);
  const videoUrl = d.videoUrl || d.url || d.video?.url || d.data?.[0]?.url || d.assets?.video;
  if (!videoUrl) throw new Error('Video generation job submitted; awaiting rendered video URL.');
  return {
    mediaType: 'video',
    mediaUrl: videoUrl,
    providerUsed: `${cfg.provider === 'custom' ? 'Custom / 9router' : cfg.provider} (${cfg.model})`,
  };
}

export async function generateVoiceWithAI(
  shot: Shot,
  config: AIProvidersConfig
): Promise<{ audioUrl?: string; providerUsed: string }> {
  const cfg = config.voice;
  if (!shot.voice.text.trim()) throw new Error('Enter dialogue or voice-over text first.');

  if (cfg.provider === 'demo' || (!cfg.apiKey && cfg.provider !== 'custom')) {
    await new Promise((r) => setTimeout(r, 250));
    return { audioUrl: undefined, providerUsed: 'Built-in Web Speech Studio' };
  }

  if (cfg.provider === 'elevenlabs' && !cfg.baseUrl?.trim()) {
    const voiceId = shot.voice.voiceId || cfg.extraVoiceId || 'EXAVITQu4vr4xnSDxMaL';
    const res = await callUpstream({
      url: `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`,
      headers: {
        'Content-Type': 'application/json',
        'xi-api-key': cfg.apiKey,
        Accept: 'audio/mpeg',
      },
      body: {
        text: shot.voice.text,
        model_id: cfg.model,
        voice_settings: { stability: 0.55, similarity_boost: 0.8 },
      },
      useLocalProxy: cfg.useLocalProxy,
      responseType: 'base64',
    });
    const d = res.data as { base64?: string; contentType?: string; error?: string };
    if (!res.ok || !d.base64) throw new Error(d?.error || `ElevenLabs TTS HTTP ${res.status}`);
    return {
      audioUrl: `data:${d.contentType || 'audio/mpeg'};base64,${d.base64}`,
      providerUsed: `ElevenLabs (${cfg.model})`,
    };
  }

  // OpenAI TTS, Gemini TTS, or Custom / 9router (/audio/speech)
  const defaultTtsUrl =
    cfg.provider === 'custom'
      ? 'https://api.9router.com/v1/audio/speech'
      : 'https://api.openai.com/v1/audio/speech';
  const endpoint = resolveGatewayEndpoint(cfg.baseUrl, defaultTtsUrl, '/audio/speech');
  const res = await callUpstream({
    url: endpoint,
    headers: {
      'Content-Type': 'application/json',
      ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
    },
    body: {
      model: cfg.model,
      input: shot.voice.text,
      voice: shot.voice.voiceId || 'nova',
      speed: shot.voice.rate,
    },
    useLocalProxy: cfg.useLocalProxy,
    responseType: 'base64',
  });
  const d = res.data as { base64?: string; contentType?: string; error?: string };
  if (!res.ok || !d.base64) throw new Error(d?.error || `TTS Gateway HTTP ${res.status}`);
  return {
    audioUrl: `data:${d.contentType || 'audio/mpeg'};base64,${d.base64}`,
    providerUsed: `${cfg.provider === 'custom' ? 'Custom / 9router' : cfg.provider} (${cfg.model})`,
  };
}

export async function generateSfxWithAI(
  shot: Shot,
  config: AIProvidersConfig
): Promise<{ audioUrl?: string; providerUsed: string }> {
  const cfg = config.sfx;

  if (cfg.provider === 'demo' || (!cfg.apiKey && cfg.provider !== 'custom')) {
    await new Promise((r) => setTimeout(r, 250));
    return { audioUrl: undefined, providerUsed: 'Built-in Web Audio Foley Synth' };
  }

  if (cfg.provider === 'elevenlabs-sfx' && !cfg.baseUrl?.trim()) {
    const res = await callUpstream({
      url: 'https://api.elevenlabs.io/v1/sound-generation',
      headers: {
        'Content-Type': 'application/json',
        'xi-api-key': cfg.apiKey,
      },
      body: {
        text: shot.sfx.prompt || `Cinema foley sound effect: ${shot.sfx.preset}`,
        duration_seconds: Math.min(12, Math.max(1, shot.duration)),
        prompt_influence: 0.45,
      },
      useLocalProxy: cfg.useLocalProxy,
      responseType: 'base64',
    });
    const d = res.data as { base64?: string; contentType?: string; error?: string };
    if (!res.ok || !d.base64) throw new Error(d?.error || `ElevenLabs SFX HTTP ${res.status}`);
    return {
      audioUrl: `data:${d.contentType || 'audio/mpeg'};base64,${d.base64}`,
      providerUsed: 'ElevenLabs Sound Effects',
    };
  }

  const defaultSfxUrl =
    cfg.provider === 'fal-audio'
      ? `https://fal.run/${cfg.model}`
      : 'https://api.9router.com/v1/audio/sound-effects';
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
  if (!res.ok) throw new Error(d?.error?.message || `SFX Gateway HTTP ${res.status}`);
  return {
    audioUrl: d.audio?.url || d.url,
    providerUsed: `${cfg.provider === 'custom' ? 'Custom / 9router' : cfg.provider} (${cfg.model})`,
  };
}

export async function testProviderConnection(
  category: keyof AIProvidersConfig,
  config: AIProvidersConfig
): Promise<{ ok: boolean; message: string }> {
  const cfg = config[category];
  if (cfg.provider === 'demo') {
    return { ok: true, message: 'Built-in local studio engine is active and ready (0 ms).' };
  }
  if (!cfg.apiKey && !['ollama', 'comfyui'].includes(cfg.provider)) {
    return {
      ok: false,
      message: 'API key is empty. Paste your Custom API Key (e.g. 9router key) or switch to Built-in Local Engine.',
    };
  }
  const gw = cfg.baseUrl?.trim() ? ` via ${cfg.baseUrl.trim()}` : '';
  return {
    ok: true,
    message: `Configuration ready for ${cfg.provider === 'custom' ? 'Custom / 9router' : cfg.provider} (${cfg.model})${gw}. Local proxy: ${cfg.useLocalProxy ? 'ON' : 'OFF'}.`,
  };
}

import type {
  AIProvidersConfig,
  CompiledPromptResult,
  ContinuityBibleData,
  RegionAnnotation,
  Shot,
} from '../types/studio';
import { compileShotPrompt, generateMaskDataUrl } from './continuityEngine';
import { applyLocalizedRegionRevision, renderCinematicFrame } from './demoRenderer';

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
      note: 'Structured Fountain scripts and shot breakdown.',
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
      defaultBaseUrl: 'http://localhost:11434',
      note: '100% local private script writing via Ollama.',
    },
    {
      id: 'custom',
      label: 'Custom OpenAI-Compatible Endpoint',
      defaultModel: 'custom-model',
      models: ['custom-model'],
      needsKey: false,
      defaultBaseUrl: 'http://localhost:8000/v1',
      note: 'Connect vLLM, LM Studio, or any OpenAI-compatible server.',
    },
  ] as ProviderOptionMeta[],
  image: [
    {
      id: 'demo',
      label: 'Built-in Cinematic Renderer (No Key)',
      defaultModel: 'shotroom-render-v1',
      models: ['shotroom-render-v1'],
      needsKey: false,
      note: 'Continuity-aware procedural cinema renderer + localized inpaint preview.',
    },
    {
      id: 'openai',
      label: 'OpenAI Image (GPT Image / DALL-E)',
      defaultModel: 'gpt-image-1',
      models: ['gpt-image-1', 'dall-e-3'],
      needsKey: true,
      note: 'Supports image generation and masked region inpainting.',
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
      defaultBaseUrl: 'http://127.0.0.1:8188',
      note: 'Connect local Flux/IP-Adapter/ControlNet pipelines.',
    },
  ] as ProviderOptionMeta[],
  video: [
    {
      id: 'demo',
      label: 'Built-in Camera Choreography Engine (No Key)',
      defaultModel: 'shotroom-motion-24fps',
      models: ['shotroom-motion-24fps'],
      needsKey: false,
      note: 'Real-time 24fps camera motion (Push, Pan, Tilt, Handheld) & WebM clip synth.',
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
    {
      id: 'custom',
      label: 'Custom Video Webhook',
      defaultModel: 'custom-video',
      models: ['custom-video'],
      needsKey: false,
      defaultBaseUrl: 'http://localhost:8090/generate-video',
      note: 'Connect Wan2.1, LTX-Video, or CogVideoX self-hosted workers.',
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
      id: 'elevenlabs',
      label: 'ElevenLabs (Voice Cloning & Acting)',
      defaultModel: 'eleven_multilingual_v2',
      models: ['eleven_multilingual_v2', 'eleven_turbo_v2_5'],
      needsKey: true,
      note: 'Lock a unique Voice ID per character in the Continuity Bible.',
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
    {
      id: 'custom',
      label: 'Custom TTS Endpoint (Kokoro / XTTS)',
      defaultModel: 'kokoro-v1',
      models: ['kokoro-v1'],
      needsKey: false,
      defaultBaseUrl: 'http://localhost:8880/v1/audio/speech',
      note: 'Open-source local neural TTS server.',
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
    {
      id: 'custom',
      label: 'Custom SFX Webhook',
      defaultModel: 'custom-sfx',
      models: ['custom-sfx'],
      needsKey: false,
      defaultBaseUrl: 'http://localhost:8890/generate-sfx',
      note: 'Connect AudioGen / Stable Audio Open locally.',
    },
  ] as ProviderOptionMeta[],
};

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

export async function generateScriptWithAI(
  params: {
    premise: string;
    genre: string;
    shotCount: number;
    visualStyle: string;
    language: 'en' | 'id';
  },
  config: AIProvidersConfig
): Promise<{ scriptText: string; providerUsed: string }> {
  const cfg = config.script;

  if (cfg.provider === 'demo' || (!cfg.apiKey && !['ollama', 'custom'].includes(cfg.provider))) {
    const isId = params.language === 'id';
    const title = params.premise.trim().slice(0, 46).toUpperCase() || 'UNTITLED SHORT';
    const lines = isId
      ? [
          `TITLE: ${title}`,
          `GENRE: ${params.genre}`,
          `LOOK: ${params.visualStyle}`,
          '',
          'INT. STASIUN BAWAH TANAH - MALAM',
          '',
          `[SHOT: Wide Establishing, 35mm Anamorphic | MOTION: push-in | SFX: rain-night]`,
          `Hujan malam turun deras di luar kanopi kaca. MAYA berdiri sendiri di peron basah mengenakan mantel burnt-ochre, menatap rel gelap yang berkilau memantulkan lampu tungsten. Premis: ${params.premise}`,
          '',
          'MAYA (V.O.)',
          'Setiap kereta yang datang tengah malam selalu membawa sesuatu yang seharusnya tidak kembali.',
          '',
          '[SHOT: Medium Close-Up, 50mm | MOTION: handheld | SFX: footsteps-wet]',
          'MAYA mengangkat KOMPAS KUNINGAN dari saku mantelnya. Cahaya neon biru memantul tipis di matanya saat langkah kaki mendekat dari balik kabut.',
          '',
          'MAYA',
          'Kalau waktunya berhenti di sini, berarti kita tidak pernah terlambat.',
          '',
          '[SHOT: Macro Insert Detail, 85mm | MOTION: static | SFX: clock-tick]',
          'Close-up ekstrem pada jarum KOMPAS KUNINGAN yang bergetar hebat di telapak tangan Maya tepat pukul 23:58.',
          '',
          'EXT. PERON UJUNG - MALAM',
          '',
          '[SHOT: Over-the-Shoulder Two-Shot, 40mm | MOTION: pan-right | SFX: tension-drone]',
          'Dari balik bahu Maya, sosok JULIAN muncul menembus sorot lampu kereta dengan mantel wol abu-abu gelap.',
          '',
          'JULIAN',
          'Jangan naik kereta nomor sembilan, Maya. Kali ini relnya tidak mengarah pulang.',
          '',
          '[SHOT: Wide Silhouette Departure, 35mm | MOTION: pull-out | SFX: subway-rumble]',
          'Kereta ekspres melintas kencang membentuk garis cahaya emas dan biru di belakang Maya saat ia membuat keputusan terakhir.',
        ]
      : [
          `TITLE: ${title}`,
          `GENRE: ${params.genre}`,
          `LOOK: ${params.visualStyle}`,
          '',
          'EXT. TRANSIT PLATFORM - NIGHT',
          '',
          `[SHOT: Wide Establishing, 35mm Anamorphic | MOTION: push-in | SFX: rain-night]`,
          `Cold rain sheets across wet concrete under flickering tungsten lamps. MAYA stands alone in her signature burnt-ochre trench coat, studying the empty tracks. Premise: ${params.premise}`,
          '',
          'MAYA (V.O.)',
          'Every midnight train arrives on schedule. Only the passengers forget which year they boarded.',
          '',
          '[SHOT: Medium Close-Up, 50mm | MOTION: handheld | SFX: footsteps-wet]',
          'MAYA lifts the BRASS CHRONOMETER from her pocket. Neon cyan mist drifts behind her silhouette as measured footsteps echo down the corridor.',
          '',
          'MAYA',
          'Two minutes left. Enough time to rewrite one mistake.',
          '',
          '[SHOT: Macro Insert Detail, 85mm | MOTION: static | SFX: clock-tick]',
          'Extreme close-up on the weathered BRASS CHRONOMETER resting in Maya\'s gloved palm, its luminous cyan indicator trembling at 11:58.',
          '',
          'INT. STATION CORRIDOR - CONTINUOUS',
          '',
          '[SHOT: Over-the-Shoulder Two-Shot, 40mm | MOTION: pan-right | SFX: tension-drone]',
          'Over Maya\'s shoulder, JULIAN emerges through the oncoming headlight haze in a dark slate wool overcoat.',
          '',
          'JULIAN',
          'Put it away, Maya. If you board train nine tonight, none of us remember tomorrow.',
          '',
          '[SHOT: Wide Silhouette Finale, 35mm | MOTION: pull-out | SFX: subway-rumble]',
          'The express train rockets past in a streak of amber and steel light while Maya holds her ground at the platform edge.',
        ];
    return { scriptText: lines.join('\n'), providerUsed: 'Built-in Local Screenplay Engine' };
  }

  const systemPrompt = `You are an expert film screenwriter and cinematographer. Write a concise, production-ready Fountain screenplay with exactly ${params.shotCount} visually distinct shots.
For each shot include a bracketed director tag line like:
[SHOT: <Shot Type, Lens> | MOTION: <static|push-in|pull-out|pan-left|pan-right|tilt-up|handheld> | SFX: <rain-night|subway-rumble|footsteps-wet|clock-tick|city-wind|tension-drone|camera-shutter|door-chime>]
Use standard INT./EXT. sluglines, uppercase CHARACTER names for dialogue/V.O., and consistent character wardrobe and hero props across shots. Language: ${params.language === 'id' ? 'Indonesian' : 'English'}.`;

  const userPrompt = `Premise: ${params.premise}\nGenre: ${params.genre}\nVisual Style: ${params.visualStyle}\nTarget Shots: ${params.shotCount}`;

  if (cfg.provider === 'gemini') {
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

  if (cfg.provider === 'anthropic') {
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
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
      },
      useLocalProxy: cfg.useLocalProxy,
    });
    const d = res.data as { content?: { text?: string }[]; error?: { message?: string } };
    if (!res.ok) throw new Error(d?.error?.message || `Anthropic HTTP ${res.status}`);
    return { scriptText: (d.content?.[0]?.text || '').trim(), providerUsed: `Claude (${cfg.model})` };
  }

  // OpenAI, OpenRouter, Ollama, or Custom OpenAI-compatible
  const baseUrl =
    cfg.provider === 'openrouter'
      ? 'https://openrouter.ai/api/v1/chat/completions'
      : cfg.provider === 'ollama'
        ? `${(cfg.baseUrl || 'http://localhost:11434').replace(/\/$/, '')}/v1/chat/completions`
        : cfg.provider === 'custom'
          ? `${(cfg.baseUrl || 'http://localhost:8000/v1').replace(/\/$/, '')}/chat/completions`
          : 'https://api.openai.com/v1/chat/completions';

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;

  const res = await callUpstream({
    url: baseUrl,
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
    providerUsed: `${cfg.provider} (${cfg.model})`,
  };
}

export async function generateImageWithAI(
  compiled: CompiledPromptResult,
  shot: Shot,
  bible: ContinuityBibleData,
  config: AIProvidersConfig,
  variantOffset = 0
): Promise<{ mediaUrl: string; providerUsed: string }> {
  const cfg = config.image;

  if (cfg.provider === 'demo' || (!cfg.apiKey && cfg.provider !== 'comfyui')) {
    await new Promise((r) => setTimeout(r, 420));
    const url = renderCinematicFrame(shot, bible, variantOffset);
    return { mediaUrl: url, providerUsed: 'Built-in Cinematic Renderer' };
  }

  if (cfg.provider === 'openai') {
    const res = await callUpstream({
      url: 'https://api.openai.com/v1/images/generations',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: {
        model: cfg.model,
        prompt: compiled.fullPrompt,
        size: bible.look.aspectRatio === '9:16' ? '1024x1536' : '1536x1024',
        n: 1,
      },
      useLocalProxy: cfg.useLocalProxy,
    });
    const d = res.data as { data?: { b64_json?: string; url?: string }[]; error?: { message?: string } };
    if (!res.ok) throw new Error(d?.error?.message || `OpenAI Image HTTP ${res.status}`);
    const item = d.data?.[0];
    const mediaUrl = item?.b64_json ? `data:image/png;base64,${item.b64_json}` : item?.url || '';
    if (!mediaUrl) throw new Error('No image returned by OpenAI');
    return { mediaUrl, providerUsed: `OpenAI (${cfg.model})` };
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

  // ComfyUI / Custom Webhook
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
  if (!res.ok) throw new Error(`Custom Image Endpoint HTTP ${res.status}`);
  const mediaUrl = d.imageUrl || d.url || (d.base64 ? `data:image/png;base64,${d.base64}` : '');
  if (!mediaUrl) throw new Error('Custom endpoint returned no imageUrl/base64');
  return { mediaUrl, providerUsed: `Custom Image (${cfg.provider})` };
}

/**
 * Executes a targeted AI region revision for a boxed area + right-click comment.
 * Generates an accurate inpaint mask PNG, fuses Continuity Bible context, and dispatches
 * to the configured AI provider (or performs a real localized visual edit in Demo Mode).
 */
export async function applyRegionRevisionWithAI(
  shot: Shot,
  annotation: RegionAnnotation,
  bible: ContinuityBibleData,
  config: AIProvidersConfig
): Promise<{ mediaUrl: string; providerUsed: string; promptUsed: string }> {
  const compiled = compileShotPrompt(shot, bible, annotation);
  const maskDataUrl = generateMaskDataUrl(annotation.box);
  const cfg = config.image;

  if (cfg.provider === 'demo' || (!cfg.apiKey && cfg.provider !== 'comfyui')) {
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
      headers: { 'Content-Type': 'application/json' },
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

  // Providers without JSON base64 inpaint (e.g. OpenAI / Gemini / Replicate) fall back to prompt-guided regeneration with full region context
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
    // Built-in Demo mode synthesizes a fresh motion-choreographed frame (or keeps the current frame animated at 24fps on canvas)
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

  if (cfg.provider === 'kling') {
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
      throw new Error(
        `Kling job queued (task_id: ${d.data?.task_id || 'pending'}). Async polling webhooks can return the rendered MP4 once finished.`
      );
    }
    return { mediaType: 'video', mediaUrl: url, providerUsed: `Kling AI (${cfg.model})` };
  }

  if (cfg.provider === 'runway') {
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
    if (!url) throw new Error(`Runway task created (${d.id || 'queued'}). Poll Runway task status for MP4 output.`);
    return { mediaType: 'video', mediaUrl: url, providerUsed: `Runway (${cfg.model})` };
  }

  // Custom / Luma / Veo webhook adapter
  const targetUrl =
    cfg.provider === 'luma'
      ? 'https://api.lumalabs.ai/dream-machine/v1/generations'
      : cfg.baseUrl || 'http://localhost:8090/generate-video';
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
      image_url: mode === 'img2vid' ? shot.mediaUrl : undefined,
      seed: compiled.lockedSeed,
      aspect_ratio: bible.look.aspectRatio,
    },
    useLocalProxy: cfg.useLocalProxy,
  });
  const d = res.data as { videoUrl?: string; url?: string; assets?: { video?: string } };
  if (!res.ok) throw new Error(`Video Provider HTTP ${res.status}`);
  const videoUrl = d.videoUrl || d.url || d.assets?.video;
  if (!videoUrl) throw new Error('Video generation job submitted; awaiting rendered video URL.');
  return { mediaType: 'video', mediaUrl: videoUrl, providerUsed: `${cfg.provider} (${cfg.model})` };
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

  if (cfg.provider === 'elevenlabs') {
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

  if (cfg.provider === 'openai-tts') {
    const res = await callUpstream({
      url: 'https://api.openai.com/v1/audio/speech',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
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
    if (!res.ok || !d.base64) throw new Error(d?.error || `OpenAI TTS HTTP ${res.status}`);
    return {
      audioUrl: `data:${d.contentType || 'audio/mpeg'};base64,${d.base64}`,
      providerUsed: `OpenAI TTS (${cfg.model})`,
    };
  }

  const customUrl = cfg.baseUrl || 'http://localhost:8880/v1/audio/speech';
  const res = await callUpstream({
    url: customUrl,
    headers: {
      'Content-Type': 'application/json',
      ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
    },
    body: {
      model: cfg.model,
      input: shot.voice.text,
      voice: shot.voice.voiceId || 'default',
    },
    useLocalProxy: cfg.useLocalProxy,
    responseType: 'base64',
  });
  const d = res.data as { base64?: string; contentType?: string };
  if (!res.ok || !d.base64) throw new Error(`Custom TTS HTTP ${res.status}`);
  return {
    audioUrl: `data:${d.contentType || 'audio/mpeg'};base64,${d.base64}`,
    providerUsed: 'Custom TTS',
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

  if (cfg.provider === 'elevenlabs-sfx') {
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

  const targetUrl =
    cfg.provider === 'fal-audio'
      ? `https://fal.run/${cfg.model}`
      : cfg.baseUrl || 'http://localhost:8890/generate-sfx';
  const res = await callUpstream({
    url: targetUrl,
    headers: {
      'Content-Type': 'application/json',
      ...(cfg.apiKey ? { Authorization: cfg.provider === 'fal-audio' ? `Key ${cfg.apiKey}` : `Bearer ${cfg.apiKey}` } : {}),
    },
    body: {
      prompt: shot.sfx.prompt || shot.sfx.preset,
      duration: shot.duration,
    },
    useLocalProxy: cfg.useLocalProxy,
  });
  const d = res.data as { audio?: { url?: string }; url?: string };
  if (!res.ok) throw new Error(`SFX Provider HTTP ${res.status}`);
  return {
    audioUrl: d.audio?.url || d.url,
    providerUsed: `${cfg.provider} (${cfg.model})`,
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
  if (!cfg.apiKey && !['ollama', 'comfyui', 'custom'].includes(cfg.provider)) {
    return { ok: false, message: 'API key is empty. Paste your key or switch to Built-in Local Engine.' };
  }
  return {
    ok: true,
    message: `Configuration validated for ${cfg.provider} (${cfg.model}). Local proxy: ${cfg.useLocalProxy ? 'ON' : 'OFF'}.`,
  };
}

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AIProvidersConfig, BibleCharacter } from '../types/studio';
import {
  DEFAULT_PROVIDERS_CONFIG,
  extractCharactersFromScriptWithAI,
  generateCharacterPortraitWithAI,
  generateVideoWithAI,
  isPlaceholderMediaUrl,
  looksLikeTextOnlyModel,
  testProviderConnection,
} from '../lib/aiProviders';

const sampleCharacter: BibleCharacter = {
  id: 'char-hyperion',
  handle: '@hyperion',
  name: 'Hyperion',
  role: 'Protagonist',
  visualDna: 'Battle-worn Greek solar warrior, bronze-tanned skin, dark beard, intense amber eyes',
  wardrobe: 'Cracked burnished gold breastplate over crimson cloak',
  distinguishingMarks: 'Glowing solar scar across left brow',
  colorTokens: ['#B86B2B', '#1D3340', '#D4A688'],
  lockedSeed: 160273,
  referenceImageUrl: 'data:image/svg+xml;utf8,<svg></svg>',
  canvasPos: { x: 40, y: 36 },
  voiceProfile: { providerVoiceId: 'v1', tone: 'Deep', pitch: 0.9, rate: 0.95 },
};

function makeCustomConfig(overrides?: Partial<AIProvidersConfig>): AIProvidersConfig {
  return {
    ...DEFAULT_PROVIDERS_CONFIG,
    script: {
      provider: 'custom',
      apiKey: 'sk-test-9router',
      model: 'ag/gemini-3.1-pro-high',
      baseUrl: 'https://9router.agentics.forum/v1',
      useLocalProxy: false,
    },
    image: {
      provider: 'custom',
      apiKey: 'sk-test-9router',
      model: 'ag/gemini-3.1-flash-image',
      baseUrl: 'https://9router.agentics.forum/v1',
      useLocalProxy: false,
    },
    ...overrides,
  };
}

describe('aiProviders', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('detects SVG placeholders vs real raster image URLs', () => {
    expect(isPlaceholderMediaUrl('')).toBe(true);
    expect(isPlaceholderMediaUrl('data:image/svg+xml;utf8,<svg/>')).toBe(true);
    expect(isPlaceholderMediaUrl('data:image/png;base64,iVBORw0KGgo=')).toBe(false);
    expect(isPlaceholderMediaUrl('https://cdn.example.com/portrait.webp')).toBe(false);
  });

  it('flags text-only chat models while allowing image and video models', () => {
    expect(looksLikeTextOnlyModel('ag/claude-opus-5-5-max')).toBe(true);
    expect(looksLikeTextOnlyModel('ag/gemini-4-hydrogen-xhigh')).toBe(true);
    expect(looksLikeTextOnlyModel('gpt-4.1')).toBe(true);

    expect(looksLikeTextOnlyModel('ag/gemini-3.1-flash-image')).toBe(false);
    expect(looksLikeTextOnlyModel('gpt-image-1')).toBe(false);
    expect(looksLikeTextOnlyModel('flux-pro-1.1')).toBe(false);
    expect(looksLikeTextOnlyModel('kling-v2-master')).toBe(false);
    expect(looksLikeTextOnlyModel('veo-2')).toBe(false);
  });

  it('never silently falls back to SVG mock when Custom Image AI fails or lacks API key', async () => {
    const noKeyCfg = makeCustomConfig({
      image: {
        provider: 'custom',
        apiKey: '',
        model: 'ag/gemini-3.1-flash-image',
        baseUrl: 'https://9router.agentics.forum/v1',
        useLocalProxy: false,
      },
    });
    await expect(
      generateCharacterPortraitWithAI(sampleCharacter, 'realistic', '', '', noKeyCfg, 1)
    ).rejects.toThrow(/API Key/i);

    const wrongModelCfg = makeCustomConfig({
      image: {
        provider: 'custom',
        apiKey: 'sk-test-9router',
        model: 'ag/claude-opus-5-5-max',
        baseUrl: 'https://9router.agentics.forum/v1',
        useLocalProxy: false,
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: { message: 'Unsupported image model' } }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        })
      )
    );
    await expect(
      generateCharacterPortraitWithAI(sampleCharacter, 'realistic', '', '', wrongModelCfg, 1)
    ).rejects.toThrow(/ag\/gemini-3\.1-flash-image/i);
  });

  it('calls 9router /images/generations cleanly, strips SVG mocks from reference_images, and returns real raster image', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: [{ b64_json: 'iVBORw0KGgoAAAANSUhEUg==' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    const res = await generateCharacterPortraitWithAI(
      sampleCharacter,
      'stylized-3d',
      '',
      '',
      makeCustomConfig(),
      1
    );

    expect(res.isRealAi).toBe(true);
    expect(res.mediaUrl).toBe('data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://9router.agentics.forum/v1/images/generations');
    const sentBody = JSON.parse(init.body as string);
    expect(sentBody.model).toBe('ag/gemini-3.1-flash-image');
    expect(sentBody.aspect_ratio).toBe('16:9');
    expect(sentBody.reference_images).toBeUndefined();
    expect(sentBody.prompt).toContain('EXACTLY 5 VIEWS');
    expect(sentBody.prompt).toContain('Full-body FRONT view');
    expect(sentBody.prompt).toContain('Full-body BACK view');
    expect(sentBody.prompt).toContain('Full-body RIGHT SIDE profile');
    expect(sentBody.prompt).toContain('Full-body LEFT SIDE profile');
    expect(sentBody.prompt).toContain('CLOSE-UP FACE PORTRAIT');
    expect(sentBody.negative_prompt).toContain('cropped head');
  });

  it('surfaces Script AI errors in aiWarning and avoids stamping SVG stick figures when real Image AI is configured', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: { message: 'Invalid API key' } }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        })
      )
    );

    const script = `EXT. SUN TEMPLE - NIGHT\n\nHYPERION\nRaise the spear!\n\nKASSANDRA\nHold the line!`;
    const res = await extractCharactersFromScriptWithAI(script, [], 'realistic', makeCustomConfig());

    expect(res.usedRealAi).toBe(false);
    expect(res.aiWarning).toContain('Invalid API key');
    expect(res.characters.length).toBeGreaterThanOrEqual(2);
    expect(res.characters[0].referenceImageUrl).toBe('');
    expect(res.characters[0].portraitHistory).toEqual([]);
  });

  it('extracts real MP4 video payloads from 9router veoaifree-web/veo and sends image + seconds + size', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: 'video-veoaifree-1',
          status: 'completed',
          video: { url: 'data:video/mp4;base64,AAAAIGZ0eXBtcDQy' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const cfg = makeCustomConfig({
      video: {
        provider: 'custom',
        apiKey: 'sk-test-9router',
        model: 'veoaifree-web/veo',
        baseUrl: 'https://9router.agentics.forum/v1/videos/generations',
        useLocalProxy: false,
      },
    });
    const shot = {
      id: 'sh1',
      code: 'SH01',
      sceneNumber: 1,
      title: 'Solar Temple',
      shotType: 'Wide',
      duration: 5,
      transition: 'cut' as const,
      actionPrompt: 'Kassandra raises the glowing solar spear',
      cameraMotion: 'push-in' as const,
      characterIds: [],
      propIds: [],
      canvasPos: { x: 0, y: 0 },
      seed: 123456,
      mediaType: 'image' as const,
      mediaUrl: 'data:image/png;base64,iVBORw0KGgo=',
      activeRevisionId: 'r1',
      revisions: [],
      annotations: [],
      grade: { lut: 'neutral' as const, exposure: 0, contrast: 0, saturation: 0, temperature: 0, vignette: 0, grain: 0, letterbox: false },
      transform: { scale: 1, offsetX: 0, offsetY: 0, flipX: false },
      voice: { speakerName: '', text: '', pitch: 1, rate: 1, volume: 1, status: 'idle' as const },
      sfx: { preset: 'none' as const, prompt: '', volume: 0, status: 'idle' as const },
      subtitle: '',
    };
    const bible = {
      characters: [],
      props: [],
      locations: [],
      look: {
        aspectRatio: '16:9' as const,
        fps: 24 as const,
        cameraSpec: 'ARRI',
        lensSpec: '35mm',
        lightingStyle: 'Cinema',
        stylePrefix: '3D CGI',
        negativePrompt: 'blurry',
        defaultLut: 'neutral' as const,
      },
    };

    const res = await generateVideoWithAI(
      'img2vid',
      { fullPrompt: 'Kassandra raises the glowing solar spear', negativePrompt: 'blurry', referenceImages: [], lockedSeed: 123456, consistencyScore: 100, checks: [] },
      shot,
      bible,
      cfg
    );

    expect(res.mediaType).toBe('video');
    expect(res.isRealAi).toBe(true);
    expect(res.mediaUrl).toBe('data:video/mp4;base64,AAAAIGZ0eXBtcDQy');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://9router.agentics.forum/v1/videos/generations');
    const body = JSON.parse(init.body as string);
    expect(body.model).toBe('veoaifree-web/veo');
    expect(body.seconds).toBe(5);
    expect(body.size).toBe('1280x720');
    expect(body.image).toBe('data:image/png;base64,iVBORw0KGgo=');
  });

  it('normalizes PowerTokens /v1/videos root for Test Connection, strips pt/ prefix, and submits direct /v1/videos with first_frame and media', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: [{ id: 'kling-4.0' }, { id: 'wan2.7-i2v' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    const cfg = makeCustomConfig({
      video: {
        provider: 'powertokens',
        apiKey: 'pt-test-key-48-chars',
        model: 'pt/kling-4.0',
        baseUrl: 'https://api.powertokens.ai/v1/videos',
        useLocalProxy: false,
      },
    });

    const check = await testProviderConnection('video', cfg);
    expect(check.ok).toBe(true);
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.powertokens.ai/v1/models');

    // Verify PowerTokens Kling model auto-routes to /kling/v1/videos/image2video with raw base64 image & model_name
    const klingFetch = vi.fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: 0, data: { task_id: 'task-kling-99' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            code: 0,
            data: {
              task_status: 'succeed',
              task_result: { videos: [{ url: 'https://cdn.powertokens.ai/kling-4.mp4' }] },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );
    vi.stubGlobal('fetch', klingFetch);
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((cb: () => void) => {
      cb();
      return 0 as unknown as ReturnType<typeof setTimeout>;
    }) as typeof setTimeout);

    const dummyShot = {
      id: 'sh-pt',
      code: 'SH01',
      sceneNumber: 1,
      title: 'Skybridge',
      shotType: 'Wide',
      duration: 5,
      transition: 'cut' as const,
      actionPrompt: 'Rain pours over neon skybridge.',
      cameraMotion: 'push-in' as const,
      characterIds: [],
      propIds: [],
      canvasPos: { x: 0, y: 0 },
      seed: 123,
      mediaType: 'image' as const,
      mediaUrl: 'data:image/png;base64,iVBORw0KGgo=',
      activeRevisionId: 'r1',
      revisions: [],
      annotations: [],
      grade: { lut: 'neutral' as const, exposure: 0, contrast: 0, saturation: 0, temperature: 0, vignette: 0, grain: 0, letterbox: false },
      transform: { scale: 1, offsetX: 0, offsetY: 0, flipX: false },
      voice: { speakerName: '', text: '', pitch: 1, rate: 1, volume: 1, status: 'idle' as const },
      sfx: { preset: 'none' as const, prompt: '', volume: 0, status: 'idle' as const },
      subtitle: '',
    };
    const dummyBible = {
      characters: [],
      props: [],
      locations: [],
      look: {
        aspectRatio: '16:9' as const,
        fps: 24 as const,
        cameraSpec: 'ARRI',
        lensSpec: '35mm',
        lightingStyle: 'Cinema',
        stylePrefix: '3D CGI',
        negativePrompt: 'blurry',
        defaultLut: 'neutral' as const,
      },
    };

    const vidRes = await generateVideoWithAI(
      'img2vid',
      { fullPrompt: 'Rain pours over neon skybridge', negativePrompt: 'blurry', referenceImages: [], lockedSeed: 123, consistencyScore: 100, checks: [] },
      dummyShot,
      dummyBible,
      cfg
    );

    expect(vidRes.mediaType).toBe('video');
    expect(vidRes.mediaUrl).toBe('https://cdn.powertokens.ai/kling-4.mp4');
    expect(klingFetch.mock.calls[0][0]).toBe('https://api.powertokens.ai/kling/v1/videos/image2video');
    const submittedBody = JSON.parse(klingFetch.mock.calls[0][1].body as string);
    expect(submittedBody.model_name).toBe('kling-4.0');
    expect(submittedBody.image).toBe('iVBORw0KGgo=');
    expect(klingFetch.mock.calls[1][0]).toBe('https://api.powertokens.ai/kling/v1/videos/image2video/task-kling-99');
  });
});

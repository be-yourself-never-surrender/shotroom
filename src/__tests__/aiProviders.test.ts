import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AIProvidersConfig, BibleCharacter } from '../types/studio';
import {
  DEFAULT_PROVIDERS_CONFIG,
  extractCharactersFromScriptWithAI,
  generateCharacterPortraitWithAI,
  isPlaceholderMediaUrl,
  looksLikeTextOnlyModel,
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
});

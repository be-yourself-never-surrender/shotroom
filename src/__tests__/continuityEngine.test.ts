import { describe, expect, it } from 'vitest';
import type { ContinuityBibleData, Shot } from '../types/studio';
import {
  buildCssFilter,
  compileShotPrompt,
  formatTimecode,
} from '../lib/continuityEngine';

const sampleBible: ContinuityBibleData = {
  characters: [
    {
      id: 'char-1',
      handle: '@nina',
      name: 'Nina',
      role: 'Lead',
      visualDna: 'Indonesian woman late 20s, crisp bob haircut, sharp amber eyes',
      wardrobe: 'Charcoal wool blazer over ivory turtleneck',
      distinguishingMarks: 'Silver geometric ring on right index finger',
      colorTokens: ['#2A313C', '#E5A93B'],
      lockedSeed: 774120,
      referenceImageUrl: 'data:image/jpeg;base64,nina-ref',
      canvasPos: { x: 0, y: 0 },
      voiceProfile: { providerVoiceId: 'v1', tone: 'Warm', pitch: 1, rate: 1 },
    },
  ],
  props: [
    {
      id: 'prop-1',
      handle: '#serum',
      name: 'Amber Glass Serum Bottle',
      description: '30ml frosted amber dropper bottle with matte black cap',
      material: 'Frosted glass & brushed anodized aluminum',
      lockedSeed: 551002,
      referenceImageUrl: 'data:image/jpeg;base64,prop-ref',
      canvasPos: { x: 0, y: 0 },
    },
  ],
  locations: [
    {
      id: 'loc-1',
      handle: '@studio-loft',
      name: 'INT. CONCRETE STUDIO LOFT - MORNING',
      description: 'Minimalist concrete room with floor-to-ceiling north window',
      lighting: 'Soft 5200K morning key from camera-left',
      atmosphere: 'Crisp sunlit dust motes',
      palette: ['#182028', '#E5A93B'],
      lockedSeed: 332190,
      referenceImageUrl: 'data:image/jpeg;base64,loc-ref',
      canvasPos: { x: 0, y: 0 },
    },
  ],
  look: {
    stylePrefix: 'Photorealistic 35mm cinema',
    negativePrompt: 'cartoon, watermark, blurry anatomy',
    artStyle: 'realistic',
    cameraSpec: 'ARRI Alexa Mini LF',
    lensSpec: '35mm Anamorphic',
    lightingStyle: 'Naturalistic high-dynamic-range key',
    aspectRatio: '16:9',
    fps: 24,
    defaultLut: 'kodak-2383',
  },
};

const baseShot: Shot = {
  id: 's2',
  code: 'S02',
  sceneNumber: 1,
  title: 'Product Reveal',
  duration: 4,
  shotType: 'Close-Up, 50mm',
  cameraMotion: 'push-in',
  actionPrompt: '@nina lifts #serum toward morning window light.',
  characterIds: ['char-1'],
  propIds: ['prop-1'],
  locationId: 'loc-1',
  mediaType: 'image',
  mediaUrl: '',
  seed: 909090,
  canvasPos: { x: 0, y: 0 },
  grade: {
    lut: 'kodak-2383',
    exposure: 10,
    contrast: 12,
    saturation: -10,
    temperature: 15,
    vignette: 20,
    grain: 15,
    letterbox: false,
  },
  transform: { scale: 1, offsetX: 0, offsetY: 0, flipX: false },
  voice: { speakerName: 'Nina', text: 'Lihat teksturnya.', pitch: 1, rate: 1, volume: 0.9, status: 'ready' },
  sfx: { preset: 'none', prompt: '', volume: 0.5, status: 'idle' },
  subtitle: 'Lihat teksturnya.',
  transition: 'cut',
  annotations: [],
  revisions: [],
  activeRevisionId: 'r1',
};

describe('continuityEngine', () => {
  it('builds deterministic CSS filters for warm and cool grades', () => {
    const warm = buildCssFilter(baseShot.grade);
    expect(warm).toContain('brightness(1.10)');
    expect(warm).toContain('contrast(1.12)');
    expect(warm).toContain('saturate(0.90)');
    expect(warm).toContain('sepia(');

    const cool = buildCssFilter({ ...baseShot.grade, temperature: -20, lut: 'neutral' });
    expect(cool).toContain('hue-rotate(-11.0deg)');
    expect(cool).not.toContain('sepia(');
  });

  it('formats SMPTE timecodes accurately at 24fps and 30fps', () => {
    expect(formatTimecode(0, 24)).toBe('00:00:00:00');
    expect(formatTimecode(65.5, 24)).toBe('00:01:05:12');
    expect(formatTimecode(65.5, 30)).toBe('00:01:05:15');
  });

  it('compiles continuity prompt with locked character DNA, props, set, and N-1 sequence rule', () => {
    const prevShot: Shot = {
      ...baseShot,
      id: 's1',
      code: 'S01',
      actionPrompt: 'Nina stands beside the sunlit concrete counter.',
    };

    const compiled = compileShotPrompt(baseShot, sampleBible, undefined, prevShot);
    expect(compiled.fullPrompt).toContain('[CINEMATOGRAPHY LOCK]');
    expect(compiled.fullPrompt).toContain('[SEQUENCE CONTINUITY FROM S01]');
    expect(compiled.fullPrompt).toContain('seed:774120');
    expect(compiled.fullPrompt).toContain('Amber Glass Serum Bottle');
    expect(compiled.fullPrompt).toContain('INT. CONCRETE STUDIO LOFT - MORNING');
    expect(compiled.consistencyScore).toBeGreaterThanOrEqual(80);
    expect(compiled.referenceImages).toEqual([
      'data:image/jpeg;base64,nina-ref',
      'data:image/jpeg;base64,prop-ref',
      'data:image/jpeg;base64,loc-ref',
    ]);
  });

  it('omits N-1 sequence lock across different scene numbers', () => {
    const prevSceneShot: Shot = { ...baseShot, id: 's0', code: 'S00', sceneNumber: 99 };
    const compiled = compileShotPrompt(baseShot, sampleBible, undefined, prevSceneShot);
    expect(compiled.fullPrompt).not.toContain('[SEQUENCE CONTINUITY FROM');
  });
});

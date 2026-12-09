import { describe, expect, it } from 'vitest';
import type { Shot } from '../types/studio';
import {
  computeBgmDuckingSegments,
  computeKaraokeState,
  evaluateShotFraming,
} from '../lib/nleEngine';

function makeShot(overrides: Partial<Shot> = {}): Shot {
  return {
    id: 'shot-1',
    code: 'S01',
    sceneNumber: 1,
    title: 'Opening Establishing',
    duration: 4,
    shotType: 'Wide Shot, 35mm',
    cameraMotion: 'push-in',
    actionPrompt: 'Rain falls across empty glass terminal.',
    characterIds: [],
    propIds: [],
    mediaType: 'image',
    mediaUrl: 'data:image/jpeg;base64,test',
    seed: 123456,
    canvasPos: { x: 0, y: 0 },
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
    voice: { speakerName: '', text: '', pitch: 1, rate: 1, volume: 0.9, status: 'idle' },
    sfx: { preset: 'none', prompt: '', volume: 0.5, status: 'idle' },
    subtitle: '',
    transition: 'cut',
    annotations: [],
    revisions: [],
    activeRevisionId: 'rev-1',
    ...overrides,
  };
}

describe('nleEngine', () => {
  it('evaluates linear keyframes and overrides preset cameraMotion', () => {
    const shot = makeShot({
      cameraMotion: 'pan-left',
      transform: { scale: 1.5, offsetX: 10, offsetY: 5, flipX: true },
      keyframes: {
        enabled: true,
        startScale: 1.0,
        startX: -4,
        startY: 0,
        endScale: 1.2,
        endX: 4,
        endY: -6,
        easing: 'linear',
      },
    });

    const mid = evaluateShotFraming(shot, 0.5, true);
    expect(mid.scale).toBeCloseTo(1.1, 4);
    expect(mid.offsetX).toBeCloseTo(0, 4);
    expect(mid.offsetY).toBeCloseTo(-3, 4);
    expect(mid.flipX).toBe(true);
  });

  it('applies push-in cameraMotion on still images when keyframes are disabled', () => {
    const shot = makeShot({ cameraMotion: 'push-in' });
    const start = evaluateShotFraming(shot, 0, true);
    const end = evaluateShotFraming(shot, 1, true);
    expect(start.scale).toBeCloseTo(1.0, 4);
    expect(end.scale).toBeCloseTo(1.09, 4);
  });

  it('keeps static base transform for uploaded video clips when keyframes are disabled', () => {
    const shot = makeShot({
      mediaType: 'video',
      cameraMotion: 'push-in',
      transform: { scale: 1.15, offsetX: 2, offsetY: -1, flipX: false },
    });
    const mid = evaluateShotFraming(shot, 0.5, true);
    expect(mid).toEqual({ scale: 1.15, offsetX: 2, offsetY: -1, flipX: false });
  });

  it('paginates CapCut-style karaoke captions cleanly across progress', () => {
    const text = 'Satu dua tiga empat lima enam tujuh delapan';
    const firstPage = computeKaraokeState(text, 0.15, 4);
    expect(firstPage.words).toEqual(['Satu', 'dua', 'tiga', 'empat']);
    expect(firstPage.activeWordIndex).toBe(1);

    const secondPage = computeKaraokeState(text, 0.75, 4);
    expect(secondPage.words).toEqual(['lima', 'enam', 'tujuh', 'delapan']);
    expect(secondPage.activeWordIndex).toBe(2);

    expect(computeKaraokeState('   ', 0.5, 4)).toEqual({
      words: [],
      activeWordIndex: -1,
    });
  });

  it('computes A3 auto-ducking segments strictly where A1 Voice is present', () => {
    const shots = [
      makeShot({ id: 'a', duration: 3, voice: { speakerName: '', text: '', pitch: 1, rate: 1, volume: 1, status: 'idle' } }),
      makeShot({ id: 'b', duration: 5, voice: { speakerName: 'Raka', text: 'Ini dia produknya.', pitch: 1, rate: 1, volume: 1, status: 'ready' } }),
      makeShot({ id: 'c', duration: 2, voice: { speakerName: '', text: '', audioUrl: 'blob:vo', pitch: 1, rate: 1, volume: 1, status: 'ready' } }),
    ];

    expect(computeBgmDuckingSegments(shots, false)).toEqual([]);
    expect(computeBgmDuckingSegments(shots, true)).toEqual([
      { shotId: 'b', start: 3, end: 8 },
      { shotId: 'c', start: 8, end: 10 },
    ]);
  });
});

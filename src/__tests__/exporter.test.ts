import { describe, expect, it } from 'vitest';
import type { FilmProject } from '../types/studio';
import { buildCmx3600Edl, resolveExportDimensions } from '../lib/exporter';

describe('exporter', () => {
  it('computes H.264-safe even dimensions and bitrate tiers across aspect ratios', () => {
    const vertical1080 = resolveExportDimensions('9:16', '1080p');
    expect(vertical1080.width).toBe(1080);
    expect(vertical1080.height).toBe(1920);
    expect(vertical1080.width % 2).toBe(0);
    expect(vertical1080.height % 2).toBe(0);

    const scope4k = resolveExportDimensions('2.39:1', '4k');
    expect(scope4k.width).toBe(3840);
    expect(scope4k.height % 2).toBe(0);
    expect(scope4k.bitrate).toBeGreaterThan(resolveExportDimensions('16:9', '1080p').bitrate);
    expect(resolveExportDimensions('16:9', '720p').width).toBe(1280);
    expect(resolveExportDimensions('16:9', '720p').height).toBe(720);
  });

  it('generates valid CMX 3600 EDL with 01:00:00:00 record offset, cuts, and dissolves', () => {
    const project = {
      id: 'proj-1',
      title: 'Midnight Cut',
      genre: 'Thriller',
      logline: 'Test',
      scriptText: '',
      updatedAt: new Date().toISOString(),
      bible: {
        characters: [],
        props: [],
        locations: [],
        look: {
          stylePrefix: '',
          negativePrompt: '',
          cameraSpec: 'ARRI Alexa Mini LF',
          lensSpec: '35mm',
          lightingStyle: '',
          aspectRatio: '16:9',
          fps: 24,
          defaultLut: 'neutral',
        },
      },
      shots: [
        {
          id: 's1',
          code: 'S01',
          sceneNumber: 1,
          title: 'Lobby Opening',
          duration: 4,
          shotType: 'Wide',
          cameraMotion: 'static',
          actionPrompt: 'Lobby',
          characterIds: [],
          propIds: [],
          mediaType: 'image',
          mediaUrl: '',
          seed: 1001,
          canvasPos: { x: 0, y: 0 },
          grade: { lut: 'kodak-2383', exposure: 0, contrast: 0, saturation: 0, temperature: 0, vignette: 0, grain: 0, letterbox: false },
          transform: { scale: 1, offsetX: 0, offsetY: 0, flipX: false },
          voice: { speakerName: 'Host', text: 'Opening line here.', pitch: 1, rate: 1, volume: 1, status: 'ready' },
          sfx: { preset: 'none', prompt: '', volume: 0.5, status: 'idle' },
          subtitle: 'Opening line here.',
          transition: 'cut',
          annotations: [],
          revisions: [],
          activeRevisionId: 'r1',
        },
        {
          id: 's2',
          code: 'S02',
          sceneNumber: 1,
          title: 'Hero Close-Up',
          duration: 3.5,
          shotType: 'CU',
          cameraMotion: 'push-in',
          actionPrompt: 'Close up',
          characterIds: [],
          propIds: [],
          mediaType: 'image',
          mediaUrl: '',
          seed: 1002,
          canvasPos: { x: 0, y: 0 },
          grade: { lut: 'neutral', exposure: 0, contrast: 0, saturation: 0, temperature: 0, vignette: 0, grain: 0, letterbox: false },
          transform: { scale: 1, offsetX: 0, offsetY: 0, flipX: false },
          voice: { speakerName: '', text: '', pitch: 1, rate: 1, volume: 1, status: 'idle' },
          sfx: { preset: 'none', prompt: '', volume: 0.5, status: 'idle' },
          subtitle: '',
          transition: 'dissolve',
          annotations: [],
          revisions: [],
          activeRevisionId: 'r2',
        },
      ],
      graphComments: [],
    } as FilmProject;

    const edl = buildCmx3600Edl(project);
    expect(edl).toContain('TITLE: MIDNIGHT CUT');
    expect(edl).toContain('FCM: NON-DROP FRAME');
    expect(edl).toContain('001  S01      V     C         00:00:00:00 00:00:04:00 01:00:00:00 01:00:04:00');
    expect(edl).toContain('002  S02      V     D    012 00:00:00:00 00:00:03:12 01:00:04:00 01:00:07:12');
    expect(edl).toContain('* FROM CLIP NAME: S01_Lobby_Opening');
    expect(edl).toContain('SHOTROOM LUT=kodak-2383');
    expect(edl).toContain('DIALOGUE (Host): Opening line here.');
  });
});

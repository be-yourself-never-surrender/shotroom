import type { ContinuityBibleData, FilmProject } from '../types/studio';

export function createBlankProject(): FilmProject {
  const bible: ContinuityBibleData = {
    characters: [],
    props: [],
    locations: [],
    look: {
      aspectRatio: '16:9',
      fps: 24,
      artStyle: 'realistic',
      characterSheetLayout: '5-view-turnaround',
      cameraSpec: 'ARRI Alexa Mini LF',
      lensSpec: '35mm Prime T2.0',
      lightingStyle: 'Naturalistic cinematic lighting, motivated practicals',
      stylePrefix:
        '35mm live-action film frame, authentic optics, fine film grain, balanced dynamic range',
      negativePrompt:
        'plastic skin, extra fingers, watermark, text artifacts, inconsistent wardrobe',
      defaultLut: 'neutral',
    },
  };

  return {
    id: `proj-${Date.now()}`,
    title: 'UNTITLED PROJECT',
    logline: '',
    genre: 'Drama',
    targetDurationSeconds: 30,
    scriptText: '',
    bible,
    shots: [],
    overlays: [],
    graphComments: [],
    bgm: {
      preset: 'none',
      title: 'No Background Music',
      volume: 0.35,
      muted: true,
      autoDucking: true,
      duckLevel: 0.32,
    },
    captionStyle: {
      preset: 'cinema-clean',
      position: 'bottom',
      fontSize: 15,
      karaokeHighlight: false,
      highlightColor: '#FFE44D',
    },
    updatedAt: new Date().toISOString(),
  };
}

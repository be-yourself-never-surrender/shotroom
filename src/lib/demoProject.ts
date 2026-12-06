import type { ContinuityBibleData, FilmProject, Shot } from '../types/studio';
import {
  renderArchitecturalSetPlate,
  renderCharacterSheet,
  renderCinematicFrame,
  renderEntityBoard,
} from './demoRenderer';

export function createDemoProject(): FilmProject {
  const mayaChar = {
    id: 'char-maya',
    handle: '@maya',
    name: 'Maya Lin',
    role: 'Protagonist / Archivist',
    visualDna: 'East Asian woman late 20s, sharp jaw-length dark bob hair, calm focused eyes, rain-dampened bangs',
    wardrobe: 'Signature burnt-ochre tailored trench coat (#B86B2B), deep teal knit collar (#1D3340), dark leather gloves',
    distinguishingMarks: 'Consistent ochre coat silhouette and warm tungsten rim light on left cheek',
    colorTokens: ['#B86B2B', '#1D3340', '#D4A688'],
    lockedSeed: 482910,
    referenceImageUrl: '',
    castingApproved: true,
    scriptAppearances: 5,
    canvasPos: { x: 40, y: 36 },
    voiceProfile: {
      providerVoiceId: 'EXAVITQu4vr4xnSDxMaL',
      tone: 'Quiet, measured, cinematic voice-over',
      pitch: 1.04,
      rate: 0.94,
    },
  };
  mayaChar.referenceImageUrl = renderCharacterSheet(mayaChar);

  const julianChar = {
    id: 'char-julian',
    handle: '@julian',
    name: 'Julian Vance',
    role: 'Former Partner / Watchmaker',
    visualDna: 'Weathered man mid 30s, sharp cheekbones, shadowed eyes, short windswept dark hair',
    wardrobe: 'Charcoal-slate heavy wool overcoat (#2D3846), muted burgundy scarf (#7A2E2E)',
    distinguishingMarks: 'Always backlit by cool cyan transit headlights',
    colorTokens: ['#2D3846', '#7A2E2E', '#C9B199'],
    lockedSeed: 619402,
    referenceImageUrl: '',
    castingApproved: true,
    scriptAppearances: 2,
    canvasPos: { x: 278, y: 36 },
    voiceProfile: {
      providerVoiceId: 'TxGEqnHWrfWFTfGW9XjX',
      tone: 'Low, urgent, restrained baritone',
      pitch: 0.84,
      rate: 0.96,
    },
  };
  julianChar.referenceImageUrl = renderCharacterSheet(julianChar);

  const chronometerProp = {
    id: 'prop-chronometer',
    handle: '#chronometer',
    name: 'Brass Pocket Chronometer',
    description: 'Antique open-face pocket chronometer frozen at 11:58 with a subtle luminous cyan seconds dot',
    material: 'Brushed aged brass, dark obsidian dial, rain-beaded sapphire crystal',
    lockedSeed: 904211,
    referenceImageUrl: renderEntityBoard('prop', '#chronometer', ['#0E141C', '#1D2936', '#E5A93B', '#4EC4DB'], 904211),
    canvasPos: { x: 516, y: 36 },
  };

  const stationLoc = {
    id: 'loc-station-nine',
    handle: '@station-nine',
    name: 'STATION NINE PLATFORM - NIGHT',
    environmentType: 'building-exterior' as const,
    description: 'Brutalist subterranean rail platform with long concrete canopy, glowing STATION 09 cyan sign, wet black slate floor',
    spatialLayout: 'Concrete canopy columns running left-to-right, glowing cyan STATION 09 sign mounted upper-right, wet rail tracks along lower horizon',
    lighting: 'Overhead warm 2800K tungsten ceiling lamps balanced against 6500K cyan neon mist',
    atmosphere: 'Steady midnight rain, reflective wet puddles, drifting train tunnel vapor',
    palette: ['#0B1520', '#163042', '#E5A93B', '#4EC4DB'],
    lockedSeed: 311880,
    referenceImageUrl: '',
    setApproved: true,
    canvasPos: { x: 754, y: 36 },
  };
  stationLoc.referenceImageUrl = renderArchitecturalSetPlate(stationLoc, 'neo-noir', '', 0);

  const bible: ContinuityBibleData = {
    characters: [mayaChar, julianChar],
    props: [chronometerProp],
    locations: [stationLoc],
    look: {
      aspectRatio: '16:9',
      fps: 24,
      artStyle: 'neo-noir',
      cameraSpec: 'ARRI Alexa Mini LF',
      lensSpec: 'Cooke Anamorphic/i 40mm T2.3',
      lightingStyle: 'Neo-noir chiaroscuro, warm tungsten practicals vs deep teal nocturnal shadows',
      stylePrefix: '35mm cinema still, photorealistic live-action cinematography, naturalistic skin texture, optical anamorphic bokeh, restrained film grain',
      negativePrompt: 'cartoon, anime, plastic skin, extra fingers, distorted hands, inconsistent outfit color, watermark, text overlay, AI glow slop',
      defaultLut: 'neo-noir',
    },
  };

  const scriptText = `TITLE: RAIN AT STATION NINE
GENRE: Neo-Noir Sci-Fi Short
LOOK: ARRI Alexa Mini LF, Cooke Anamorphic 40mm, Neo-Noir Teal & Tungsten

EXT. STATION NINE PLATFORM - NIGHT

[SHOT: Wide Establishing, 35mm Anamorphic | MOTION: push-in | SFX: rain-night]
Steady midnight rain falls across the wet slate concrete of Station Nine. MAYA stands alone on the left third of the platform in her burnt-ochre trench coat, beneath glowing tungsten canopy lamps and the cyan STATION 09 sign.

MAYA (V.O.)
They told me Station Nine closed twenty years ago. Yet every Friday at 11:58, the rails still hum.

[SHOT: Medium Close-Up, 50mm | MOTION: handheld | SFX: footsteps-wet]
Shallow focus on MAYA's face framed by warm bokeh lights. She glances down toward the brass chronometer tucked near her collar as measured footsteps approach through the rain.

MAYA
Two minutes left. If the watch stops here, so does the loop.

[SHOT: Macro Insert Detail, 85mm | MOTION: static | SFX: clock-tick]
Extreme close-up on the weathered BRASS CHRONOMETER against the sleeve of Maya's burnt-ochre coat. Raindrops bead on the glass dial frozen at 11:58 while its cyan indicator pulses faintly.

INT. STATION CORRIDOR - CONTINUOUS

[SHOT: Over-the-Shoulder Two-Shot, 40mm | MOTION: pan-right | SFX: tension-drone]
Over Maya's blurred foreground shoulder, JULIAN steps into the bright oncoming headlight mist in his dark slate wool overcoat.

JULIAN
Do not board train nine, Maya. Once those doors close, nobody remembers your name.

[SHOT: Tight Reaction Close-Up, 65mm | MOTION: push-in | SFX: door-chime]
MAYA holds Julian's gaze through drifting tunnel vapor, rain glistening on her ochre collar as the station chime rings.

MAYA
Maybe forgetting is easier than watching the same midnight repeat forever.

EXT. EXPRESS TRACKS - CONTINUOUS

[SHOT: Wide Silhouette Finale, 35mm | MOTION: pull-out | SFX: subway-rumble]
The midnight express streaks across the platform in a blur of warm amber and cyan window light. Maya holds her ground at the platform edge, watching the reflections race across the wet floor.

MAYA (V.O.)
Then I will be the first one to remember.`;

  const rawShots: Omit<Shot, 'mediaUrl' | 'revisions'>[] = [
    {
      id: 'shot-1',
      code: 'SH01',
      sceneNumber: 1,
      title: 'Station Nine Establishing',
      shotType: 'Wide Establishing, 35mm',
      duration: 5,
      transition: 'fade-black',
      actionPrompt:
        'Wide establishing frame of Maya standing alone on the wet slate platform of Station Nine beneath overhead tungsten canopy lamps and a glowing cyan STATION 09 sign in steady midnight rain.',
      cameraMotion: 'push-in',
      characterIds: ['char-maya'],
      propIds: [],
      locationId: 'loc-station-nine',
      canvasPos: { x: 60, y: 270 },
      seed: 482927,
      mediaType: 'image',
      activeRevisionId: 'rev-1-v2',
      annotations: [
        {
          id: 'ann-demo-1',
          index: 1,
          box: { x: 0.66, y: 0.23, w: 0.19, h: 0.14 },
          comment: 'Soften the cyan neon glare on the STATION 09 sign slightly so it blends into the wet rain haze.',
          tag: 'Adjust Lighting',
          linkedEntityId: 'loc-station-nine',
          scope: 'inpaint',
          status: 'open',
          createdAt: new Date().toISOString(),
        },
      ],
      grade: {
        lut: 'neo-noir',
        exposure: 2,
        contrast: 6,
        saturation: 4,
        temperature: 0,
        vignette: 28,
        grain: 18,
        letterbox: false,
      },
      transform: { scale: 1, offsetX: 0, offsetY: 0, flipX: false },
      voice: {
        characterId: 'char-maya',
        speakerName: 'Maya Lin',
        text: 'They told me Station Nine closed twenty years ago. Yet every Friday at 11:58, the rails still hum.',
        voiceId: mayaChar.voiceProfile.providerVoiceId,
        pitch: mayaChar.voiceProfile.pitch,
        rate: mayaChar.voiceProfile.rate,
        volume: 0.9,
        status: 'ready',
      },
      sfx: {
        preset: 'rain-night',
        prompt: 'Steady midnight rainfall on wet concrete platform with distant station echo',
        volume: 0.55,
        status: 'ready',
      },
      subtitle: 'They told me Station Nine closed twenty years ago. Yet every Friday at 11:58, the rails still hum.',
      demoSceneKey: 'establishing',
    },
    {
      id: 'shot-2',
      code: 'SH02',
      sceneNumber: 1,
      title: 'Maya Close-Up & Footsteps',
      shotType: 'Medium Close-Up, 50mm',
      duration: 4.5,
      transition: 'dissolve',
      actionPrompt:
        'Medium close-up of Maya in her burnt-ochre trench coat and deep teal collar, warm tungsten rim light along her cheek, shallow depth-of-field bokeh lights behind her as she glances down at the brass chronometer.',
      cameraMotion: 'handheld',
      characterIds: ['char-maya'],
      propIds: ['prop-chronometer'],
      locationId: 'loc-station-nine',
      parentShotId: 'shot-1',
      canvasPos: { x: 60, y: 470 },
      seed: 482944,
      mediaType: 'image',
      activeRevisionId: 'rev-2-v1',
      annotations: [],
      grade: {
        lut: 'neo-noir',
        exposure: 0,
        contrast: 8,
        saturation: 4,
        temperature: 4,
        vignette: 32,
        grain: 20,
        letterbox: false,
      },
      transform: { scale: 1, offsetX: 0, offsetY: 0, flipX: false },
      voice: {
        characterId: 'char-maya',
        speakerName: 'Maya Lin',
        text: 'Two minutes left. If the watch stops here, so does the loop.',
        voiceId: mayaChar.voiceProfile.providerVoiceId,
        pitch: mayaChar.voiceProfile.pitch,
        rate: mayaChar.voiceProfile.rate,
        volume: 0.9,
        status: 'ready',
      },
      sfx: {
        preset: 'footsteps-wet',
        prompt: 'Slow deliberate footsteps echoing on rain-soaked concrete platform',
        volume: 0.55,
        status: 'ready',
      },
      subtitle: 'Two minutes left. If the watch stops here, so does the loop.',
      demoSceneKey: 'mcu-character',
    },
    {
      id: 'shot-3',
      code: 'SH03',
      sceneNumber: 1,
      title: 'Brass Chronometer Insert',
      shotType: 'Macro Insert Detail, 85mm',
      duration: 3.5,
      transition: 'cut',
      actionPrompt:
        'Macro insert detail of the antique brass pocket chronometer frozen at 11:58 resting against the sleeve of Maya\'s burnt-ochre trench coat, fine raindrops clinging to the glass, luminous cyan dot.',
      cameraMotion: 'push-in',
      characterIds: ['char-maya'],
      propIds: ['prop-chronometer'],
      locationId: 'loc-station-nine',
      parentShotId: 'shot-2',
      canvasPos: { x: 60, y: 670 },
      seed: 904228,
      mediaType: 'image',
      activeRevisionId: 'rev-3-v1',
      annotations: [],
      grade: {
        lut: 'kodak-2383',
        exposure: 0,
        contrast: 10,
        saturation: 6,
        temperature: 6,
        vignette: 36,
        grain: 16,
        letterbox: false,
      },
      transform: { scale: 1, offsetX: 0, offsetY: 0, flipX: false },
      voice: {
        speakerName: 'Maya Lin',
        text: '',
        pitch: 1,
        rate: 1,
        volume: 0.9,
        status: 'idle',
      },
      sfx: {
        preset: 'clock-tick',
        prompt: 'Crisp mechanical brass pocket watch escapement ticking in quiet rainy night',
        volume: 0.65,
        status: 'ready',
      },
      subtitle: '',
      demoSceneKey: 'prop-insert',
    },
    {
      id: 'shot-4',
      code: 'SH04',
      sceneNumber: 2,
      title: 'Julian Arrives in Headlight Haze',
      shotType: 'Over-the-Shoulder Two-Shot, 40mm',
      duration: 5,
      transition: 'cut',
      actionPrompt:
        'Over-the-shoulder shot past Maya\'s blurred ochre coat shoulder toward Julian standing across the platform in a dark slate wool overcoat and burgundy scarf, backlit by bright cyan tunnel headlights.',
      cameraMotion: 'pan-right',
      characterIds: ['char-maya', 'char-julian'],
      propIds: [],
      locationId: 'loc-station-nine',
      parentShotId: 'shot-3',
      canvasPos: { x: 640, y: 270 },
      seed: 619419,
      mediaType: 'image',
      activeRevisionId: 'rev-4-v2',
      annotations: [],
      grade: {
        lut: 'neo-noir',
        exposure: 0,
        contrast: 8,
        saturation: 0,
        temperature: -4,
        vignette: 30,
        grain: 22,
        letterbox: false,
      },
      transform: { scale: 1, offsetX: 0, offsetY: 0, flipX: false },
      voice: {
        characterId: 'char-julian',
        speakerName: 'Julian Vance',
        text: 'Do not board train nine, Maya. Once those doors close, nobody remembers your name.',
        voiceId: julianChar.voiceProfile.providerVoiceId,
        pitch: julianChar.voiceProfile.pitch,
        rate: julianChar.voiceProfile.rate,
        volume: 0.92,
        status: 'ready',
      },
      sfx: {
        preset: 'tension-drone',
        prompt: 'Low warm sub-bass atmospheric cinema tension drone with light rain',
        volume: 0.5,
        status: 'ready',
      },
      subtitle: 'Do not board train nine, Maya. Once those doors close, nobody remembers your name.',
      demoSceneKey: 'confrontation',
    },
    {
      id: 'shot-5',
      code: 'SH05',
      sceneNumber: 2,
      title: 'Maya Holds Her Gaze',
      shotType: 'Tight Reaction Close-Up, 65mm',
      duration: 4.5,
      transition: 'cut',
      actionPrompt:
        'Tight cinematic reaction close-up on Maya in her burnt-ochre trench coat, rain mist catching warm tungsten highlights across her jawline as the station arrival chime sounds.',
      cameraMotion: 'push-in',
      characterIds: ['char-maya'],
      propIds: ['prop-chronometer'],
      locationId: 'loc-station-nine',
      parentShotId: 'shot-4',
      canvasPos: { x: 640, y: 470 },
      seed: 482961,
      mediaType: 'image',
      activeRevisionId: 'rev-5-v1',
      annotations: [],
      grade: {
        lut: 'neo-noir',
        exposure: 4,
        contrast: 8,
        saturation: 2,
        temperature: 2,
        vignette: 34,
        grain: 18,
        letterbox: false,
      },
      transform: { scale: 1.06, offsetX: -4, offsetY: 0, flipX: false },
      voice: {
        characterId: 'char-maya',
        speakerName: 'Maya Lin',
        text: 'Maybe forgetting is easier than watching the same midnight repeat forever.',
        voiceId: mayaChar.voiceProfile.providerVoiceId,
        pitch: mayaChar.voiceProfile.pitch,
        rate: mayaChar.voiceProfile.rate,
        volume: 0.9,
        status: 'ready',
      },
      sfx: {
        preset: 'door-chime',
        prompt: 'Distant two-tone subway platform arrival chime echoing in wet tunnel',
        volume: 0.55,
        status: 'ready',
      },
      subtitle: 'Maybe forgetting is easier than watching the same midnight repeat forever.',
      demoSceneKey: 'mcu-character',
    },
    {
      id: 'shot-6',
      code: 'SH06',
      sceneNumber: 3,
      title: 'Express Train Streak Finale',
      shotType: 'Wide Silhouette Finale, 35mm',
      duration: 5,
      transition: 'dissolve',
      actionPrompt:
        'Wide cinematic silhouette of Maya in her burnt-ochre trench coat holding her ground at the edge of Station Nine as the midnight express train streaks across the frame in amber and cyan light trails.',
      cameraMotion: 'pull-out',
      characterIds: ['char-maya'],
      propIds: ['prop-chronometer'],
      locationId: 'loc-station-nine',
      parentShotId: 'shot-5',
      canvasPos: { x: 1220, y: 270 },
      seed: 482999,
      mediaType: 'image',
      activeRevisionId: 'rev-6-v1',
      annotations: [],
      grade: {
        lut: 'kodak-2383',
        exposure: 2,
        contrast: 10,
        saturation: 8,
        temperature: 2,
        vignette: 34,
        grain: 20,
        letterbox: false,
      },
      transform: { scale: 1, offsetX: 0, offsetY: 0, flipX: false },
      voice: {
        characterId: 'char-maya',
        speakerName: 'Maya Lin',
        text: 'Then I will be the first one to remember.',
        voiceId: mayaChar.voiceProfile.providerVoiceId,
        pitch: mayaChar.voiceProfile.pitch,
        rate: mayaChar.voiceProfile.rate,
        volume: 0.9,
        status: 'ready',
      },
      sfx: {
        preset: 'subway-rumble',
        prompt: 'High-speed express subway train rushing past wet concrete platform',
        volume: 0.65,
        status: 'ready',
      },
      subtitle: 'Then I will be the first one to remember.',
      demoSceneKey: 'departure',
    },
  ];

  const shots: Shot[] = rawShots.map((s) => {
    const draft: Shot = { ...s, mediaUrl: '', revisions: [] };
    const v1Url = renderCinematicFrame(draft, bible, 0);

    // Give SH01 and SH04 a realistic V1 -> V2 take history so the node graph shows horizontal take branches right away!
    if (s.id === 'shot-1' || s.id === 'shot-4') {
      const v2Url = renderCinematicFrame(draft, bible, 3);
      draft.mediaUrl = v2Url;
      draft.revisions = [
        {
          id: `${s.id}-v1`,
          version: 1,
          mediaType: 'image',
          mediaUrl: v1Url,
          promptUsed: s.actionPrompt,
          providerUsed: 'Built-in Cinematic Renderer',
          seed: s.seed,
          note: 'Initial continuity-locked take',
          createdAt: new Date(Date.now() - 120000).toISOString(),
        },
        {
          id: s.activeRevisionId,
          version: 2,
          mediaType: 'image',
          mediaUrl: v2Url,
          promptUsed: `${s.actionPrompt} [Refined rim lighting & rain contrast]`,
          providerUsed: 'Built-in Region Inpaint Engine',
          seed: s.seed + 97,
          note: 'Refined atmospheric lighting & contrast balance',
          createdAt: new Date().toISOString(),
        },
      ];
    } else {
      draft.mediaUrl = v1Url;
      draft.revisions = [
        {
          id: s.activeRevisionId,
          version: 1,
          mediaType: 'image',
          mediaUrl: v1Url,
          promptUsed: s.actionPrompt,
          providerUsed: 'Built-in Cinematic Renderer',
          seed: s.seed,
          note: 'Initial continuity-locked frame',
          createdAt: new Date().toISOString(),
        },
      ];
    }
    return draft;
  });

  return {
    id: 'proj-station-nine',
    title: 'RAIN AT STATION NINE',
    logline: 'At 11:58 PM on a decommissioned transit platform, an archivist races to break a twenty-year time loop before the midnight express departs.',
    genre: 'Neo-Noir Sci-Fi',
    targetDurationSeconds: 30,
    scriptText,
    bible,
    shots,
    overlays: [],
    graphComments: [],
    bgm: {
      preset: 'noir-synth',
      title: 'Midnight Analog Pad',
      volume: 0.32,
      muted: false,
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

export function createBlankProject(): FilmProject {
  const defaultLoc = {
    id: 'loc-default',
    handle: '@main-set',
    name: 'INT. STUDIO STAGE - NIGHT',
    description: 'Clean cinema stage ready for production design.',
    lighting: 'Soft key light with controlled contrast ratio',
    atmosphere: 'Clean air, naturalistic depth',
    palette: ['#0B1520', '#163042', '#E5A93B'],
    lockedSeed: 224410,
    referenceImageUrl: renderEntityBoard('location', '@main-set', ['#0B1520', '#163042', '#E5A93B'], 224410),
    canvasPos: { x: 40, y: 36 },
  };

  const bible: ContinuityBibleData = {
    characters: [],
    props: [],
    locations: [defaultLoc],
    look: {
      aspectRatio: '16:9',
      fps: 24,
      artStyle: 'neo-noir',
      cameraSpec: 'ARRI Alexa Mini LF',
      lensSpec: '35mm Prime T2.0',
      lightingStyle: 'Naturalistic cinematic lighting, motivated practicals',
      stylePrefix: '35mm live-action film frame, authentic optics, fine film grain, balanced dynamic range',
      negativePrompt: 'plastic skin, extra fingers, watermark, text artifacts, inconsistent wardrobe',
      defaultLut: 'kodak-2383',
    },
  };

  const baseShot: Shot = {
    id: 'shot-new-1',
    code: 'SH01',
    sceneNumber: 1,
    title: 'Opening Frame',
    shotType: 'Wide Establishing, 35mm',
    duration: 4.5,
    transition: 'fade-black',
    actionPrompt: 'Wide opening establishing shot setting mood, time of day, and world geography.',
    cameraMotion: 'push-in',
    characterIds: [],
    propIds: [],
    locationId: 'loc-default',
    canvasPos: { x: 60, y: 270 },
    seed: 224419,
    mediaType: 'image',
    mediaUrl: '',
    activeRevisionId: 'rev-new-1',
    revisions: [],
    annotations: [],
    grade: {
      lut: 'kodak-2383',
      exposure: 0,
      contrast: 4,
      saturation: 0,
      temperature: 0,
      vignette: 20,
      grain: 14,
      letterbox: false,
    },
    transform: { scale: 1, offsetX: 0, offsetY: 0, flipX: false },
    voice: {
      speakerName: 'Narrator',
      text: '',
      pitch: 1,
      rate: 0.96,
      volume: 0.9,
      status: 'idle',
    },
    sfx: {
      preset: 'city-wind',
      prompt: 'Quiet nocturnal ambience',
      volume: 0.45,
      status: 'ready',
    },
    subtitle: '',
    demoSceneKey: 'establishing',
  };

  baseShot.mediaUrl = renderCinematicFrame(baseShot, bible, 0);
  baseShot.revisions = [
    {
      id: baseShot.activeRevisionId,
      version: 1,
      mediaType: 'image',
      mediaUrl: baseShot.mediaUrl,
      promptUsed: baseShot.actionPrompt,
      providerUsed: 'Built-in Cinematic Renderer',
      seed: baseShot.seed,
      note: 'Blank project opening frame',
      createdAt: new Date().toISOString(),
    },
  ];

  return {
    id: `proj-${Date.now()}`,
    title: 'UNTITLED FILM',
    logline: '',
    genre: 'Drama',
    scriptText: 'TITLE: UNTITLED FILM\n\nINT. STUDIO STAGE - NIGHT\n\n[SHOT: Wide Establishing, 35mm | MOTION: push-in | SFX: city-wind]\nWrite your own script here or click Generate Script with AI.\n',
    bible,
    shots: [baseShot],
    overlays: [],
    graphComments: [],
    bgm: {
      preset: 'none',
      title: 'No Music',
      volume: 0.35,
      muted: false,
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

import type {
  BibleCharacter,
  BibleLocation,
  CameraMotion,
  ContinuityBibleData,
  SfxPreset,
  Shot,
} from '../types/studio';
import {
  renderCharacterSheet,
  renderCinematicFrame,
  renderEntityBoard,
} from './demoRenderer';
import { computeLeftToRightGraphLayout } from './graphLayout';

const VALID_MOTIONS: CameraMotion[] = [
  'static',
  'push-in',
  'pull-out',
  'pan-left',
  'pan-right',
  'tilt-up',
  'handheld',
];

const VALID_SFX: SfxPreset[] = [
  'none',
  'rain-night',
  'subway-rumble',
  'footsteps-wet',
  'clock-tick',
  'city-wind',
  'tension-drone',
  'camera-shutter',
  'door-chime',
  'custom',
];

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h % 899999) + 100000;
}

const CHARACTER_PALETTES = [
  ['#B86B2B', '#1D3340', '#D4A688'],
  ['#2D3846', '#7A2E2E', '#C9B199'],
  ['#3B5249', '#C89B3C', '#D6B69C'],
  ['#4A3556', '#22303C', '#D1A78A'],
];

/**
 * Parses a Fountain or plain-text screenplay (of ANY target runtime: 30s, 30m, 1h+)
 * into Continuity Bible entities and a playable Shot Timeline wired to approved characters.
 */
export function parseScreenplayToProject(
  scriptText: string,
  existingBible: ContinuityBibleData,
  targetDurationSeconds?: number
): { bible: ContinuityBibleData; shots: Shot[]; detectedTitle?: string } {
  const lines = scriptText.split(/\r?\n/);
  let detectedTitle: string | undefined;

  const normalizeLocKey = (name: string) =>
    name.replace(/^(INT\.|EXT\.|INT\/EXT\.)\s*/i, '').trim().toUpperCase();

  const locationsMap = new Map<string, BibleLocation>();
  existingBible.locations.forEach((loc) => {
    const norm = normalizeLocKey(loc.name);
    locationsMap.set(loc.name.toUpperCase(), { ...loc });
    if (norm && !locationsMap.has(norm)) {
      locationsMap.set(norm, { ...loc });
    }
  });

  const charactersMap = new Map<string, BibleCharacter>();
  existingBible.characters.forEach((ch) => {
    charactersMap.set(ch.name.toUpperCase(), { ...ch });
    const first = ch.name.split(' ')[0].toUpperCase();
    if (first && !charactersMap.has(first)) {
      charactersMap.set(first, { ...ch });
    }
  });

  interface RawBeat {
    sceneNumber: number;
    locationName: string;
    shotType: string;
    motion: CameraMotion;
    sfx: SfxPreset;
    explicitDuration?: number;
    actionLines: string[];
    speaker?: string;
    dialogueLines: string[];
  }

  const beats: RawBeat[] = [];
  let currentScene = 1;
  let currentLocation = existingBible.locations[0]?.name || 'MAIN SET - NIGHT';
  let activeBeat: RawBeat | null = null;
  let expectingDialogue = false;

  const ensureBeat = () => {
    if (!activeBeat) {
      activeBeat = {
        sceneNumber: currentScene,
        locationName: currentLocation,
        shotType: 'Medium Shot, 40mm',
        motion: 'push-in',
        sfx: 'rain-night',
        actionLines: [],
        dialogueLines: [],
      };
      beats.push(activeBeat);
    }
    return activeBeat;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      expectingDialogue = false;
      continue;
    }

    if (line.toUpperCase().startsWith('TITLE:')) {
      detectedTitle = line.slice(6).trim();
      continue;
    }
    if (
      line.toUpperCase().startsWith('GENRE:') ||
      line.toUpperCase().startsWith('LOOK:') ||
      line.toUpperCase().startsWith('DURATION:')
    ) {
      continue;
    }

    // Slugline: INT. / EXT.
    if (/^(INT\.|EXT\.|INT\/EXT\.)/i.test(line)) {
      if (beats.length > 0) currentScene += 1;
      currentLocation = line.replace(/^(INT\.|EXT\.|INT\/EXT\.)\s*/i, '').trim();
      const key = normalizeLocKey(currentLocation);
      if (!locationsMap.has(key)) {
        const slug = currentLocation
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 18);
        const seed = hashSeed(`loc-${key}`);
        locationsMap.set(key, {
          id: `loc-${seed}`,
          handle: `@${slug || 'set'}`,
          name: currentLocation,
          description: `Cinematic film set for ${currentLocation}, consistent spatial architecture and depth.`,
          lighting: /DAY|SIANG|PAGI|DAWN|FAJAR/i.test(currentLocation)
            ? 'Natural directional daylight with balanced atmospheric contrast'
            : 'Practical tungsten highlights against deep cool shadows',
          atmosphere: /RAIN|HUJAN|NIGHT|MALAM/i.test(currentLocation)
            ? 'Wet reflective surfaces, light atmospheric haze'
            : 'Clean cinematic air with subtle volumetric depth',
          palette: ['#0B1520', '#163042', '#E5A93B', '#4EC4DB'],
          lockedSeed: seed,
          referenceImageUrl: renderEntityBoard(
            'location',
            `@${slug || 'set'}`,
            ['#0B1520', '#163042', '#E5A93B', '#4EC4DB'],
            seed
          ),
          canvasPos: { x: 754 + locationsMap.size * 238, y: 36 },
        });
      }
      activeBeat = null;
      expectingDialogue = false;
      continue;
    }

    // Director shot bracket: [SHOT: ... | MOTION: ... | SFX: ... | DUR: 6s]
    if (line.startsWith('[') && line.endsWith(']') && /SHOT:/i.test(line)) {
      const inner = line.slice(1, -1);
      const shotMatch = inner.match(/SHOT:\s*([^|\]]+)/i);
      const motionMatch = inner.match(/MOTION:\s*([^|\]]+)/i);
      const sfxMatch = inner.match(/SFX:\s*([^|\]]+)/i);
      const durMatch = inner.match(/DUR:\s*([0-9.]+)/i);

      const motionRaw = (motionMatch?.[1] || 'push-in').trim().toLowerCase() as CameraMotion;
      const sfxRaw = (sfxMatch?.[1] || 'rain-night').trim().toLowerCase() as SfxPreset;

      activeBeat = {
        sceneNumber: currentScene,
        locationName: currentLocation,
        shotType: shotMatch?.[1]?.trim() || 'Medium Shot, 40mm',
        motion: VALID_MOTIONS.includes(motionRaw) ? motionRaw : 'push-in',
        sfx: VALID_SFX.includes(sfxRaw) ? sfxRaw : 'rain-night',
        explicitDuration: durMatch ? Math.max(1.5, parseFloat(durMatch[1])) : undefined,
        actionLines: [],
        dialogueLines: [],
      };
      beats.push(activeBeat);
      expectingDialogue = false;
      continue;
    }

    // Character dialogue heading (ALL CAPS short line)
    if (
      /^[A-Z][A-Z0-9\s.'-]{1,28}(\s*\((V\.O\.|O\.S\.|CONT'D)\))?$/.test(line) &&
      !line.startsWith('FADE') &&
      !line.startsWith('CUT TO')
    ) {
      const cleanName = line.replace(/\s*\([^)]*\)\s*/g, '').trim();
      const key = cleanName.toUpperCase();
      if (!charactersMap.has(key)) {
        const uniqueExisting = new Set(Array.from(charactersMap.values()).map((c) => c.id));
        const idx = uniqueExisting.size;
        const palette = CHARACTER_PALETTES[idx % CHARACTER_PALETTES.length];
        const handle = `@${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '')}`;
        const newChar: BibleCharacter = {
          id: `char-${hashSeed(key)}`,
          handle,
          name: cleanName
            .split(' ')
            .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
            .join(' '),
          role: idx === 0 ? 'Protagonist' : 'Supporting',
          visualDna: `Consistent cinematic character ${cleanName}, expressive natural features, grounded realism`,
          wardrobe:
            idx === 0
              ? 'Signature burnt-ochre trench coat, dark charcoal knit'
              : 'Dark slate tailored wool overcoat, subtle burgundy scarf',
          distinguishingMarks: 'Consistent hair silhouette and lighting continuity across shots',
          colorTokens: palette,
          lockedSeed: hashSeed(`char-${key}`),
          canvasPos: { x: 40 + idx * 238, y: 36 },
          voiceProfile: {
            providerVoiceId: idx === 0 ? 'EXAVITQu4vr4xnSDxMaL' : 'JBFqnCBsd6RMkjVDRZzb',
            tone: idx === 0 ? 'Calm, reflective, intimate' : 'Measured, urgent, baritone',
            pitch: idx === 0 ? 1.02 : 0.86,
            rate: 0.96,
          },
        };
        newChar.referenceImageUrl = renderCharacterSheet(newChar);
        charactersMap.set(key, newChar);
      }

      const beat = ensureBeat();
      if (beat.dialogueLines.length > 0) {
        activeBeat = {
          sceneNumber: currentScene,
          locationName: currentLocation,
          shotType: 'Medium Close-Up, 50mm',
          motion: 'static',
          sfx: beat.sfx,
          actionLines: [],
          speaker: cleanName,
          dialogueLines: [],
        };
        beats.push(activeBeat);
      } else {
        beat.speaker = cleanName;
      }
      expectingDialogue = true;
      continue;
    }

    if (expectingDialogue && activeBeat) {
      if (!line.startsWith('(')) {
        activeBeat.dialogueLines.push(line);
      }
      continue;
    }

    const beat = ensureBeat();
    if (beat.actionLines.length >= 2 && beat.dialogueLines.length > 0) {
      activeBeat = {
        sceneNumber: currentScene,
        locationName: currentLocation,
        shotType: 'Medium Shot, 40mm',
        motion: 'push-in',
        sfx: 'none',
        actionLines: [line],
        dialogueLines: [],
      };
      beats.push(activeBeat);
    } else {
      beat.actionLines.push(line);
    }
  }

  // Deduplicate characters by ID while keeping approved/existing casting portraits intact!
  const dedupCharsMap = new Map<string, BibleCharacter>();
  existingBible.characters.forEach((c) => dedupCharsMap.set(c.id, c));
  Array.from(charactersMap.values()).forEach((c) => {
    if (!dedupCharsMap.has(c.id)) dedupCharsMap.set(c.id, c);
  });

  const uniqueChars = Array.from(dedupCharsMap.values()).map((c, idx) => ({
    ...c,
    canvasPos: { x: 40 + idx * 238, y: 36 },
  }));

  const propsStart = 40 + uniqueChars.length * 238;
  const props = existingBible.props.map((p, idx) => ({
    ...p,
    canvasPos: { x: propsStart + idx * 238, y: 36 },
  }));

  const locsStart = propsStart + props.length * 238;
  const dedupLocsMap = new Map<string, BibleLocation>();
  existingBible.locations.forEach((l) => dedupLocsMap.set(l.id, l));
  Array.from(locationsMap.values()).forEach((l) => {
    if (!dedupLocsMap.has(l.id)) dedupLocsMap.set(l.id, l);
  });
  const uniqueLocations = Array.from(dedupLocsMap.values()).map((l, idx) => ({
    ...l,
    canvasPos: { x: locsStart + idx * 238, y: 36 },
  }));

  const nextBible: ContinuityBibleData = {
    ...existingBible,
    characters: uniqueChars,
    props,
    locations: uniqueLocations,
  };

  const validBeats = beats.filter((b) => b.actionLines.length > 0 || b.dialogueLines.length > 0);

  // Smart Multi-Format Fallback: if user pasted plain prose/story paragraphs without [SHOT:] or dialogue markers
  // resulting in a single huge text block, automatically segment sentences/paragraphs into dynamic cinematic shots!
  if (validBeats.length === 1 && validBeats[0].actionLines.join(' ').length > 260 && validBeats[0].dialogueLines.length === 0) {
    const fullProse = validBeats[0].actionLines.join(' ');
    const sentences = fullProse
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (sentences.length >= 2) {
      validBeats.length = 0;
      const shotScales = [
        'Wide Establishing, 35mm',
        'Medium Tracking Shot, 40mm',
        'Medium Close-Up, 50mm',
        'Macro Insert Detail, 85mm',
        'Wide Cinematic Finale, 35mm',
      ];
      const motions: CameraMotion[] = ['push-in', 'pan-right', 'handheld', 'static', 'pull-out'];
      for (let i = 0; i < sentences.length; i += 2) {
        const chunk = sentences.slice(i, i + 2).join(' ');
        const beatIdx = validBeats.length;
        const inferredSfx: SfxPreset = /rain|hujan|storm/i.test(chunk)
          ? 'rain-night'
          : /train|subway|kereta|car|engine/i.test(chunk)
            ? 'subway-rumble'
            : /step|walk|langkah|run/i.test(chunk)
              ? 'footsteps-wet'
              : /watch|clock|jam|time|waktu/i.test(chunk)
                ? 'clock-tick'
                : 'city-wind';
        validBeats.push({
          sceneNumber: Math.floor(beatIdx / 4) + 1,
          locationName: currentLocation,
          shotType: shotScales[beatIdx % shotScales.length],
          motion: motions[beatIdx % motions.length],
          sfx: inferredSfx,
          actionLines: [chunk],
          dialogueLines: [],
        });
      }
    }
  }

  const sceneKeys = ['establishing', 'mcu-character', 'prop-insert', 'confrontation', 'departure'];
  const stamp = Date.now();

  // Compute proportional duration per beat if targetDurationSeconds is specified
  const rawDurations = validBeats.map((beat) => {
    if (beat.explicitDuration) return beat.explicitDuration;
    const dialogueText = beat.dialogueLines.join(' ').trim();
    return Math.max(
      3.5,
      Math.min(12, dialogueText ? Math.round((dialogueText.split(' ').length / 2.4 + 2.2) * 2) / 2 : 5)
    );
  });

  const rawSum = rawDurations.reduce((a, b) => a + b, 0) || 1;
  const scaleFactor =
    targetDurationSeconds && targetDurationSeconds > 0
      ? targetDurationSeconds / rawSum
      : 1;

  const sceneRowMap = new Map<number, number>();
  const sceneOrder: number[] = [];

  const shots: Shot[] = validBeats.map((beat, index) => {
    const actionText =
      beat.actionLines.join(' ').trim() || `${beat.speaker || 'Subject'} reacts on set.`;
    const dialogueText = beat.dialogueLines.join(' ').trim();
    const loc =
      locationsMap.get(normalizeLocKey(beat.locationName)) ??
      locationsMap.get(beat.locationName.toUpperCase()) ??
      nextBible.locations[0];

    // Match every approved character mentioned by full name, first name, or @handle!
    const upperContext = `${actionText} ${beat.speaker || ''}`.toUpperCase();
    const taggedCharIds = nextBible.characters
      .filter((c) => {
        const first = c.name.split(' ')[0].toUpperCase();
        return (
          upperContext.includes(c.name.toUpperCase()) ||
          (first.length >= 2 && upperContext.includes(first)) ||
          upperContext.includes(c.handle.toUpperCase())
        );
      })
      .map((c) => c.id);

    const taggedPropIds = nextBible.props
      .filter((p) => {
        const upper = actionText.toUpperCase();
        const keywords = p.name
          .toUpperCase()
          .split(/\s+/)
          .filter((w) => w.length >= 4);
        return (
          upper.includes(p.name.toUpperCase()) ||
          upper.includes(p.handle.slice(1).toUpperCase()) ||
          keywords.some((kw) => upper.includes(kw))
        );
      })
      .map((p) => p.id);

    const speakerChar = beat.speaker
      ? charactersMap.get(beat.speaker.toUpperCase()) ||
        nextBible.characters.find((c) =>
          c.name.toUpperCase().startsWith(beat.speaker!.toUpperCase())
        )
      : nextBible.characters.find((c) => taggedCharIds.includes(c.id));

    if (!sceneOrder.includes(beat.sceneNumber)) sceneOrder.push(beat.sceneNumber);
    const colIdx = sceneOrder.indexOf(beat.sceneNumber);
    const rowIdx = sceneRowMap.get(beat.sceneNumber) || 0;
    sceneRowMap.set(beat.sceneNumber, rowIdx + 1);

    const shotId = `shot-${stamp}-${index + 1}`;
    const revId = `rev-${shotId}-v1`;
    const scaledDur = Math.max(
      2,
      Math.round(rawDurations[index] * scaleFactor * 2) / 2
    );

    const baseShot: Shot = {
      id: shotId,
      code: `SH${String(index + 1).padStart(2, '0')}`,
      sceneNumber: beat.sceneNumber,
      title: `${beat.shotType.split(',')[0]} - ${beat.locationName.split('-')[0].trim()}`,
      shotType: beat.shotType,
      duration: scaledDur,
      transition: index === 0 ? 'fade-black' : 'cut',
      actionPrompt: actionText,
      cameraMotion: beat.motion,
      characterIds: taggedCharIds,
      propIds: taggedPropIds,
      locationId: loc?.id,
      parentShotId: index > 0 ? `shot-${stamp}-${index}` : undefined,
      canvasPos: {
        x: 60 + colIdx * 580,
        y: 270 + rowIdx * 205,
      },
      seed: (speakerChar?.lockedSeed || loc?.lockedSeed || 482910) + index * 19,
      mediaType: 'image',
      mediaUrl: '',
      activeRevisionId: revId,
      revisions: [],
      annotations: [],
      grade: {
        lut: nextBible.look.defaultLut,
        exposure: 0,
        contrast: 4,
        saturation: 0,
        temperature: 0,
        vignette: 26,
        grain: 18,
        letterbox: nextBible.look.aspectRatio === '2.39:1',
      },
      transform: { scale: 1, offsetX: 0, offsetY: 0, flipX: false },
      voice: {
        characterId: speakerChar?.id,
        speakerName: speakerChar?.name || beat.speaker || 'Narrator',
        text: dialogueText,
        voiceId: speakerChar?.voiceProfile.providerVoiceId,
        pitch: speakerChar?.voiceProfile.pitch ?? 1.0,
        rate: speakerChar?.voiceProfile.rate ?? 0.96,
        volume: 0.9,
        status: dialogueText ? 'ready' : 'idle',
      },
      sfx: {
        preset: beat.sfx,
        prompt: `Cinematic foley: ${beat.sfx} in ${beat.locationName}`,
        volume: 0.28,
        status: beat.sfx === 'none' ? 'idle' : 'ready',
      },
      subtitle: dialogueText,
      demoSceneKey: sceneKeys[index % sceneKeys.length],
    };

    const rendered = renderCinematicFrame(baseShot, nextBible, 0);
    baseShot.mediaUrl = rendered;
    baseShot.revisions = [
      {
        id: revId,
        version: 1,
        mediaType: 'image',
        mediaUrl: rendered,
        promptUsed: actionText,
        providerUsed: 'Script + Approved Cast Renderer',
        seed: baseShot.seed,
        note: 'Initial frame wired to approved cast',
        createdAt: new Date().toISOString(),
      },
    ];
    return baseShot;
  });

  const laidOut = computeLeftToRightGraphLayout(nextBible, shots);
  return { bible: laidOut.bible, shots: laidOut.shots, detectedTitle };
}

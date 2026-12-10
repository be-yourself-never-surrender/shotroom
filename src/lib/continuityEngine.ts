import type {
  AspectRatio,
  ColorGrade,
  CompiledPromptResult,
  ContinuityBibleData,
  LutPreset,
  NormalizedBox,
  RegionAnnotation,
  Shot,
} from '../types/studio';

export const ASPECT_RATIO_DIMENSIONS: Record<
  AspectRatio,
  { width: number; height: number; cssRatio: string; label: string }
> = {
  '16:9': { width: 1280, height: 720, cssRatio: '16 / 9', label: '16:9 Widescreen' },
  '2.39:1': { width: 1434, height: 600, cssRatio: '2.39 / 1', label: '2.39:1 Scope' },
  '9:16': { width: 720, height: 1280, cssRatio: '9 / 16', label: '9:16 Vertical' },
  '4:3': { width: 1024, height: 768, cssRatio: '4 / 3', label: '4:3 Academy' },
  '1:1': { width: 1024, height: 1024, cssRatio: '1 / 1', label: '1:1 Square' },
};

export const LUT_PRESET_INFO: Record<
  LutPreset,
  { name: string; filter: string; tintOverlay: string }
> = {
  neutral: {
    name: 'Rec.709 Neutral',
    filter: '',
    tintOverlay: 'rgba(0,0,0,0)',
  },
  'kodak-2383': {
    name: 'Kodak 2383 Print',
    filter: 'contrast(1.09) saturate(1.12) sepia(0.08)',
    tintOverlay: 'rgba(229, 169, 59, 0.06)',
  },
  'neo-noir': {
    name: 'Neo-Noir Teal/Amber',
    filter: 'contrast(1.16) saturate(0.92) hue-rotate(-6deg)',
    tintOverlay: 'rgba(22, 82, 114, 0.11)',
  },
  'bleach-bypass': {
    name: 'Bleach Bypass',
    filter: 'contrast(1.26) saturate(0.55) brightness(0.96)',
    tintOverlay: 'rgba(180, 192, 204, 0.05)',
  },
  'golden-hour': {
    name: 'Golden Tungsten',
    filter: 'contrast(1.05) saturate(1.18) sepia(0.18)',
    tintOverlay: 'rgba(240, 152, 62, 0.10)',
  },
  'mono-35mm': {
    name: 'Tri-X 400 B&W',
    filter: 'grayscale(1) contrast(1.22) brightness(0.98)',
    tintOverlay: 'rgba(0,0,0,0)',
  },
};

export function buildCssFilter(grade: ColorGrade): string {
  const lut = LUT_PRESET_INFO[grade.lut]?.filter ?? '';
  const brightness = Math.max(0.4, 1 + grade.exposure / 100);
  const contrast = Math.max(0.4, 1 + grade.contrast / 100);
  const saturate = Math.max(0, 1 + grade.saturation / 100);
  const sepia = grade.temperature > 0 ? Math.min(0.45, grade.temperature / 110) : 0;
  const hue = grade.temperature < 0 ? Math.max(-28, grade.temperature * 0.55) : 0;

  return [
    lut,
    `brightness(${brightness.toFixed(2)})`,
    `contrast(${contrast.toFixed(2)})`,
    `saturate(${saturate.toFixed(2)})`,
    sepia > 0 ? `sepia(${sepia.toFixed(2)})` : '',
    hue !== 0 ? `hue-rotate(${hue.toFixed(1)}deg)` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * Compiles a continuity-enforced prompt by fusing the global Look Bible,
 * locked Character Visual DNA + Seeds + Reference Sheets, canonical Prop specs,
 * Location set lighting, shot choreography, and any localized region revision.
 */
export function compileShotPrompt(
  shot: Shot,
  bible: ContinuityBibleData,
  regionRevision?: RegionAnnotation,
  previousShot?: Shot
): CompiledPromptResult {
  const chars = bible.characters.filter((c) => shot.characterIds.includes(c.id));
  const props = bible.props.filter((p) => shot.propIds.includes(p.id));
  const location = bible.locations.find((l) => l.id === shot.locationId);

  const sections: string[] = [];
  const referenceImages: string[] = [];

  // 1. Global Look, Art Style & Single-Frame Composition Lock
  const artBadge = bible.look.artStyle ? `Art Direction: ${bible.look.artStyle.toUpperCase()}. ` : '';
  sections.push(
    `[CINEMATOGRAPHY LOCK] ${artBadge}${bible.look.stylePrefix}. Captured on ${bible.look.cameraSpec}, ${bible.look.lensSpec}, ${bible.look.aspectRatio} aspect ratio, ${bible.look.lightingStyle}. SINGLE CONTINUOUS LIVE FILM FRAME ONLY: never draw split-screens, reference grids, turnaround lineups, or duplicate copies of any character.`
  );

  // 2. Sequence Continuity from Preceding Shot (180-degree rule, eyeline & lighting flow)
  if (previousShot && previousShot.sceneNumber === shot.sceneNumber) {
    sections.push(
      `[SEQUENCE CONTINUITY FROM ${previousShot.code}] Maintain strict 180-degree screen direction, lighting angle, and environmental state following previous beat ("${previousShot.actionPrompt.slice(0, 140)}").`
    );
  }

  // 3. Shot Framing & Action
  sections.push(
    `[SHOT ${shot.code} - ${shot.shotType}] ${shot.actionPrompt} Camera motion: ${shot.cameraMotion}.`
  );

  // 3. Locked Character Consistency Tokens (reference-only, anti-clone single-frame guard)
  if (chars.length > 0) {
    const sheetMode = bible.look.characterSheetLayout || '5-view-turnaround';
    const sheetDirective =
      sheetMode === '5-view-turnaround'
        ? 'Use the attached multi-angle character sheet ONLY as a face, hair, and outfit reference. Place EACH character ONCE inside the live scene acting naturally; DO NOT copy the turnaround lineup, DO NOT place multiple clones or floating busts in a row.'
        : 'Use the attached character portrait strictly as visual identity reference. Place each character ONCE naturally inside the film scene.';
    const charLines = chars.map((c) => {
      if (c.referenceImageUrl) referenceImages.push(c.referenceImageUrl);
      const revSuffix = c.castingNote ? ` Approved look refinement: ${c.castingNote}.` : '';
      return `${c.name} (${c.handle}, seed:${c.lockedSeed}): ${c.visualDna}. Wardrobe: ${c.wardrobe}.${revSuffix} Distinguishing marks: ${c.distinguishingMarks}. Palette: ${c.colorTokens.join(', ')}.`;
    });
    sections.push(`[CHARACTER CONTINUITY]\n${sheetDirective}\n${charLines.join('\n')}`);
  } else {
    sections.push(
      '[NO FOREGROUND CHARACTERS] Wide establishing environment/object shot with zero foreground portraits or character lineups.'
    );
  }

  // 4. Locked Props & Objects
  if (props.length > 0) {
    const propLines = props.map((p) => {
      if (p.referenceImageUrl) referenceImages.push(p.referenceImageUrl);
      return `${p.name} (${p.handle}, seed:${p.lockedSeed}): ${p.description}, material: ${p.material}.`;
    });
    sections.push(`[OBJECT CONTINUITY]\n${propLines.join('\n')}`);
  }

  // 5. Locked Location / Room / Building Set (Clean Plate + Spatial Geography)
  if (location) {
    if (location.referenceImageUrl) referenceImages.push(location.referenceImageUrl);
    const spatial = location.spatialLayout
      ? ` Spatial geography lock (keep room/building geometry fixed across angles): ${location.spatialLayout}.`
      : '';
    const envLabel = location.environmentType
      ? `[${location.environmentType.toUpperCase()}] `
      : '';
    sections.push(
      `[SET & ARCHITECTURAL CONTINUITY] ${envLabel}${location.name} (${location.handle}, seed:${location.lockedSeed}): ${location.description}.${spatial} Lighting: ${location.lighting}. Atmosphere: ${location.atmosphere}. Palette: ${location.palette.join(', ')}.`
    );
  }

  // 6. Localized Region Revision Directive (from right-click canvas box)
  if (regionRevision) {
    const { x, y, w, h } = regionRevision.box;
    const linkedChar = bible.characters.find((c) => c.id === regionRevision.linkedEntityId);
    const linkedProp = bible.props.find((p) => p.id === regionRevision.linkedEntityId);
    const linkedLoc = bible.locations.find((l) => l.id === regionRevision.linkedEntityId);
    const linkedContext = linkedChar
      ? `Strictly match character ${linkedChar.name} (${linkedChar.visualDna}; ${linkedChar.wardrobe}).`
      : linkedProp
        ? `Strictly match prop ${linkedProp.name} (${linkedProp.description}; ${linkedProp.material}).`
        : linkedLoc
          ? `Strictly match location ${linkedLoc.name} (${linkedLoc.lighting}).`
          : '';

    sections.push(
      `[LOCALIZED REGION REVISION #${regionRevision.index}] Modify ONLY the masked region at normalized box (x=${Math.round(
        x * 100
      )}%, y=${Math.round(y * 100)}%, w=${Math.round(w * 100)}%, h=${Math.round(
        h * 100
      )}%). Preserve all pixels, composition, and lighting outside this box identically. Tag: ${
        regionRevision.tag
      }. Director note: ${regionRevision.comment}. ${linkedContext}`
    );
  }

  // Deterministic composite seed anchored to character/location bible seeds
  const lockedSeed =
    chars.length > 0
      ? chars[0].lockedSeed + shot.sceneNumber * 17
      : location
        ? location.lockedSeed + shot.sceneNumber * 13
        : shot.seed;

  // Consistency Audit
  const hasStyleLock = Boolean(bible.look.stylePrefix.trim() && bible.look.cameraSpec.trim());
  const hasCharsLocked =
    chars.length === 0 || chars.every((c) => Boolean(c.visualDna.trim() && c.lockedSeed > 0));
  const hasRefs =
    (chars.length === 0 && props.length === 0 && !location) || referenceImages.length > 0;
  const hasLocationLocked = Boolean(location);
  const voiceSynced =
    !shot.voice.text.trim() ||
    !shot.voice.characterId ||
    bible.characters.some((c) => c.id === shot.voice.characterId);

  const checks = [
    {
      label: 'Look & Camera Lock',
      passed: hasStyleLock,
      detail: hasStyleLock
        ? `${bible.look.cameraSpec} / ${bible.look.aspectRatio}`
        : 'Add camera & style specs in Bible',
    },
    {
      label: 'Character Visual DNA',
      passed: hasCharsLocked,
      detail:
        chars.length > 0
          ? `${chars.map((c) => c.handle).join(', ')} locked`
          : 'No characters tagged in shot',
    },
    {
      label: 'Reference Sheets Attached',
      passed: hasRefs,
      detail:
        referenceImages.length > 0
          ? `${referenceImages.length} reference image(s) linked`
          : 'Generate or upload ref sheet in Bible',
    },
    {
      label: 'Set & Lighting Continuity',
      passed: hasLocationLocked,
      detail: location ? `${location.name} (${location.lighting.slice(0, 32)})` : 'No location linked',
    },
    {
      label: 'Voice Profile Sync',
      passed: voiceSynced,
      detail: shot.voice.text.trim()
        ? `${shot.voice.speakerName} (pitch ${shot.voice.pitch.toFixed(2)})`
        : 'Silent / ambient beat',
    },
  ];

  const passedCount = checks.filter((c) => c.passed).length;
  const consistencyScore = Math.round((passedCount / checks.length) * 100);

  const shotAntiCloneNeg =
    'character turnaround sheet, multiple clones of same person, duplicate heads in a row, character lineup, split screen, grid panels, contact sheet, floating busts';
  const combinedNegative = [bible.look.negativePrompt, shotAntiCloneNeg]
    .filter(Boolean)
    .join(', ');

  return {
    fullPrompt: sections.join('\n\n'),
    negativePrompt: combinedNegative,
    referenceImages,
    lockedSeed,
    consistencyScore,
    checks,
  };
}

/**
 * Generates an inpainting PNG mask (white = editable boxed region, black = preserve).
 */
export function generateMaskDataUrl(
  box: NormalizedBox,
  width = 1024,
  height = 576
): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.filter = 'blur(8px)';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(
    Math.round(box.x * width),
    Math.round(box.y * height),
    Math.max(12, Math.round(box.w * width)),
    Math.max(12, Math.round(box.h * height))
  );
  ctx.restore();

  return canvas.toDataURL('image/png');
}

/**
 * Extracts a live cropped preview thumbnail of a boxed region from an image or video URL.
 */
export async function cropRegionThumbnail(
  mediaUrl: string,
  mediaType: 'image' | 'video',
  box: NormalizedBox
): Promise<string> {
  return new Promise((resolve) => {
    const outW = 240;
    const outH = Math.max(80, Math.min(180, Math.round(outW * (box.h / Math.max(0.05, box.w)) * 0.6)));
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      resolve('');
      return;
    }

    if (mediaType === 'image') {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const sx = Math.max(0, box.x * img.naturalWidth);
        const sy = Math.max(0, box.y * img.naturalHeight);
        const sw = Math.max(10, box.w * img.naturalWidth);
        const sh = Math.max(10, box.h * img.naturalHeight);
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => resolve('');
      img.src = mediaUrl;
    } else {
      const video = document.createElement('video');
      video.crossOrigin = 'anonymous';
      video.muted = true;
      video.onloadeddata = () => {
        const sx = Math.max(0, box.x * video.videoWidth);
        const sy = Math.max(0, box.y * video.videoHeight);
        const sw = Math.max(10, box.w * video.videoWidth);
        const sh = Math.max(10, box.h * video.videoHeight);
        ctx.drawImage(video, sx, sy, sw, sh, 0, 0, outW, outH);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      video.onerror = () => resolve('');
      video.src = mediaUrl;
    }
  });
}

export function formatTimecode(seconds: number, fps = 24): string {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const frames = Math.floor((clamped - Math.floor(clamped)) * fps);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `00:${pad(mins)}:${pad(secs)}:${pad(frames)}`;
}

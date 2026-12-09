import type {
  BibleCharacter,
  BibleLocation,
  ContinuityBibleData,
  NormalizedBox,
  Shot,
  VisualArtStyle,
} from '../types/studio';

function seededRand(seed: number): () => number {
  let s = (seed >>> 0) || 1337;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function drawBokehLights(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  rand: () => number,
  colors: string[],
  count: number
) {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < count; i++) {
    const x = rand() * w;
    const y = rand() * h * 0.72;
    const r = 8 + rand() * 34;
    const col = colors[Math.floor(rand() * colors.length)];
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, col);
    grad.addColorStop(0.45, col.replace('0.65', '0.22').replace('0.55', '0.18'));
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawRainStreaks(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  rand: () => number,
  intensity = 160
) {
  ctx.save();
  ctx.strokeStyle = 'rgba(186, 214, 232, 0.16)';
  ctx.lineWidth = 1;
  for (let i = 0; i < intensity; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const len = 18 + rand() * 44;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - len * 0.14, y + len);
    ctx.stroke();
  }
  ctx.restore();
}

function drawFilmGrain(ctx: CanvasRenderingContext2D, w: number, h: number, rand: () => number) {
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let i = 0; i < 1800; i++) {
    const x = rand() * w;
    const y = rand() * h;
    ctx.fillRect(x, y, 1.5, 1.5);
  }
  ctx.restore();
}

function drawCharacterSilhouette(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  coatColor: string,
  scarfColor: string,
  rimColor: string,
  facing: 'left' | 'right' | 'front'
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Back rim glow
  const rimGrad = ctx.createRadialGradient(facing === 'left' ? -26 : 26, -70, 8, 0, -40, 145);
  rimGrad.addColorStop(0, rimColor);
  rimGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rimGrad;
  ctx.beginPath();
  ctx.arc(0, -45, 145, 0, Math.PI * 2);
  ctx.fill();

  // Trench coat torso
  ctx.fillStyle = coatColor;
  ctx.beginPath();
  ctx.moveTo(-48, -28);
  ctx.quadraticCurveTo(-58, 45, -72, 165);
  ctx.lineTo(72, 165);
  ctx.quadraticCurveTo(58, 45, 48, -28);
  ctx.quadraticCurveTo(0, -48, -48, -28);
  ctx.closePath();
  ctx.fill();

  // Coat lapel shadow & fold
  ctx.fillStyle = 'rgba(8, 10, 14, 0.38)';
  ctx.beginPath();
  ctx.moveTo(-14, -36);
  ctx.lineTo(8, 52);
  ctx.lineTo(26, -34);
  ctx.closePath();
  ctx.fill();

  // Collar / scarf accent (continuity anchor)
  ctx.fillStyle = scarfColor;
  ctx.beginPath();
  ctx.moveTo(-30, -34);
  ctx.quadraticCurveTo(0, -14, 30, -34);
  ctx.lineTo(24, -18);
  ctx.quadraticCurveTo(0, -2, -24, -18);
  ctx.closePath();
  ctx.fill();

  // Neck
  ctx.fillStyle = '#c89b7b';
  ctx.fillRect(-10, -56, 20, 24);

  // Head
  ctx.fillStyle = '#d4a688';
  ctx.beginPath();
  ctx.ellipse(0, -82, 27, 34, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cheek shadow for cinematic Rembrandt lighting
  const faceShadow = ctx.createLinearGradient(-28, -90, 28, -70);
  if (facing === 'right') {
    faceShadow.addColorStop(0, 'rgba(12,18,28,0.62)');
    faceShadow.addColorStop(0.55, 'rgba(12,18,28,0.12)');
    faceShadow.addColorStop(1, 'rgba(255,214,153,0.22)');
  } else {
    faceShadow.addColorStop(0, 'rgba(255,214,153,0.24)');
    faceShadow.addColorStop(0.45, 'rgba(12,18,28,0.12)');
    faceShadow.addColorStop(1, 'rgba(12,18,28,0.62)');
  }
  ctx.fillStyle = faceShadow;
  ctx.beginPath();
  ctx.ellipse(0, -82, 27, 34, 0, 0, Math.PI * 2);
  ctx.fill();

  // Bob-cut dark hair (consistent character silhouette)
  ctx.fillStyle = '#14171f';
  ctx.beginPath();
  ctx.arc(0, -88, 30, Math.PI * 0.92, Math.PI * 2.08);
  ctx.lineTo(31, -56);
  ctx.quadraticCurveTo(22, -62, 19, -86);
  ctx.quadraticCurveTo(0, -104, -21, -84);
  ctx.lineTo(-27, -54);
  ctx.closePath();
  ctx.fill();

  // Rim highlight stroke along shoulder & hair
  ctx.strokeStyle = 'rgba(255, 212, 138, 0.55)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  if (facing === 'right') {
    ctx.arc(4, -84, 28, -0.7, 0.7);
  } else {
    ctx.arc(-4, -84, 28, Math.PI - 0.7, Math.PI + 0.7);
  }
  ctx.stroke();

  ctx.restore();
}

function drawBrassChronometer(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.save();
  ctx.translate(cx, cy);

  // Warm glow
  const glow = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 2.6);
  glow.addColorStop(0, 'rgba(229, 169, 59, 0.48)');
  glow.addColorStop(1, 'rgba(229, 169, 59, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, r * 2.6, 0, Math.PI * 2);
  ctx.fill();

  // Crown ring
  ctx.strokeStyle = '#d49d3a';
  ctx.lineWidth = r * 0.12;
  ctx.beginPath();
  ctx.arc(0, -r * 1.18, r * 0.24, 0, Math.PI * 2);
  ctx.stroke();

  // Outer brass case
  const brass = ctx.createLinearGradient(-r, -r, r, r);
  brass.addColorStop(0, '#f3ce7a');
  brass.addColorStop(0.5, '#b87d28');
  brass.addColorStop(1, '#5e3c11');
  ctx.fillStyle = brass;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  // Watch dial
  ctx.fillStyle = '#12151c';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2);
  ctx.fill();

  // Tick marks
  ctx.strokeStyle = '#e8c474';
  ctx.lineWidth = Math.max(1.2, r * 0.03);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62);
    ctx.lineTo(Math.cos(a) * r * 0.74, Math.sin(a) * r * 0.74);
    ctx.stroke();
  }

  // Hands frozen at 11:58
  ctx.strokeStyle = '#f8e4b5';
  ctx.lineWidth = Math.max(2, r * 0.05);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-r * 0.14, -r * 0.44);
  ctx.moveTo(0, 0);
  ctx.lineTo(-r * 0.04, -r * 0.62);
  ctx.stroke();

  // Cyan luminous seconds dot (motif)
  ctx.fillStyle = '#53d6e8';
  ctx.beginPath();
  ctx.arc(r * 0.24, r * 0.18, Math.max(2.5, r * 0.07), 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Renders a visually consistent cinematic still frame driven by the Continuity Bible.
 * Used as the built-in Demo/Offline engine so Shotroom works immediately with zero API keys.
 */
export function renderCinematicFrame(
  shot: Shot,
  bible: ContinuityBibleData,
  variantOffset = 0
): string {
  const w = 1280;
  const h = 720;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const seed = shot.seed + variantOffset * 97;
  const rand = seededRand(seed);

  // When no continuity characters/sets exist yet (clean blank project or offline slate),
  // render a calibrated Hollywood Digital Camera Production Slate instead of demo silhouettes.
  if (bible.characters.length === 0 && !shot.demoSceneKey) {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 40, w * 0.5, h * 0.5, w * 0.72);
    grad.addColorStop(0, '#161A23');
    grad.addColorStop(1, '#090B0E');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle optical framing grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w / 3, 0);
    ctx.lineTo(w / 3, h);
    ctx.moveTo((w * 2) / 3, 0);
    ctx.lineTo((w * 2) / 3, h);
    ctx.moveTo(0, h / 3);
    ctx.lineTo(w, h / 3);
    ctx.moveTo(0, (h * 2) / 3);
    ctx.lineTo(w, (h * 2) / 3);
    ctx.stroke();

    // Machined optical L-brackets
    ctx.strokeStyle = 'rgba(229, 169, 59, 0.55)';
    ctx.lineWidth = 2.5;
    const m = 44;
    const arm = 34;
    ctx.beginPath();
    ctx.moveTo(m, m + arm); ctx.lineTo(m, m); ctx.lineTo(m + arm, m);
    ctx.moveTo(w - m - arm, m); ctx.lineTo(w - m, m); ctx.lineTo(w - m, m + arm);
    ctx.moveTo(m, h - m - arm); ctx.lineTo(m, h - m); ctx.lineTo(m + arm, h - m);
    ctx.moveTo(w - m - arm, h - m); ctx.lineTo(w - m, h - m); ctx.lineTo(w - m, h - m - arm);
    ctx.stroke();

    // Top telemetry strip
    ctx.fillStyle = '#7E8798';
    ctx.font = '600 18px "JetBrains Mono", monospace';
    ctx.fillText(`SHOTROOM DIGITAL SLATE   |   ${bible.look.cameraSpec.toUpperCase()}`, 76, 86);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#E5A93B';
    ctx.fillText(`${bible.look.aspectRatio}  ·  ${bible.look.fps}.00 FPS  ·  SEED #${seed}`, w - 76, 86);
    ctx.textAlign = 'left';

    // Center bold shot code & title
    ctx.fillStyle = '#F2F4F8';
    ctx.font = '700 68px Inter, sans-serif';
    ctx.fillText(shot.code, 76, h * 0.48);

    ctx.fillStyle = '#E5A93B';
    ctx.font = '600 22px "JetBrains Mono", monospace';
    ctx.fillText(`SCENE ${String(shot.sceneNumber).padStart(2, '0')}   /   ${shot.shotType.toUpperCase()}`, 76, h * 0.48 + 44);

    ctx.fillStyle = '#B8C0CE';
    ctx.font = '500 24px Inter, sans-serif';
    ctx.fillText((shot.title || 'Untitled Shot').slice(0, 56), 76, h * 0.48 + 86);

    ctx.fillStyle = '#6D7688';
    ctx.font = '400 16px "JetBrains Mono", monospace';
    ctx.fillText('Generate Frame with AI Provider or Upload Footage in Inspector', 76, h * 0.48 + 126);

    // Rec.709 calibrated color chips strip (bottom left)
    const chips = ['#E5484D', '#E5A93B', '#34B37E', '#4EC4DB', '#6E8EF5', '#E8ECF2', '#646D7C', '#1A1E28'];
    chips.forEach((hex, idx) => {
      ctx.fillStyle = hex;
      ctx.fillRect(76 + idx * 44, h - 94, 38, 18);
    });

    return canvas.toDataURL('image/jpeg', 0.9);
  }

  const primaryChar = bible.characters.find((c) => shot.characterIds.includes(c.id)) ?? bible.characters[0];
  const secondaryChar = bible.characters.find(
    (c) => shot.characterIds.includes(c.id) && c.id !== primaryChar?.id
  );
  const location = bible.locations.find((l) => l.id === shot.locationId) ?? bible.locations[0];

  // Propagate character wardrobe & casting revisions directly into scene rendering!
  const wardrobeText = `${primaryChar?.wardrobe || ''} ${primaryChar?.castingNote || ''}`.toLowerCase();
  let coatColor = primaryChar?.colorTokens[0] || '#B86B2B';
  if (/black|hitam|leather|kulit/.test(wardrobeText)) coatColor = '#1E2229';
  else if (/red|merah|crimson/.test(wardrobeText)) coatColor = '#9B2D30';
  else if (/blue|biru|navy/.test(wardrobeText)) coatColor = '#224163';
  else if (/white|putih|cream/.test(wardrobeText)) coatColor = '#CFCBC2';
  else if (/green|hijau|olive/.test(wardrobeText)) coatColor = '#2E4F3E';

  const scarfColor = primaryChar?.colorTokens[1] || '#1D3340';
  const artStyle = bible.look.artStyle || 'neo-noir';

  const bgDark =
    artStyle === 'anime'
      ? '#17274A'
      : artStyle === 'painterly'
        ? '#223338'
        : location?.palette[0] || '#0B1520';
  const bgMid =
    artStyle === 'anime'
      ? '#343E6E'
      : artStyle === 'painterly'
        ? '#41534F'
        : location?.palette[1] || '#163042';
  const keyWarm = location?.palette[2] || '#E5A93B';

  // Background atmosphere gradient
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, bgDark);
  sky.addColorStop(0.55, bgMid);
  sky.addColorStop(1, '#080B10');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  if (artStyle === 'comic') {
    ctx.save();
    ctx.strokeStyle = 'rgba(229, 169, 59, 0.08)';
    ctx.lineWidth = 2;
    for (let i = -h; i < w + h; i += 20) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i - h * 0.55, h);
      ctx.stroke();
    }
    ctx.restore();
  }

  const sceneKey = shot.demoSceneKey || (
    shot.shotType.toLowerCase().includes('close')
      ? 'mcu-character'
      : shot.shotType.toLowerCase().includes('insert') || shot.shotType.toLowerCase().includes('detail')
        ? 'prop-insert'
        : shot.shotType.toLowerCase().includes('over')
          ? 'confrontation'
          : 'establishing'
  );

  if (sceneKey === 'establishing') {
    // Architectural station canopy perspective lines
    ctx.strokeStyle = 'rgba(130, 175, 204, 0.16)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      const x = 110 + i * 135;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(w * 0.56 + (x - w * 0.5) * 0.28, h * 0.56);
      ctx.stroke();
    }

    // Distant train platform & glowing signage "09"
    ctx.fillStyle = '#0c131c';
    ctx.fillRect(0, h * 0.54, w, h * 0.46);

    // Wet reflective platform streaks
    for (let i = 0; i < 6; i++) {
      const lx = 190 + i * 185;
      // Overhead tungsten lamp
      const lamp = ctx.createRadialGradient(lx, 110, 4, lx, 110, 130);
      lamp.addColorStop(0, 'rgba(255, 214, 140, 0.85)');
      lamp.addColorStop(0.35, 'rgba(229, 169, 59, 0.25)');
      lamp.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = lamp;
      ctx.beginPath();
      ctx.arc(lx, 110, 130, 0, Math.PI * 2);
      ctx.fill();

      // Floor reflection
      const refl = ctx.createLinearGradient(lx, h * 0.56, lx, h);
      refl.addColorStop(0, 'rgba(229, 169, 59, 0.28)');
      refl.addColorStop(1, 'rgba(229, 169, 59, 0)');
      ctx.fillStyle = refl;
      ctx.fillRect(lx - 18, h * 0.56, 36, h * 0.42);
    }

    // Station Nine neon sign
    ctx.save();
    ctx.fillStyle = '#0d1924';
    ctx.strokeStyle = '#4ec4db';
    ctx.lineWidth = 2.5;
    ctx.fillRect(870, 185, 190, 56);
    ctx.strokeRect(870, 185, 190, 56);
    ctx.fillStyle = '#7de6f8';
    ctx.font = '600 22px "JetBrains Mono", monospace';
    ctx.fillText('STATION 09', 898, 221);
    ctx.restore();

    // Horizon mist
    const mist = ctx.createLinearGradient(0, h * 0.44, 0, h * 0.64);
    mist.addColorStop(0, 'rgba(42, 92, 122, 0)');
    mist.addColorStop(0.5, 'rgba(72, 134, 164, 0.24)');
    mist.addColorStop(1, 'rgba(10, 15, 22, 0)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, h * 0.44, w, h * 0.22);

    // Maya standing at golden-ratio left third
    drawCharacterSilhouette(ctx, w * 0.34, h * 0.64, 0.85, coatColor, scarfColor, 'rgba(229, 169, 59, 0.45)', 'right');
    drawRainStreaks(ctx, w, h, rand, 190);
  } else if (sceneKey === 'mcu-character') {
    // Shallow depth of field bokeh background
    drawBokehLights(
      ctx,
      w,
      h,
      rand,
      ['rgba(229, 169, 59, 0.65)', 'rgba(78, 196, 219, 0.55)', 'rgba(235, 112, 74, 0.55)'],
      32
    );

    // Subtle dark architectural pillar on right
    ctx.fillStyle = 'rgba(7, 10, 15, 0.72)';
    ctx.fillRect(w * 0.78, 0, w * 0.22, h);

    // Medium Close-Up of Maya
    drawCharacterSilhouette(ctx, w * 0.44, h * 0.66, 2.05, coatColor, scarfColor, 'rgba(244, 186, 86, 0.5)', 'right');

    // Glowing reflection of chronometer in foreground lower-right
    drawBrassChronometer(ctx, w * 0.57, h * 0.77, 26);
    drawRainStreaks(ctx, w, h, rand, 95);
  } else if (sceneKey === 'prop-insert') {
    // Dark tactile gloved palm / coat background
    const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, 60, w * 0.5, h * 0.5, w * 0.65);
    bgGrad.addColorStop(0, '#1e2733');
    bgGrad.addColorStop(0.6, '#0d1219');
    bgGrad.addColorStop(1, '#06080c');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Coat sleeve texture framing left corner (continuity!)
    ctx.fillStyle = coatColor;
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, h * 0.58);
    ctx.quadraticCurveTo(w * 0.24, h * 0.62, w * 0.42, h);
    ctx.closePath();
    ctx.fill();

    drawBokehLights(ctx, w, h, rand, ['rgba(78, 196, 219, 0.45)', 'rgba(229, 169, 59, 0.55)'], 18);

    // Hero Insert: Brass Chronometer centered with macro lens light
    drawBrassChronometer(ctx, w * 0.52, h * 0.48, 155);

    // Raindrops on watch glass
    ctx.fillStyle = 'rgba(210, 240, 255, 0.42)';
    for (let i = 0; i < 14; i++) {
      const rx = w * 0.52 + (rand() - 0.5) * 210;
      const ry = h * 0.48 + (rand() - 0.5) * 210;
      ctx.beginPath();
      ctx.arc(rx, ry, 2 + rand() * 5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (sceneKey === 'confrontation') {
    // Over-the-shoulder two-shot in station corridor
    // Train headlight tunnel glow in center background
    const beam = ctx.createRadialGradient(w * 0.52, h * 0.44, 15, w * 0.52, h * 0.44, 420);
    beam.addColorStop(0, 'rgba(218, 245, 255, 0.85)');
    beam.addColorStop(0.28, 'rgba(72, 178, 206, 0.34)');
    beam.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = beam;
    ctx.fillRect(0, 0, w, h);

    // Station platform horizon
    ctx.fillStyle = '#090e15';
    ctx.fillRect(0, h * 0.64, w, h * 0.36);

    // Secondary character (Julian in slate wool overcoat) across platform
    const secCoat = secondaryChar?.colorTokens[0] || '#2D3846';
    const secScarf = secondaryChar?.colorTokens[1] || '#7A2E2E';
    drawCharacterSilhouette(ctx, w * 0.66, h * 0.62, 1.15, secCoat, secScarf, 'rgba(92, 206, 232, 0.5)', 'left');

    // Foreground OTS shoulder of Maya (blurred dark burnt-ochre coat)
    ctx.save();
    ctx.filter = 'blur(4px)';
    drawCharacterSilhouette(ctx, w * 0.16, h * 0.84, 2.35, coatColor, scarfColor, 'rgba(229, 169, 59, 0.35)', 'right');
    ctx.restore();

    drawRainStreaks(ctx, w, h, rand, 150);
  } else {
    // Departure Wide Shot: Express train streaking across background
    drawBokehLights(ctx, w, h, rand, ['rgba(229, 169, 59, 0.55)', 'rgba(96, 208, 235, 0.55)'], 24);

    // Motion-blurred express train windows
    ctx.save();
    ctx.fillStyle = '#0e1520';
    ctx.fillRect(0, h * 0.34, w, 155);
    const streak = ctx.createLinearGradient(0, h * 0.41, w, h * 0.41);
    streak.addColorStop(0, 'rgba(229, 169, 59, 0.08)');
    streak.addColorStop(0.4, 'rgba(255, 224, 150, 0.72)');
    streak.addColorStop(0.75, 'rgba(92, 214, 236, 0.55)');
    streak.addColorStop(1, 'rgba(229, 169, 59, 0.12)');
    ctx.fillStyle = streak;
    ctx.fillRect(0, h * 0.39, w, 46);
    ctx.restore();

    // Wet foreground floor
    ctx.fillStyle = '#080c12';
    ctx.fillRect(0, h * 0.62, w, h * 0.38);

    // Maya silhouette facing the streaking train
    drawCharacterSilhouette(ctx, w * 0.48, h * 0.68, 0.92, coatColor, scarfColor, 'rgba(255, 218, 138, 0.65)', 'front');
    drawRainStreaks(ctx, w, h, rand, 180);
  }

  // Subtle anamorphic lens flare bar
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const flare = ctx.createLinearGradient(0, h * 0.38, w, h * 0.38);
  flare.addColorStop(0, 'rgba(0,0,0,0)');
  flare.addColorStop(0.5, `${keyWarm}28`);
  flare.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = flare;
  ctx.fillRect(0, h * 0.375, w, 4);
  ctx.restore();

  // Cinematic edge vignette
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.34, w * 0.5, h * 0.5, w * 0.68);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(4, 5, 8, 0.62)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  drawFilmGrain(ctx, w, h, rand);

  return canvas.toDataURL('image/jpeg', 0.9);
}

/**
 * Generates a consistent multi-angle Character Reference Sheet card for the Continuity Bible.
 */
export function renderCharacterSheet(character: BibleCharacter): string {
  const w = 640;
  const h = 360;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#12151B';
  ctx.fillRect(0, 0, w, h);

  // Studio grid backdrop
  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y < h; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  const coat = character.colorTokens[0] || '#B86B2B';
  const accent = character.colorTokens[1] || '#1D3340';

  // Left: Front turnaround, Middle: 3/4 Right, Right: Profile Left
  drawCharacterSilhouette(ctx, 130, 238, 0.78, coat, accent, 'rgba(229,169,59,0.28)', 'front');
  drawCharacterSilhouette(ctx, 320, 238, 0.78, coat, accent, 'rgba(229,169,59,0.28)', 'right');
  drawCharacterSilhouette(ctx, 510, 238, 0.78, coat, accent, 'rgba(92,206,232,0.28)', 'left');

  // Top studio slate header
  ctx.fillStyle = 'rgba(11, 12, 14, 0.85)';
  ctx.fillRect(0, 0, w, 40);
  ctx.fillStyle = '#E5A93B';
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillText(`REF SHEET // ${character.handle.toUpperCase()}`, 16, 25);
  ctx.fillStyle = '#9BA3B0';
  ctx.fillText(`SEED #${character.lockedSeed}`, w - 140, 25);

  // Bottom palette chips
  character.colorTokens.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.fillRect(16 + i * 36, h - 26, 28, 14);
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.strokeRect(16 + i * 36, h - 26, 28, 14);
  });

  ctx.fillStyle = '#8A919E';
  ctx.font = '500 11px "JetBrains Mono", monospace';
  ctx.fillText('FRONT', 110, h - 14);
  ctx.fillText('3/4 KEY', 294, h - 14);
  ctx.fillText('RIM PROFILE', 474, h - 14);

  return canvas.toDataURL('image/jpeg', 0.9);
}

/**
 * Generates a reference board thumbnail for a Prop or Location entity in the Continuity Bible.
 */
export function renderEntityBoard(
  kind: 'prop' | 'location',
  handle: string,
  palette: string[],
  seed: number
): string {
  const w = 480;
  const h = 270;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const rand = seededRand(seed);
  const bg0 = palette[0] || '#0B1520';
  const bg1 = palette[1] || '#163042';
  const accent = palette[2] || '#E5A93B';

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, bg0);
  grad.addColorStop(0.6, bg1);
  grad.addColorStop(1, '#080B10');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  if (kind === 'prop') {
    drawBokehLights(ctx, w, h, rand, ['rgba(229,169,59,0.45)', 'rgba(78,196,219,0.4)'], 12);
    drawBrassChronometer(ctx, w * 0.5, h * 0.54, 68);
  } else {
    drawBokehLights(ctx, w, h, rand, ['rgba(229,169,59,0.6)', 'rgba(78,196,219,0.55)'], 18);
    ctx.fillStyle = 'rgba(8,12,18,0.72)';
    ctx.fillRect(0, h * 0.62, w, h * 0.38);
    ctx.strokeStyle = `${accent}66`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.62);
    ctx.lineTo(w, h * 0.62);
    ctx.stroke();
    drawRainStreaks(ctx, w, h, rand, 65);
  }

  ctx.fillStyle = 'rgba(11, 12, 14, 0.82)';
  ctx.fillRect(0, 0, w, 32);
  ctx.fillStyle = kind === 'prop' ? '#E5A93B' : '#4EC4DB';
  ctx.font = '600 12px "JetBrains Mono", monospace';
  ctx.fillText(`${kind.toUpperCase()} REF // ${handle.toUpperCase()}`, 12, 20);
  ctx.fillStyle = '#8A919E';
  ctx.fillText(`#${seed}`, w - 82, 20);

  palette.slice(0, 4).forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.fillRect(12 + i * 26, h - 22, 20, 10);
  });

  return canvas.toDataURL('image/jpeg', 0.88);
}

export const ART_STYLE_META: Record<
  VisualArtStyle,
  { label: string; promptPrefix: string; badge: string }
> = {
  realistic: {
    label: 'Photorealistic Live-Action (35mm)',
    promptPrefix: '35mm live-action film portrait, photorealistic skin pores and fabric weave, ARRI Alexa Mini LF optics, cinematic studio key lighting',
    badge: 'REALISTIC 35MM',
  },
  anime: {
    label: 'Anime Film (Makoto Shinkai / Cel)',
    promptPrefix: 'high-budget theatrical anime feature film character sheet, crisp cel-shaded linework, expressive anime eyes, luminous rim highlights, Makoto Shinkai atmosphere',
    badge: 'ANIME FILM',
  },
  'stylized-3d': {
    label: '3D Stylized Feature CGI',
    promptPrefix: 'feature-film 3D animated character turnaround, Pixar / Arcane inspired subsurface scattering, sculpted stylized facial proportions, studio rim light',
    badge: '3D CGI',
  },
  'neo-noir': {
    label: 'Neo-Noir Chiaroscuro',
    promptPrefix: 'moody neo-noir live-action cinematography, high-contrast tungsten and teal shadows, wet reflections, anamorphic depth of field',
    badge: 'NEO-NOIR',
  },
  painterly: {
    label: 'Painterly / Ghibli Watercolor',
    promptPrefix: 'hand-painted gouache and watercolor concept art portrait, soft warm brushstroke texture, Studio Ghibli inspired character silhouette',
    badge: 'PAINTERLY',
  },
  comic: {
    label: 'Graphic Novel / Ink Noir',
    promptPrefix: 'graphic novel ink illustration character portrait, bold India ink crosshatching, selective spot amber lighting, textured paper grain',
    badge: 'COMIC INK',
  },
  custom: {
    label: 'Custom Director Style',
    promptPrefix: 'custom stylized cinematic character portrait',
    badge: 'CUSTOM',
  },
};

/**
 * Renders a style-distinct character casting portrait in Built-in Local Mode
 * (Realistic, Anime, 3D CGI, Neo-Noir, Painterly, Comic, or Custom) and reacts
 * to character revision directions (coat color, hair, lighting, mood).
 */
export function renderStyledCharacterPortrait(
  character: BibleCharacter,
  artStyle: VisualArtStyle,
  revisionNote = '',
  variantOffset = 0
): string {
  const w = 640;
  const h = 420;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const seed = character.lockedSeed + variantOffset * 131 + revisionNote.length * 17;
  const rand = seededRand(seed);
  const note = `${character.visualDna} ${character.wardrobe} ${revisionNote}`.toLowerCase();

  // Derive responsive palette overrides if user asks for color changes
  let coatColor = character.colorTokens[0] || '#B86B2B';
  let accentColor = character.colorTokens[1] || '#1D3340';
  if (/black|hitam|leather|kulit/.test(revisionNote.toLowerCase())) coatColor = '#1E2229';
  else if (/red|merah|crimson/.test(revisionNote.toLowerCase())) coatColor = '#9B2D30';
  else if (/blue|biru|navy/.test(revisionNote.toLowerCase())) coatColor = '#224163';
  else if (/white|putih|cream/.test(revisionNote.toLowerCase())) coatColor = '#CFCBC2';
  else if (/green|hijau|olive/.test(revisionNote.toLowerCase())) coatColor = '#2E4F3E';
  else if (/gold|amber|ochre|kuning/.test(revisionNote.toLowerCase())) coatColor = '#C47B2B';

  let hairColor = '#151820';
  if (/blonde|pirang|gold hair/.test(note)) hairColor = '#C8A565';
  else if (/silver|white hair|putih|uban/.test(note)) hairColor = '#B9C0CC';
  else if (/red hair|ginger|auburn/.test(note)) hairColor = '#7F3223';
  else if (/brown hair|coklat/.test(note)) hairColor = '#463022';

  // Style-specific backdrop
  if (artStyle === 'anime') {
    const sky = ctx.createLinearGradient(0, 0, w, h);
    sky.addColorStop(0, '#1B2D52');
    sky.addColorStop(0.55, '#3E4878');
    sky.addColorStop(1, '#1A1C30');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    drawBokehLights(ctx, w, h, rand, ['rgba(255,192,216,0.55)', 'rgba(126,216,255,0.55)', 'rgba(255,224,142,0.5)'], 20);
  } else if (artStyle === 'painterly') {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#27383E');
    bg.addColorStop(0.5, '#4A5B56');
    bg.addColorStop(1, '#1E2528');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    drawBokehLights(ctx, w, h, rand, ['rgba(244,210,145,0.45)', 'rgba(154,204,180,0.4)'], 16);
  } else if (artStyle === 'comic') {
    ctx.fillStyle = '#141518';
    ctx.fillRect(0, 0, w, h);
    // Halftone / diagonal ink hatch
    ctx.strokeStyle = 'rgba(229, 169, 59, 0.14)';
    ctx.lineWidth = 2;
    for (let i = -h; i < w + h; i += 16) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i - h * 0.6, h);
      ctx.stroke();
    }
  } else if (artStyle === 'stylized-3d') {
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.42, 30, w * 0.5, h * 0.5, w * 0.65);
    bg.addColorStop(0, '#2B3A52');
    bg.addColorStop(0.65, '#151B27');
    bg.addColorStop(1, '#0B0E14');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  } else {
    // Realistic / Neo-Noir studio backdrop
    const bg = ctx.createRadialGradient(w * 0.46, h * 0.36, 20, w * 0.5, h * 0.5, w * 0.62);
    bg.addColorStop(0, '#232B36');
    bg.addColorStop(0.6, '#13171E');
    bg.addColorStop(1, '#090B0E');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    drawBokehLights(ctx, w, h, rand, ['rgba(229,169,59,0.38)', 'rgba(78,196,219,0.32)'], 12);
  }

  // Hero Portrait (left-center) + 3/4 Turnaround inset (right)
  const rimCol = /cool|dingin|blue|biru|cyan/.test(revisionNote.toLowerCase())
    ? 'rgba(92, 214, 240, 0.58)'
    : 'rgba(244, 188, 92, 0.56)';

  // Main close-up portrait
  ctx.save();
  if (artStyle === 'comic') ctx.filter = 'contrast(1.28)';
  if (artStyle === 'anime') ctx.filter = 'saturate(1.22) contrast(1.08)';
  drawCharacterSilhouette(ctx, 220, 322, 1.62, coatColor, accentColor, rimCol, 'right');

  // Override hair silhouette & style eyes/details for clear visual differentiation
  ctx.save();
  ctx.translate(220, 322);
  ctx.scale(1.62, 1.62);

  // Hair tint & optional long hair
  const isLongHair = /long hair|panjang|flowing/.test(note);
  ctx.fillStyle = hairColor;
  ctx.beginPath();
  ctx.arc(0, -88, 30.5, Math.PI * 0.9, Math.PI * 2.1);
  if (isLongHair) {
    ctx.lineTo(35, -18);
    ctx.quadraticCurveTo(22, -32, 19, -86);
    ctx.quadraticCurveTo(0, -104, -21, -84);
    ctx.lineTo(-34, -18);
  } else {
    ctx.lineTo(31, -56);
    ctx.quadraticCurveTo(22, -62, 19, -86);
    ctx.quadraticCurveTo(0, -104, -21, -84);
    ctx.lineTo(-27, -54);
  }
  ctx.closePath();
  ctx.fill();

  // Style-specific facial detail (Anime luminous eyes, Comic ink contour, Realistic brow)
  if (artStyle === 'anime') {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(-9, -82, 5.2, 3.8, 0, 0, Math.PI * 2);
    ctx.ellipse(9, -82, 5.2, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2A5588';
    ctx.beginPath();
    ctx.arc(-8.5, -82, 2.8, 0, Math.PI * 2);
    ctx.arc(9.5, -82, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(-10, -84, 1.5, 1.5);
    ctx.fillRect(8, -84, 1.5, 1.5);
  } else if (artStyle === 'comic') {
    ctx.strokeStyle = '#07080A';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, -82, 27, 34, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#0B0C0E';
    ctx.fillRect(-14, -85, 9, 3);
    ctx.fillRect(5, -85, 9, 3);
  } else {
    // Subtle realistic eyes & brow shadow
    ctx.fillStyle = 'rgba(20, 18, 22, 0.72)';
    ctx.fillRect(-13, -84, 8, 2.2);
    ctx.fillRect(5, -84, 8, 2.2);
    ctx.fillStyle = 'rgba(130, 82, 62, 0.55)';
    ctx.fillRect(-5, -67, 10, 1.8);
  }

  // Optional glasses if mentioned in revision or DNA
  if (/glasses|kacamata|spectacles/.test(note)) {
    ctx.strokeStyle = '#E5C47A';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-16, -86, 13, 8);
    ctx.strokeRect(3, -86, 13, 8);
    ctx.beginPath();
    ctx.moveTo(-3, -82);
    ctx.lineTo(3, -82);
    ctx.stroke();
  }
  ctx.restore();

  // Secondary right-side full-body / profile turnaround reference
  drawCharacterSilhouette(ctx, 488, 266, 0.92, coatColor, accentColor, rimCol, 'left');
  ctx.restore();

  // Studio casting slate overlay
  ctx.fillStyle = 'rgba(10, 12, 16, 0.84)';
  ctx.fillRect(0, 0, w, 36);
  ctx.fillStyle = '#E5A93B';
  ctx.font = '600 12px "JetBrains Mono", monospace';
  ctx.fillText(`CASTING // ${character.name.toUpperCase()} (${character.handle})`, 14, 22);
  ctx.fillStyle = '#7DE6F8';
  ctx.fillText(ART_STYLE_META[artStyle].badge, w - 128, 22);

  // Bottom bar with swatches & seed
  ctx.fillStyle = 'rgba(10, 12, 16, 0.82)';
  ctx.fillRect(0, h - 30, w, 30);
  [coatColor, accentColor, hairColor].forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect(14 + i * 28, h - 21, 20, 12);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.strokeRect(14 + i * 28, h - 21, 20, 12);
  });
  ctx.fillStyle = '#9BA3B0';
  ctx.font = '500 11px "JetBrains Mono", monospace';
  ctx.fillText(`LOCKED SEED #${character.lockedSeed}`, w - 165, h - 11);

  drawFilmGrain(ctx, w, h, rand);
  return canvas.toDataURL('image/jpeg', 0.92);
}

/**
 * Renders an architectural Master Set Clean Plate (Interior Room, Building Exterior,
 * Urban Street, or Landscape) in the chosen VisualArtStyle, reacting to room/building
 * descriptions and director revision notes (windows, warm wood, neon facade, modern glass, etc.).
 */
export function renderArchitecturalSetPlate(
  location: BibleLocation,
  artStyle: VisualArtStyle,
  revisionNote = '',
  variantOffset = 0
): string {
  const w = 640;
  const h = 360;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const seed = location.lockedSeed + variantOffset * 113 + revisionNote.length * 19;
  const rand = seededRand(seed);
  const spec = `${location.name} ${location.description} ${location.spatialLayout || ''} ${location.lighting} ${revisionNote}`.toLowerCase();

  const isInterior =
    location.environmentType === 'interior-room' ||
    /\b(int\.|room|kamar|bedroom|office|kantor|kitchen|dapur|lobby|corridor|lorong|cafe|kafe|control|studio|vanity|hall|ruang)\b/.test(
      spec
    );
  const isDay = /\b(day|siang|pagi|morning|sunlit|cerah|bright|white|cream|krem)\b/.test(spec);
  const isWarmWood = /\b(wood|kayu|warm|hangat|cozy|beige|krem|amber|emas)\b/.test(spec);
  const isCyberNeon = /\b(neon|cyber|futuristic|cyan|blue|biru|sci-fi)\b/.test(spec);

  // Base sky / room ambient tone
  const cTop =
    artStyle === 'anime'
      ? isDay
        ? '#487AC6'
        : '#182952'
      : isDay
        ? isWarmWood
          ? '#473D33'
          : '#313E4A'
        : '#0D141E';
  const cMid =
    artStyle === 'anime'
      ? isDay
        ? '#8EC0E8'
        : '#35457A'
      : isDay
        ? isWarmWood
          ? '#6E5B49'
          : '#4D6172'
        : isCyberNeon
          ? '#132E42'
          : '#1A2533';
  const cFloor = isWarmWood ? '#2B2017' : isDay ? '#222830' : '#090D13';

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, cTop);
  bg.addColorStop(0.62, cMid);
  bg.addColorStop(1, cFloor);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  if (isInterior) {
    // 1-Point Perspective Interior Room Geometry (Left wall, Back wall, Right wall, Ceiling, Floor)
    const vx1 = 135;
    const vy1 = 68;
    const vx2 = w - 135;
    const vy2 = h - 88;

    // Back wall
    ctx.fillStyle = isDay ? (isWarmWood ? '#5A4B3C' : '#3B4856') : '#151D28';
    ctx.fillRect(vx1, vy1, vx2 - vx1, vy2 - vy1);

    // Perspective room corner lines
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(vx1, vy1, vx2 - vx1, vy2 - vy1);
    [
      [0, 0, vx1, vy1],
      [w, 0, vx2, vy1],
      [0, h, vx1, vy2],
      [w, h, vx2, vy2],
    ].forEach(([x1, y1, x2, y2]) => {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    });

    // Large architectural window on Left or Back wall casting volumetric light shaft
    const winColor = isDay
      ? 'rgba(255, 244, 214, 0.82)'
      : isCyberNeon
        ? 'rgba(92, 218, 245, 0.62)'
        : 'rgba(229, 169, 59, 0.52)';
    ctx.fillStyle = winColor;
    ctx.fillRect(vx1 + 26, vy1 + 22, 118, vy2 - vy1 - 52);
    // Window mullions
    ctx.strokeStyle = '#141820';
    ctx.lineWidth = 3;
    ctx.strokeRect(vx1 + 26, vy1 + 22, 118, vy2 - vy1 - 52);
    ctx.beginPath();
    ctx.moveTo(vx1 + 85, vy1 + 22);
    ctx.lineTo(vx1 + 85, vy2 - 30);
    ctx.moveTo(vx1 + 26, (vy1 + vy2) / 2);
    ctx.lineTo(vx1 + 144, (vy1 + vy2) / 2);
    ctx.stroke();

    // Volumetric floor light spill from window
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const spill = ctx.createLinearGradient(vx1 + 26, vy2 - 30, vx1 + 240, h);
    spill.addColorStop(0, isDay ? 'rgba(255,232,185,0.34)' : 'rgba(92,214,240,0.22)');
    spill.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = spill;
    ctx.beginPath();
    ctx.moveTo(vx1 + 26, vy2 - 30);
    ctx.lineTo(vx1 + 144, vy2 - 30);
    ctx.lineTo(vx1 + 275, h);
    ctx.lineTo(40, h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Right-side practical lamp + desk/console silhouette (spatial anchor)
    ctx.fillStyle = '#10141B';
    ctx.fillRect(vx2 - 135, vy2 - 48, 115, 52);
    const lampGlow = ctx.createRadialGradient(vx2 - 58, vy1 + 64, 4, vx2 - 58, vy1 + 64, 92);
    lampGlow.addColorStop(0, 'rgba(255, 206, 120, 0.85)');
    lampGlow.addColorStop(0.4, 'rgba(229, 169, 59, 0.25)');
    lampGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lampGlow;
    ctx.beginPath();
    ctx.arc(vx2 - 58, vy1 + 64, 92, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Building Exterior / Architectural Skyline & Street Clean Plate
    // Background city towers
    for (let i = 0; i < 8; i++) {
      const bx = 24 + i * 78;
      const bw = 54 + (i % 3) * 18;
      const bh = 110 + ((i * 37) % 130);
      ctx.fillStyle = i % 2 === 0 ? '#101620' : '#151E2B';
      ctx.fillRect(bx, h * 0.72 - bh, bw, bh);

      // Lit architectural window grid
      ctx.fillStyle = isDay
        ? 'rgba(205, 230, 248, 0.35)'
        : i % 3 === 0
          ? 'rgba(92, 214, 240, 0.48)'
          : 'rgba(235, 182, 88, 0.52)';
      for (let wy = h * 0.72 - bh + 12; wy < h * 0.72 - 14; wy += 16) {
        for (let wx = bx + 8; wx < bx + bw - 10; wx += 12) {
          if (rand() > 0.38) ctx.fillRect(wx, wy, 6, 8);
        }
      }
    }

    // Hero Main Building Facade (center-left focal architecture)
    ctx.fillStyle = '#18212E';
    ctx.fillRect(168, 74, 244, h * 0.72 - 74);
    ctx.strokeStyle = isCyberNeon ? '#4EC4DB' : '#E5A93B';
    ctx.lineWidth = 2;
    ctx.strokeRect(168, 74, 244, h * 0.72 - 74);

    // Entrance colonnade / glowing doorway
    const doorGlow = ctx.createRadialGradient(290, h * 0.72 - 24, 6, 290, h * 0.72 - 24, 88);
    doorGlow.addColorStop(0, 'rgba(255, 212, 132, 0.85)');
    doorGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = doorGlow;
    ctx.fillRect(210, h * 0.72 - 90, 160, 90);

    // Street / Plaza ground plane with reflections
    ctx.fillStyle = '#0B0F15';
    ctx.fillRect(0, h * 0.72, w, h * 0.28);
    if (/rain|hujan|wet|basah|night|malam/.test(spec)) {
      drawRainStreaks(ctx, w, h, rand, 95);
    }
  }

  // Top Clean Plate Slate Header
  ctx.fillStyle = 'rgba(10, 12, 16, 0.84)';
  ctx.fillRect(0, 0, w, 34);
  ctx.fillStyle = '#7DE6F8';
  ctx.font = '600 11.5px "JetBrains Mono", monospace';
  ctx.fillText(
    `${isInterior ? 'INTERIOR CLEAN PLATE' : 'BUILDING / EXT SET'} // ${location.handle.toUpperCase()}`,
    14,
    21
  );
  ctx.fillStyle = '#E5A93B';
  ctx.fillText(ART_STYLE_META[artStyle].badge, w - 124, 21);

  // Bottom palette & spatial seed bar
  ctx.fillStyle = 'rgba(10, 12, 16, 0.82)';
  ctx.fillRect(0, h - 28, w, 28);
  location.palette.slice(0, 4).forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.fillRect(14 + i * 26, h - 19, 18, 10);
  });
  ctx.fillStyle = '#9BA3B0';
  ctx.font = '500 10.5px "JetBrains Mono", monospace';
  ctx.fillText(`SET SEED #${location.lockedSeed}`, w - 142, h - 10);

  drawFilmGrain(ctx, w, h, rand);
  return canvas.toDataURL('image/jpeg', 0.92);
}

/**
 * Applies a localized visual edit inside the exact boxed region in Built-in Demo Mode,
 * interpreting the director's comment (EN/ID) so before/after V1 -> V2 revisions are
 * immediately tangible even before connecting external paid AI APIs.
 */
export async function applyLocalizedRegionRevision(
  baseImageUrl: string,
  box: NormalizedBox,
  instruction: string,
  bible: ContinuityBibleData,
  seed: number
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const w = img.naturalWidth || 1280;
      const h = img.naturalHeight || 720;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(baseImageUrl);
        return;
      }

      ctx.drawImage(img, 0, 0, w, h);

      const rx = Math.round(box.x * w);
      const ry = Math.round(box.y * h);
      const rw = Math.max(24, Math.round(box.w * w));
      const rh = Math.max(24, Math.round(box.h * h));
      const cx = rx + rw / 2;
      const cy = ry + rh / 2;
      const text = instruction.toLowerCase();
      const rand = seededRand(seed + instruction.length * 31);

      // Build feathered region buffer
      const regionCanvas = document.createElement('canvas');
      regionCanvas.width = rw;
      regionCanvas.height = rh;
      const rctx = regionCanvas.getContext('2d');
      if (!rctx) {
        resolve(baseImageUrl);
        return;
      }

      // Copy original region first with intelligent local adjustments
      const isWarm = /warm|hangat|gold|emas|amber|sunset|tungsten|kuning/.test(text);
      const isCool = /cool|dingin|blue|biru|cyan|teal|neon|night|malam/.test(text);
      const isBright = /bright|terang|light|cahaya|rim|glow|highlight|sorot/.test(text);
      const isDark = /dark|gelap|shadow|bayangan|dim|moody|hitam/.test(text);
      const isRemove = /remove|hapus|clean|bersih|erase|hilang/.test(text);
      const isBlur = /blur|bokeh|soft|lembut|out of focus/.test(text);
      const isRainFog = /rain|hujan|fog|kabut|mist|smoke|asap/.test(text);
      const isRed = /red|merah|crimson/.test(text);
      const isMatchCoat = /coat|mantel|jacket|jaket|bible|karakter|character|color|warna/.test(text);

      let localFilter = 'contrast(1.12) saturate(1.1)';
      if (isBright) localFilter = 'brightness(1.32) contrast(1.08) saturate(1.15)';
      if (isDark) localFilter = 'brightness(0.68) contrast(1.18)';
      if (isBlur) localFilter = 'blur(6px) brightness(0.96)';
      if (isRemove) localFilter = 'blur(12px) brightness(0.88) saturate(0.75)';
      if (isWarm) localFilter += ' sepia(0.32)';
      if (isCool) localFilter += ' hue-rotate(-18deg)';

      rctx.filter = localFilter;
      rctx.drawImage(img, rx, ry, rw, rh, 0, 0, rw, rh);
      rctx.filter = 'none';

      // Targeted lighting / color wash strictly inside selection
      if (isWarm || isBright) {
        const g = rctx.createRadialGradient(rw * 0.5, rh * 0.45, 4, rw * 0.5, rh * 0.5, Math.max(rw, rh) * 0.7);
        g.addColorStop(0, 'rgba(255, 206, 122, 0.42)');
        g.addColorStop(1, 'rgba(229, 169, 59, 0)');
        rctx.globalCompositeOperation = 'screen';
        rctx.fillStyle = g;
        rctx.fillRect(0, 0, rw, rh);
      } else if (isCool) {
        const g = rctx.createRadialGradient(rw * 0.5, rh * 0.5, 4, rw * 0.5, rh * 0.5, Math.max(rw, rh) * 0.7);
        g.addColorStop(0, 'rgba(82, 206, 235, 0.36)');
        g.addColorStop(1, 'rgba(28, 92, 130, 0)');
        rctx.globalCompositeOperation = 'screen';
        rctx.fillStyle = g;
        rctx.fillRect(0, 0, rw, rh);
      } else if (isRed) {
        rctx.globalCompositeOperation = 'color';
        rctx.fillStyle = 'rgba(218, 68, 76, 0.38)';
        rctx.fillRect(0, 0, rw, rh);
      } else if (isMatchCoat && bible.characters[0]?.colorTokens[0]) {
        rctx.globalCompositeOperation = 'color';
        rctx.fillStyle = `${bible.characters[0].colorTokens[0]}88`;
        rctx.fillRect(0, 0, rw, rh);
      } else if (!isRemove && !isDark && !isBlur) {
        // Default cinematic micro-relight & detail enhancement
        const g = rctx.createRadialGradient(rw * 0.5, rh * 0.4, 4, rw * 0.5, rh * 0.5, Math.max(rw, rh) * 0.65);
        g.addColorStop(0, 'rgba(244, 198, 118, 0.28)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        rctx.globalCompositeOperation = 'screen';
        rctx.fillStyle = g;
        rctx.fillRect(0, 0, rw, rh);
      }

      if (isRainFog) {
        rctx.globalCompositeOperation = 'screen';
        const fog = rctx.createRadialGradient(rw * 0.5, rh * 0.5, 4, rw * 0.5, rh * 0.5, Math.max(rw, rh) * 0.6);
        fog.addColorStop(0, 'rgba(180, 212, 230, 0.35)');
        fog.addColorStop(1, 'rgba(180, 212, 230, 0)');
        rctx.fillStyle = fog;
        rctx.fillRect(0, 0, rw, rh);
        drawRainStreaks(rctx, rw, rh, rand, 45);
      }

      // Feather edges so the inpainted area blends organically into the frame
      rctx.globalCompositeOperation = 'destination-in';
      const feather = rctx.createRadialGradient(
        rw / 2,
        rh / 2,
        Math.min(rw, rh) * 0.25,
        rw / 2,
        rh / 2,
        Math.max(rw, rh) * 0.55
      );
      feather.addColorStop(0, 'rgba(0,0,0,1)');
      feather.addColorStop(0.75, 'rgba(0,0,0,0.92)');
      feather.addColorStop(1, 'rgba(0,0,0,0)');
      rctx.fillStyle = feather;
      rctx.fillRect(0, 0, rw, rh);

      ctx.drawImage(regionCanvas, rx, ry);

      // Subtle rim accent if requested
      if (/rim|edge|silhouette/.test(text)) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 214, 140, 0.42)';
        ctx.lineWidth = 3;
        ctx.filter = 'blur(3px)';
        ctx.beginPath();
        ctx.arc(cx, cy, Math.min(rw, rh) * 0.36, -0.8, 1.1);
        ctx.stroke();
        ctx.restore();
      }

      resolve(canvas.toDataURL('image/jpeg', 0.92));
    };
    img.onerror = () => resolve(baseImageUrl);
    img.src = baseImageUrl;
  });
}

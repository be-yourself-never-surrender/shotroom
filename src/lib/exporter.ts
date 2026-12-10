import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import type {
  BgmTrackConfig,
  CaptionStyleConfig,
  FilmProject,
  OverlayItem,
  SfxPreset,
  Shot,
} from '../types/studio';
import { ASPECT_RATIO_DIMENSIONS, buildCssFilter, LUT_PRESET_INFO } from './continuityEngine';
import {
  computeBgmDuckingSegments,
  computeKaraokeState,
  evaluateShotFraming,
} from './nleEngine';
import { downloadBlob } from './storage';

export type VideoExportFormat = 'mp4' | 'webm';
export type ExportQuality = '720p' | '1080p' | '4k';

export function resolveExportDimensions(
  aspectRatio: FilmProject['bible']['look']['aspectRatio'],
  quality: ExportQuality
): { width: number; height: number; bitrate: number } {
  const base =
    ASPECT_RATIO_DIMENSIONS[aspectRatio] || ASPECT_RATIO_DIMENSIONS['16:9'];
  const longSide = Math.max(base.width, base.height);
  const targetLong = quality === '4k' ? 3840 : quality === '1080p' ? 1920 : 1280;
  const scale = targetLong / longSide;
  const rawW = Math.round(base.width * scale);
  const rawH = Math.round(base.height * scale);
  // H.264 requires even dimensions
  const width = rawW % 2 === 0 ? rawW : rawW - 1;
  const height = rawH % 2 === 0 ? rawH : rawH - 1;
  const bitrate = quality === '4k' ? 18_000_000 : quality === '1080p' ? 8_500_000 : 4_800_000;
  return { width, height, bitrate };
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function loadVideo(src: string): Promise<HTMLVideoElement | null> {
  return new Promise((resolve) => {
    const vid = document.createElement('video');
    vid.crossOrigin = 'anonymous';
    vid.muted = true;
    vid.playsInline = true;
    vid.preload = 'auto';
    vid.onloadeddata = () => resolve(vid);
    vid.onerror = () => resolve(null);
    vid.src = src;
  });
}

function seekVideoTo(vid: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve) => {
    const target = Math.max(0, Math.min(Math.max(0.05, vid.duration || 10) - 0.02, timeSec));
    if (Math.abs(vid.currentTime - target) < 0.02) {
      resolve();
      return;
    }
    const done = () => {
      vid.removeEventListener('seeked', done);
      resolve();
    };
    vid.addEventListener('seeked', done, { once: true });
    vid.currentTime = target;
    window.setTimeout(done, 120);
  });
}

async function decodeAudioUrl(ctx: BaseAudioContext, url?: string): Promise<AudioBuffer | null> {
  if (!url) return null;
  try {
    const res = await fetch(url);
    const arr = await res.arrayBuffer();
    return await ctx.decodeAudioData(arr);
  } catch {
    return null;
  }
}

function scheduleProceduralSfxToDest(
  ctx: BaseAudioContext,
  dest: AudioNode,
  preset: SfxPreset,
  startSec: number,
  durationSec: number,
  volume: number
) {
  if (preset === 'none' || volume <= 0.01) return;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.001, startSec);
  master.gain.exponentialRampToValueAtTime(volume * 0.4, startSec + 0.12);
  master.gain.setValueAtTime(
    volume * 0.4,
    Math.max(startSec + 0.15, startSec + durationSec - 0.2)
  );
  master.gain.exponentialRampToValueAtTime(0.001, startSec + durationSec);
  master.connect(dest);

  if (preset === 'rain-night' || preset === 'city-wind') {
    const len = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.996 * b0 + w * 0.03;
      b1 = 0.98 * b1 + w * 0.04;
      data[i] = (b0 + b1 + w * 0.12) * 0.35;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const flt = ctx.createBiquadFilter();
    flt.type = preset === 'rain-night' ? 'bandpass' : 'lowpass';
    flt.frequency.setValueAtTime(preset === 'rain-night' ? 1500 : 420, startSec);
    src.connect(flt);
    flt.connect(master);
    src.start(startSec);
    src.stop(startSec + durationSec);
  } else if (preset === 'subway-rumble' || preset === 'tension-drone') {
    const len = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.018 * w) / 1.018;
      data[i] = lastOut * 1.1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(preset === 'subway-rumble' ? 120 : 155, startSec);
    src.connect(lpf);
    lpf.connect(master);
    src.start(startSec);
    src.stop(startSec + durationSec);
  } else if (preset === 'clock-tick' || preset === 'footsteps-wet') {
    const step = preset === 'clock-tick' ? 0.5 : 0.68;
    for (let t = 0.08; t < durationSec - 0.1; t += step) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = preset === 'clock-tick' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(preset === 'clock-tick' ? 1650 : 110, startSec + t);
      osc.frequency.exponentialRampToValueAtTime(
        preset === 'clock-tick' ? 420 : 42,
        startSec + t + 0.06
      );
      g.gain.setValueAtTime(0.001, startSec + t);
      g.gain.linearRampToValueAtTime(0.8, startSec + t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.001, startSec + t + 0.09);
      osc.connect(g);
      g.connect(master);
      osc.start(startSec + t);
      osc.stop(startSec + t + 0.11);
    }
  } else if (preset === 'door-chime' || preset === 'camera-shutter') {
    const freqs = preset === 'door-chime' ? [523.25, 659.25] : [980, 320];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = preset === 'door-chime' ? 'sine' : 'square';
      const st = startSec + 0.08 + idx * 0.24;
      const tail = preset === 'door-chime' ? 0.7 : 0.05;
      osc.frequency.setValueAtTime(f, st);
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime(0.5, st + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, st + tail);
      osc.connect(g);
      g.connect(master);
      osc.start(st);
      osc.stop(st + tail + 0.02);
    });
  }
}

function scheduleBgmDuckEnvelope(
  gainParam: AudioParam,
  baseLevel: number,
  project: FilmProject,
  startSec: number,
  totalDurationSec: number
) {
  const bgm = project.bgm;
  const autoDuck = bgm?.autoDucking ?? true;
  const duckRatio = Math.max(0.15, Math.min(0.8, bgm?.duckLevel ?? 0.32));
  const duckedLevel = Math.max(0.002, baseLevel * duckRatio);

  gainParam.setValueAtTime(0.001, startSec);
  gainParam.linearRampToValueAtTime(baseLevel, startSec + 0.3);

  if (autoDuck) {
    const segs = computeBgmDuckingSegments(project.shots, true);
    for (const seg of segs) {
      const s = startSec + seg.start;
      const e = startSec + seg.end;
      const rampInStart = Math.max(startSec + 0.05, s - 0.12);
      gainParam.setValueAtTime(baseLevel, rampInStart);
      gainParam.linearRampToValueAtTime(duckedLevel, s + 0.14);
      gainParam.setValueAtTime(duckedLevel, Math.max(s + 0.16, e - 0.15));
      gainParam.linearRampToValueAtTime(baseLevel, Math.min(startSec + totalDurationSec - 0.1, e + 0.12));
    }
  }

  gainParam.setValueAtTime(baseLevel, Math.max(startSec + 0.4, startSec + totalDurationSec - 0.4));
  gainParam.linearRampToValueAtTime(0.001, startSec + totalDurationSec);
}

function scheduleProceduralBgmToDest(
  ctx: BaseAudioContext,
  dest: AudioNode,
  bgm: BgmTrackConfig,
  project: FilmProject,
  startSec: number,
  totalDurationSec: number
) {
  if (!bgm || bgm.muted || bgm.preset === 'none' || bgm.volume <= 0.01) return;

  const chords: Record<string, number[][]> = {
    'noir-synth': [
      [110, 164.81, 220, 261.63],
      [98, 146.83, 196, 246.94],
      [87.31, 130.81, 174.61, 220],
      [82.41, 123.47, 164.81, 207.65],
    ],
    'lofi-ugc': [
      [261.63, 329.63, 392, 493.88],
      [220, 261.63, 329.63, 392],
      [174.61, 220, 261.63, 329.63],
      [196, 246.94, 293.66, 349.23],
    ],
    'upbeat-affiliate': [
      [293.66, 369.99, 440, 587.33],
      [220, 277.18, 329.63, 440],
      [246.94, 293.66, 369.99, 493.88],
      [196, 246.94, 293.66, 392],
    ],
    'cinema-piano': [
      [130.81, 196, 261.63, 329.63],
      [110, 164.81, 220, 261.63],
      [87.31, 130.81, 174.61, 220],
      [98, 146.83, 196, 246.94],
    ],
    'tension-pulse': [
      [65.41, 98, 130.81, 155.56],
      [61.74, 92.5, 123.47, 146.83],
    ],
  };

  const prog = chords[bgm.preset] || chords['noir-synth'];
  const master = ctx.createGain();
  const baseLevel = Math.max(0.02, Math.min(0.32, bgm.volume * 0.24));
  scheduleBgmDuckEnvelope(master.gain, baseLevel, project, startSec, totalDurationSec);

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(bgm.preset === 'upbeat-affiliate' ? 1400 : 760, startSec);
  master.connect(lpf);
  lpf.connect(dest);

  const stepSec = bgm.preset === 'upbeat-affiliate' ? 1.8 : 2.6;
  let cursor = 0;
  let chordIdx = 0;
  while (cursor < totalDurationSec) {
    const notes = prog[chordIdx % prog.length];
    const segStart = startSec + cursor;
    const segDur = Math.min(stepSec, totalDurationSec - cursor);
    notes.forEach((freq) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = bgm.preset === 'cinema-piano' || bgm.preset === 'lofi-ugc' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, segStart);
      g.gain.setValueAtTime(0.001, segStart);
      g.gain.linearRampToValueAtTime(0.24, segStart + 0.12);
      g.gain.exponentialRampToValueAtTime(0.001, segStart + segDur + 0.04);
      osc.connect(g);
      g.connect(master);
      osc.start(segStart);
      osc.stop(segStart + segDur + 0.06);
    });
    cursor += stepSec;
    chordIdx++;
  }
}

/**
 * Renders the ENTIRE mixed timeline audio (A1 Voice + A2 SFX + A3 Auto-Ducked BGM)
 * offline into a clean 48kHz stereo AudioBuffer shared by both MP4 and WebM exporters.
 */
async function renderMixedProjectAudio(
  project: FilmProject,
  totalDuration: number,
  sampleRate = 48000
): Promise<AudioBuffer> {
  const length = Math.max(sampleRate, Math.ceil((totalDuration + 0.2) * sampleRate));
  const offline = new OfflineAudioContext(2, length, sampleRate);

  const voBuffers = new Map<string, AudioBuffer | null>();
  const sfxBuffers = new Map<string, AudioBuffer | null>();
  const videoAudioBuffers = new Map<string, AudioBuffer | null>();
  for (const shot of project.shots) {
    voBuffers.set(shot.id, await decodeAudioUrl(offline, shot.voice.audioUrl));
    sfxBuffers.set(shot.id, await decodeAudioUrl(offline, shot.sfx.audioUrl));
    if (shot.mediaType === 'video' && shot.mediaUrl) {
      videoAudioBuffers.set(shot.id, await decodeAudioUrl(offline, shot.mediaUrl));
    }
  }
  const bgmBuffer =
    project.bgm && !project.bgm.muted && project.bgm.audioUrl
      ? await decodeAudioUrl(offline, project.bgm.audioUrl)
      : null;

  if (project.bgm && !project.bgm.muted && project.bgm.preset !== 'none') {
    if (bgmBuffer) {
      const bgmSrc = offline.createBufferSource();
      const bgmGain = offline.createGain();
      bgmSrc.buffer = bgmBuffer;
      bgmSrc.loop = true;
      const baseVol = Math.max(0.02, Math.min(0.95, project.bgm.volume));
      scheduleBgmDuckEnvelope(bgmGain.gain, baseVol, project, 0, totalDuration);
      bgmSrc.connect(bgmGain);
      bgmGain.connect(offline.destination);
      bgmSrc.start(0);
      bgmSrc.stop(totalDuration + 0.1);
    } else {
      scheduleProceduralBgmToDest(
        offline,
        offline.destination,
        project.bgm,
        project,
        0,
        totalDuration
      );
    }
  }

  let cursor = 0;
  for (const shot of project.shots) {
    // Embedded audio passthrough for uploaded or AI-generated video clips with sound
    const vidAudio = videoAudioBuffers.get(shot.id);
    if (vidAudio) {
      const src = offline.createBufferSource();
      const g = offline.createGain();
      src.buffer = vidAudio;
      src.playbackRate.value = Math.max(0.5, Math.min(2, shot.playbackRate ?? 1));
      g.gain.value = 0.85;
      src.connect(g);
      g.connect(offline.destination);
      src.start(cursor, 0, Math.min(shot.duration, vidAudio.duration));
    }

    const voBuf = voBuffers.get(shot.id);
    if (voBuf) {
      const src = offline.createBufferSource();
      const g = offline.createGain();
      src.buffer = voBuf;
      g.gain.value = shot.voice.volume;
      src.connect(g);
      g.connect(offline.destination);
      src.start(cursor);
    }

    const sfxBuf = sfxBuffers.get(shot.id);
    if (sfxBuf) {
      const src = offline.createBufferSource();
      const g = offline.createGain();
      src.buffer = sfxBuf;
      g.gain.value = shot.sfx.volume;
      src.connect(g);
      g.connect(offline.destination);
      src.start(cursor);
    } else {
      scheduleProceduralSfxToDest(
        offline,
        offline.destination,
        shot.sfx.preset,
        cursor,
        shot.duration,
        shot.sfx.volume
      );
    }
    cursor += shot.duration;
  }

  return offline.startRendering();
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

/**
 * Single WYSIWYG composite renderer used identically by BOTH MP4 and WebM export:
 * V1 Video/Image + Keyframes/Motion + Color Grade/LUT/Vignette/Letterbox + V2 Overlays + Karaoke/Styled Captions.
 */
function drawCompositeFrame(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  shot: Shot,
  source: HTMLVideoElement | HTMLImageElement | null,
  progress: number,
  frameIndexInShot: number,
  shotFrames: number,
  fps: number,
  globalTimeSec: number,
  project: FilmProject,
  overlayImages: Map<string, HTMLImageElement | null>,
  burnSubtitles: boolean,
  prevShotFrameCanvas: HTMLCanvasElement | null
) {
  const cssFilter = buildCssFilter(shot.grade);
  const lutTint = LUT_PRESET_INFO[shot.grade.lut]?.tintOverlay || 'rgba(0,0,0,0)';
  const framing = evaluateShotFraming(shot, progress, true);

  ctx.save();
  ctx.fillStyle = '#08090B';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (source) {
    const drawW = canvas.width * framing.scale;
    const drawH = canvas.height * framing.scale;
    const dx = (canvas.width - drawW) / 2 + (framing.offsetX / 100) * canvas.width;
    const dy = (canvas.height - drawH) / 2 + (framing.offsetY / 100) * canvas.height;

    ctx.filter = cssFilter;
    if (framing.flipX) {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(source, dx, dy, drawW, drawH);
    ctx.filter = 'none';
  }
  ctx.restore();

  if (lutTint !== 'rgba(0,0,0,0)') {
    ctx.fillStyle = lutTint;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  if (shot.grade.vignette > 0) {
    const vig = ctx.createRadialGradient(
      canvas.width / 2,
      canvas.height / 2,
      canvas.height * 0.32,
      canvas.width / 2,
      canvas.height / 2,
      canvas.width * 0.68
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(0,0,0,${(shot.grade.vignette / 100) * 0.78})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  if (shot.grade.letterbox) {
    const barH = Math.round(canvas.height * 0.11);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, canvas.width, barH);
    ctx.fillRect(0, canvas.height - barH, canvas.width, barH);
  }

  if (shot.transition === 'fade-black' && frameIndexInShot < Math.round(fps * 0.55)) {
    const fadeLen = Math.max(1, Math.round(fps * 0.55));
    ctx.fillStyle = `rgba(0,0,0,${1 - frameIndexInShot / fadeLen})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  // Real Crossfade Dissolve Transition blending previous shot's outgoing frame
  const dissolveFrames = Math.min(Math.round(fps * 0.65), Math.floor(shotFrames * 0.45));
  if (
    shot.transition === 'dissolve' &&
    prevShotFrameCanvas &&
    dissolveFrames > 1 &&
    frameIndexInShot < dissolveFrames
  ) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - frameIndexInShot / dissolveFrames);
    ctx.drawImage(prevShotFrameCanvas, 0, 0, canvas.width, canvas.height);
    ctx.restore();
  }

  // Track V2 Overlays (Floating Product Cards, Brand Logos, Promo Badges)
  const overlays: OverlayItem[] = project.overlays || [];
  const scaleRatio = Math.min(canvas.width, canvas.height) / 720;
  for (const ov of overlays) {
    if (globalTimeSec < ov.startTime || globalTimeSec > ov.startTime + ov.duration) continue;
    const cx = (ov.x / 100) * canvas.width;
    const cy = (ov.y / 100) * canvas.height;

    ctx.save();
    ctx.globalAlpha = ov.opacity;
    ctx.translate(cx, cy);
    ctx.scale(ov.scale, ov.scale);

    if (ov.kind === 'image') {
      const ovImg = overlayImages.get(ov.id);
      if (ovImg) {
        const boxSize = Math.round(92 * Math.min(1.4, scaleRatio));
        drawRoundedRect(ctx, -boxSize / 2 - 6, -boxSize / 2 - 6, boxSize + 12, boxSize + 12, 12);
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.25)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.drawImage(ovImg, -boxSize / 2, -boxSize / 2, boxSize, boxSize);
      }
    } else if (ov.kind === 'badge') {
      const label = (ov.text || ov.label).toUpperCase();
      const fontPx = Math.round(16 * Math.min(1.4, scaleRatio));
      ctx.font = `900 ${fontPx}px Inter, sans-serif`;
      const tw = ctx.measureText(label).width;
      const padX = Math.round(18 * Math.min(1.4, scaleRatio));
      const bh = fontPx + Math.round(14 * Math.min(1.4, scaleRatio));
      const bw = tw + padX * 2;
      drawRoundedRect(ctx, -bw / 2, -bh / 2, bw, bh, bh / 2);
      ctx.fillStyle = ov.accentColor || '#E5A93B';
      ctx.fill();
      ctx.fillStyle = '#0B0C0E';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 1);
    } else {
      const label = ov.text || ov.label;
      const fontPx = Math.round(15 * Math.min(1.4, scaleRatio));
      ctx.font = `600 ${fontPx}px monospace`;
      const tw = ctx.measureText(label).width;
      const padX = Math.round(16 * Math.min(1.4, scaleRatio));
      const bh = fontPx + Math.round(14 * Math.min(1.4, scaleRatio));
      const bw = tw + padX * 2;
      ctx.fillStyle = 'rgba(8, 10, 14, 0.82)';
      ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
      ctx.fillStyle = ov.accentColor || '#7CC2F5';
      ctx.fillRect(-bw / 2, -bh / 2, 5, bh);
      ctx.fillStyle = '#F4F6F9';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 2, 1);
    }
    ctx.restore();
  }

  // Burn Styled / Karaoke Captions
  if (burnSubtitles && shot.subtitle.trim()) {
    const capStyle: CaptionStyleConfig = project.captionStyle || {
      preset: 'cinema-clean',
      position: 'bottom',
      fontSize: 15,
    };
    const isVertical =
      project.bible.look.aspectRatio === '9:16' || project.bible.look.aspectRatio === '1:1';
    const pxSize = Math.round(Math.max(18, capStyle.fontSize * 1.45 * Math.min(1.5, scaleRatio)));
    const y =
      capStyle.position === 'top'
        ? shot.grade.letterbox
          ? canvas.height * 0.18
          : 72
        : capStyle.position === 'middle'
          ? canvas.height * 0.52
          : canvas.height - (shot.grade.letterbox ? canvas.height * 0.14 : 52);

    ctx.save();
    ctx.textBaseline = 'alphabetic';

    if (capStyle.karaokeHighlight) {
      const k = computeKaraokeState(shot.subtitle, progress, isVertical ? 4 : 7);
      const upper = capStyle.preset === 'capcut-yellow' || capStyle.preset === 'editorial-top';
      const displayWords = k.words.map((w) => (upper ? w.toUpperCase() : w));
      const hlColor = capStyle.highlightColor || '#FFE44D';
      const fontWeight = capStyle.preset === 'capcut-yellow' ? '900' : '800';
      ctx.font = `${fontWeight} ${pxSize}px Inter, sans-serif`;
      const spaceW = ctx.measureText(' ').width * 1.15;
      const wordWidths = displayWords.map((w) => ctx.measureText(w).width);
      const totalW =
        wordWidths.reduce((sum, w) => sum + w, 0) + Math.max(0, displayWords.length - 1) * spaceW;

      if (capStyle.preset !== 'capcut-yellow') {
        const pillW = Math.min(canvas.width * 0.9, totalW + 38);
        const pillH = pxSize + 20;
        drawRoundedRect(ctx, canvas.width / 2 - pillW / 2, y - pxSize - 3, pillW, pillH, 10);
        ctx.fillStyle =
          capStyle.preset === 'tiktok-pill' ? '#E5A93B' : 'rgba(8, 10, 14, 0.78)';
        ctx.fill();
      }

      let wx = canvas.width / 2 - totalW / 2;
      ctx.textAlign = 'left';
      displayWords.forEach((word, wi) => {
        const isActive = wi === k.activeWordIndex;
        if (capStyle.preset === 'capcut-yellow') {
          ctx.lineWidth = Math.max(5, Math.round(pxSize * 0.22));
          ctx.strokeStyle = '#000000';
          ctx.lineJoin = 'round';
          ctx.strokeText(word, wx, y);
          ctx.fillStyle = isActive ? hlColor : '#FFFFFF';
          ctx.fillText(word, wx, y);
        } else if (capStyle.preset === 'tiktok-pill') {
          if (isActive) {
            drawRoundedRect(ctx, wx - 6, y - pxSize + 2, wordWidths[wi] + 12, pxSize + 8, 6);
            ctx.fillStyle = '#0B0C0E';
            ctx.fill();
            ctx.fillStyle = hlColor;
          } else {
            ctx.fillStyle = '#0B0C0E';
          }
          ctx.fillText(word, wx, y);
        } else {
          ctx.fillStyle = isActive ? hlColor : '#F4F6F8';
          ctx.fillText(word, wx, y);
        }
        wx += wordWidths[wi] + spaceW;
      });
    } else {
      ctx.textAlign = 'center';
      const text =
        capStyle.preset === 'capcut-yellow' || capStyle.preset === 'editorial-top'
          ? shot.subtitle.trim().toUpperCase()
          : shot.subtitle.trim();
      const maxWidth = canvas.width * 0.84;

      if (capStyle.preset === 'capcut-yellow') {
        ctx.font = `900 ${pxSize}px Inter, sans-serif`;
        ctx.lineWidth = Math.max(5, Math.round(pxSize * 0.22));
        ctx.strokeStyle = '#000000';
        ctx.lineJoin = 'round';
        ctx.strokeText(text, canvas.width / 2, y, maxWidth);
        ctx.fillStyle = '#FFE44D';
        ctx.fillText(text, canvas.width / 2, y, maxWidth);
      } else if (capStyle.preset === 'tiktok-pill') {
        ctx.font = `800 ${pxSize}px Inter, sans-serif`;
        const metrics = ctx.measureText(text);
        const pillW = Math.min(maxWidth, metrics.width) + 38;
        const pillH = pxSize + 18;
        drawRoundedRect(ctx, canvas.width / 2 - pillW / 2, y - pxSize - 2, pillW, pillH, 10);
        ctx.fillStyle = '#E5A93B';
        ctx.fill();
        ctx.fillStyle = '#0B0C0E';
        ctx.fillText(text, canvas.width / 2, y, maxWidth);
      } else {
        ctx.font =
          capStyle.preset === 'editorial-top'
            ? `600 ${Math.round(pxSize * 0.86)}px monospace`
            : `600 ${pxSize}px Inter, sans-serif`;
        const metrics = ctx.measureText(text);
        const pillW = Math.min(maxWidth, metrics.width) + 34;
        const pillH = pxSize + 16;
        ctx.fillStyle = 'rgba(8, 10, 14, 0.78)';
        ctx.fillRect(canvas.width / 2 - pillW / 2, y - pxSize - 1, pillW, pillH);
        if (capStyle.preset === 'minimal-lower') {
          ctx.fillStyle = '#E5A93B';
          ctx.fillRect(canvas.width / 2 - pillW / 2, y - pxSize - 1, 4, pillH);
        }
        ctx.fillStyle = '#F4F6F8';
        ctx.fillText(text, canvas.width / 2, y, maxWidth);
      }
    }
    ctx.restore();
  }
}

async function preloadProjectVisuals(project: FilmProject) {
  const images = new Map<string, HTMLImageElement | null>();
  const videos = new Map<string, HTMLVideoElement | null>();
  const overlayImages = new Map<string, HTMLImageElement | null>();

  for (const shot of project.shots) {
    if (shot.mediaType === 'video') {
      videos.set(shot.id, await loadVideo(shot.mediaUrl));
    } else {
      images.set(shot.id, await loadImage(shot.mediaUrl));
    }
  }
  for (const ov of project.overlays || []) {
    if (ov.kind === 'image' && ov.imageUrl) {
      overlayImages.set(ov.id, await loadImage(ov.imageUrl));
    }
  }
  return { images, videos, overlayImages };
}

function makeExportSlug(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'shotroom-film'
  );
}

/**
 * Exports a native H.264 + AAC .mp4 directly in the browser via WebCodecs + mp4-muxer
 * (fast, frame-accurate, iOS/TikTok/Shopee/CapCut compatible!).
 * Automatically falls back cleanly to MediaRecorder MP4/WebM if WebCodecs is unsupported.
 */
export async function exportFilmToMp4(
  project: FilmProject,
  options: {
    burnSubtitles: boolean;
    quality?: ExportQuality;
    onProgress?: (pct: number) => void;
  }
): Promise<{ actualFormat: VideoExportFormat }> {
  const quality = options.quality || '1080p';
  const { width, height, bitrate } = resolveExportDimensions(
    project.bible.look.aspectRatio,
    quality
  );
  const fps = project.bible.look.fps || 24;

  const supportsWebCodecs =
    typeof VideoEncoder !== 'undefined' &&
    typeof AudioEncoder !== 'undefined' &&
    typeof VideoFrame !== 'undefined' &&
    typeof AudioData !== 'undefined';

  if (!supportsWebCodecs) {
    await exportFilmToWebM(project, options);
    return { actualFormat: 'webm' };
  }

  // Probe supported H.264 profile (High 5.1 for 4K, High 4.0 / Main 4.2 / Baseline 3.1 for 1080p/720p)
  const videoCandidates =
    quality === '4k'
      ? ['avc1.640033', 'avc1.640032', 'avc1.640028', 'avc1.4d002a']
      : ['avc1.640028', 'avc1.4d002a', 'avc1.42001f'];
  let chosenVideoCodec: string | null = null;
  for (const codec of videoCandidates) {
    try {
      const res = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
      });
      if (res.supported) {
        chosenVideoCodec = codec;
        break;
      }
    } catch {
      // Try next profile
    }
  }

  let audioSupported = false;
  try {
    const aRes = await AudioEncoder.isConfigSupported({
      codec: 'mp4a.40.2',
      numberOfChannels: 2,
      sampleRate: 48000,
      bitrate: 128_000,
    });
    audioSupported = Boolean(aRes.supported);
  } catch {
    audioSupported = false;
  }

  if (!chosenVideoCodec) {
    await exportFilmToWebM(project, options);
    return { actualFormat: 'webm' };
  }

  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not initialize 2D MP4 export canvas');

    options.onProgress?.(4);
    const { images, videos, overlayImages } = await preloadProjectVisuals(project);
    const totalDuration = Math.max(0.5, project.shots.reduce((sum, s) => sum + s.duration, 0));
    const totalFrames = Math.max(1, Math.round(totalDuration * fps));

    options.onProgress?.(10);
    const mixedAudio = audioSupported
      ? await renderMixedProjectAudio(project, totalDuration, 48000)
      : null;

    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: { codec: 'avc', width, height },
      audio: audioSupported
        ? { codec: 'aac', numberOfChannels: 2, sampleRate: 48000 }
        : undefined,
      fastStart: 'in-memory',
    });

    let encodeError: Error | null = null;
    const videoEncoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (err) => {
        encodeError = err instanceof Error ? err : new Error(String(err));
      },
    });

    videoEncoder.configure({
      codec: chosenVideoCodec,
      width,
      height,
      bitrate,
      framerate: fps,
    });

    let audioEncoder: AudioEncoder | null = null;
    if (audioSupported && mixedAudio) {
      audioEncoder = new AudioEncoder({
        output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
        error: (err) => {
          encodeError = err instanceof Error ? err : new Error(String(err));
        },
      });
      audioEncoder.configure({
        codec: 'mp4a.40.2',
        numberOfChannels: 2,
        sampleRate: 48000,
        bitrate: 128_000,
      });

      // Encode stereo f32-planar chunks in clean 1024-sample frames
      const ch0 = mixedAudio.getChannelData(0);
      const ch1 = mixedAudio.numberOfChannels > 1 ? mixedAudio.getChannelData(1) : ch0;
      const chunkSize = 1024;
      for (let offset = 0; offset < mixedAudio.length; offset += chunkSize) {
        const frames = Math.min(chunkSize, mixedAudio.length - offset);
        const planar = new Float32Array(frames * 2);
        planar.set(ch0.subarray(offset, offset + frames), 0);
        planar.set(ch1.subarray(offset, offset + frames), frames);
        const audioData = new AudioData({
          format: 'f32-planar',
          sampleRate: 48000,
          numberOfFrames: frames,
          numberOfChannels: 2,
          timestamp: Math.round((offset / 48000) * 1_000_000),
          data: planar,
        });
        audioEncoder.encode(audioData);
        audioData.close();
      }
      await audioEncoder.flush();
      audioEncoder.close();
    }

    let globalFrame = 0;
    let shotStartSec = 0;
    const frameDurUs = Math.round(1_000_000 / fps);
    const prevCanvas = document.createElement('canvas');
    prevCanvas.width = width;
    prevCanvas.height = height;
    const prevCtx = prevCanvas.getContext('2d');
    let hasPrevFrame = false;

    for (const shot of project.shots) {
      const img = images.get(shot.id) || null;
      const vid = videos.get(shot.id) || null;
      const shotFrames = Math.max(1, Math.round(shot.duration * fps));
      const clipRate = shot.playbackRate ?? 1;

      for (let f = 0; f < shotFrames; f++) {
        if (encodeError) throw encodeError;
        const progress = f / Math.max(1, shotFrames - 1);
        const globalTimeSec = shotStartSec + f / fps;

        if (vid) {
          await seekVideoTo(vid, ((f / fps) * clipRate) % Math.max(0.5, vid.duration || 5));
        }

        drawCompositeFrame(
          ctx,
          canvas,
          shot,
          vid || img,
          progress,
          f,
          shotFrames,
          fps,
          globalTimeSec,
          project,
          overlayImages,
          options.burnSubtitles,
          hasPrevFrame ? prevCanvas : null
        );

        const videoFrame = new VideoFrame(canvas, {
          timestamp: globalFrame * frameDurUs,
          duration: frameDurUs,
        });
        videoEncoder.encode(videoFrame, { keyFrame: globalFrame % (fps * 2) === 0 });
        videoFrame.close();

        // Keep WebCodecs encoder queue healthy without memory spikes
        if (videoEncoder.encodeQueueSize > 8) {
          await new Promise((r) => setTimeout(r, 8));
        }

        globalFrame++;
        if (globalFrame % 4 === 0) {
          options.onProgress?.(Math.min(96, 12 + Math.round((globalFrame / totalFrames) * 84)));
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      if (prevCtx) {
        prevCtx.clearRect(0, 0, width, height);
        prevCtx.drawImage(canvas, 0, 0);
        hasPrevFrame = true;
      }
      shotStartSec += shot.duration;
    }

    await videoEncoder.flush();
    videoEncoder.close();
    if (encodeError) throw encodeError;

    muxer.finalize();
    const mp4Blob = new Blob([target.buffer], { type: 'video/mp4' });
    options.onProgress?.(100);
    downloadBlob(mp4Blob, `${makeExportSlug(project.title)}.mp4`);
    return { actualFormat: 'mp4' };
  } catch {
    // Seamless fallback to WebM if hardware/browser encoder rejects config
    await exportFilmToWebM(project, options);
    return { actualFormat: 'webm' };
  }
}

/**
 * Renders the full multi-shot sequence (V1 + Keyframes + V2 Overlays + Karaoke Captions +
 * A1 Voice + A2 SFX + A3 Auto-Ducked BGM) into a downloadable WebM video.
 */
export async function exportFilmToWebM(
  project: FilmProject,
  options: {
    burnSubtitles: boolean;
    quality?: ExportQuality;
    onProgress?: (pct: number) => void;
  }
): Promise<void> {
  const { width, height, bitrate } = resolveExportDimensions(
    project.bible.look.aspectRatio,
    options.quality || '1080p'
  );
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize 2D export canvas');

  const { images, videos, overlayImages } = await preloadProjectVisuals(project);
  const totalDuration = Math.max(0.5, project.shots.reduce((sum, s) => sum + s.duration, 0));
  const mixedAudio = await renderMixedProjectAudio(project, totalDuration, 48000);

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  const audioDest = audioCtx.createMediaStreamDestination();

  const fps = project.bible.look.fps || 24;
  const videoStream = canvas.captureStream(fps);
  const combinedStream = new MediaStream([
    ...videoStream.getVideoTracks(),
    ...audioDest.stream.getAudioTracks(),
  ]);

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
    ? 'video/webm;codecs=vp9,opus'
    : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
      ? 'video/webm;codecs=vp8,opus'
      : 'video/webm';

  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: bitrate,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const totalFrames = Math.max(1, Math.round(totalDuration * fps));
  const donePromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
  });

  const mixSrc = audioCtx.createBufferSource();
  mixSrc.buffer = mixedAudio;
  mixSrc.connect(audioDest);
  mixSrc.start(audioCtx.currentTime + 0.04);

  recorder.start();

  let renderedFrames = 0;
  let shotStartSec = 0;
  const prevCanvas = document.createElement('canvas');
  prevCanvas.width = width;
  prevCanvas.height = height;
  const prevCtx = prevCanvas.getContext('2d');
  let hasPrevFrame = false;

  for (const shot of project.shots) {
    const img = images.get(shot.id) || null;
    const vid = videos.get(shot.id) || null;
    if (vid) {
      vid.currentTime = 0;
      vid.playbackRate = shot.playbackRate ?? 1;
      void vid.play().catch(() => {});
    }

    const shotFrames = Math.max(1, Math.round(shot.duration * fps));
    for (let f = 0; f < shotFrames; f++) {
      const progress = f / Math.max(1, shotFrames - 1);
      const globalTimeSec = shotStartSec + f / fps;

      drawCompositeFrame(
        ctx,
        canvas,
        shot,
        vid || img,
        progress,
        f,
        shotFrames,
        fps,
        globalTimeSec,
        project,
        overlayImages,
        options.burnSubtitles,
        hasPrevFrame ? prevCanvas : null
      );

      renderedFrames++;
      options.onProgress?.(Math.min(99, Math.round((renderedFrames / totalFrames) * 100)));
      await new Promise((r) => setTimeout(r, Math.round(1000 / fps)));
    }

    if (prevCtx) {
      prevCtx.clearRect(0, 0, width, height);
      prevCtx.drawImage(canvas, 0, 0);
      hasPrevFrame = true;
    }
    if (vid) vid.pause();
    shotStartSec += shot.duration;
  }

  recorder.stop();
  const webmBlob = await donePromise;
  void audioCtx.close().catch(() => {});
  options.onProgress?.(100);
  downloadBlob(webmBlob, `${makeExportSlug(project.title)}.webm`);
}

export function exportFountainScript(project: FilmProject): void {
  const blob = new Blob([project.scriptText], { type: 'text/plain;charset=utf-8' });
  downloadBlob(blob, `${makeExportSlug(project.title)}.fountain`);
}

function formatSmpteTimecode(seconds: number, fps: number): string {
  const totalFrames = Math.max(0, Math.round(seconds * fps));
  const ff = totalFrames % fps;
  const totalSec = Math.floor(totalFrames / fps);
  const ss = totalSec % 60;
  const mm = Math.floor(totalSec / 60) % 60;
  const hh = Math.floor(totalSec / 3600);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hh)}:${pad(mm)}:${pad(ss)}:${pad(ff)}`;
}

/**
 * Generates an industry-standard CMX 3600 Edit Decision List (.edl)
 * compatible with DaVinci Resolve, Adobe Premiere Pro, and Final Cut Pro.
 */
export function buildCmx3600Edl(project: FilmProject): string {
  const fps = project.bible.look.fps || 24;
  const safeTitle = (project.title || 'SHOTROOM_SEQUENCE')
    .toUpperCase()
    .replace(/[^A-Z0-9 _-]/g, '')
    .slice(0, 64);

  const lines: string[] = [
    `TITLE: ${safeTitle}`,
    'FCM: NON-DROP FRAME',
    '',
  ];

  // Standard 01:00:00:00 broadcast record hour offset
  let recordCursor = 3600;
  project.shots.forEach((shot, index) => {
    const eventNum = String(index + 1).padStart(3, '0');
    const reelName = (shot.code || `S${index + 1}`)
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .padEnd(8, ' ')
      .slice(0, 8);
    const dur = Math.max(0.5, shot.duration || 4);
    const srcIn = formatSmpteTimecode(0, fps);
    const srcOut = formatSmpteTimecode(dur, fps);
    const recIn = formatSmpteTimecode(recordCursor, fps);
    const recOut = formatSmpteTimecode(recordCursor + dur, fps);

    const isDissolve = shot.transition === 'dissolve' && index > 0;
    const transitionField = isDissolve ? `D    ${String(Math.round(fps * 0.5)).padStart(3, '0')}` : 'C        ';

    lines.push(`${eventNum}  ${reelName} V     ${transitionField} ${srcIn} ${srcOut} ${recIn} ${recOut}`);
    lines.push(`* FROM CLIP NAME: ${shot.code}_${shot.title.replace(/[^a-zA-Z0-9_-]/g, '_')}`);
    if (shot.grade.lut && shot.grade.lut !== 'neutral') {
      lines.push(`* COMMENT: SHOTROOM LUT=${shot.grade.lut} MOTION=${shot.cameraMotion} SPEED=${(shot.playbackRate ?? 1).toFixed(2)}x`);
    }
    if (shot.voice.text.trim()) {
      lines.push(`* COMMENT: DIALOGUE (${shot.voice.speakerName}): ${shot.voice.text.trim().slice(0, 110)}`);
    }
    lines.push('');
    recordCursor += dur;
  });

  return lines.join('\n');
}

export function exportCmx3600Edl(project: FilmProject): void {
  const edl = buildCmx3600Edl(project);
  const blob = new Blob([edl], { type: 'text/plain;charset=utf-8' });
  downloadBlob(blob, `${makeExportSlug(project.title)}.edl`);
}

function formatSrtTime(sec: number): string {
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const secs = Math.floor(sec % 60);
  const ms = Math.round((sec - Math.floor(sec)) * 1000);
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)},${pad(ms, 3)}`;
}

export function exportSrtSubtitles(project: FilmProject): void {
  let cursor = 0;
  let idx = 1;
  const blocks: string[] = [];

  for (const shot of project.shots) {
    const start = cursor;
    const end = cursor + shot.duration;
    if (shot.subtitle.trim()) {
      blocks.push(
        `${idx}\n${formatSrtTime(start)} --> ${formatSrtTime(end)}\n${shot.subtitle.trim()}\n`
      );
      idx++;
    }
    cursor = end;
  }

  const blob = new Blob([blocks.join('\n')], { type: 'text/plain;charset=utf-8' });
  downloadBlob(blob, `${makeExportSlug(project.title)}.srt`);
}

export function openPrintableStoryboard(project: FilmProject): void {
  const win = window.open('', '_blank');
  if (!win) return;

  const cards = project.shots
    .map((shot: Shot) => {
      const chars = project.bible.characters
        .filter((c) => shot.characterIds.includes(c.id))
        .map((c) => c.handle)
        .join(', ');
      const notes = shot.annotations
        .map((a) => `#${a.index} [${a.tag}]: ${a.comment}`)
        .join(' | ');
      return `
        <div class="card">
          <div class="thumb"><img src="${shot.mediaUrl}" alt="${shot.code}" /></div>
          <div class="meta">
            <div class="head"><strong>${shot.code} - ${shot.title}</strong><span>${shot.duration}s / ${shot.cameraMotion}</span></div>
            <p class="shot-type">${shot.shotType} ${chars ? `| ${chars}` : ''}</p>
            <p class="action">${shot.actionPrompt}</p>
            ${shot.voice.text ? `<p class="vo"><strong>${shot.voice.speakerName}:</strong> "${shot.voice.text}"</p>` : ''}
            ${notes ? `<p class="notes"><strong>AI Notes:</strong> ${notes}</p>` : ''}
          </div>
        </div>
      `;
    })
    .join('');

  win.document.write(`<!doctype html>
    <html>
      <head>
        <title>${project.title} - Storyboard</title>
        <style>
          body { font-family: Inter, system-ui, sans-serif; background: #fff; color: #111; margin: 32px; }
          header { border-bottom: 2px solid #111; padding-bottom: 12px; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: flex-end; }
          h1 { margin: 0; font-size: 22px; letter-spacing: 0.04em; }
          .sub { color: #555; font-size: 12px; margin-top: 4px; }
          .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 20px; }
          .card { border: 1px solid #d4d8df; border-radius: 6px; overflow: hidden; break-inside: avoid; }
          .thumb img { width: 100%; display: block; aspect-ratio: 16/9; object-fit: cover; background: #000; }
          .meta { padding: 12px; font-size: 12px; }
          .head { display: flex; justify-content: space-between; margin-bottom: 4px; }
          .shot-type { color: #666; font-family: monospace; margin: 0 0 6px; font-size: 11px; }
          .action { margin: 0 0 6px; line-height: 1.4; }
          .vo { margin: 0 0 4px; color: #1f3b5c; }
          .notes { margin: 0; color: #9c2b2e; font-size: 11px; }
        </style>
      </head>
      <body>
        <header>
          <div>
            <h1>${project.title}</h1>
            <div class="sub">${project.genre} | ${project.bible.look.cameraSpec} / ${project.bible.look.lensSpec} | ${project.bible.look.aspectRatio} @ ${project.bible.look.fps}fps</div>
          </div>
          <div class="sub">Generated by Shotroom Open-Source Studio</div>
        </header>
        <div class="grid">${cards}</div>
        <script>window.onload = () => window.print();</script>
      </body>
    </html>`);
  win.document.close();
}

import type { CameraMotion, FilmProject, SfxPreset, Shot } from '../types/studio';
import { ASPECT_RATIO_DIMENSIONS, buildCssFilter, LUT_PRESET_INFO } from './continuityEngine';
import { downloadBlob } from './storage';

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

function computeMotionTransform(motion: CameraMotion, progress: number) {
  const p = Math.max(0, Math.min(1, progress));
  switch (motion) {
    case 'push-in':
      return { scale: 1 + p * 0.1, tx: 0, ty: 0 };
    case 'pull-out':
      return { scale: 1.1 - p * 0.1, tx: 0, ty: 0 };
    case 'pan-left':
      return { scale: 1.08, tx: (0.5 - p) * 0.06, ty: 0 };
    case 'pan-right':
      return { scale: 1.08, tx: (p - 0.5) * 0.06, ty: 0 };
    case 'tilt-up':
      return { scale: 1.08, tx: 0, ty: (0.5 - p) * 0.05 };
    case 'handheld':
      return {
        scale: 1.05,
        tx: Math.sin(p * Math.PI * 3) * 0.012,
        ty: Math.cos(p * Math.PI * 2.5) * 0.008,
      };
    default:
      return { scale: 1, tx: 0, ty: 0 };
  }
}

async function decodeAudioUrl(ctx: AudioContext, url?: string): Promise<AudioBuffer | null> {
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
  ctx: AudioContext,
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
  master.gain.setValueAtTime(volume * 0.4, Math.max(startSec + 0.15, startSec + durationSec - 0.2));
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
    const osc = ctx.createOscillator();
    osc.type = preset === 'subway-rumble' ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(preset === 'subway-rumble' ? 48 : 58, startSec);
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(200, startSec);
    osc.connect(lpf);
    lpf.connect(master);
    osc.start(startSec);
    osc.stop(startSec + durationSec);
  } else if (preset === 'clock-tick' || preset === 'footsteps-wet') {
    const step = preset === 'clock-tick' ? 0.5 : 0.68;
    for (let t = 0.08; t < durationSec - 0.1; t += step) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = preset === 'clock-tick' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(preset === 'clock-tick' ? 1650 : 110, startSec + t);
      osc.frequency.exponentialRampToValueAtTime(preset === 'clock-tick' ? 420 : 42, startSec + t + 0.06);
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

/**
 * Renders the full multi-shot sequence (both image keyframes & video clips) WITH
 * synchronized Voice-Over + Foley SFX audio tracks into a downloadable WebM video.
 */
export async function exportFilmToWebM(
  project: FilmProject,
  options: { burnSubtitles: boolean; onProgress?: (pct: number) => void }
): Promise<void> {
  const dims =
    ASPECT_RATIO_DIMENSIONS[project.bible.look.aspectRatio] ||
    ASPECT_RATIO_DIMENSIONS['16:9'];
  const canvas = document.createElement('canvas');
  canvas.width = dims.width;
  canvas.height = dims.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize 2D export canvas');

  const images = new Map<string, HTMLImageElement | null>();
  const videos = new Map<string, HTMLVideoElement | null>();

  for (const shot of project.shots) {
    if (shot.mediaType === 'video') {
      videos.set(shot.id, await loadVideo(shot.mediaUrl));
    } else {
      images.set(shot.id, await loadImage(shot.mediaUrl));
    }
  }

  // Set up Web Audio mixer -> MediaStreamDestination so exported WebM includes real sound!
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  const audioDest = audioCtx.createMediaStreamDestination();

  // Pre-decode any generated TTS / SFX audio blobs
  const voBuffers = new Map<string, AudioBuffer | null>();
  const sfxBuffers = new Map<string, AudioBuffer | null>();
  for (const shot of project.shots) {
    voBuffers.set(shot.id, await decodeAudioUrl(audioCtx, shot.voice.audioUrl));
    sfxBuffers.set(shot.id, await decodeAudioUrl(audioCtx, shot.sfx.audioUrl));
  }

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
    videoBitsPerSecond: 6_000_000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const totalDuration = project.shots.reduce((sum, s) => sum + s.duration, 0);
  const totalFrames = Math.max(1, Math.round(totalDuration * fps));

  const donePromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
  });

  // Schedule full timeline audio tracks onto audioCtx right as recorder starts
  const baseAudioStart = audioCtx.currentTime + 0.05;
  let audioCursor = 0;
  for (const shot of project.shots) {
    const startAt = baseAudioStart + audioCursor;
    const voBuf = voBuffers.get(shot.id);
    if (voBuf) {
      const src = audioCtx.createBufferSource();
      const g = audioCtx.createGain();
      src.buffer = voBuf;
      g.gain.value = shot.voice.volume;
      src.connect(g);
      g.connect(audioDest);
      src.start(startAt);
    }

    const sfxBuf = sfxBuffers.get(shot.id);
    if (sfxBuf) {
      const src = audioCtx.createBufferSource();
      const g = audioCtx.createGain();
      src.buffer = sfxBuf;
      g.gain.value = shot.sfx.volume;
      src.connect(g);
      g.connect(audioDest);
      src.start(startAt);
    } else {
      scheduleProceduralSfxToDest(
        audioCtx,
        audioDest,
        shot.sfx.preset,
        startAt,
        shot.duration,
        shot.sfx.volume
      );
    }
    audioCursor += shot.duration;
  }

  recorder.start();

  let renderedFrames = 0;
  for (const shot of project.shots) {
    const img = images.get(shot.id);
    const vid = videos.get(shot.id);
    if (vid) {
      vid.currentTime = 0;
      void vid.play().catch(() => {});
    }

    const shotFrames = Math.max(1, Math.round(shot.duration * fps));
    const cssFilter = buildCssFilter(shot.grade);
    const lutTint = LUT_PRESET_INFO[shot.grade.lut]?.tintOverlay || 'rgba(0,0,0,0)';

    for (let f = 0; f < shotFrames; f++) {
      const progress = f / Math.max(1, shotFrames - 1);
      const motion = computeMotionTransform(shot.cameraMotion, progress);

      ctx.save();
      ctx.fillStyle = '#08090B';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const source = vid || img;
      if (source) {
        const totalScale = shot.transform.scale * (vid ? 1 : motion.scale);
        const drawW = canvas.width * totalScale;
        const drawH = canvas.height * totalScale;
        const dx =
          (canvas.width - drawW) / 2 +
          (shot.transform.offsetX / 100 + (vid ? 0 : motion.tx)) * canvas.width;
        const dy =
          (canvas.height - drawH) / 2 +
          (shot.transform.offsetY / 100 + (vid ? 0 : motion.ty)) * canvas.height;

        ctx.filter = cssFilter;
        if (shot.transform.flipX) {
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

      if (shot.transition === 'fade-black' && f < 14) {
        ctx.fillStyle = `rgba(0,0,0,${1 - f / 14})`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      if (options.burnSubtitles && shot.subtitle.trim()) {
        ctx.save();
        ctx.font = '600 22px Inter, sans-serif';
        ctx.textAlign = 'center';
        const text = shot.subtitle.trim();
        const maxWidth = canvas.width * 0.8;
        const y = canvas.height - (shot.grade.letterbox ? canvas.height * 0.14 : 48);
        ctx.fillStyle = 'rgba(8, 10, 14, 0.76)';
        const metrics = ctx.measureText(text);
        const pillW = Math.min(maxWidth, metrics.width) + 34;
        ctx.fillRect(canvas.width / 2 - pillW / 2, y - 27, pillW, 38);
        ctx.fillStyle = '#F4F6F8';
        ctx.fillText(text, canvas.width / 2, y, maxWidth);
        ctx.restore();
      }

      renderedFrames++;
      options.onProgress?.(Math.min(99, Math.round((renderedFrames / totalFrames) * 100)));
      await new Promise((r) => setTimeout(r, Math.round(1000 / fps)));
    }

    if (vid) vid.pause();
  }

  recorder.stop();
  const webmBlob = await donePromise;
  void audioCtx.close().catch(() => {});
  options.onProgress?.(100);

  const slug =
    project.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'shotroom-film';
  downloadBlob(webmBlob, `${slug}.webm`);
}

export function exportFountainScript(project: FilmProject): void {
  const slug =
    project.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'screenplay';
  const blob = new Blob([project.scriptText], { type: 'text/plain;charset=utf-8' });
  downloadBlob(blob, `${slug}.fountain`);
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

  const slug =
    project.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'subtitles';
  const blob = new Blob([blocks.join('\n')], { type: 'text/plain;charset=utf-8' });
  downloadBlob(blob, `${slug}.srt`);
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

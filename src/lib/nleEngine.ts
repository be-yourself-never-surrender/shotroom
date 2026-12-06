import type {
  CameraMotion,
  KeyframeEasing,
  OverlayItem,
  Shot,
  ShotKeyframes,
} from '../types/studio';

export interface EvaluatedFraming {
  scale: number;
  offsetX: number; // percentage (-40..40)
  offsetY: number; // percentage (-40..40)
  flipX: boolean;
}

function applyEasing(t: number, easing: KeyframeEasing): number {
  const p = Math.max(0, Math.min(1, t));
  if (easing === 'linear') return p;
  if (easing === 'punch') {
    // Fast initial punch zoom that settles gently
    return 1 - Math.pow(1 - p, 3);
  }
  // Smooth ease-in-out cubic
  return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
}

function evaluatePresetMotion(motion: CameraMotion, progress: number) {
  const p = Math.max(0, Math.min(1, progress));
  switch (motion) {
    case 'push-in':
      return { scale: 1 + p * 0.09, tx: 0, ty: 0 };
    case 'pull-out':
      return { scale: 1.09 - p * 0.09, tx: 0, ty: 0 };
    case 'pan-left':
      return { scale: 1.08, tx: (0.5 - p) * 5.5, ty: 0 };
    case 'pan-right':
      return { scale: 1.08, tx: (p - 0.5) * 5.5, ty: 0 };
    case 'tilt-up':
      return { scale: 1.08, tx: 0, ty: (0.5 - p) * 4.5 };
    case 'handheld':
      return {
        scale: 1.05,
        tx: Math.sin(p * Math.PI * 3) * 1.15,
        ty: Math.cos(p * Math.PI * 2.5) * 0.85,
      };
    default:
      return { scale: 1, tx: 0, ty: 0 };
  }
}

/**
 * Single source of truth for framing math used by BOTH Edit Monitor preview and MP4/WebM export.
 * Priority: When ShotKeyframes.enabled is true, start->end keyframes drive scale/pan cleanly
 * without conflicting with generic cameraMotion presets.
 */
export function evaluateShotFraming(
  shot: Shot,
  progress: number,
  animateMotion: boolean
): EvaluatedFraming {
  const kf = shot.keyframes;
  if (kf && kf.enabled) {
    const eased = applyEasing(progress, kf.easing);
    return {
      scale: kf.startScale + (kf.endScale - kf.startScale) * eased,
      offsetX: kf.startX + (kf.endX - kf.startX) * eased,
      offsetY: kf.startY + (kf.endY - kf.startY) * eased,
      flipX: shot.transform.flipX,
    };
  }

  const base = shot.transform;
  if (!animateMotion || shot.mediaType === 'video') {
    return {
      scale: base.scale,
      offsetX: base.offsetX,
      offsetY: base.offsetY,
      flipX: base.flipX,
    };
  }

  const m = evaluatePresetMotion(shot.cameraMotion, progress);
  return {
    scale: base.scale * m.scale,
    offsetX: base.offsetX + m.tx,
    offsetY: base.offsetY + m.ty,
    flipX: base.flipX,
  };
}

export const KEYFRAME_PRESETS: {
  id: string;
  label: string;
  config: ShotKeyframes;
}[] = [
  {
    id: 'slow-push',
    label: 'Slow Push In',
    config: {
      enabled: true,
      startScale: 1.0,
      startX: 0,
      startY: 0,
      endScale: 1.18,
      endX: 0,
      endY: -2,
      easing: 'ease-in-out',
    },
  },
  {
    id: 'punch-zoom',
    label: 'CapCut Punch Zoom',
    config: {
      enabled: true,
      startScale: 1.0,
      startX: 0,
      startY: 0,
      endScale: 1.28,
      endX: 0,
      endY: -3,
      easing: 'punch',
    },
  },
  {
    id: 'smooth-pull',
    label: 'Reveal Pull Out',
    config: {
      enabled: true,
      startScale: 1.24,
      startX: 0,
      startY: -2,
      endScale: 1.0,
      endX: 0,
      endY: 0,
      easing: 'ease-in-out',
    },
  },
  {
    id: 'pan-sweep',
    label: 'Cinematic Pan L -> R',
    config: {
      enabled: true,
      startScale: 1.16,
      startX: -7,
      startY: 0,
      endScale: 1.16,
      endX: 7,
      endY: 0,
      easing: 'linear',
    },
  },
];

export interface KaraokeCaptionState {
  words: string[];
  activeWordIndex: number;
}

/**
 * Splits a shot's subtitle into crisp readable karaoke pages so CapCut-style word highlight
 * stays identical between live Edit Monitor playback and MP4/WebM export.
 */
export function computeKaraokeState(
  subtitle: string,
  progress: number,
  maxWordsPerPage = 7
): KaraokeCaptionState {
  const allWords = subtitle.trim().split(/\s+/).filter(Boolean);
  if (allWords.length === 0) return { words: [], activeWordIndex: -1 };

  const clamped = Math.max(0, Math.min(0.9999, progress));
  const globalIndex = Math.floor(clamped * allWords.length);

  if (allWords.length <= maxWordsPerPage) {
    return { words: allWords, activeWordIndex: globalIndex };
  }

  const pageIndex = Math.floor(globalIndex / maxWordsPerPage);
  const start = pageIndex * maxWordsPerPage;
  const pageWords = allWords.slice(start, start + maxWordsPerPage);
  return {
    words: pageWords,
    activeWordIndex: globalIndex - start,
  };
}

export interface DuckingSegment {
  shotId: string;
  start: number;
  end: number;
}

/**
 * Computes exact timeline spans where A1 Voice is active so A3 Music auto-ducks smoothly
 * in live preview, visual timeline envelope, and exported MP4/WebM audio mix.
 */
export function computeBgmDuckingSegments(
  shots: Shot[],
  voiceEnabled: boolean
): DuckingSegment[] {
  if (!voiceEnabled) return [];
  const segs: DuckingSegment[] = [];
  let cursor = 0;
  for (const s of shots) {
    const start = cursor;
    const end = cursor + s.duration;
    if (s.voice.text.trim().length > 0 || Boolean(s.voice.audioUrl)) {
      segs.push({ shotId: s.id, start, end });
    }
    cursor = end;
  }
  return segs;
}

/**
 * Decodes real audio blobs/URLs (MP3, WAV, WebM, TTS audio) into normalized waveform peak bars (12..96)
 * with in-memory caching so Timeline clips display true audio dynamics without re-decoding.
 */
const waveformPeakCache = new Map<string, number[]>();

export async function extractAudioPeaks(
  audioUrl: string,
  buckets = 72
): Promise<number[] | null> {
  if (!audioUrl) return null;
  const cacheKey = `${audioUrl.slice(0, 120)}::${buckets}`;
  const cached = waveformPeakCache.get(cacheKey);
  if (cached) return cached;

  try {
    const res = await fetch(audioUrl);
    const arrayBuf = await res.arrayBuffer();
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    try {
      const audioBuf = await ctx.decodeAudioData(arrayBuf.slice(0));
      const ch0 = audioBuf.getChannelData(0);
      const step = Math.max(1, Math.floor(ch0.length / buckets));
      const rawPeaks: number[] = [];
      let maxPeak = 0.001;

      for (let i = 0; i < buckets; i++) {
        const start = i * step;
        const end = Math.min(ch0.length, start + step);
        let peak = 0;
        const stride = Math.max(1, Math.floor((end - start) / 48));
        for (let j = start; j < end; j += stride) {
          const v = Math.abs(ch0[j]);
          if (v > peak) peak = v;
        }
        rawPeaks.push(peak);
        if (peak > maxPeak) maxPeak = peak;
      }

      const normalized = rawPeaks.map((p) =>
        Math.round(14 + Math.min(1, p / maxPeak) * 82)
      );
      waveformPeakCache.set(cacheKey, normalized);
      return normalized;
    } finally {
      void ctx.close().catch(() => {});
    }
  } catch {
    return null;
  }
}

export const OVERLAY_TEMPLATE_PRESETS: {
  label: string;
  kind: OverlayItem['kind'];
  text: string;
  accentColor: string;
  x: number;
  y: number;
}[] = [
  {
    label: 'Keranjang Kuning CTA',
    kind: 'badge',
    text: 'CEK KERANJANG KUNING',
    accentColor: '#E5A93B',
    x: 50,
    y: 78,
  },
  {
    label: 'Promo Discount Tag',
    kind: 'badge',
    text: 'DISKON 50% HARI INI',
    accentColor: '#E5484D',
    x: 24,
    y: 16,
  },
  {
    label: 'Honest Review Pill',
    kind: 'badge',
    text: 'REAL TESTIMONI',
    accentColor: '#34B37E',
    x: 78,
    y: 16,
  },
  {
    label: 'Cinema Chapter Callout',
    kind: 'text-callout',
    text: 'CHAPTER 01 - MIDNIGHT',
    accentColor: '#7CC2F5',
    x: 24,
    y: 82,
  },
  {
    label: 'REC 4K Viewfinder',
    kind: 'text-callout',
    text: 'REC 4K 24FPS',
    accentColor: '#E5484D',
    x: 84,
    y: 12,
  },
];

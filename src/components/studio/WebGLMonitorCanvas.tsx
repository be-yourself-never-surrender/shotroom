import React, { useEffect, useRef, useState } from 'react';
import type { ColorGrade } from '../../types/studio';
import { CinemaWebGLGrader } from '../../lib/webglGrade';

interface WebGLMonitorCanvasProps {
  mediaUrl: string;
  mediaType: 'image' | 'video';
  alt: string;
  grade: ColorGrade;
  cssFilter: string;
  isPlaying: boolean;
  localTimeSec: number;
  playbackRate: number;
  gpuEnabled: boolean;
  onGpuActiveChange?: (active: boolean) => void;
}

/**
 * Hardware-accelerated WebGL2 Cinema Color Monitor backed by src/shaders/cinemaGrade.frag.glsl.
 * Also performs frame-accurate <video> playhead synchronization when scrubbing, stepping, or playing.
 * Automatically falls back to CSS grading when WebGL2 is disabled, unsupported, or CORS-restricted.
 */
export const WebGLMonitorCanvas: React.FC<WebGLMonitorCanvasProps> = ({
  mediaUrl,
  mediaType,
  alt,
  grade,
  cssFilter,
  isPlaying,
  localTimeSec,
  playbackRate,
  gpuEnabled,
  onGpuActiveChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const graderRef = useRef<CinemaWebGLGrader | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imageReadySeq, setImageReadySeq] = useState(0);
  const [webglReady, setWebglReady] = useState(false);
  const [gpuRendered, setGpuRendered] = useState(false);
  const [videoCorsFallback, setVideoCorsFallback] = useState(false);

  useEffect(() => {
    setVideoCorsFallback(false);
  }, [mediaUrl, mediaType]);

  // Initialize / dispose WebGL2 shader pipeline
  useEffect(() => {
    if (!gpuEnabled) {
      graderRef.current?.dispose();
      graderRef.current = null;
      setWebglReady(false);
      setGpuRendered(false);
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const grader = new CinemaWebGLGrader(canvas);
    if (grader.isReady()) {
      graderRef.current = grader;
      setWebglReady(true);
    } else {
      grader.dispose();
      graderRef.current = null;
      setWebglReady(false);
      setGpuRendered(false);
    }

    return () => {
      grader.dispose();
      graderRef.current = null;
    };
  }, [gpuEnabled]);

  useEffect(() => {
    onGpuActiveChange?.(gpuEnabled && webglReady && gpuRendered);
  }, [gpuEnabled, webglReady, gpuRendered, onGpuActiveChange]);

  // Load image source into HTMLImageElement for WebGL2 texture uploads
  useEffect(() => {
    if (mediaType !== 'image' || !mediaUrl) {
      imgRef.current = null;
      return;
    }
    let cancelled = false;
    const img = new Image();
    if (!mediaUrl.startsWith('data:') && !mediaUrl.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      if (cancelled) return;
      imgRef.current = img;
      setImageReadySeq((s) => s + 1);
    };
    img.onerror = () => {
      if (cancelled) return;
      imgRef.current = null;
      setGpuRendered(false);
    };
    img.src = mediaUrl;
    return () => {
      cancelled = true;
    };
  }, [mediaUrl, mediaType]);

  // Frame-accurate <video> scrub & playback synchronization
  useEffect(() => {
    if (mediaType !== 'video') return;
    const vid = videoRef.current;
    if (!vid) return;

    const rate = Math.max(0.5, Math.min(2, playbackRate || 1));
    if (Math.abs(vid.playbackRate - rate) > 0.01) {
      vid.playbackRate = rate;
    }

    const dur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 0;
    const desiredTime = dur > 0 ? (localTimeSec * rate) % dur : localTimeSec * rate;

    if (isPlaying) {
      if (dur > 0 && Math.abs(vid.currentTime - desiredTime) > 0.28) {
        try {
          vid.currentTime = desiredTime;
        } catch {
          // Ignore seek while metadata is still loading
        }
      }
      if (vid.paused) {
        void vid.play().catch(() => {});
      }
    } else {
      if (!vid.paused) {
        vid.pause();
      }
      if (vid.readyState >= 1 && Math.abs(vid.currentTime - desiredTime) > 0.03) {
        try {
          vid.currentTime = Math.max(0, desiredTime);
        } catch {
          // Ignore unseekable media
        }
      }
    }
  }, [mediaType, mediaUrl, isPlaying, localTimeSec, playbackRate]);

  // Render image frames via WebGL2 GLSL shader (plus subtle organic 24fps film grain tick when playing)
  useEffect(() => {
    if (!gpuEnabled || !webglReady || mediaType !== 'image') return;
    const canvas = canvasRef.current;
    const grader = graderRef.current;
    const img = imgRef.current;
    if (!canvas || !grader || !img || img.naturalWidth === 0) return;

    const maxSide = 1600;
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const targetW = Math.max(2, Math.round(img.naturalWidth * scale));
    const targetH = Math.max(2, Math.round(img.naturalHeight * scale));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ok = grader.render(img, grade, localTimeSec);
    setGpuRendered(ok);

    if (!ok || !isPlaying || grade.grain <= 0) return;
    let rafId = 0;
    let lastDraw = 0;
    const tick = (now: number) => {
      if (now - lastDraw >= 42) {
        lastDraw = now;
        grader.render(img, grade, now * 0.001);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [gpuEnabled, webglReady, mediaType, imageReadySeq, grade, isPlaying, localTimeSec]);

  // Render live video frames through WebGL2 GLSL shader
  useEffect(() => {
    if (!gpuEnabled || !webglReady || mediaType !== 'video') return;
    const canvas = canvasRef.current;
    const grader = graderRef.current;
    const vid = videoRef.current;
    if (!canvas || !grader || !vid) return;

    let rafId = 0;
    let cancelled = false;

    const drawVideoFrame = () => {
      if (cancelled) return;
      if (vid.readyState >= 2 && vid.videoWidth > 0 && vid.videoHeight > 0) {
        const maxSide = 1600;
        const scale = Math.min(1, maxSide / Math.max(vid.videoWidth, vid.videoHeight));
        const targetW = Math.max(2, Math.round(vid.videoWidth * scale));
        const targetH = Math.max(2, Math.round(vid.videoHeight * scale));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ok = grader.render(vid, grade, vid.currentTime || localTimeSec);
        setGpuRendered(ok);
      }
      if (isPlaying) {
        rafId = window.requestAnimationFrame(drawVideoFrame);
      }
    };

    const onVideoFrameReady = () => drawVideoFrame();
    vid.addEventListener('loadeddata', onVideoFrameReady);
    vid.addEventListener('seeked', onVideoFrameReady);
    drawVideoFrame();

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      vid.removeEventListener('loadeddata', onVideoFrameReady);
      vid.removeEventListener('seeked', onVideoFrameReady);
    };
  }, [gpuEnabled, webglReady, mediaType, mediaUrl, grade, isPlaying, localTimeSec]);

  const showGpuCanvas = gpuEnabled && webglReady && gpuRendered && !(mediaType === 'video' && videoCorsFallback);

  return (
    <div className="relative w-full h-full">
      {mediaType === 'video' ? (
        <video
          key={`${mediaUrl}-${videoCorsFallback ? 'nocors' : 'cors'}`}
          ref={videoRef}
          src={mediaUrl}
          crossOrigin={
            videoCorsFallback || mediaUrl.startsWith('data:') || mediaUrl.startsWith('blob:')
              ? undefined
              : 'anonymous'
          }
          onError={() => {
            if (!videoCorsFallback && !mediaUrl.startsWith('data:') && !mediaUrl.startsWith('blob:')) {
              setVideoCorsFallback(true);
              setGpuRendered(false);
            }
          }}
          muted={!isPlaying}
          loop
          playsInline
          preload="auto"
          style={{ filter: showGpuCanvas ? 'none' : cssFilter }}
          className={`w-full h-full object-cover pointer-events-none ${
            showGpuCanvas ? 'opacity-0 absolute inset-0' : 'opacity-100'
          }`}
        />
      ) : (
        <img
          src={mediaUrl}
          alt={alt}
          style={{ filter: cssFilter }}
          className={`w-full h-full object-cover pointer-events-none ${
            showGpuCanvas ? 'opacity-0 absolute inset-0' : 'opacity-100'
          }`}
          draggable={false}
        />
      )}

      {gpuEnabled && (
        <canvas
          ref={canvasRef}
          className={`w-full h-full object-cover pointer-events-none transition-opacity duration-100 ${
            showGpuCanvas ? 'opacity-100 relative z-[1]' : 'opacity-0 absolute inset-0'
          }`}
        />
      )}
    </div>
  );
};

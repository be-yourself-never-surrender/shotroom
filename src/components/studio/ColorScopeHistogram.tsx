import React, { useEffect, useRef, useState } from 'react';
import type { ColorGrade } from '../../types/studio';
import { buildCssFilter, LUT_PRESET_INFO } from '../../lib/continuityEngine';

interface ColorScopeHistogramProps {
  mediaUrl: string;
  mediaType: 'image' | 'video';
  grade: ColorGrade;
}

type ScopeMode = 'rgb' | 'luma' | 'parade';

interface ScopeTelemetry {
  meanIre: number;
  peakIre: number;
  clipPct: number;
  crushedPct: number;
  sampled: boolean;
}

/**
 * Live Rec.709 RGB Histogram / Luma / RGB Parade Color Scope for the Inspector Grade tab.
 * Samples the active shot frame through the current LUT & grading curve on an offscreen canvas.
 */
export const ColorScopeHistogram: React.FC<ColorScopeHistogramProps> = ({
  mediaUrl,
  mediaType,
  grade,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<ScopeMode>('rgb');
  const [telemetry, setTelemetry] = useState<ScopeTelemetry>({
    meanIre: 0,
    peakIre: 0,
    clipPct: 0,
    crushedPct: 0,
    sampled: false,
  });

  useEffect(() => {
    const scopeCanvas = canvasRef.current;
    if (!scopeCanvas || !mediaUrl) return;

    let cancelled = false;

    const analyzeAndDraw = (source: HTMLImageElement | HTMLVideoElement, srcW: number, srcH: number) => {
      if (cancelled || srcW === 0 || srcH === 0) return;
      const sampleW = 192;
      const sampleH = 108;
      const off = document.createElement('canvas');
      off.width = sampleW;
      off.height = sampleH;
      const octx = off.getContext('2d', { willReadFrequently: true });
      if (!octx) return;

      try {
        octx.filter = buildCssFilter(grade);
        octx.drawImage(source, 0, 0, sampleW, sampleH);
        octx.filter = 'none';

        const tint = LUT_PRESET_INFO[grade.lut]?.tintOverlay;
        if (tint && tint !== 'rgba(0,0,0,0)') {
          octx.fillStyle = tint;
          octx.fillRect(0, 0, sampleW, sampleH);
        }

        const pixels = octx.getImageData(0, 0, sampleW, sampleH).data;
        const binsR = new Uint32Array(256);
        const binsG = new Uint32Array(256);
        const binsB = new Uint32Array(256);
        const binsY = new Uint32Array(256);

        let totalLuma = 0;
        let maxLuma = 0;
        let clipped = 0;
        let crushed = 0;
        const count = sampleW * sampleH;

        for (let i = 0; i < pixels.length; i += 4) {
          const r = pixels[i];
          const g = pixels[i + 1];
          const b = pixels[i + 2];
          const y = Math.min(255, Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b));
          binsR[r]++;
          binsG[g]++;
          binsB[b]++;
          binsY[y]++;
          totalLuma += y;
          if (y > maxLuma) maxLuma = y;
          if (r >= 252 || g >= 252 || b >= 252) clipped++;
          if (y <= 6) crushed++;
        }

        setTelemetry({
          meanIre: Math.round((totalLuma / count / 255) * 100),
          peakIre: Math.round((maxLuma / 255) * 100),
          clipPct: Math.round((clipped / count) * 1000) / 10,
          crushedPct: Math.round((crushed / count) * 1000) / 10,
          sampled: true,
        });

        const ctx = scopeCanvas.getContext('2d');
        if (!ctx) return;
        const W = scopeCanvas.width;
        const H = scopeCanvas.height;

        ctx.clearRect(0, 0, W, H);
        ctx.fillStyle = '#07090D';
        ctx.fillRect(0, 0, W, H);

        // IRE graticule lines (25 / 50 / 75 IRE)
        ctx.strokeStyle = 'rgba(255,255,255,0.06)';
        ctx.lineWidth = 1;
        for (let q = 1; q <= 3; q++) {
          const yLine = Math.round((H * q) / 4) + 0.5;
          ctx.beginPath();
          ctx.moveTo(0, yLine);
          ctx.lineTo(W, yLine);
          ctx.stroke();

          const xLine = Math.round((W * q) / 4) + 0.5;
          ctx.beginPath();
          ctx.moveTo(xLine, 0);
          ctx.lineTo(xLine, H);
          ctx.stroke();
        }

        const drawCurve = (
          bins: Uint32Array,
          stroke: string,
          fill: string,
          xOffset: number,
          width: number
        ) => {
          // Ignore absolute 0/255 spikes slightly so midtone distribution remains readable
          let peak = 1;
          for (let i = 2; i < 254; i++) {
            if (bins[i] > peak) peak = bins[i];
          }
          peak = Math.max(peak, Math.round(count * 0.008));

          ctx.beginPath();
          ctx.moveTo(xOffset, H);
          for (let i = 0; i < 256; i++) {
            const x = xOffset + (i / 255) * width;
            const norm = Math.min(1, bins[i] / peak);
            const y = H - norm * (H - 8) - 2;
            ctx.lineTo(x, y);
          }
          ctx.lineTo(xOffset + width, H);
          ctx.closePath();
          ctx.fillStyle = fill;
          ctx.fill();

          ctx.beginPath();
          for (let i = 0; i < 256; i++) {
            const x = xOffset + (i / 255) * width;
            const norm = Math.min(1, bins[i] / peak);
            const y = H - norm * (H - 8) - 2;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = stroke;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        };

        if (mode === 'luma') {
          drawCurve(binsY, 'rgba(232, 236, 244, 0.92)', 'rgba(229, 169, 59, 0.22)', 0, W);
        } else if (mode === 'parade') {
          const segW = W / 3;
          drawCurve(binsR, 'rgba(248, 102, 102, 0.92)', 'rgba(248, 102, 102, 0.22)', 0, segW - 2);
          drawCurve(binsG, 'rgba(72, 214, 146, 0.92)', 'rgba(72, 214, 146, 0.22)', segW + 1, segW - 2);
          drawCurve(binsB, 'rgba(94, 168, 255, 0.92)', 'rgba(94, 168, 255, 0.22)', segW * 2 + 2, segW - 2);
        } else {
          ctx.globalCompositeOperation = 'screen';
          drawCurve(binsR, 'rgba(248, 102, 102, 0.88)', 'rgba(248, 102, 102, 0.22)', 0, W);
          drawCurve(binsG, 'rgba(72, 214, 146, 0.88)', 'rgba(72, 214, 146, 0.20)', 0, W);
          drawCurve(binsB, 'rgba(94, 168, 255, 0.88)', 'rgba(94, 168, 255, 0.22)', 0, W);
          ctx.globalCompositeOperation = 'source-over';
          drawCurve(binsY, 'rgba(255, 255, 255, 0.35)', 'rgba(255, 255, 255, 0.03)', 0, W);
        }
      } catch {
        setTelemetry((prev) => ({ ...prev, sampled: false }));
      }
    };

    if (mediaType === 'video') {
      const vid = document.createElement('video');
      if (!mediaUrl.startsWith('data:') && !mediaUrl.startsWith('blob:')) {
        vid.crossOrigin = 'anonymous';
      }
      vid.muted = true;
      vid.playsInline = true;
      vid.onloadeddata = () => {
        analyzeAndDraw(vid, vid.videoWidth, vid.videoHeight);
      };
      vid.src = mediaUrl;
    } else {
      const img = new Image();
      if (!mediaUrl.startsWith('data:') && !mediaUrl.startsWith('blob:')) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => {
        analyzeAndDraw(img, img.naturalWidth, img.naturalHeight);
      };
      img.src = mediaUrl;
    }

    return () => {
      cancelled = true;
    };
  }, [mediaUrl, mediaType, grade, mode]);

  return (
    <div className="p-2.5 rounded-md bg-[#0E1117] border border-white/[0.08] space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#34B37E]" />
          <span className="font-mono text-[10px] font-semibold tracking-wider uppercase text-[#DCE1EA]">
            Rec.709 Scope
          </span>
        </div>
        <div className="flex items-center gap-0.5 bg-black/50 p-0.5 rounded border border-white/[0.06]">
          {(['rgb', 'luma', 'parade'] as ScopeMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`px-1.5 py-0.5 rounded font-mono text-[9px] uppercase transition-colors ${
                mode === m
                  ? 'bg-[#E5A93B]/20 text-[#F5CB74]'
                  : 'text-[#778090] hover:text-white'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div className="relative rounded overflow-hidden border border-white/[0.07] bg-[#07090D]">
        <canvas ref={canvasRef} width={276} height={84} className="w-full h-[84px] block" />
        <div className="absolute top-1 left-1.5 font-mono text-[8.5px] text-white/35 pointer-events-none">
          100 IRE
        </div>
        <div className="absolute bottom-1 left-1.5 font-mono text-[8.5px] text-white/35 pointer-events-none">
          0 IRE
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1.5 font-mono text-[9.5px] text-center">
        <div className="py-1 rounded bg-black/40 border border-white/[0.05]">
          <div className="text-[#6F7888] text-[8.5px]">MEAN</div>
          <div className="text-[#E4E8F0]">{telemetry.sampled ? `${telemetry.meanIre} IRE` : '--'}</div>
        </div>
        <div className="py-1 rounded bg-black/40 border border-white/[0.05]">
          <div className="text-[#6F7888] text-[8.5px]">PEAK</div>
          <div className={telemetry.peakIre >= 98 ? 'text-[#FF8A8E]' : 'text-[#E5A93B]'}>
            {telemetry.sampled ? `${telemetry.peakIre} IRE` : '--'}
          </div>
        </div>
        <div className="py-1 rounded bg-black/40 border border-white/[0.05]">
          <div className="text-[#6F7888] text-[8.5px]">CLIP</div>
          <div className={telemetry.clipPct > 4 ? 'text-[#FF8A8E]' : 'text-[#6EE2AF]'}>
            {telemetry.sampled ? `${telemetry.clipPct}%` : '--'}
          </div>
        </div>
      </div>
    </div>
  );
};

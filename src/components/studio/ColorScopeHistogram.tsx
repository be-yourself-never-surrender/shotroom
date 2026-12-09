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
 * Calibrated Rec.709 RGB Histogram / Luma / RGB Parade Scope with dedicated left IRE axis
 * (zero overlapping labels) inspired by DaVinci Resolve & Baselight grading scopes.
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
        ctx.fillStyle = '#0B0B0D';
        ctx.fillRect(0, 0, W, H);

        // Subtle calibrated 25 / 50 / 75 IRE horizontal & vertical graticules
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
          let peak = 1;
          for (let i = 3; i < 253; i++) {
            if (bins[i] > peak) peak = bins[i];
          }
          peak = Math.max(peak, Math.round(count * 0.01));

          ctx.beginPath();
          ctx.moveTo(xOffset, H);
          for (let i = 0; i < 256; i++) {
            const x = xOffset + (i / 255) * width;
            const norm = Math.min(1, bins[i] / peak);
            const y = H - norm * (H - 6) - 1;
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
            const y = H - norm * (H - 6) - 1;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = stroke;
          ctx.lineWidth = 1.15;
          ctx.stroke();
        };

        if (mode === 'luma') {
          drawCurve(binsY, 'rgba(232, 232, 236, 0.92)', 'rgba(232, 232, 236, 0.14)', 0, W);
        } else if (mode === 'parade') {
          const segW = W / 3;
          drawCurve(binsR, 'rgba(224, 96, 96, 0.9)', 'rgba(224, 96, 96, 0.18)', 0, segW - 2);
          drawCurve(binsG, 'rgba(84, 192, 134, 0.9)', 'rgba(84, 192, 134, 0.18)', segW + 1, segW - 2);
          drawCurve(binsB, 'rgba(92, 154, 232, 0.9)', 'rgba(92, 154, 232, 0.18)', segW * 2 + 2, segW - 2);
        } else {
          ctx.globalCompositeOperation = 'screen';
          drawCurve(binsR, 'rgba(224, 96, 96, 0.85)', 'rgba(224, 96, 96, 0.18)', 0, W);
          drawCurve(binsG, 'rgba(84, 192, 134, 0.85)', 'rgba(84, 192, 134, 0.16)', 0, W);
          drawCurve(binsB, 'rgba(92, 154, 232, 0.85)', 'rgba(92, 154, 232, 0.18)', 0, W);
          ctx.globalCompositeOperation = 'source-over';
          drawCurve(binsY, 'rgba(255, 255, 255, 0.28)', 'rgba(255, 255, 255, 0.02)', 0, W);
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
    <div className="space-y-2 pb-3 border-b border-[#232327]">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-[#DFDFE4]">Rec.709 Histogram</span>
        <div className="flex items-center gap-2">
          {(['rgb', 'luma', 'parade'] as ScopeMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`sr-tabular text-[9.5px] uppercase tracking-wider transition-colors ${
                mode === m ? 'text-[#ECECEF] font-semibold' : 'text-[#63636C] hover:text-[#B4B4BC]'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* Dedicated left IRE Y-axis column cleanly separated from waveform curves */}
      <div className="flex items-stretch gap-1.5">
        <div className="w-5 shrink-0 flex flex-col justify-between py-0.5 text-right sr-tabular text-[8.5px] text-[#5C5C65] select-none">
          <span>100</span>
          <span>50</span>
          <span>0</span>
        </div>
        <div className="flex-1 sr-scope-canvas-well">
          <canvas ref={canvasRef} width={256} height={88} className="w-full h-[88px] block" />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1.5 sr-tabular text-[9.5px] pl-6">
        <div className="flex items-center justify-between px-2 py-1 sr-scope-metric">
          <span className="text-[#666670]">AVG</span>
          <span className="text-[#D4D4DA]">{telemetry.sampled ? `${telemetry.meanIre}` : '--'}</span>
        </div>
        <div className="flex items-center justify-between px-2 py-1 sr-scope-metric">
          <span className="text-[#666670]">PK</span>
          <span className={telemetry.peakIre >= 98 ? 'text-[#E06C6C]' : 'text-[#ECECEF]'}>
            {telemetry.sampled ? `${telemetry.peakIre}` : '--'}
          </span>
        </div>
        <div className="flex items-center justify-between px-2 py-1 sr-scope-metric">
          <span className="text-[#666670]">CLIP</span>
          <span className={telemetry.clipPct > 4 ? 'text-[#E06C6C]' : 'text-[#9A9AA2]'}>
            {telemetry.sampled ? `${telemetry.clipPct}%` : '--'}
          </span>
        </div>
      </div>
    </div>
  );
};

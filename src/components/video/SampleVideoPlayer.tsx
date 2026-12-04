import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Maximize2, X } from 'lucide-react';
import type { DemoSequenceType, VideoVisualKey } from '../../data/videoEditingData';
import { VIDEO_VISUAL_ASSETS } from './videoVisualAssets';

interface SampleVideoPlayerProps {
  title: string;
  durationSec: number;
  aspect: '16:9' | '9:16';
  sequenceType: DemoSequenceType;
  visualKey: VideoVisualKey;
  processSteps: string[];
  autoPlayPreview?: boolean;
  compact?: boolean;
}

function formatTimecode(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const SampleVideoPlayer: React.FC<SampleVideoPlayerProps> = ({
  title,
  durationSec,
  aspect,
  sequenceType,
  visualKey,
  processSteps,
  autoPlayPreview = false,
  compact = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const [imageReady, setImageReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(autoPlayPreview);
  const [progress, setProgress] = useState(autoPlayPreview ? 0 : 0.42);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  const imgSrc = VIDEO_VISUAL_ASSETS[visualKey];

  useEffect(() => {
    const img = new Image();
    img.src = imgSrc;
    img.onload = () => {
      imageRef.current = img;
      setImageReady(true);
    };
    return () => {
      imageRef.current = null;
    };
  }, [imgSrc]);

  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      setProgress((prev) => {
        const next = prev + dt / durationSec;
        return next >= 1 ? 0 : next;
      });
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, durationSec]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const img = imageRef.current;
    const p = progress;
    const stepCount = Math.max(1, processSteps.length);
    const activeStageIdx = Math.min(stepCount - 1, Math.floor(p * stepCount));
    const stageLabel = processSteps[activeStageIdx] || 'Final Master';

    // Base motion parameters vary by editing sequence type
    let zoom = 1 + p * 0.08;
    let shakeX = 0;
    let shakeY = 0;
    let filterStr = 'none';
    let wipePos = 1;

    if (sequenceType === 'raw-to-cinema') {
      if (p < 0.25) {
        shakeX = Math.sin(p * 110) * 6;
        shakeY = Math.cos(p * 95) * 4;
        filterStr = 'saturate(0.45) contrast(0.78) brightness(1.06)';
        zoom = 1.02;
      } else if (p < 0.55) {
        filterStr = 'saturate(0.85) contrast(0.95)';
        zoom = 1.05 + (p - 0.25) * 0.1;
      } else {
        filterStr = 'saturate(1.22) contrast(1.16) brightness(0.96)';
        zoom = 1.09 + (p - 0.55) * 0.08;
      }
    } else if (sequenceType === 'color-grade') {
      wipePos = 0.2 + ((Math.sin(p * Math.PI * 2 - Math.PI / 2) + 1) / 2) * 0.65;
    } else if (sequenceType === 'transitions') {
      const beat = (p * 4) % 1;
      if (beat > 0.82) {
        zoom = 1.18 + (beat - 0.82) * 1.4;
        filterStr = 'brightness(1.25) contrast(1.1)';
      } else {
        zoom = 1.04 + beat * 0.05;
        filterStr = 'contrast(1.12) saturate(1.15)';
      }
    } else if (sequenceType === 'slow-motion') {
      const slowCurve = p > 0.3 && p < 0.72 ? 0.02 : 0.14;
      zoom = 1.03 + p * slowCurve;
      filterStr = p > 0.3 && p < 0.72 ? 'contrast(1.15) saturate(1.1)' : 'contrast(1.05)';
    } else if (sequenceType === 'product-ad') {
      zoom = 1.02 + Math.sin(p * Math.PI) * 0.12;
      filterStr = 'contrast(1.16) saturate(1.18)';
    } else if (sequenceType === 'reel-captions') {
      zoom = p > 0.5 ? 1.12 : 1.03;
      filterStr = 'contrast(1.1) saturate(1.12)';
    } else if (sequenceType === 'audio-enhance') {
      filterStr = p > 0.45 ? 'contrast(1.12) saturate(1.12)' : 'saturate(0.75) contrast(0.92)';
    } else if (sequenceType === 'logo-animate') {
      filterStr = 'brightness(0.42) contrast(1.1)';
    } else if (sequenceType === 'green-screen') {
      wipePos = p < 0.4 ? 0 : Math.min(1, (p - 0.4) * 3.5);
      filterStr = 'contrast(1.12) saturate(1.1)';
    } else {
      filterStr = 'contrast(1.14) saturate(1.14)';
    }

    const drawCoveredImage = (
      customFilter: string,
      clipLeft = 0,
      clipWidth = w,
      extraScale = zoom
    ) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(clipLeft, 0, clipWidth, h);
      ctx.clip();

      if (img && img.complete && img.naturalWidth > 0) {
        const imgAspect = img.naturalWidth / img.naturalHeight;
        const canvasAspect = w / h;
        let drawW = w * extraScale;
        let drawH = h * extraScale;
        if (imgAspect > canvasAspect) {
          drawH = h * extraScale;
          drawW = drawH * imgAspect;
        } else {
          drawW = w * extraScale;
          drawH = drawW / imgAspect;
        }
        const dx = (w - drawW) / 2 + shakeX;
        const dy = (h - drawH) / 2 + shakeY;
        ctx.filter = customFilter;
        ctx.drawImage(img, dx, dy, drawW, drawH);
      } else {
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, '#18181b');
        grad.addColorStop(1, '#09090b');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
    };

    if (sequenceType === 'color-grade') {
      // Left: Flat Raw Log
      drawCoveredImage('saturate(0.35) contrast(0.76) brightness(1.08)', 0, w * wipePos, 1.03);
      // Right: Cinema Graded
      drawCoveredImage('saturate(1.28) contrast(1.22) brightness(0.95)', w * wipePos, w - w * wipePos, 1.03);

      // Split Divider Line
      ctx.save();
      ctx.strokeStyle = '#FF2638';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(w * wipePos, 0);
      ctx.lineTo(w * wipePos, h);
      ctx.stroke();

      ctx.font = 'bold 11px monospace';
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillRect(14, 14, 110, 22);
      ctx.fillRect(Math.max(132, w - 126), 14, 112, 22);
      ctx.fillStyle = '#d4d4d8';
      ctx.fillText('RAW LOG INPUT', 22, 29);
      ctx.fillStyle = '#FF2638';
      ctx.fillText('CINEMA GRADED', Math.max(140, w - 118), 29);
      ctx.restore();
    } else if (sequenceType === 'green-screen') {
      if (p < 0.42) {
        // Show studio chroma green screen plate
        ctx.fillStyle = '#009E3A';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(0, 0, w, h);
        drawCoveredImage('saturate(0.9) contrast(0.95)', w * 0.22, w * 0.56, 1.0);
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 2;
        ctx.strokeRect(w * 0.22, 16, w * 0.56, h - 32);
      } else {
        drawCoveredImage('contrast(1.18) saturate(1.15)', 0, w, 1.06);
      }
    } else {
      drawCoveredImage(filterStr, 0, w, zoom);
    }

    // Sequence-specific editing overlays
    if (sequenceType === 'raw-to-cinema' && p >= 0.65) {
      const barH = Math.round(h * 0.1 * Math.min(1, (p - 0.65) * 4));
      ctx.fillStyle = '#050505';
      ctx.fillRect(0, 0, w, barH);
      ctx.fillRect(0, h - barH, w, barH);
    }

    if (sequenceType === 'logo-animate') {
      const cx = w / 2;
      const cy = h / 2 - 8;
      const reveal = Math.min(1, p * 1.45);
      ctx.save();
      ctx.strokeStyle = '#FF2638';
      ctx.lineWidth = 3;
      ctx.strokeRect(cx - 88 * reveal, cy - 32 * reveal, 176 * reveal, 64 * reveal);
      ctx.globalAlpha = Math.max(0.25, reveal);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('MULTIPLEDARKNEWS', cx, cy + 7);
      ctx.font = '600 11px monospace';
      ctx.fillStyle = '#fda4af';
      ctx.fillText('PRODUCTION IDENTITY', cx, cy + 50);
      ctx.restore();
    }

    if (sequenceType === 'reel-captions') {
      const words = ['STOP', 'SCROLLING.', 'WATCH', 'THIS', 'TRANSFORMATION.'];
      const activeWordIdx = Math.floor((p * words.length * 1.4) % words.length);
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.72)';
      ctx.fillRect(16, h * 0.14, w - 32, 34);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('0-3s Hook: High-Retention Reel Cut', w / 2, h * 0.14 + 21);

      ctx.font = '800 22px sans-serif';
      const caption = words[activeWordIdx];
      const boxW = Math.min(w - 40, caption.length * 16 + 34);
      ctx.fillStyle = '#FF2638';
      ctx.fillRect((w - boxW) / 2, h * 0.64, boxW, 38);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(caption, w / 2, h * 0.64 + 26);
      ctx.restore();
    }

    if (sequenceType === 'product-ad' || sequenceType === 'business-ad') {
      ctx.save();
      ctx.fillStyle = 'rgba(8,8,8,0.78)';
      ctx.fillRect(16, h * 0.56, w - 32, 64);
      ctx.strokeStyle = '#FF2638';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(16, h * 0.56, w - 32, 64);
      ctx.fillStyle = '#fda4af';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(sequenceType === 'product-ad' ? 'OFFER CALLOUT · 15S SPOT' : 'PROBLEM -> SOLUTION -> CTA', 28, h * 0.56 + 22);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText(p > 0.7 ? 'Shop / Book Consultation Today' : 'Precision Visuals Built To Convert', 28, h * 0.56 + 46);
      ctx.restore();
    }

    if (sequenceType === 'audio-enhance') {
      ctx.save();
      const baseY = h * 0.7;
      ctx.fillStyle = 'rgba(8,8,8,0.82)';
      ctx.fillRect(16, baseY - 26, w - 32, 54);
      const bars = 36;
      const barW = (w - 56) / bars;
      for (let i = 0; i < bars; i++) {
        const cleaned = p > 0.45;
        const amp = cleaned
          ? 8 + Math.abs(Math.sin(i * 0.6 + p * 18)) * 22
          : 4 + Math.abs(Math.sin(i * 1.9 + p * 35)) * 12;
        ctx.fillStyle = cleaned ? '#10b981' : '#f59e0b';
        ctx.fillRect(28 + i * barW, baseY - amp / 2, Math.max(2, barW - 2), amp);
      }
      ctx.restore();
    }

    if (sequenceType === 'slow-motion') {
      ctx.save();
      const inSlow = p > 0.3 && p < 0.72;
      ctx.fillStyle = 'rgba(0,0,0,0.76)';
      ctx.fillRect(16, 16, 165, 24);
      ctx.fillStyle = inSlow ? '#FF2638' : '#e4e4e7';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(inSlow ? 'SPEED RAMP: 0.25x' : 'REAL TIME: 1.00x', 24, 32);
      ctx.restore();
    }

    // Bottom contrast scrim & active editorial stage indicator
    const scrim = ctx.createLinearGradient(0, h * 0.58, 0, h);
    scrim.addColorStop(0, 'rgba(8,8,8,0)');
    scrim.addColorStop(1, 'rgba(8,8,8,0.92)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, h * 0.58, w, h * 0.42);

    ctx.save();
    ctx.font = 'bold 11px monospace';
    ctx.fillStyle = '#fca5a5';
    ctx.fillText(`STAGE ${activeStageIdx + 1}/${stepCount}: ${stageLabel.toUpperCase()}`, 14, h - 16);
    ctx.restore();
  }, [progress, imageReady, sequenceType, processSteps]);

  const currentSec = progress * durationSec;
  const aspectClasses = aspect === '9:16' ? 'aspect-[9/16] max-h-[340px] mx-auto' : 'aspect-video';

  return (
    <>
      <div className="bg-[#0b0b0e] border border-[#242429] rounded-xl overflow-hidden flex flex-col">
        <div className={`relative w-full bg-black ${aspectClasses}`}>
          <canvas
            ref={canvasRef}
            width={aspect === '9:16' ? 360 : 640}
            height={aspect === '9:16' ? 640 : 360}
            className="w-full h-full object-cover block"
            aria-label={`${title} demonstration video canvas`}
          />

          <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 pointer-events-none">
            <span className="px-2 py-0.5 rounded bg-black/75 text-[10px] font-mono font-semibold text-neutral-200 border border-white/10">
              Sample Demonstration
            </span>
            <span className="px-2 py-0.5 rounded bg-black/75 text-[10px] font-mono text-neutral-300 border border-white/10 tabular-nums">
              {formatTimecode(currentSec)} / {formatTimecode(durationSec)}
            </span>
          </div>

          {!isPlaying && (
            <button
              type="button"
              onClick={() => setIsPlaying(true)}
              aria-label={`Play demonstration: ${title}`}
              className="absolute inset-0 flex items-center justify-center bg-black/25 hover:bg-black/15 transition-colors cursor-pointer group"
            >
              <span className="w-12 h-12 rounded-full bg-[#FF2638] text-white flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
                <Play className="w-5 h-5 fill-current ml-0.5" />
              </span>
            </button>
          )}
        </div>

        {/* Transport Controls */}
        <div className={`px-3 py-2.5 bg-[#121216] border-t border-[#222227] flex items-center gap-2.5 ${compact ? 'text-[11px]' : 'text-xs'}`}>
          <button
            type="button"
            onClick={() => setIsPlaying((v) => !v)}
            aria-label={isPlaying ? `Pause ${title}` : `Play ${title}`}
            className="w-8 h-8 rounded-lg bg-[#1d1d23] hover:bg-[#FF2638] text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
          </button>

          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(progress * 100)}
            onChange={(e) => {
              setIsPlaying(false);
              setProgress(Number(e.target.value) / 100);
            }}
            aria-label={`Seek timeline for ${title}`}
            className="flex-1 accent-[#FF2638] h-1.5 cursor-pointer"
          />

          <button
            type="button"
            onClick={() => {
              setProgress(0);
              setIsPlaying(true);
            }}
            aria-label={`Restart ${title}`}
            className="w-8 h-8 rounded-lg bg-[#1d1d23] hover:bg-[#2a2a33] text-neutral-300 hover:text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setIsLightboxOpen(true)}
            aria-label={`Expand ${title}`}
            className="w-8 h-8 rounded-lg bg-[#1d1d23] hover:bg-[#2a2a33] text-neutral-300 hover:text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {isLightboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <div className="bg-[#121216] border border-[#2a2a30] rounded-2xl max-w-3xl w-full p-5 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-xs font-mono text-[#FF2638] uppercase tracking-wider">
                  Sample Demonstration · {aspect} · {durationSec}s
                </div>
                <h4 className="text-lg font-bold text-white mt-0.5">{title}</h4>
              </div>
              <button
                type="button"
                onClick={() => setIsLightboxOpen(false)}
                aria-label="Close expanded preview"
                className="p-2 rounded-lg bg-[#1e1e24] hover:bg-[#2b2b34] text-neutral-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {processSteps.map((step, i) => (
                <div key={step} className="p-2.5 rounded-lg bg-[#19191f] border border-[#272730]">
                  <div className="text-[10px] font-mono text-[#FF2638] font-bold">STEP 0{i + 1}</div>
                  <div className="text-neutral-200 font-medium mt-0.5">{step}</div>
                </div>
              ))}
            </div>

            <div className="relative rounded-xl overflow-hidden border border-[#272730] aspect-video bg-black">
              <img
                src={imgSrc}
                alt={title}
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex items-end p-5">
                <div className="text-sm text-neutral-200">
                  Sequence stages: {processSteps.join(' → ')}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

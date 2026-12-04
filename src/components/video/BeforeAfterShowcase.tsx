import React, { useState } from 'react';
import { SlidersHorizontal, ArrowRight } from 'lucide-react';
import type { BeforeAfterSample } from '../../data/videoEditingData';
import { VIDEO_VISUAL_ASSETS } from './videoVisualAssets';

interface BeforeAfterShowcaseProps {
  items: BeforeAfterSample[];
  onRequestSimilar: (preset: string) => void;
}

export const BeforeAfterShowcase: React.FC<BeforeAfterShowcaseProps> = ({
  items,
  onRequestSimilar,
}) => {
  const [selectedId, setSelectedId] = useState(items[0]?.id || '');
  const [splitPercent, setSplitPercent] = useState(50);
  const [viewMode, setViewMode] = useState<'split' | 'before' | 'after'>('split');

  const activeItem = items.find((i) => i.id === selectedId) || items[0];
  if (!activeItem) return null;

  const imgSrc = VIDEO_VISUAL_ASSETS[activeItem.visualKey];
  const effectiveSplit = viewMode === 'before' ? 100 : viewMode === 'after' ? 0 : splitPercent;

  return (
    <div className="bg-[#0f0f13] border border-[#232329] rounded-2xl p-6 sm:p-8 space-y-6">
      {/* Selector Row */}
      <div className="flex flex-wrap gap-2">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setSelectedId(item.id);
              setViewMode('split');
              setSplitPercent(50);
            }}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              item.id === activeItem.id
                ? 'bg-[#FF2638] text-white'
                : 'bg-[#18181e] text-neutral-300 hover:text-white border border-[#292932]'
            }`}
          >
            {item.category}
          </button>
        ))}
      </div>

      {/* Main Comparison Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 flex flex-col gap-3">
          <div className="relative aspect-video rounded-xl overflow-hidden bg-black border border-[#2a2a32] select-none">
            {/* Edited ("After") Layer */}
            <div className="absolute inset-0">
              <img
                src={imgSrc}
                alt={`${activeItem.title} — Edited output`}
                className="w-full h-full object-cover"
                style={{
                  filter:
                    activeItem.preset === 'color-grade'
                      ? 'contrast(1.22) saturate(1.26) brightness(0.96)'
                      : activeItem.preset === 'product-ad'
                      ? 'contrast(1.2) saturate(1.18) brightness(1.02)'
                      : 'contrast(1.16) saturate(1.14)',
                }}
                referrerPolicy="no-referrer"
              />
              {activeItem.preset === 'color-grade' && (
                <>
                  <div className="absolute top-0 inset-x-0 h-[8%] bg-black" />
                  <div className="absolute bottom-0 inset-x-0 h-[8%] bg-black" />
                </>
              )}
              {activeItem.preset === 'product-ad' && (
                <div className="absolute bottom-4 right-4 bg-[#0a0a0d]/90 border border-[#FF2638] px-3.5 py-2 rounded-lg text-left max-w-[230px]">
                  <div className="text-[10px] font-mono text-[#FF2638] font-bold">FINAL COMMERCIAL</div>
                  <div className="text-xs font-bold text-white">Precision Craft · Order Now</div>
                </div>
              )}
              {activeItem.preset === 'reel-captions' && (
                <div className="absolute bottom-5 inset-x-0 flex justify-center pointer-events-none">
                  <span className="px-3.5 py-1.5 rounded-md bg-[#FF2638] text-white font-extrabold text-sm tracking-tight shadow-lg">
                    ANIMATED CAPTION SYNC
                  </span>
                </div>
              )}
              {activeItem.preset === 'chroma-key' && (
                <div className="absolute bottom-4 left-4 bg-[#0a0a0d]/90 border border-[#2c2c34] px-3 py-1.5 rounded-lg">
                  <div className="text-[10px] font-mono text-[#FF2638] font-bold">SOHIT AARYA</div>
                  <div className="text-[11px] text-neutral-200">Studio Set Composite</div>
                </div>
              )}
            </div>

            {/* Original ("Before") Layer Clipped */}
            <div
              className="absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 ${100 - effectiveSplit}% 0 0)` }}
            >
              {activeItem.preset === 'chroma-key' ? (
                <div className="w-full h-full bg-[#009b3a] flex items-center justify-center relative">
                  <img
                    src={imgSrc}
                    alt={`${activeItem.title} — Raw green screen source`}
                    className="w-3/5 h-4/5 object-cover border-2 border-emerald-300/70"
                    style={{ filter: 'saturate(0.85) contrast(0.88)' }}
                    referrerPolicy="no-referrer"
                  />
                </div>
              ) : (
                <img
                  src={imgSrc}
                  alt={`${activeItem.title} — Original raw footage`}
                  className="w-full h-full object-cover"
                  style={{
                    filter: 'saturate(0.32) contrast(0.75) brightness(1.09)',
                  }}
                  referrerPolicy="no-referrer"
                />
              )}
            </div>

            {/* Split Bar */}
            {effectiveSplit > 2 && effectiveSplit < 98 && (
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-[#FF2638] pointer-events-none"
                style={{ left: `${effectiveSplit}%` }}
              >
                <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-[#FF2638] text-white flex items-center justify-center shadow-lg">
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </div>
              </div>
            )}

            {/* Corner Labels */}
            <div className="absolute top-3 left-3 px-2.5 py-1 rounded bg-black/80 text-[11px] font-mono text-neutral-200 border border-white/10">
              ORIGINAL FOOTAGE
            </div>
            <div className="absolute top-3 right-3 px-2.5 py-1 rounded bg-black/80 text-[11px] font-mono text-[#FF2638] font-bold border border-[#FF2638]/40">
              EDITED FINAL
            </div>
          </div>

          {/* Interactive Comparison Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#15151a] border border-[#24242c] rounded-xl p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'before', label: 'Original' },
                  { id: 'split', label: 'Before / After Wipe' },
                  { id: 'after', label: 'Final Edited' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setViewMode(m.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    viewMode === m.id
                      ? 'bg-[#FF2638] text-white'
                      : 'bg-[#1e1e26] text-neutral-300 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2.5 flex-1 sm:max-w-xs">
              <label htmlFor="ba-slider" className="text-[11px] font-mono text-neutral-400 whitespace-nowrap">
                Wipe {effectiveSplit}%
              </label>
              <input
                id="ba-slider"
                type="range"
                min={0}
                max={100}
                value={effectiveSplit}
                onChange={(e) => {
                  setViewMode('split');
                  setSplitPercent(Number(e.target.value));
                }}
                aria-label="Before and after comparison wipe slider"
                className="w-full accent-[#FF2638] cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Comparison Breakdown Column */}
        <div className="lg:col-span-5 flex flex-col justify-between bg-[#141419] border border-[#24242c] rounded-xl p-5 sm:p-6 space-y-5">
          <div className="space-y-3">
            <div className="text-xs font-mono text-[#FF2638] font-semibold">
              {activeItem.label} · {activeItem.category}
            </div>
            <h4 className="text-xl font-bold text-white leading-snug">{activeItem.title}</h4>

            <div className="space-y-2.5 pt-2 text-xs">
              <div className="p-3 rounded-lg bg-[#1a1a20] border border-[#26262f]">
                <div className="font-mono text-[11px] text-neutral-400 uppercase mb-1">Original Footage</div>
                <p className="text-neutral-300 leading-relaxed">{activeItem.originalSummary}</p>
              </div>
              <div className="p-3 rounded-lg bg-[#1a1a20] border border-[#FF2638]/30">
                <div className="font-mono text-[11px] text-[#FF2638] uppercase mb-1">Edited Output</div>
                <p className="text-neutral-200 leading-relaxed">{activeItem.editedSummary}</p>
              </div>
            </div>

            <div className="pt-2">
              <div className="text-xs font-mono text-neutral-400 uppercase mb-2">Editing Work Performed</div>
              <ul className="space-y-1.5 text-xs text-neutral-300">
                {activeItem.workPerformed.map((work) => (
                  <li key={work} className="flex items-start gap-2">
                    <span className="text-[#FF2638] font-bold">•</span>
                    <span>{work}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="pt-4 border-t border-[#24242c] space-y-3">
            <div className="text-xs font-mono text-neutral-400 tabular-nums">
              Final Output: <span className="text-neutral-200">{activeItem.outputSpecs}</span>
            </div>
            <button
              type="button"
              onClick={() => onRequestSimilar(activeItem.category)}
              className="w-full py-3 px-4 rounded-xl bg-[#FF2638] hover:bg-[#e01e2f] text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>Request This Style For Your Video</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clapperboard,
  Film,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { PRICING_PACKAGES, EDITING_CAPABILITIES } from '../../data/videoEditingData';
import videoEditingImg from '../../assets/images/project_video_editing_1796622548923.jpg';

interface VideoEditingSpotlightSectionProps {
  onOpenVideoEditing: () => void;
  onNavigateContact: () => void;
}

export const VideoEditingSpotlightSection: React.FC<VideoEditingSpotlightSectionProps> = ({
  onOpenVideoEditing,
  onNavigateContact,
}) => {
  const featuredCapabilities = EDITING_CAPABILITIES.slice(0, 4);
  const featuredPackages = PRICING_PACKAGES.slice(0, 3);

  return (
    <section
      id="video-editing-spotlight"
      className="relative py-16 sm:py-24 bg-[#09090b] border-t border-[#1a1a1a] overflow-hidden"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 space-y-10">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#222222] pb-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-mono text-[#FF2638] font-bold tracking-wider uppercase">
              <span>02 · Video Editing &amp; Commercial Studio</span>
            </div>
            <h2 className="text-2xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight uppercase">
              Professional <span className="text-[#FF2638]">Video Editing Services</span>
            </h2>
            <p className="text-sm sm:text-base text-neutral-300 max-w-2xl leading-relaxed">
              High-retention Reels, YouTube Shorts, product commercials, color grading, and motion graphics — crafted end-to-end by Sohit Aarya.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenVideoEditing}
            className="w-full sm:w-auto px-5 py-3 rounded-xl text-xs font-black uppercase tracking-wider text-white bg-gradient-to-r from-[#FF2638] to-[#cc0016] hover:from-[#ff3d4e] hover:to-[#e6001a] shadow-lg shadow-[#FF2638]/30 transition-all flex items-center justify-center gap-2 cursor-pointer shrink-0 min-h-[44px]"
          >
            <Film className="w-4 h-4" />
            <span>Open Video Editing Studio</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Main 2-Column Split: Equal Height Desktop, Clean Stack Mobile */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          {/* Left Visual Showcase Card */}
          <div className="lg:col-span-6 flex flex-col">
            <div className="relative h-full rounded-2xl sm:rounded-3xl overflow-hidden bg-[#101012] border border-[#262626] shadow-2xl flex flex-col">
              <div className="relative aspect-[4/3] lg:flex-1 lg:min-h-[340px] bg-gradient-to-br from-[#191114] to-[#0a0a0c] overflow-hidden">
                <img
                  src={videoEditingImg}
                  alt="Sohit Aarya at cinema color grading and video editing workstation"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                />
                <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/90 via-black/45 to-transparent pointer-events-none" />
                <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-white">
                  <span className="font-bold uppercase tracking-wider">
                    Post-Production · Color Grading · Ad Reels
                  </span>
                  <span className="text-neutral-300">10s – 60s Commercials</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Capabilities + Quick Packages */}
          <div className="lg:col-span-6 flex flex-col justify-between gap-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {featuredCapabilities.map((cap, idx) => (
                <div
                  key={cap.id || idx}
                  className="p-4 rounded-2xl bg-[#111114] border border-[#242428] hover:border-[#FF2638]/50 transition-colors space-y-1.5"
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-white uppercase tracking-wide">
                    <Wand2 className="w-4 h-4 text-[#FF2638] shrink-0" />
                    <span className="truncate">{cap.title}</span>
                  </div>
                  <p className="text-xs text-neutral-400 leading-relaxed line-clamp-3">
                    {cap.summary}
                  </p>
                  <div className="text-[11px] font-mono text-neutral-500 pt-0.5">
                    {cap.targetFormats}
                  </div>
                </div>
              ))}
            </div>

            {/* Compact Package Tier Strip */}
            <div className="p-4 sm:p-5 rounded-2xl bg-[#111114] border border-[#242428] space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs font-mono uppercase tracking-wider text-neutral-300">
                <span className="flex items-center gap-1.5 font-bold text-white">
                  <Clapperboard className="w-4 h-4 text-[#FF2638]" />
                  <span>Popular Video Packages</span>
                </span>
                <span className="text-neutral-400">24h Quote Response</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {featuredPackages.map((pkg) => (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={onOpenVideoEditing}
                    className="p-3 rounded-xl bg-[#17171c] hover:bg-[#1f1619] border border-[#2b2b30] hover:border-[#FF2638]/50 text-left transition-all cursor-pointer"
                  >
                    <div className="text-xs font-bold text-white truncate">{pkg.name}</div>
                    <div className="text-xs font-bold text-[#FF2638] mt-0.5 truncate">
                      {pkg.tagline}
                    </div>
                    <div className="text-[11px] text-neutral-400 mt-1 line-clamp-2">
                      {pkg.idealFor}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Primary Actions */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <button
                type="button"
                onClick={onOpenVideoEditing}
                className="flex-1 px-5 py-3.5 rounded-xl text-xs sm:text-sm font-black uppercase tracking-wider text-white bg-gradient-to-r from-[#FF2638] to-[#cc0016] hover:from-[#ff3d4e] hover:to-[#e6001a] shadow-lg shadow-[#FF2638]/30 transition-all flex items-center justify-center gap-2 cursor-pointer min-h-[44px]"
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>View Demos &amp; Before/After</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>

              <button
                type="button"
                onClick={onNavigateContact}
                className="px-5 py-3.5 rounded-xl text-xs sm:text-sm font-bold uppercase tracking-wider text-neutral-200 hover:text-white bg-[#141418] hover:bg-[#1d1d22] border border-[#2b2b32] transition-all flex items-center justify-center gap-2 cursor-pointer min-h-[44px]"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Book Edit Quote</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

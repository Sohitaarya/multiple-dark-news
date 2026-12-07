import React from 'react';
import {
  ExternalLink,
  Github,
  CheckCircle2,
  Clock,
  ArrowRight,
  Layers,
  Code2,
  Sparkles,
  ShieldCheck
} from 'lucide-react';
import { SOHIT_AARYA_DATA } from '../../data/sohitPortfolioData';
import { PROJECT_VISUAL_ASSETS } from './projectVisualAssets';

interface ProjectsShowcaseSectionProps {
  onOpenTool: (slug: string) => void;
  onNavigateTools: () => void;
  onOpenVideoEditing: () => void;
}

export const ProjectsShowcaseSection: React.FC<ProjectsShowcaseSectionProps> = ({
  onOpenTool,
  onNavigateTools,
  onOpenVideoEditing
}) => {
  const projects = SOHIT_AARYA_DATA.projects;

  return (
    <section id="projects" className="relative py-16 sm:py-24 bg-[#080808] border-t border-[#1a1a1a] overflow-hidden">
      {/* Ambient background glow */}
      <div className="absolute top-1/4 right-0 w-96 h-96 bg-[#FF2638]/6 rounded-full blur-[140px] pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 space-y-10 sm:space-y-14">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#222222] pb-6 sm:pb-8">
          <div>
            <div className="text-xs font-mono text-[#FF2638] font-bold tracking-widest uppercase mb-2">
              Featured Works · Systems &amp; Digital Products
            </div>
            <h2 className="text-2xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight uppercase">
              MY <span className="text-[#FF2638]">PROJECTS</span>
            </h2>
          </div>
          <div className="text-xs font-mono text-neutral-400 uppercase tracking-widest">
            Digital Products &amp; Ecosystems
          </div>
        </div>

        {/* Large Editorial Project Cards */}
        <div className="space-y-8 sm:space-y-12">
          {projects.map((project, index) => {
            const isEven = index % 2 === 1;
            const visualSrc = PROJECT_VISUAL_ASSETS[project.id] || project.image;

            return (
              <div
                key={project.id}
                className="p-4 sm:p-8 lg:p-10 rounded-2xl sm:rounded-3xl bg-[#101010] border border-[#222222] hover:border-[#FF2638]/40 transition-all duration-300 shadow-2xl relative overflow-hidden group"
              >
                {/* Subtle card background accent */}
                <div className="absolute top-0 right-0 w-80 h-80 bg-[#FF2638]/5 rounded-full blur-3xl pointer-events-none" />

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-12 items-center">
                  {/* Visual Preview Column with Generated Studio Portrait */}
                  <div className={`lg:col-span-5 min-w-0 ${isEven ? 'lg:order-2' : 'lg:order-1'}`}>
                    <div className="relative rounded-2xl overflow-hidden bg-gradient-to-br from-[#1b1215] via-[#121215] to-[#09090b] border border-[#2a2a2e] shadow-xl group-hover:border-[#FF2638]/40 transition-colors aspect-[4/3]">
                      {/* Stylized Fallback Layer */}
                      <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center pointer-events-none">
                        <span className="text-3xl font-black font-mono text-[#FF2638]/60">
                          {project.number}
                        </span>
                        <span className="text-xs font-bold text-neutral-400 mt-1 uppercase tracking-wider">
                          {project.title}
                        </span>
                      </div>

                      {/* Real Generated Studio Photograph of Sohit Aarya */}
                      {visualSrc && (
                        <img
                          src={visualSrc}
                          alt={`${project.title} — Sohit Aarya`}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          className="relative z-10 w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
                        />
                      )}

                      {/* Subtle Bottom Gradient Scrim for Metadata Legibility */}
                      <div className="absolute inset-x-0 bottom-0 z-20 h-24 bg-gradient-to-t from-black/90 via-black/45 to-transparent pointer-events-none" />

                      <div className="absolute inset-x-0 bottom-0 z-30 px-4 py-3 flex items-center justify-between gap-2 text-[11px] font-mono">
                        <span className="text-white font-bold truncate">
                          {project.number} · {project.year}
                        </span>
                        <span className="text-neutral-200 uppercase tracking-wider shrink-0">
                          {project.status === 'COMPLETED'
                            ? 'Live Ready'
                            : project.status === 'BETA_ACTIVE'
                            ? 'Active Beta'
                            : 'Building'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Editorial Details Column */}
                  <div className={`lg:col-span-7 min-w-0 space-y-5 sm:space-y-6 ${isEven ? 'lg:order-1' : 'lg:order-2'}`}>
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                        <span className="font-bold text-[#FF2638] tracking-widest uppercase">
                          Project {project.number}
                        </span>
                        <span className="text-neutral-600">·</span>
                        <span className="text-neutral-400 uppercase">
                          {project.category}
                        </span>
                      </div>

                      <h3 className="text-xl sm:text-3xl font-black text-white uppercase tracking-tight break-words">
                        {project.title}
                      </h3>
                      <div className="text-xs sm:text-sm font-semibold text-neutral-400 break-words">
                        {project.subtitle}
                      </div>
                    </div>

                    <p className="text-xs sm:text-base text-neutral-300 leading-relaxed font-medium">
                      {project.description}
                    </p>

                    {/* Features List */}
                    <div className="space-y-2">
                      <div className="text-xs font-mono text-white font-bold uppercase tracking-wider">
                        Core Innovations
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {project.features.map((feat, i) => (
                          <div key={i} className="flex items-start gap-2 text-xs text-neutral-300 leading-snug">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#FF2638] shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Tech Stack Summary */}
                    <div className="text-xs font-mono text-neutral-400 leading-relaxed">
                      <span className="text-white font-bold uppercase tracking-wider mr-2">Stack:</span>
                      <span>{project.techStack.join(' · ')}</span>
                    </div>

                    {/* Project Action Links */}
                    <div className="pt-2 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
                      {project.internalView === 'video-editing' && (
                        <button
                          type="button"
                          onClick={onOpenVideoEditing}
                          className="w-full sm:w-auto px-5 py-3 rounded-xl text-xs font-black uppercase tracking-wider text-white bg-gradient-to-r from-[#FF2638] to-[#cc0016] hover:from-[#ff3d4e] hover:to-[#e6001a] shadow-lg shadow-[#FF2638]/25 transition-all flex items-center justify-center gap-2 cursor-pointer min-h-[44px]"
                        >
                          <span>View Video Editing Services</span>
                          <ArrowRight className="w-4 h-4 shrink-0" />
                        </button>
                      )}

                      {project.toolSlug && (
                        <button
                          type="button"
                          onClick={() => onOpenTool(project.toolSlug!)}
                          className="w-full sm:w-auto px-5 py-3 rounded-xl text-xs font-black uppercase tracking-wider text-white bg-gradient-to-r from-[#FF2638] to-[#cc0016] hover:from-[#ff3d4e] hover:to-[#e6001a] shadow-lg shadow-[#FF2638]/25 transition-all flex items-center justify-center gap-2 cursor-pointer min-h-[44px]"
                        >
                          <span>Launch Live In-Browser</span>
                          <ArrowRight className="w-4 h-4 shrink-0" />
                        </button>
                      )}

                      {project.liveUrl && project.liveUrl.startsWith('http') && (
                        <a
                          href={project.liveUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full sm:w-auto px-5 py-3 rounded-xl text-xs font-bold uppercase tracking-wider text-neutral-200 hover:text-white bg-[#1a1a1a] hover:bg-[#222222] border border-[#2b2b2b] transition-all flex items-center justify-center gap-1.5 min-h-[44px]"
                        >
                          <span>Visit External Website</span>
                          <ExternalLink className="w-3.5 h-3.5 text-[#FF2638] shrink-0" />
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={onNavigateTools}
                        className="w-full sm:w-auto px-4 py-3 rounded-xl text-xs font-bold uppercase tracking-wider text-neutral-300 hover:text-white bg-[#141414] sm:bg-transparent border border-[#262626] sm:border-transparent transition-colors text-center min-h-[44px] cursor-pointer"
                      >
                        Explore 331 Tools Suite →
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

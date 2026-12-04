import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Film,
  Mail,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import {
  AD_FORMAT_SHOWCASES,
  AD_STUDIO_WORKFLOW_STEPS,
  BEFORE_AFTER_DEMOS,
  EDITING_CAPABILITIES,
  PORTFOLIO_SAMPLES,
  PRICING_PACKAGES,
  PRODUCTION_WORKFLOW_STEPS,
  SHORT_EDITING_DEMOS,
  VIDEO_EDITING_CONFIG,
  PortfolioCategoryFilter,
  buildVideoInquiryMailto,
  buildVideoInquiryWhatsappUrl,
  filterPortfolioSamples,
  validateVideoEditingInquiry,
} from '../../data/videoEditingData';
import { SampleVideoPlayer } from '../video/SampleVideoPlayer';
import { BeforeAfterShowcase } from '../video/BeforeAfterShowcase';

interface VideoEditingServicesPageProps {
  onNavigate: (view: string, slug?: string) => void;
}

const GALLERY_FILTERS: Array<{ id: PortfolioCategoryFilter; label: string }> = [
  { id: 'all', label: 'All Samples' },
  { id: 'cinematic', label: 'Cinematic' },
  { id: 'reels', label: 'Reels & Shorts' },
  { id: 'product-ads', label: 'Product Ads' },
  { id: 'business-ads', label: 'Business Ads' },
  { id: 'motion', label: 'Motion Graphics' },
  { id: 'ai', label: 'AI Video' },
  { id: 'corporate', label: 'Corporate' },
  { id: 'youtube', label: 'YouTube' },
];

export const VideoEditingServicesPage: React.FC<VideoEditingServicesPageProps> = ({ onNavigate }) => {
  const [activeFilter, setActiveFilter] = useState<PortfolioCategoryFilter>('all');

  // Inquiry Form State
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [projectType, setProjectType] = useState('Professional Video Ads');
  const [duration, setDuration] = useState('30 Seconds');
  const [platform, setPlatform] = useState('Instagram Reels / YouTube Shorts (9:16)');
  const [description, setDescription] = useState('');
  const [referenceLink, setReferenceLink] = useState('');
  const [deadline, setDeadline] = useState('Within 3-5 Days');
  const [budget, setBudget] = useState('Custom Quote');

  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submittedReceipt, setSubmittedReceipt] = useState<{
    referenceId: string;
    submittedAt: string;
    mailtoUrl: string;
    whatsappUrl: string;
    clientEmail: string;
    clientName: string;
  } | null>(null);

  const filteredPortfolio = filterPortfolioSamples(PORTFOLIO_SAMPLES, activeFilter);

  const jumpToInquiryWithPreset = (presetType: string) => {
    setProjectType(presetType);
    setSubmittedReceipt(null);
    setFormErrors([]);
    const el = document.getElementById('inquiry-form');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleSubmitInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateVideoEditingInquiry({
      name,
      email,
      whatsapp,
      projectType,
      duration,
      platform,
      description,
      referenceLink,
      deadline,
      budget,
    });

    if (!validation.valid) {
      setFormErrors(validation.errors);
      return;
    }

    setFormErrors([]);
    setSubmitting(true);

    let referenceId = `MDN-VID-${Date.now().toString(36).toUpperCase()}`;
    let submittedAt = new Date().toISOString();

    try {
      const res = await fetch('/api/contact/video-editing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(validation.sanitized),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          referenceId?: string;
          submittedAt?: string;
        };
        if (data.referenceId) referenceId = data.referenceId;
        if (data.submittedAt) submittedAt = data.submittedAt;
      }
    } catch {
      // Keep client-side mailto/WhatsApp dispatch working if backend route is unavailable
    } finally {
      setSubmitting(false);
    }

    try {
      const existingRaw = localStorage.getItem('mdn_video_inquiries');
      const existing = existingRaw ? JSON.parse(existingRaw) : [];
      localStorage.setItem(
        'mdn_video_inquiries',
        JSON.stringify([{ referenceId, submittedAt, ...validation.sanitized }, ...existing.slice(0, 9)])
      );
    } catch {
      // ignore storage errors
    }

    setSubmittedReceipt({
      referenceId,
      submittedAt,
      mailtoUrl: buildVideoInquiryMailto(validation.sanitized),
      whatsappUrl: buildVideoInquiryWhatsappUrl(validation.sanitized),
      clientEmail: validation.sanitized.email,
      clientName: validation.sanitized.name,
    });
  };

  return (
    <div className="bg-[#080808] text-slate-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-20">
        {/* Top Sub-Navigation & Section Links */}
        <nav
          aria-label="Video Editing Services navigation"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#1d1d22]"
        >
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => onNavigate('portfolio')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#141418] hover:bg-[#1d1d24] text-neutral-200 border border-[#26262e] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#FF2638]" />
              <span>Back to Sohit Aarya Portfolio</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('tools')}
              className="px-3 py-2 rounded-lg text-neutral-400 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              331 Tools Suite
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-neutral-400">
            <a href="#capabilities" className="hover:text-white transition-colors whitespace-nowrap">
              Services
            </a>
            <a href="#before-after" className="hover:text-white transition-colors whitespace-nowrap">
              Before &amp; After
            </a>
            <a href="#demonstrations" className="hover:text-white transition-colors whitespace-nowrap">
              12 Demos
            </a>
            <a href="#workflow" className="hover:text-white transition-colors whitespace-nowrap">
              Process
            </a>
            <a href="#pricing" className="hover:text-white transition-colors whitespace-nowrap">
              Packages
            </a>
            <a
              href="#inquiry-form"
              className="px-3.5 py-2 rounded-lg bg-[#FF2638] hover:bg-[#e01e2f] text-white font-semibold whitespace-nowrap transition-colors"
            >
              Hire Us
            </a>
          </div>
        </nav>

        {/* 1. Main Service Hero & Showreel Split */}
        <section aria-labelledby="hero-heading" className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between bg-[#0f0f13] border border-[#232329] rounded-2xl p-6 sm:p-10 space-y-6">
            <div className="space-y-5">
              <div className="text-xs font-mono text-[#FF2638] tracking-wide">
                MultipleDarkNews Production Services · Directed by {VIDEO_EDITING_CONFIG.creatorName}
              </div>

              <h1
                id="hero-heading"
                className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight leading-[1.08]"
                style={{ textWrap: 'balance' } as React.CSSProperties}
              >
                {VIDEO_EDITING_CONFIG.heroHeading}
              </h1>

              <p className="text-sm sm:text-base text-neutral-300 leading-relaxed max-w-xl">
                {VIDEO_EDITING_CONFIG.heroSubheading}
              </p>
            </div>

            <div className="space-y-5 pt-2">
              <div className="flex flex-col sm:flex-row gap-3">
                <a
                  href="#inquiry-form"
                  className="px-6 py-3.5 rounded-xl bg-[#FF2638] hover:bg-[#e01e2f] text-white font-bold text-sm text-center inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <span>Request Video Editing</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
                <a
                  href="#portfolio-gallery"
                  className="px-6 py-3.5 rounded-xl bg-[#18181f] hover:bg-[#22222b] text-neutral-200 border border-[#2b2b34] font-semibold text-sm text-center inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Film className="w-4 h-4 text-[#FF2638]" />
                  <span>View Our Work</span>
                </a>
              </div>

              <div className="pt-4 border-t border-[#1e1e25] flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-400">
                <span>1080p &amp; 4K Mastering</span>
                <span aria-hidden="true">·</span>
                <span>9:16 Reels, 16:9 YouTube &amp; Ad Cutdowns</span>
                <span aria-hidden="true">·</span>
                <span>Reply {VIDEO_EDITING_CONFIG.responseWindow}</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 flex flex-col justify-between bg-[#0f0f13] border border-[#232329] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-white">2026 Post-Production Showreel</span>
              <span className="font-mono text-neutral-400">Interactive Preview · 16:9</span>
            </div>

            <SampleVideoPlayer
              title="MultipleDarkNews 2026 Showreel — Color Grading, Pacing & Ads"
              durationSec={18}
              aspect="16:9"
              sequenceType="raw-to-cinema"
              visualKey="studio"
              processSteps={['Raw Camera Input', 'Cut & Stabilization', 'Cinema Color Grade', 'Final Sound Mix']}
            />

            <p className="text-xs text-neutral-400 leading-relaxed">
              This is a client-service showcase—we handle the full edit for you from raw clips to ready-to-publish master files.
            </p>
          </div>
        </section>

        {/* Full-Width Service Highlights Row */}
        <section aria-label="Key Service Highlights" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              title: 'Cinematic Post-Production',
              detail: 'Color correction, film grading, stabilization, speed ramping, and atmospheric sound design.',
            },
            {
              title: 'Reels, Shorts & YouTube',
              detail: '0–3 second retention hooks, animated subtitles, and crisp jump-cut storytelling.',
            },
            {
              title: 'High-Converting Video Ads',
              detail: '10s, 15s, 30s, and 60s commercial spots tailored for Meta, YouTube, and websites.',
            },
            {
              title: 'AI-Assisted Creative Flow',
              detail: 'AI script structuring, storyboards, voiceovers, and visual scene integration where supported.',
            },
          ].map((highlight) => (
            <div
              key={highlight.title}
              className="p-5 rounded-xl bg-[#0f0f13] border border-[#222229] space-y-1.5"
            >
              <h2 className="text-sm font-bold text-white">{highlight.title}</h2>
              <p className="text-xs text-neutral-400 leading-relaxed">{highlight.detail}</p>
            </div>
          ))}
        </section>

        {/* 2. Actual Editing Capabilities (A–F) */}
        <section id="capabilities" aria-labelledby="capabilities-heading" className="space-y-8">
          <div className="space-y-2 max-w-2xl">
            <div className="text-xs font-mono text-[#FF2638] uppercase tracking-wider">
              Service Categories A – F
            </div>
            <h2 id="capabilities-heading" className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
              Comprehensive Video Editing Capabilities
            </h2>
            <p className="text-sm text-neutral-400 leading-relaxed">
              Every category below represents hands-on post-production services you can commission directly.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {EDITING_CAPABILITIES.map((cap) => (
              <div
                key={cap.id}
                className="p-6 rounded-2xl bg-[#0f0f13] border border-[#232329] flex flex-col justify-between space-y-5"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs font-mono">
                    <span className="text-[#FF2638] font-bold">CATEGORY {cap.code}</span>
                    <span className="text-neutral-400">{cap.targetFormats}</span>
                  </div>
                  <h3 className="text-xl font-bold text-white">{cap.title}</h3>
                  <p className="text-xs text-neutral-400 leading-relaxed">{cap.summary}</p>
                  <ul className="space-y-1.5 pt-2 text-xs text-neutral-300">
                    {cap.deliverables.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#FF2638] shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => jumpToInquiryWithPreset(cap.title)}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#18181f] hover:bg-[#FF2638] text-neutral-200 hover:text-white border border-[#2a2a33] hover:border-[#FF2638] text-xs font-semibold transition-colors cursor-pointer"
                >
                  Request Quote for {cap.title}
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* 3. Interactive Before & After Demonstrations */}
        <section id="before-after" aria-labelledby="before-after-heading" className="space-y-6">
          <div className="space-y-2 max-w-2xl">
            <div className="text-xs font-mono text-[#FF2638] uppercase tracking-wider">
              Interactive Comparison · Sample Demonstrations
            </div>
            <h2 id="before-after-heading" className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
              Before &amp; After Editing Transformations
            </h2>
            <p className="text-sm text-neutral-400 leading-relaxed">
              Slide the comparison bar or toggle Original vs Final Edited to inspect color grading, product commercial compositing, Reel captioning, and green screen keying. These are clearly marked sample demonstrations illustrating our workflow.
            </p>
          </div>

          <BeforeAfterShowcase
            items={BEFORE_AFTER_DEMOS}
            onRequestSimilar={(category) => jumpToInquiryWithPreset(category)}
          />
        </section>

        {/* 4. 12 Short Editing Demonstration Videos */}
        <section id="demonstrations" aria-labelledby="demos-heading" className="space-y-8">
          <div className="space-y-2 max-w-2xl">
            <div className="text-xs font-mono text-[#FF2638] uppercase tracking-wider">
              12 Step-by-Step Visual Breakdowns
            </div>
            <h2 id="demos-heading" className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
              How We Edit Your Videos — Short Demonstrations
            </h2>
            <p className="text-sm text-neutral-400 leading-relaxed">
              Press play on any of the 12 process demonstrations below to see each transformation stage in real time.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SHORT_EDITING_DEMOS.map((demo) => (
              <div
                key={demo.id}
                className="p-5 rounded-2xl bg-[#0f0f13] border border-[#232329] flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs font-mono text-neutral-400">
                    <span className="text-[#FF2638] font-bold">DEMO {demo.number}</span>
                    <span>{demo.category} · {demo.durationSec}s · {demo.aspect}</span>
                  </div>

                  <h3 className="text-base font-bold text-white leading-snug">{demo.title}</h3>

                  <SampleVideoPlayer
                    title={demo.title}
                    durationSec={demo.durationSec}
                    aspect={demo.aspect}
                    sequenceType={demo.sequenceType}
                    visualKey={demo.visualKey}
                    processSteps={demo.processSteps}
                    compact
                  />

                  <p className="text-xs text-neutral-400 leading-relaxed">{demo.summary}</p>
                </div>

                <div className="pt-3 border-t border-[#1f1f26] flex flex-wrap gap-x-2 gap-y-1 text-[11px] font-mono text-neutral-300">
                  {demo.processSteps.map((step, idx) => (
                    <React.Fragment key={step}>
                      <span>{step}</span>
                      {idx < demo.processSteps.length - 1 && (
                        <span className="text-[#FF2638]" aria-hidden="true">→</span>
                      )}
                    </React.Fragment>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 5. Portfolio & Project Gallery with Category Filters */}
        <section id="portfolio-gallery" aria-labelledby="gallery-heading" className="space-y-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-2 max-w-xl">
              <div className="text-xs font-mono text-[#FF2638] uppercase tracking-wider">
                Sample Portfolio Archive
              </div>
              <h2 id="gallery-heading" className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
                Sample Demonstrations by Category
              </h2>
              <p className="text-xs sm:text-sm text-neutral-400">
                Every entry below is an original sample demonstration designed for direct comparison and structured so client work slots can replace samples effortlessly.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Portfolio sample category filters">
              {GALLERY_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="tab"
                  aria-selected={activeFilter === f.id}
                  onClick={() => setActiveFilter(f.id)}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeFilter === f.id
                      ? 'bg-[#FF2638] text-white'
                      : 'bg-[#141418] text-neutral-300 hover:text-white border border-[#25252d]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredPortfolio.map((item) => (
              <article
                key={item.id}
                className="p-5 rounded-2xl bg-[#0f0f13] border border-[#232329] flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs font-mono text-neutral-400">
                    <span className="text-[#FF2638] font-semibold">Sample Demonstration</span>
                    <span>{item.categoryLabel} · {item.duration}</span>
                  </div>

                  <h3 className="text-base font-bold text-white leading-snug">{item.title}</h3>

                  <SampleVideoPlayer
                    title={item.title}
                    durationSec={16}
                    aspect={item.aspectRatio}
                    sequenceType={item.sequenceType}
                    visualKey={item.visualKey}
                    processSteps={item.workPerformed}
                    compact
                  />

                  <div className="space-y-2 text-xs">
                    <p className="text-neutral-400">
                      <strong className="text-neutral-200">Original:</strong> {item.originalFootageNote}
                    </p>
                    <p className="text-neutral-300">
                      <strong className="text-white">Edited:</strong> {item.editedFootageNote}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#1f1f26] space-y-3">
                  <div className="text-[11px] font-mono text-neutral-400 tabular-nums">
                    {item.workPerformed.join(' · ')}
                    <div className="text-neutral-300 mt-1">{item.outputDetails}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => jumpToInquiryWithPreset(item.inquiryPreset)}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#18181f] hover:bg-[#FF2638] text-white border border-[#2a2a33] hover:border-[#FF2638] text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Order Similar Edit
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* 6. 9-Step Complete Editing Workflow */}
        <section id="workflow" aria-labelledby="workflow-heading" className="space-y-8">
          <div className="space-y-2 max-w-2xl">
            <div className="text-xs font-mono text-[#FF2638] uppercase tracking-wider">
              End-to-End Client Pipeline
            </div>
            <h2 id="workflow-heading" className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
              HOW WE CREATE YOUR VIDEO
            </h2>
            <p className="text-sm text-neutral-400 leading-relaxed">
              A clear, predictable 9-step process from brief to final mastered delivery.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {PRODUCTION_WORKFLOW_STEPS.map((s) => (
              <div
                key={s.step}
                className="p-6 rounded-2xl bg-[#0f0f13] border border-[#232329] space-y-2.5"
              >
                <div className="text-xs font-mono font-bold text-[#FF2638] tabular-nums">
                  STEP {s.step}
                </div>
                <h3 className="text-base font-bold text-white">{s.title}</h3>
                <p className="text-xs text-neutral-400 leading-relaxed">{s.description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 7. Video Ad Production Studio (12 Steps + 4 Playable Duration Examples) */}
        <section id="ad-studio" aria-labelledby="ad-studio-heading" className="bg-[#0f0f13] border border-[#232329] rounded-2xl p-6 sm:p-10 space-y-10">
          <div className="space-y-2 max-w-2xl">
            <div className="text-xs font-mono text-[#FF2638] uppercase tracking-wider">
              Commercial Production Pipeline
            </div>
            <h2 id="ad-studio-heading" className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
              Video Ad Production Studio
            </h2>
            <p className="text-sm text-neutral-400 leading-relaxed">
              From 10-second social hooks to 60-second promotional showcases, our 12-step commercial workflow turns product footage and brand offers into ad-ready deliverables.
            </p>
          </div>

          {/* 12-Step Ad Workflow */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {AD_STUDIO_WORKFLOW_STEPS.map((label, idx) => (
              <div
                key={label}
                className="p-3.5 rounded-xl bg-[#16161c] border border-[#24242d] flex items-start gap-2.5 text-xs"
              >
                <span className="font-mono font-bold text-[#FF2638] tabular-nums shrink-0">
                  {String(idx + 1).padStart(2, '0')}.
                </span>
                <span className="text-neutral-200">{label}</span>
              </div>
            ))}
          </div>

          {/* 4 Playable Ad Format Examples */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {AD_FORMAT_SHOWCASES.map((ad) => (
              <div
                key={ad.id}
                className="p-4 rounded-xl bg-[#141419] border border-[#25252f] flex flex-col justify-between space-y-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-[#FF2638] font-bold">{ad.durationLabel} FORMAT</span>
                    <span className="text-neutral-400">{ad.aspect}</span>
                  </div>
                  <h3 className="text-sm font-bold text-white">{ad.title}</h3>
                  <SampleVideoPlayer
                    title={ad.title}
                    durationSec={ad.durationSec}
                    aspect={ad.aspect}
                    sequenceType={ad.sequenceType}
                    visualKey={ad.visualKey}
                    processSteps={['Hook', 'Value', 'Proof', 'CTA']}
                    compact
                  />
                  <p className="text-[11px] text-neutral-400 leading-relaxed">
                    <strong className="text-neutral-200">Best for:</strong> {ad.bestFor}
                  </p>
                  <p className="text-[11px] text-neutral-400 leading-relaxed">{ad.structure}</p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setDuration(ad.durationLabel);
                    jumpToInquiryWithPreset('Professional Video Ads');
                  }}
                  className="w-full py-2 px-3 rounded-lg bg-[#1d1d24] hover:bg-[#FF2638] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  Request {ad.durationLabel} Video Ad
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* 8. Editing Technology & Honest AI Production Capabilities */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-6 sm:p-8 rounded-2xl bg-[#0f0f13] border border-[#232329] space-y-4">
            <div className="text-xs font-mono text-[#FF2638] uppercase tracking-wider">
              Post-Production Stack
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-white">
              Editing Software &amp; Technical Standards
            </h2>
            <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
              Projects are assembled using professional non-linear editing suites, 10-bit color grading pipelines, keyframed motion graphics, multi-track audio restoration, and FFmpeg encoding profiles tailored to YouTube, Instagram, and web playback without unnecessary compression loss.
            </p>
            <div className="pt-2 border-t border-[#1e1e26] text-xs text-neutral-300 space-y-1.5">
              <div>• Delivery formats: MP4 (H.264 / H.265), MOV ProRes when requested</div>
              <div>• Audio normalization: -14 LUFS social/web standard or custom broadcast specs</div>
              <div>• Resolutions: 1080p Full HD and 4K UHD across 16:9, 9:16, 1:1, and 4:5</div>
            </div>
          </div>

          <div className="p-6 sm:p-8 rounded-2xl bg-[#0f0f13] border border-[#232329] space-y-4">
            <div className="text-xs font-mono text-[#FF2638] uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI-Assisted Creative Production</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-white">
              Practical AI Support + Human Editorial Craft
            </h2>
            <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
              We use AI tools practically for ad concept ideation, script outlines, storyboard framing, voiceover generation, background replacement, and caption timing—always finished on a human timeline for natural rhythm and brand accuracy.
            </p>
            <div className="pt-2 border-t border-[#1e1e26] text-xs text-neutral-400 leading-relaxed">
              <strong className="text-neutral-200">Transparency Note:</strong> Dedicated text-to-video or image-to-video generative sequences depend on client-provided source materials, licensing preferences, and configured third-party AI provider availability, which we confirm upfront in your quote.
            </div>
          </div>
        </section>

        {/* 9. Service Packages & Pricing (6 Editable Tiers) */}
        <section id="pricing" aria-labelledby="pricing-heading" className="space-y-8">
          <div className="space-y-2 max-w-2xl">
            <div className="text-xs font-mono text-[#FF2638] uppercase tracking-wider">
              Flexible Scope &amp; Quotations
            </div>
            <h2 id="pricing-heading" className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
              Service Packages &amp; Custom Quotes
            </h2>
            <p className="text-sm text-neutral-400 leading-relaxed">
              Final quotes depend on raw footage duration, editing complexity, motion graphics density, visual effects, and turnaround schedule. Select any package to pre-fill your project inquiry.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {PRICING_PACKAGES.map((pkg) => (
              <div
                key={pkg.id}
                className={`p-6 rounded-2xl bg-[#0f0f13] flex flex-col justify-between space-y-6 ${
                  pkg.highlighted ? 'border border-[#FF2638]' : 'border border-[#232329]'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-[#FF2638] font-bold">{pkg.name}</span>
                    {pkg.highlighted && <span className="text-neutral-200">Popular Choice</span>}
                  </div>
                  <h3 className="text-xl font-bold text-white">{pkg.tagline}</h3>
                  <p className="text-xs text-neutral-400 leading-relaxed">{pkg.idealFor}</p>
                  <ul className="space-y-2 pt-2 text-xs text-neutral-300">
                    {pkg.included.map((line) => (
                      <li key={line} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#FF2638] shrink-0 mt-0.5" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => jumpToInquiryWithPreset(pkg.inquiryValue)}
                  className={`w-full py-3 px-4 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                    pkg.highlighted
                      ? 'bg-[#FF2638] hover:bg-[#e01e2f] text-white'
                      : 'bg-[#18181f] hover:bg-[#23232d] text-white border border-[#2b2b34]'
                  }`}
                >
                  {pkg.ctaLabel}
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* 10. Trust, Confidentiality & Revisions */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            {
              title: 'Structured Revision Policy',
              text: 'Every project includes a timestamped preview round so pacing, text callouts, and audio levels are refined cleanly before final render.',
            },
            {
              title: 'Confidential Footage Handling',
              text: 'Your raw clips, unreleased product visuals, and brand assets remain private and are never shared or republished without explicit permission.',
            },
            {
              title: 'Clear Upfront Scoping',
              text: 'Before any edit starts, you receive a clear scope breakdown covering deliverables, timeline, aspect ratios, and revision rounds.',
            },
          ].map((policy) => (
            <div key={policy.title} className="p-6 rounded-2xl bg-[#0f0f13] border border-[#232329] space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <ShieldCheck className="w-4 h-4 text-[#FF2638]" />
                <span>{policy.title}</span>
              </div>
              <p className="text-xs text-neutral-400 leading-relaxed">{policy.text}</p>
            </div>
          ))}
        </section>

        {/* 11. Contact & Project Inquiry Form */}
        <section
          id="inquiry-form"
          aria-labelledby="inquiry-heading"
          className="bg-[#0f0f13] border border-[#24242b] rounded-2xl p-6 sm:p-10 space-y-8"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Info & File Sharing Instructions */}
            <div className="lg:col-span-5 space-y-6">
              <div className="space-y-2">
                <div className="text-xs font-mono text-[#FF2638] uppercase tracking-wider">
                  Start Your Project
                </div>
                <h2 id="inquiry-heading" className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                  Request Video Editing &amp; Custom Quote
                </h2>
                <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
                  Share your project details below. We respond {VIDEO_EDITING_CONFIG.responseWindow.toLowerCase()} with scope options, delivery timing, and a transparent quote.
                </p>
              </div>

              <div className="p-5 rounded-xl bg-[#15151b] border border-[#25252f] space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <UploadCloud className="w-4 h-4 text-[#FF2638]" />
                  <span>How to Send Footage After Submitting</span>
                </div>
                <p className="text-xs text-neutral-400 leading-relaxed">
                  Large video files don&apos;t need to be uploaded into this form. Upload your raw clips, logos, and music notes to Google Drive, Dropbox, or WeTransfer and paste the share link in the form or send it directly after we reply.
                </p>
              </div>

              <div className="p-5 rounded-xl bg-[#15151b] border border-[#25252f] space-y-2 text-xs">
                <div className="font-mono text-neutral-400 uppercase">Direct Email</div>
                <a
                  href={`mailto:${VIDEO_EDITING_CONFIG.email}`}
                  className="inline-flex items-center gap-2 font-mono text-sm font-semibold text-white hover:text-[#FF2638] transition-colors break-all"
                >
                  <Mail className="w-4 h-4 text-[#FF2638] shrink-0" />
                  <span>{VIDEO_EDITING_CONFIG.email}</span>
                </a>
              </div>
            </div>

            {/* Right Interactive Form / Receipt */}
            <div className="lg:col-span-7">
              {submittedReceipt ? (
                <div className="p-6 sm:p-8 rounded-2xl bg-[#141419] border border-emerald-700/60 space-y-5">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <h3 className="text-lg font-bold text-white">Project Inquiry Prepared</h3>
                      <p className="text-xs text-neutral-300 leading-relaxed">
                        Thank you, <strong className="text-white">{submittedReceipt.clientName}</strong>. Reference ID:{' '}
                        <span className="font-mono text-emerald-300">{submittedReceipt.referenceId}</span>. To ensure instant delivery to our inbox from your device, send via Email or WhatsApp below using your pre-filled brief.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3">
                    <a
                      href={submittedReceipt.mailtoUrl}
                      className="flex-1 py-3 px-4 rounded-xl bg-[#FF2638] hover:bg-[#e01e2f] text-white text-xs font-bold text-center inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <Mail className="w-4 h-4" />
                      <span>Send Brief via Email App</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <a
                      href={submittedReceipt.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold text-center inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <MessageSquare className="w-4 h-4" />
                      <span>Send Brief via WhatsApp</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>

                  <div className="p-4 rounded-xl bg-[#1b1b22] border border-[#2a2a34] text-xs text-neutral-300 space-y-1">
                    <div className="font-semibold text-white">Next Step Checklist</div>
                    <div>1. Gather raw clips, brand logo (PNG/SVG), and any sample music or style links.</div>
                    <div>2. Share a Google Drive, Dropbox, or WeTransfer folder link when sending your brief.</div>
                    <div>3. Expect a scope confirmation &amp; quote reply at {submittedReceipt.clientEmail}.</div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSubmittedReceipt(null)}
                    className="text-xs text-neutral-400 hover:text-white underline cursor-pointer"
                  >
                    Edit or submit another inquiry
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmitInquiry} noValidate className="space-y-4 text-xs sm:text-sm">
                  {formErrors.length > 0 && (
                    <div
                      role="alert"
                      className="p-4 rounded-xl bg-rose-950/70 border border-rose-700/70 text-rose-200 text-xs space-y-1"
                    >
                      <div className="flex items-center gap-1.5 font-bold text-rose-100">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>Please check the required fields:</span>
                      </div>
                      <ul className="list-disc pl-5 space-y-0.5">
                        {formErrors.map((err) => (
                          <li key={err}>{err}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="ve-name" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                        Your Name / Company *
                      </label>
                      <input
                        id="ve-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Aarav Verma / Studio"
                        className="w-full p-3 bg-[#15151b] border border-[#282832] focus:border-[#FF2638] rounded-xl text-white placeholder-neutral-500 focus:outline-none text-xs sm:text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="ve-email" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                        Email Address *
                      </label>
                      <input
                        id="ve-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@company.com"
                        className="w-full p-3 bg-[#15151b] border border-[#282832] focus:border-[#FF2638] rounded-xl text-white placeholder-neutral-500 focus:outline-none text-xs sm:text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="ve-whatsapp" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                        WhatsApp Number (Optional)
                      </label>
                      <input
                        id="ve-whatsapp"
                        type="text"
                        value={whatsapp}
                        onChange={(e) => setWhatsapp(e.target.value)}
                        placeholder="+91 ... or +1 ..."
                        className="w-full p-3 bg-[#15151b] border border-[#282832] focus:border-[#FF2638] rounded-xl text-white placeholder-neutral-500 focus:outline-none text-xs sm:text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="ve-type" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                        Type of Editing Required *
                      </label>
                      <select
                        id="ve-type"
                        value={projectType}
                        onChange={(e) => setProjectType(e.target.value)}
                        className="w-full p-3 bg-[#15151b] border border-[#282832] focus:border-[#FF2638] rounded-xl text-white focus:outline-none text-xs sm:text-sm"
                      >
                        <option value="Basic Editing">Basic Editing</option>
                        <option value="Professional Editing">Professional Editing (YouTube / Creator)</option>
                        <option value="Cinematic Editing">Cinematic Editing</option>
                        <option value="Social Media Reels & Shorts">Social Media Reels &amp; Shorts</option>
                        <option value="Professional Video Ads">Professional Video Ads</option>
                        <option value="AI Video Production">AI Video Production</option>
                        <option value="Motion Graphics & VFX">Motion Graphics &amp; VFX</option>
                        <option value="Corporate & Explainer Video">Corporate &amp; Explainer Video</option>
                        <option value="Custom Projects">Custom Projects / Retainer</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label htmlFor="ve-duration" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                        Approx. Duration
                      </label>
                      <select
                        id="ve-duration"
                        value={duration}
                        onChange={(e) => setDuration(e.target.value)}
                        className="w-full p-3 bg-[#15151b] border border-[#282832] focus:border-[#FF2638] rounded-xl text-white focus:outline-none text-xs sm:text-sm"
                      >
                        <option value="10s">10 Seconds (Hook Ad)</option>
                        <option value="15s">15 Seconds (Short Ad)</option>
                        <option value="30 Seconds">30 Seconds</option>
                        <option value="60 Seconds">60 Seconds (Promo)</option>
                        <option value="3-8 Minutes">3–8 Minutes (YouTube)</option>
                        <option value="10+ Minutes">10+ Minutes (Long Form)</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="ve-platform" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                        Target Platform
                      </label>
                      <select
                        id="ve-platform"
                        value={platform}
                        onChange={(e) => setPlatform(e.target.value)}
                        className="w-full p-3 bg-[#15151b] border border-[#282832] focus:border-[#FF2638] rounded-xl text-white focus:outline-none text-xs sm:text-sm"
                      >
                        <option value="Instagram Reels / YouTube Shorts (9:16)">Reels / Shorts / TikTok (9:16)</option>
                        <option value="YouTube Landscape (16:9)">YouTube Landscape (16:9)</option>
                        <option value="Paid Video Ads (9:16 + 1:1 + 16:9)">Paid Video Ads (Multi-Ratio)</option>
                        <option value="Website & Corporate Presentation">Website &amp; Corporate</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="ve-budget" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                        Budget Range
                      </label>
                      <select
                        id="ve-budget"
                        value={budget}
                        onChange={(e) => setBudget(e.target.value)}
                        className="w-full p-3 bg-[#15151b] border border-[#282832] focus:border-[#FF2638] rounded-xl text-white focus:outline-none text-xs sm:text-sm"
                      >
                        <option value="Custom Quote">Discuss Custom Quote</option>
                        <option value="$50 - $150">$50 – $150</option>
                        <option value="$150 - $400">$150 – $400</option>
                        <option value="$400 - $1000">$400 – $1,000</option>
                        <option value="$1000+">$1,000+ (Commercial / Series)</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="ve-description" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                      Project Description &amp; Instructions *
                    </label>
                    <textarea
                      id="ve-description"
                      rows={4}
                      required
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Describe your footage, desired pacing, captions, color style, or ad offer..."
                      className="w-full p-3 bg-[#15151b] border border-[#282832] focus:border-[#FF2638] rounded-xl text-white placeholder-neutral-500 focus:outline-none text-xs sm:text-sm leading-relaxed"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="ve-ref" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                        Footage or Reference Style Link (Optional)
                      </label>
                      <input
                        id="ve-ref"
                        type="url"
                        value={referenceLink}
                        onChange={(e) => setReferenceLink(e.target.value)}
                        placeholder="https://drive.google.com/... or https://youtube.com/..."
                        className="w-full p-3 bg-[#15151b] border border-[#282832] focus:border-[#FF2638] rounded-xl text-white placeholder-neutral-500 focus:outline-none text-xs sm:text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="ve-deadline" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                        Expected Delivery Deadline
                      </label>
                      <select
                        id="ve-deadline"
                        value={deadline}
                        onChange={(e) => setDeadline(e.target.value)}
                        className="w-full p-3 bg-[#15151b] border border-[#282832] focus:border-[#FF2638] rounded-xl text-white focus:outline-none text-xs sm:text-sm"
                      >
                        <option value="Urgent (24-48 Hours)">Urgent (24–48 Hours)</option>
                        <option value="Within 3-5 Days">Within 3–5 Days</option>
                        <option value="Within 1 Week">Within 1 Week</option>
                        <option value="Flexible Schedule">Flexible Schedule</option>
                      </select>
                    </div>
                  </div>

                  <div className="pt-2 flex flex-col sm:flex-row gap-3">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex-1 py-3.5 px-6 rounded-xl bg-[#FF2638] hover:bg-[#e01e2f] disabled:opacity-60 text-white font-bold text-xs sm:text-sm transition-colors cursor-pointer"
                    >
                      {submitting ? 'Preparing Inquiry...' : 'Submit Video Editing Inquiry'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

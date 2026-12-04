/**
 * MultipleDarkNews — Professional Video Editing Services Configuration & Pure Logic
 * Centrally editable pricing packages, contact channels, showcase items, and inquiry helpers.
 * NOTE: Keep this module free of image binary imports so Node/Worker SSR and unit tests import it cleanly.
 */

export type VideoVisualKey = 'studio' | 'cinema' | 'product' | 'creator';

export type PortfolioCategoryFilter =
  | 'all'
  | 'cinematic'
  | 'reels'
  | 'product-ads'
  | 'business-ads'
  | 'motion'
  | 'ai'
  | 'corporate'
  | 'youtube';

export interface VideoEditingConfig {
  brandName: string;
  creatorName: string;
  email: string;
  /** Optional WhatsApp number in international digits without '+' (e.g. '919876543210'). Leave empty to open WhatsApp share composer cleanly. */
  whatsappNumber: string;
  pageTitle: string;
  canonicalPath: string;
  heroHeading: string;
  heroSubheading: string;
  responseWindow: string;
}

export const VIDEO_EDITING_CONFIG: VideoEditingConfig = {
  brandName: 'MultipleDarkNews',
  creatorName: 'Sohit Aarya',
  email: 'contact@multipledarknews.com',
  whatsappNumber: '',
  pageTitle: 'Professional Video Editing Services | MultipleDarkNews',
  canonicalPath: '/video-editing',
  heroHeading: 'WE TURN ORDINARY VIDEOS INTO EXTRAORDINARY STORIES',
  heroSubheading:
    'Professional Video Editing, Cinematic Visuals, AI-Powered Creativity and High-Converting Video Advertisements.',
  responseWindow: 'Within 24 Hours',
};

export interface ServiceCapability {
  id: string;
  code: string;
  title: string;
  summary: string;
  deliverables: string[];
  targetFormats: string;
}

export const EDITING_CAPABILITIES: ServiceCapability[] = [
  {
    id: 'cinematic',
    code: 'A',
    title: 'Cinematic Video Editing',
    summary:
      'Story-driven pacing, controlled contrast, and atmospheric sound design built to give raw camera footage a cohesive film finish.',
    deliverables: [
      'Cinematic cuts & narrative pacing',
      'Color correction & film-style color grading',
      'Exposure & lighting balance',
      'Smooth transitions & speed ramping',
      'Slow motion & optical stabilization',
      'Layered ambient sound design & film effects',
    ],
    targetFormats: '16:9 · 2.39:1 · 4K / 1080p',
  },
  {
    id: 'social',
    code: 'B',
    title: 'Social Media Video Editing',
    summary:
      'Retention-focused short-form and creator edits engineered for mobile feeds with crisp hooks and readable motion subtitles.',
    deliverables: [
      'Instagram Reels & Facebook Reels',
      'YouTube Shorts & TikTok-format edits',
      'YouTube long-form creator storytelling',
      '0–3 second attention-grabbing hooks',
      'Dynamic animated captions & subtitles',
      'Vertical (9:16), square (1:1), and 4:5 deliverables',
    ],
    targetFormats: '9:16 · 1:1 · 16:9',
  },
  {
    id: 'ads',
    code: 'C',
    title: 'Professional Video Advertisements',
    summary:
      'Conversion-oriented commercial edits designed to communicate product value clearly and drive immediate viewer action.',
    deliverables: [
      'E-commerce & product commercials',
      'Business & brand promotional spots',
      'Restaurant & food showcase ads',
      'Real estate property walkthrough ads',
      'App & software feature launch ads',
      'Festival, seasonal & service promo videos',
    ],
    targetFormats: '10s · 15s · 30s · 60s Cutdowns',
  },
  {
    id: 'ai',
    code: 'D',
    title: 'AI-Powered Video Creation',
    summary:
      'AI-assisted pre-production and visual generation integrated thoughtfully into human editorial timelines.',
    deliverables: [
      'AI-assisted scriptwriting & hook variations',
      'Concept storyboards & shot planning',
      'AI voiceover narration & language pacing',
      'AI-generated backgrounds & scene extensions',
      'Image-to-video workflows (via configured providers)',
      'Text-to-video clips when an active AI provider is available',
    ],
    targetFormats: 'Concept · Voiceover · Composite',
  },
  {
    id: 'motion',
    code: 'E',
    title: 'Motion Graphics and VFX',
    summary:
      'Custom typography, logo motion, and clean compositing that elevate brand authority and explain complex ideas visually.',
    deliverables: [
      'Animated logos, intros & outros',
      'Kinetic typography & animated titles',
      'Broadcast-style lower thirds & callouts',
      'Green screen (chroma key) compositing',
      'Product callout animation & HUD overlays',
      'Clean visual effects & seamless transitions',
    ],
    targetFormats: 'Alpha ProRes · MP4 · WebM',
  },
  {
    id: 'corporate',
    code: 'F',
    title: 'Corporate and Professional Videos',
    summary:
      'Clear, distraction-free editing for founders, educators, podcasts, and organizations requiring consistent polish.',
    deliverables: [
      'Corporate presentations & company profiles',
      'Educational modules & explainer videos',
      'Multi-cam interview & podcast editing',
      'Event highlight reels & recaps',
      'Documentary-style visual storytelling',
      'Broadcast loudness normalization (-14 LUFS)',
    ],
    targetFormats: '16:9 · Multi-Track Audio',
  },
];

export interface BeforeAfterSample {
  id: string;
  label: string;
  title: string;
  category: string;
  visualKey: VideoVisualKey;
  originalSummary: string;
  editedSummary: string;
  workPerformed: string[];
  outputSpecs: string;
  preset: 'color-grade' | 'product-ad' | 'reel-captions' | 'chroma-key';
}

export const BEFORE_AFTER_DEMOS: BeforeAfterSample[] = [
  {
    id: 'ba-cinema-grade',
    label: 'Sample Demonstration',
    title: 'Flat Handheld Street Clip to Cinema Color Grade',
    category: 'Cinematic Color Grading & Stabilization',
    visualKey: 'cinema',
    originalSummary: 'Uncorrected flat exposure, cool color cast, slight handheld micro-jitter, unedited framing.',
    editedSummary: 'Balanced highlights/shadows, teal-and-amber cinematic LUT, digital stabilization, and 2.39:1 framing.',
    workPerformed: [
      'Primary exposure & white-balance correction',
      'Dual-tone Teal & Amber film LUT grade',
      'Optical warp stabilization & speed-ramp ease',
      'Ambient city rain SFX & sub-bass swell',
    ],
    outputSpecs: '3840x2160 (4K) · 24fps · Rec.709',
    preset: 'color-grade',
  },
  {
    id: 'ba-product-commercial',
    label: 'Sample Demonstration',
    title: 'Static Product Frame to High-Converting Video Ad',
    category: 'Product Commercial',
    visualKey: 'product',
    originalSummary: 'Single raw studio product shot with flat room lighting and zero motion or offer callouts.',
    editedSummary: 'Controlled rim contrast, dynamic 3D-style zoom push, animated feature callouts, and bold CTA end-card.',
    workPerformed: [
      'Masking & specular highlight enhancement',
      'Keyframed camera push-in & light sweep',
      'Kinetic benefit callouts & pricing card',
      'Percussive whoosh & bass impact mix',
    ],
    outputSpecs: '1080x1920 & 1920x1080 · 30fps · H.264',
    preset: 'product-ad',
  },
  {
    id: 'ba-talking-head',
    label: 'Sample Demonstration',
    title: 'Long Uncut Studio Recording to Retention Reel',
    category: 'Social Media Reels & Shorts',
    visualKey: 'creator',
    originalSummary: 'Unedited camera recording with pauses, breaths, room noise, and no visual hierarchy.',
    editedSummary: 'Tight J-cuts removing dead air, punch-in reframing, word-highlighted captions, and de-noised voice.',
    workPerformed: [
      'Silence removal & breathless jump-cut pacing',
      'Automated noise gate, EQ & vocal compression',
      'Word-by-word animated retention captions',
      'B-roll cutaways & subtle riser transitions',
    ],
    outputSpecs: '1080x1920 (9:16) · 60fps · -14 LUFS',
    preset: 'reel-captions',
  },
  {
    id: 'ba-green-screen',
    label: 'Sample Demonstration',
    title: 'Chroma Key Studio Shot to Virtual Broadcast Set',
    category: 'Motion Graphics & VFX',
    visualKey: 'studio',
    originalSummary: 'Subject recorded against uneven green backdrop with spill light on shoulders.',
    editedSummary: 'Clean alpha matte pull, edge spill suppression, virtual studio backdrop, and depth-matched lighting.',
    workPerformed: [
      'Ultra-clean chroma key extraction & edge feather',
      'Color spill suppression & foreground match grade',
      'Custom dark editorial backdrop with depth blur',
      'Animated broadcast lower-third nameplate',
    ],
    outputSpecs: '1920x1080 · 30fps · Clean Alpha Match',
    preset: 'chroma-key',
  },
];

export type DemoSequenceType =
  | 'raw-to-cinema'
  | 'color-grade'
  | 'transitions'
  | 'slow-motion'
  | 'product-ad'
  | 'reel-captions'
  | 'audio-enhance'
  | 'logo-animate'
  | 'promo-montage'
  | 'ai-scene'
  | 'green-screen'
  | 'business-ad';

export interface ShortEditingDemo {
  id: string;
  number: string;
  title: string;
  durationSec: number;
  aspect: '16:9' | '9:16';
  category: string;
  sequenceType: DemoSequenceType;
  visualKey: VideoVisualKey;
  processSteps: string[];
  summary: string;
}

export const SHORT_EDITING_DEMOS: ShortEditingDemo[] = [
  {
    id: 'demo-01',
    number: '01',
    title: 'Raw Footage to Cinematic Final Video',
    durationSec: 18,
    aspect: '16:9',
    category: 'Cinematic Editing',
    sequenceType: 'raw-to-cinema',
    visualKey: 'cinema',
    processSteps: ['Raw Log Clip', 'Stabilize & Cut', 'Cinema Grade', 'Letterbox & SFX'],
    summary: 'Watch unedited handheld footage evolve into a stabilized, color-graded widescreen film sequence.',
  },
  {
    id: 'demo-02',
    number: '02',
    title: 'Before / After Color Grading',
    durationSec: 14,
    aspect: '16:9',
    category: 'Color Correction',
    sequenceType: 'color-grade',
    visualKey: 'cinema',
    processSteps: ['Flat Log Input', 'Exposure Balance', 'Shadow Separation', 'Film LUT Finish'],
    summary: 'Side-by-side wipe illustrating primary exposure recovery, skin tone protection, and contrast shaping.',
  },
  {
    id: 'demo-03',
    number: '03',
    title: 'Basic Cuts to Professional Transitions',
    durationSec: 12,
    aspect: '16:9',
    category: 'Editorial Rhythm',
    sequenceType: 'transitions',
    visualKey: 'studio',
    processSteps: ['Hard Jump Cut', 'Motion Blur Whip', 'Beat-Synced Match Cut', 'Seamless Flow'],
    summary: 'Replacing jarring jump cuts with directional whip pans, zoom matches, and L/J audio bridges.',
  },
  {
    id: 'demo-04',
    number: '04',
    title: 'Normal Clip to Dramatic Slow Motion',
    durationSec: 15,
    aspect: '16:9',
    category: 'Speed Ramping',
    sequenceType: 'slow-motion',
    visualKey: 'cinema',
    processSteps: ['1.0x Real Time', 'Speed Ramp Curve', '0.25x Optical Flow', 'Impact Snap Back'],
    summary: 'Smooth Bezier time-remapping from real-time motion into crisp slow motion and back on the beat.',
  },
  {
    id: 'demo-05',
    number: '05',
    title: 'Product Image to Commercial Video Ad',
    durationSec: 15,
    aspect: '9:16',
    category: 'Video Ads',
    sequenceType: 'product-ad',
    visualKey: 'product',
    processSteps: ['Static Photo', 'Parallax Depth', 'Feature Callouts', 'CTA End Frame'],
    summary: 'Turning a single studio product photograph into an animated vertical commercial ready for paid feeds.',
  },
  {
    id: 'demo-06',
    number: '06',
    title: 'Plain Video to Caption-Rich Instagram Reel',
    durationSec: 16,
    aspect: '9:16',
    category: 'Social Reels',
    sequenceType: 'reel-captions',
    visualKey: 'creator',
    processSteps: ['Uncut Speech', '0–3s Hook Banner', 'Highlighted Captions', 'SFX Pop Markers'],
    summary: 'Adding scroll-stopping headline hooks, active-word captions, and crisp vocal punch-ins.',
  },
  {
    id: 'demo-07',
    number: '07',
    title: 'Ordinary Audio to Enhanced Audio & Music',
    durationSec: 14,
    aspect: '16:9',
    category: 'Audio Mastering',
    sequenceType: 'audio-enhance',
    visualKey: 'creator',
    processSteps: ['Raw Mic Hiss', 'De-Noise & EQ', 'Music Ducking', '-14 LUFS Master'],
    summary: 'Cleaning background room noise, boosting vocal presence, and auto-ducking soundtrack beds.',
  },
  {
    id: 'demo-08',
    number: '08',
    title: 'Static Logo to Animated Brand Logo',
    durationSec: 10,
    aspect: '16:9',
    category: 'Motion Graphics',
    sequenceType: 'logo-animate',
    visualKey: 'studio',
    processSteps: ['Flat Vector Mark', 'Stroke Reveal', 'Metallic Light Sweep', 'Tagline Lockup'],
    summary: 'Transforming a static PNG or SVG brand mark into an authoritative intro/outro sting.',
  },
  {
    id: 'demo-09',
    number: '09',
    title: 'Raw Clips to Promotional Video',
    durationSec: 20,
    aspect: '16:9',
    category: 'Promo Sequence',
    sequenceType: 'promo-montage',
    visualKey: 'studio',
    processSteps: ['Unordered B-Roll', 'Story Sequencing', 'Beat Grid Markers', 'Polished Promo'],
    summary: 'Assembling scattered event or workspace clips into a tight narrative promotional showcase.',
  },
  {
    id: 'demo-10',
    number: '10',
    title: 'AI-Generated Scene Integration',
    durationSec: 18,
    aspect: '16:9',
    category: 'AI Production',
    sequenceType: 'ai-scene',
    visualKey: 'cinema',
    processSteps: ['Script & Storyboard', 'AI Concept Plates', 'Foreground Composite', 'Unified Grade'],
    summary: 'Combining AI-assisted concept visuals and storyboards cleanly with human editorial rhythm.',
  },
  {
    id: 'demo-11',
    number: '11',
    title: 'Green Screen Background Replacement',
    durationSec: 15,
    aspect: '16:9',
    category: 'VFX & Keying',
    sequenceType: 'green-screen',
    visualKey: 'studio',
    processSteps: ['Chroma Key Plate', 'Spill Suppression', 'Studio Backdrop', 'Edge Light Match'],
    summary: 'Clean keying, spill removal, and realistic depth-of-field backdrop integration.',
  },
  {
    id: 'demo-12',
    number: '12',
    title: 'Basic Business Footage to Professional Ad',
    durationSec: 24,
    aspect: '16:9',
    category: 'Business Ads',
    sequenceType: 'business-ad',
    visualKey: 'product',
    processSteps: ['Shop Clip', 'Problem Hook', 'Proof & Offer', 'Direct Contact CTA'],
    summary: 'Structuring everyday business footage into a persuasive Problem -> Solution -> Call-to-Action commercial.',
  },
];

export interface PortfolioSampleItem {
  id: string;
  category: Exclude<PortfolioCategoryFilter, 'all'>;
  categoryLabel: string;
  title: string;
  isSampleDemo: true;
  visualKey: VideoVisualKey;
  sequenceType: DemoSequenceType;
  originalFootageNote: string;
  editedFootageNote: string;
  workPerformed: string[];
  outputDetails: string;
  duration: string;
  aspectRatio: '16:9' | '9:16';
  inquiryPreset: string;
}

export const PORTFOLIO_SAMPLES: PortfolioSampleItem[] = [
  {
    id: 'ps-cinematic',
    category: 'cinematic',
    categoryLabel: 'Cinematic',
    title: 'Blue Hour Urban Journey — Short Film Sequence',
    isSampleDemo: true,
    visualKey: 'cinema',
    sequenceType: 'raw-to-cinema',
    originalFootageNote: 'Flat camera profile with uneven street exposure and unpaced wide shots.',
    editedFootageNote: 'Graded teal/amber contrast, stabilized camera motion, and cinema letterbox framing.',
    workPerformed: ['Color Grading', 'Optical Stabilization', 'Ambient Sound Design'],
    outputDetails: '4K UHD · 24fps · Stereo Master',
    duration: '0:18',
    aspectRatio: '16:9',
    inquiryPreset: 'Cinematic Editing',
  },
  {
    id: 'ps-reels',
    category: 'reels',
    categoryLabel: 'Reels & Shorts',
    title: 'Founder Insight — High-Retention Vertical Reel',
    isSampleDemo: true,
    visualKey: 'creator',
    sequenceType: 'reel-captions',
    originalFootageNote: 'Uncut talking-head recording with natural pauses and no visual text cues.',
    editedFootageNote: 'Tight jump-cuts, dynamic hook banner, and animated highlighted subtitles.',
    workPerformed: ['Jump-Cut Pacing', 'Animated Captions', 'Vocal Compression'],
    outputDetails: '1080x1920 · 60fps · -14 LUFS',
    duration: '0:16',
    aspectRatio: '9:16',
    inquiryPreset: 'Social Media Reels & Shorts',
  },
  {
    id: 'ps-product-ad',
    category: 'product-ads',
    categoryLabel: 'Product Ads',
    title: 'Chronograph & Serum — 15s Product Launch Ad',
    isSampleDemo: true,
    visualKey: 'product',
    sequenceType: 'product-ad',
    originalFootageNote: 'Static commercial product photography on dark slate surface.',
    editedFootageNote: 'Motion parallax push, kinetic benefit callouts, and high-contrast CTA card.',
    workPerformed: ['Motion Parallax', 'Offer Callouts', 'SFX Whoosh Mix'],
    outputDetails: '1080x1920 / 16:9 · 30fps · Ad-Ready',
    duration: '0:15',
    aspectRatio: '9:16',
    inquiryPreset: 'Professional Video Ads',
  },
  {
    id: 'ps-business-ad',
    category: 'business-ads',
    categoryLabel: 'Business Ads',
    title: 'Local Brand & Service Spotlight Commercial',
    isSampleDemo: true,
    visualKey: 'studio',
    sequenceType: 'business-ad',
    originalFootageNote: 'Separate handheld clips of workspace and product walkthrough.',
    editedFootageNote: 'Structured Hook-Value-Offer commercial narrative with clean brand lower thirds.',
    workPerformed: ['Ad Script Structure', 'Lower Thirds', 'CTA End Slate'],
    outputDetails: '1920x1080 · 30fps · MP4 H.264',
    duration: '0:24',
    aspectRatio: '16:9',
    inquiryPreset: 'Professional Video Ads',
  },
  {
    id: 'ps-motion',
    category: 'motion',
    categoryLabel: 'Motion Graphics',
    title: 'Editorial Brand Identity & Kinetic Title Pack',
    isSampleDemo: true,
    visualKey: 'studio',
    sequenceType: 'logo-animate',
    originalFootageNote: 'Static vector logo mark and plain document title.',
    editedFootageNote: 'Precision geometric reveal, light sweep highlights, and synchronized audio hit.',
    workPerformed: ['Logo Animation', 'Kinetic Typography', 'Audio Sting Sync'],
    outputDetails: '1920x1080 · 60fps · Alpha + MP4',
    duration: '0:10',
    aspectRatio: '16:9',
    inquiryPreset: 'Motion Graphics & VFX',
  },
  {
    id: 'ps-ai',
    category: 'ai',
    categoryLabel: 'AI Video',
    title: 'AI Storyboard to Composited Concept Teaser',
    isSampleDemo: true,
    visualKey: 'cinema',
    sequenceType: 'ai-scene',
    originalFootageNote: 'Written concept brief without physical set locations.',
    editedFootageNote: 'AI-assisted storyboard scenes, voiceover pacing, and graded final assembly.',
    workPerformed: ['AI Storyboarding', 'AI Voiceover Sync', 'Scene Compositing'],
    outputDetails: '1920x1080 · 24fps · MP4',
    duration: '0:18',
    aspectRatio: '16:9',
    inquiryPreset: 'AI Video Production',
  },
  {
    id: 'ps-corporate',
    category: 'corporate',
    categoryLabel: 'Corporate',
    title: 'Multi-Track Interview & Company Explainer',
    isSampleDemo: true,
    visualKey: 'creator',
    sequenceType: 'audio-enhance',
    originalFootageNote: 'Raw conference room audio with ambient HVAC hum and long pauses.',
    editedFootageNote: 'Cleaned broadcast voice track, lower-third speaker titles, and screen cutaways.',
    workPerformed: ['Audio Restoration', 'Speaker Lower Thirds', 'Cutaway Pacing'],
    outputDetails: '1920x1080 · 30fps · Broadcast Audio',
    duration: '0:14',
    aspectRatio: '16:9',
    inquiryPreset: 'Corporate & Explainer Video',
  },
  {
    id: 'ps-youtube',
    category: 'youtube',
    categoryLabel: 'YouTube',
    title: 'Creator Documentary & Long-Form Retention Cut',
    isSampleDemo: true,
    visualKey: 'studio',
    sequenceType: 'promo-montage',
    originalFootageNote: '25+ minutes of raw camera A-roll and scattered B-roll clips.',
    editedFootageNote: 'Paced chapter structure, visual callouts, speed-ramped transitions, and music beds.',
    workPerformed: ['Chapter Structuring', 'Beat Transitions', 'Color Consistency'],
    outputDetails: '4K 3840x2160 · 60fps · YouTube Spec',
    duration: '0:20',
    aspectRatio: '16:9',
    inquiryPreset: 'Professional Editing',
  },
];

export const PRODUCTION_WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Understand Your Vision',
    description: 'We discuss your video goals, target audience, editing style, platform rules, and visual references.',
  },
  {
    step: '02',
    title: 'Receive Your Footage',
    description: 'You share raw clips, images, logos, voice tracks, and notes via your preferred secure cloud link.',
  },
  {
    step: '03',
    title: 'Analyze the Footage',
    description: 'We inspect resolution, frame rate, lighting, audio noise, and scene structure before cutting.',
  },
  {
    step: '04',
    title: 'Plan the Edit',
    description: 'We map the narrative arc, hook timing, scene order, music tempo, captions, and graphic callouts.',
  },
  {
    step: '05',
    title: 'Professional Editing',
    description: 'We remove dead air, assemble the primary sequence, sync A-roll/B-roll, and tighten pacing.',
  },
  {
    step: '06',
    title: 'Visual Enhancement',
    description: 'We apply color correction, cinematic grading, motion graphics, overlays, and smooth transitions.',
  },
  {
    step: '07',
    title: 'Audio & Voice Enhancement',
    description: 'We denoise dialogue, balance music levels, add sound effects, and master loudness cleanly.',
  },
  {
    step: '08',
    title: 'Preview and Feedback',
    description: 'We share a review cut so you can note exact timestamps for revisions and fine adjustments.',
  },
  {
    step: '09',
    title: 'Final Delivery',
    description: 'We export your approved video in your target 1080p/4K format and platform aspect ratios.',
  },
];

export const AD_STUDIO_WORKFLOW_STEPS = [
  'Understand product or service value',
  'Define target audience & platform',
  'Craft opening hook & ad concept',
  'Structure persuasive short-form script',
  'Plan visual beats & offer timing',
  'Prepare product visuals or AI scenes where needed',
  'Design motion graphics, pricing & benefit callouts',
  'Add voiceover, music bed & crisp SFX',
  'Tighten conversion pacing & rhythm',
  'Build clear Call-to-Action end frame',
  'Adapt formats for 9:16, 1:1 & 16:9',
  'Master & export ad-ready deliverables',
];

export interface AdFormatShowcase {
  id: string;
  durationLabel: string;
  durationSec: number;
  title: string;
  bestFor: string;
  structure: string;
  aspect: '9:16' | '16:9';
  sequenceType: DemoSequenceType;
  visualKey: VideoVisualKey;
}

export const AD_FORMAT_SHOWCASES: AdFormatShowcase[] = [
  {
    id: 'ad-10s',
    durationLabel: '10s',
    durationSec: 10,
    title: '10-Second Product Hook Clip',
    bestFor: 'Instagram Stories, TikTok Top-of-Funnel & Retargeting',
    structure: '2s Pattern Interrupt -> 5s Product Hero Visual -> 3s Direct Offer CTA',
    aspect: '9:16',
    sequenceType: 'product-ad',
    visualKey: 'product',
  },
  {
    id: 'ad-15s',
    durationLabel: '15s',
    durationSec: 15,
    title: '15-Second Social Media Ad',
    bestFor: 'Meta Reels Ads, YouTube Shorts & E-Commerce Feeds',
    structure: '3s Problem Hook -> 8s Transformation & Benefits -> 4s Offer & Link CTA',
    aspect: '9:16',
    sequenceType: 'reel-captions',
    visualKey: 'creator',
  },
  {
    id: 'ad-30s',
    durationLabel: '30s',
    durationSec: 20,
    title: '30-Second Brand Commercial',
    bestFor: 'Product Launches, YouTube Pre-Roll & Landing Pages',
    structure: 'Story Opener -> Key Differentiators -> Social Context -> Brand Lockup CTA',
    aspect: '16:9',
    sequenceType: 'raw-to-cinema',
    visualKey: 'cinema',
  },
  {
    id: 'ad-60s',
    durationLabel: '60s',
    durationSec: 24,
    title: '60-Second Promotional Showcase',
    bestFor: 'SaaS Walkthroughs, Real Estate & Business Profiles',
    structure: 'Deep Context -> Feature Sequence -> Customer Workflow -> Consultation CTA',
    aspect: '16:9',
    sequenceType: 'business-ad',
    visualKey: 'studio',
  },
];

export interface PricingTier {
  id: string;
  name: string;
  tagline: string;
  idealFor: string;
  included: string[];
  ctaLabel: string;
  inquiryValue: string;
  highlighted?: boolean;
}

export const PRICING_PACKAGES: PricingTier[] = [
  {
    id: 'basic',
    name: 'Basic Editing',
    tagline: 'Clean Cuts & Essential Polish',
    idealFor: 'Talking-head clips, simple announcements, and trim cleanups',
    included: [
      'Trimming, silence removal & sequence assembly',
      'Basic exposure & color balance',
      'Audio normalization & clean background music',
      'Standard transitions & 1080p export',
    ],
    ctaLabel: 'Get a Quote',
    inquiryValue: 'Basic Editing',
  },
  {
    id: 'professional',
    name: 'Professional Editing',
    tagline: 'Creator & Retention Pacing',
    idealFor: 'YouTube creators, Instagram Reels, podcasts, and vlogs',
    included: [
      'Dynamic pacing, J/L cuts & B-roll integration',
      'Animated captions, subtitles & title callouts',
      'Voice enhancement & SFX risers/transitions',
      'Multi-format aspect ratio exports',
    ],
    ctaLabel: 'Get a Quote',
    inquiryValue: 'Professional Editing',
    highlighted: true,
  },
  {
    id: 'cinematic',
    name: 'Cinematic Editing',
    tagline: 'Film Look & Visual Storytelling',
    idealFor: 'Travel films, short documentaries, brand stories & trailers',
    included: [
      'Shot-matched color correction & film grading',
      'Speed ramping, slow motion & stabilization',
      'Atmospheric layered sound design',
      'Up to 4K high-bitrate mastering',
    ],
    ctaLabel: 'Get a Quote',
    inquiryValue: 'Cinematic Editing',
  },
  {
    id: 'video-ads',
    name: 'Professional Video Ads',
    tagline: 'Conversion-Focused Commercials',
    idealFor: 'E-commerce products, local businesses, apps & seasonal offers',
    included: [
      'Hook structure & ad script refinement',
      'Kinetic benefit overlays & CTA end-cards',
      '10s / 15s / 30s cutdown variations',
      '9:16 + 1:1 + 16:9 ad-platform formatting',
    ],
    ctaLabel: 'Get a Quote',
    inquiryValue: 'Professional Video Ads',
  },
  {
    id: 'ai-production',
    name: 'AI Video Production',
    tagline: 'AI-Assisted Concept & Visuals',
    idealFor: 'Concept teasers, faceless explainers & storyboarded commercials',
    included: [
      'AI-assisted script & visual storyboard',
      'AI voiceover pacing & subtitle styling',
      'AI background/scene integration (provider-dependent)',
      'Full human editorial finishing & sound mix',
    ],
    ctaLabel: 'Get a Quote',
    inquiryValue: 'AI Video Production',
  },
  {
    id: 'custom',
    name: 'Custom Projects',
    tagline: 'Monthly Retainers & Series',
    idealFor: 'Agencies, ongoing YouTube channels & multi-video campaigns',
    included: [
      'Dedicated editing schedule & style guide',
      'Bulk turnaround workflows & template kits',
      'Multi-language subtitle or format variants',
      'Direct project coordination with Sohit Aarya',
    ],
    ctaLabel: 'Contact Us',
    inquiryValue: 'Custom Projects',
  },
];

export function filterPortfolioSamples(
  samples: PortfolioSampleItem[],
  category: PortfolioCategoryFilter
): PortfolioSampleItem[] {
  if (category === 'all') return samples;
  return samples.filter((s) => s.category === category);
}

export interface VideoInquiryInput {
  name: string;
  email: string;
  whatsapp?: string;
  projectType: string;
  duration: string;
  platform: string;
  description: string;
  referenceLink?: string;
  deadline: string;
  budget: string;
}

export interface VideoInquiryValidationResult {
  valid: boolean;
  errors: string[];
  sanitized: VideoInquiryInput;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateVideoEditingInquiry(raw: Partial<VideoInquiryInput>): VideoInquiryValidationResult {
  const sanitized: VideoInquiryInput = {
    name: String(raw.name || '').trim().slice(0, 120),
    email: String(raw.email || '').trim().slice(0, 160),
    whatsapp: String(raw.whatsapp || '').trim().slice(0, 40),
    projectType: String(raw.projectType || 'Professional Editing').trim().slice(0, 100),
    duration: String(raw.duration || '30 Seconds').trim().slice(0, 60),
    platform: String(raw.platform || 'Instagram Reels / YouTube Shorts').trim().slice(0, 80),
    description: String(raw.description || '').trim().slice(0, 3000),
    referenceLink: String(raw.referenceLink || '').trim().slice(0, 400),
    deadline: String(raw.deadline || 'Within 3-5 Days').trim().slice(0, 60),
    budget: String(raw.budget || 'Discuss Custom Quote').trim().slice(0, 80),
  };

  const errors: string[] = [];
  if (sanitized.name.length < 2) {
    errors.push('Please enter your name or company name (at least 2 characters).');
  }
  if (!EMAIL_RE.test(sanitized.email)) {
    errors.push('Please enter a valid email address.');
  }
  if (sanitized.description.length < 10) {
    errors.push('Please describe your video project (at least 10 characters).');
  }
  if (sanitized.referenceLink && !/^https?:\/\//i.test(sanitized.referenceLink)) {
    errors.push('Reference or footage link must start with http:// or https://.');
  }

  return {
    valid: errors.length === 0,
    errors,
    sanitized,
  };
}

export function buildVideoInquiryMailto(
  inquiry: VideoInquiryInput,
  recipientEmail = VIDEO_EDITING_CONFIG.email
): string {
  const subject = encodeURIComponent(
    `Video Editing Inquiry: ${inquiry.projectType} — ${inquiry.name}`
  );
  const body = encodeURIComponent(
    [
      `Hello ${VIDEO_EDITING_CONFIG.creatorName},`,
      '',
      'I would like to request a quote for video editing services:',
      `• Name / Company: ${inquiry.name}`,
      `• Reply Email: ${inquiry.email}`,
      inquiry.whatsapp ? `• WhatsApp: ${inquiry.whatsapp}` : null,
      `• Service Type: ${inquiry.projectType}`,
      `• Approx. Duration: ${inquiry.duration}`,
      `• Target Platform: ${inquiry.platform}`,
      `• Expected Deadline: ${inquiry.deadline}`,
      `• Budget Range: ${inquiry.budget}`,
      inquiry.referenceLink ? `• Reference / Footage Link: ${inquiry.referenceLink}` : null,
      '',
      'Project Instructions:',
      inquiry.description,
    ]
      .filter(Boolean)
      .join('\n')
  );
  return `mailto:${recipientEmail}?subject=${subject}&body=${body}`;
}

export function buildVideoInquiryWhatsappUrl(
  inquiry: VideoInquiryInput,
  whatsappNumber = VIDEO_EDITING_CONFIG.whatsappNumber
): string {
  const cleanDigits = whatsappNumber.replace(/[^\d]/g, '');
  const text = encodeURIComponent(
    [
      `Hello ${VIDEO_EDITING_CONFIG.creatorName},`,
      `I want to hire you for video editing.`,
      `Name: ${inquiry.name}`,
      `Email: ${inquiry.email}`,
      `Service: ${inquiry.projectType}`,
      `Duration: ${inquiry.duration} | Platform: ${inquiry.platform}`,
      `Deadline: ${inquiry.deadline} | Budget: ${inquiry.budget}`,
      inquiry.referenceLink ? `Reference: ${inquiry.referenceLink}` : null,
      `Details: ${inquiry.description}`,
    ]
      .filter(Boolean)
      .join('\n')
  );
  return cleanDigits ? `https://wa.me/${cleanDigits}?text=${text}` : `https://wa.me/?text=${text}`;
}

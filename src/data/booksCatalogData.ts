/**
 * MultipleDarkNews — Paid Digital PDF Books Catalog & Pure Business Logic
 * Zero browser/DOM/binary image imports so Node server, Cloudflare Worker, and unit tests run cleanly.
 */

export type BookCategory =
  | 'All'
  | 'Web Development'
  | 'Video Editing & Ads'
  | 'SEO & Digital Growth'
  | 'AI & Automation'
  | 'Productivity & Study';

export const BOOK_CATEGORIES: BookCategory[] = [
  'All',
  'Web Development',
  'Video Editing & Ads',
  'SEO & Digital Growth',
  'AI & Automation',
  'Productivity & Study',
];

export type BookCurrency = 'INR' | 'USD';

export interface BookChapter {
  title: string;
  summary: string;
  keyTakeaways: string[];
  body: string;
}

export interface BookDefinition {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  author: string;
  category: Exclude<BookCategory, 'All'>;
  language: string;
  pages: number;
  fileSizeLabel: string;
  priceInr: number;
  mrpInr?: number;
  priceUsd: number;
  mrpUsd?: number;
  coverImage: string;
  description: string;
  highlights: string[];
  sampleExcerpt: string;
  chapters: BookChapter[];
  isFeatured?: boolean;
  published: boolean;
  paymentLinkUrl?: string;
  hasUploadedPdf?: boolean;
  uploadedPdfFileName?: string;
  sourcePdfUrl?: string;
  isbn?: string;
  seoTitle?: string;
  seoDescription?: string;
  keywords?: string[];
  updatedAt: string;
}

export interface SellerPaymentConfig {
  payeeName: string;
  upiId: string;
  upiQrImageUrl?: string;
  globalPaymentLink: string;
  whatsappNumber: string;
  supportEmail: string;
  hasAccessCode?: boolean;
}

export type PaymentMethodKind = 'FREE' | 'UPI_UTR' | 'PAYMENT_LINK' | 'ACCESS_CODE';

export interface BookOrderRecord {
  orderId: string;
  bookId: string;
  bookSlug: string;
  bookTitle: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone?: string;
  paymentMethod: PaymentMethodKind;
  referenceCode: string;
  amountLabel: string;
  downloadsUsed?: number;
  maxDownloads?: number;
  downloadToken?: string;
  createdAt: string;
}

export interface DownloadSupportClaim {
  claimId: string;
  bookId: string;
  bookSlug: string;
  bookTitle: string;
  buyerEmail: string;
  buyerPhone: string;
  paymentMethod?: string;
  referenceCode?: string;
  note?: string;
  status: 'pending' | 'resolved';
  recoveryDownloadUrl?: string;
  createdAt: string;
  resolvedAt?: string;
}

export const COVER_PRESETS: Array<{ id: string; label: string; url: string }> = [
  { id: 'web-tools', label: 'Obsidian Circuit (Tech & Code)', url: '/assets/books/web-tools-blueprint.jpg' },
  { id: 'video-ads', label: 'Cinema Prism (Video & Ads)', url: '/assets/books/video-ads-playbook.jpg' },
  { id: 'seo-edge', label: 'Emerald Grid (SEO & Growth)', url: '/assets/books/seo-edge-mastery.jpg' },
  { id: 'starter', label: 'Ivory Swiss (Guides & Notes)', url: '/assets/books/creator-starter-guide.jpg' },
];

export const DEFAULT_SELLER_CONFIG: SellerPaymentConfig = {
  payeeName: 'MultipleDarkNews',
  upiId: '9006404406-efed@ibl',
  upiQrImageUrl: '/assets/books/upi-qr-clean.png',
  globalPaymentLink: '',
  whatsappNumber: '',
  supportEmail: 'contact@multipledarknews.com',
  hasAccessCode: false,
};

export const BUILTIN_BOOKS_CATALOG: BookDefinition[] = [
  {
    id: 'book-the-handbook-of-mens-style',
    slug: 'the-handbook-of-mens-style-pdf',
    title: "The Handbook of Men's Style",
    subtitle: "Essential guide to tailoring, wardrobe classics, footwear, accessories, and timeless grooming — by Michael B. Dougherty",
    author: 'Michael B. Dougherty',
    category: 'Productivity & Study',
    language: 'English',
    pages: 240,
    fileSizeLabel: 'PDF • 44.8 MB (240 Pages)',
    priceInr: 49,
    mrpInr: 399,
    priceUsd: 1,
    mrpUsd: 8,
    isbn: '978-0-307-88888-2',
    coverImage: '/assets/books/the-handbook-of-mens-style.jpg',
    sourcePdfUrl: '',
    hasUploadedPdf: true,
    uploadedPdfFileName: "The Handbook of Men's Style - Michael B. Dougherty.pdf",
    seoTitle: "The Handbook of Men's Style PDF Download (₹49) | Michael B. Dougherty",
    seoDescription:
      "Download The Handbook of Men's Style PDF (240 pages, ₹49) by Michael B. Dougherty. Master custom tailoring, wardrobe capsules, footwear, accessories, and classic grooming.",
    keywords: [
      "the handbook of mens style pdf",
      "michael b dougherty mens style book",
      "mens tailoring and wardrobe guide pdf",
      "classic menswear styling ebook",
      "handbook of mens style pdf download 49",
    ],
    description:
      "Get the complete digital edition of The Handbook of Men's Style by Michael B. Dougherty. The definitive practical guide to understanding bespoke tailoring, high-quality fabrics, capsule wardrobes, footwear craftsmanship, accessories, and enduring elegance for modern gentlemen.",
    highlights: [
      "Complete digital PDF edition (₹49 instant download after confirmation)",
      "Essential guide to tailoring, fit, fabrics, and bespoke craftsmanship",
      "Wardrobe essentials: suits, blazers, dress shirts, trousers, and outerwear",
      "Footwear masterclass: oxfords, loafers, boots, and leather maintenance",
      "Accessories & grooming: ties, watches, cuff links, and timeless style rules",
    ],
    sampleExcerpt:
      "True style is not about following fleeting trends; it is about understanding proportion, quality fabrics, immaculate fit, and timeless confidence.",
    isFeatured: true,
    published: true,
    updatedAt: '2026-12-07',
    chapters: [
      {
        title: 'Chapter 1 — Foundations of Men Style & Fit',
        summary: 'Why fit is the absolute cornerstone of elegance and how to evaluate shoulder seams, sleeve length, and jacket drape.',
        keyTakeaways: [
          'Fit dictates 90 percent of how expensive a garment appears.',
          'Always prioritize shoulder fit over chest or waist when buying tailored jackets.',
          'Understand natural drape versus stiff synthetic padding.',
        ],
        body: 'Explores the core principles of proportion, silhouette, posture, and tailoring terminology every gentleman should master.',
      },
      {
        title: 'Chapter 2 — The Tailored Wardrobe: Suits & Blazers',
        summary: 'Navigating single-breasted vs double-breasted suits, fabric weights, navy/charcoal staples, and versatile odd jackets.',
        keyTakeaways: [
          'Build your core wardrobe around solid navy and charcoal gray single-breasted wool suits.',
          'Learn the differences between tropical wool, flannel, tweed, and summer linen.',
          'Pair patterned odd jackets with neutral trousers for effortless versatility.',
        ],
        body: 'A comprehensive breakdown of tailoring construction, canvas types, button stances, vents, and seasonal fabrics.',
      },
      {
        title: 'Chapter 3 — Shirts, Trousers & Knitwear',
        summary: 'Collar spreads, cuff styles, crisp cotton weaves, pleated vs flat-front trousers, and Merino wool sweaters.',
        keyTakeaways: [
          'Keep crisp white and light blue poplin/twill dress shirts as your everyday foundation.',
          'Ensure trousers break cleanly or rest with a slight graze against shoe laces.',
          'Invest in fine gauge cashmere and Merino wool knitwear for layering.',
        ],
        body: 'Covers shirt tailoring details, trousers rise and drape, and knitwear textures for smart-casual and formal occasions.',
      },
      {
        title: 'Chapter 4 — Footwear Craftsmanship & Leather Care',
        summary: 'Goodyear welted shoes, oxford vs derby, monk straps, loafers, boot styles, and proper conditioning routines.',
        keyTakeaways: [
          'Goodyear welted shoes can be resoled repeatedly and last decades.',
          'Match belt leather and color precisely with your dress shoes.',
          'Use cedar shoe trees immediately after wearing to absorb moisture and maintain shape.',
        ],
        body: 'Details shoemaking craftsmanship, leather types (calfskin, suede, cordovan), and essential maintenance schedules.',
      },
      {
        title: 'Chapter 5 — Accessories, Outerwear & Grooming',
        summary: 'Neckties, pocket squares, trench coats, overcoats, watches, fragrance, and timeless grooming standards.',
        keyTakeaways: [
          'Never match your tie and pocket square in the exact same fabric pattern.',
          'Invest in a classic camel hair overcoat or double-breasted trench coat.',
          'Keep grooming understated, clean, and consistent.',
        ],
        body: 'The finishing touches: tying neckties properly, choosing versatile timepieces, outerwear layering, and daily grooming essentials.',
      },
    ],
  },
  {
    id: 'book-inner-game-of-tennis',
    slug: 'the-inner-game-of-tennis-pdf',
    title: 'The Inner Game of Tennis: The Classic Guide to the Mental Side of Peak Performance',
    subtitle: 'Master effortless focus, quiet self-doubt (Self 1), and perform at your peak under pressure — by W. Timothy Gallwey',
    author: 'W. Timothy Gallwey',
    category: 'Productivity & Study',
    language: 'English',
    pages: 145,
    fileSizeLabel: 'PDF • 1.3 MB (145 Pages)',
    priceInr: 49,
    mrpInr: 299,
    priceUsd: 1,
    mrpUsd: 6,
    isbn: '978-0-307-75885-9',
    coverImage: '/assets/books/the-inner-game-of-tennis.jpg',
    sourcePdfUrl: '/assets/aistudio/The_Inner_Game_of_Tennis__The_C_-_W._Timothy_Gallwey_91292a7b.pdf',
    hasUploadedPdf: true,
    uploadedPdfFileName: 'The Inner Game of Tennis - W. Timothy Gallwey.pdf',
    seoTitle: 'The Inner Game of Tennis PDF Download (₹49) | W. Timothy Gallwey',
    seoDescription:
      'Download The Inner Game of Tennis PDF (145 pages, ₹49) by W. Timothy Gallwey. Master Self 1 vs Self 2, effortless focus, habit change, and peak mental performance.',
    keywords: [
      'the inner game of tennis pdf',
      'the inner game of tennis book',
      'w timothy gallwey inner game of tennis',
      'inner game of tennis pdf download 49',
      'the mental side of peak performance',
      'self 1 and self 2 peak performance',
      'sports psychology pdf ebook',
      'focus concentration mindset book pdf',
    ],
    description:
      'Get the complete 145-page digital PDF edition of The Inner Game of Tennis: The Classic Guide to the Mental Side of Peak Performance by W. Timothy Gallwey (2008 Random House Trade Paperbacks edition, featuring a Foreword by Pete Carroll and Preface by Zach Kleinman). Discover how quieting Self 1—your inner critic—and trusting Self 2 unlocks relaxed concentration, natural skill acquisition, and peak performance across sports, study, work, and daily life.',
    highlights: [
      'Complete 145-page digital PDF edition (₹49 instant download after confirmation)',
      'Understand Self 1 (the conscious critic) vs. Self 2 (your natural high-performance capability)',
      'Practical mental focus drills including nonjudgmental observation and the Bounce-Hit method',
      'Step-by-step framework for breaking old technical habits without forcing or over-thinking',
      'Includes Foreword by Pete Carroll, Preface by Zach Kleinman, and all 10 full chapters',
    ],
    sampleExcerpt:
      'Every game is composed of two parts: an outer game played against an external opponent, and an inner game played inside the mind against self-doubt, lapses in focus, and anxiety. Learning to quiet Self 1 and trust Self 2 is the doorway to peak performance on the court and off it.',
    isFeatured: true,
    published: true,
    updatedAt: '2026-12-04',
    chapters: [
      {
        title: 'Chapter One — Reflections on the Mental Side of Tennis',
        summary: 'Why mental interference—not lack of technical instruction—causes most unforced errors.',
        keyTakeaways: [
          'Distinguish between the Outer Game (strokes and tactics) and the Inner Game (mental calm and focus).',
          'Notice how trying too hard creates physical tension and stiff execution.',
          'Observe your shots clearly instead of judging yourself as good or bad.',
        ],
        body: 'Introduces how players often perform far below their capability when over-instructing themselves mid-rally, and why shifting attention toward calm awareness unlocks fluid movement.',
      },
      {
        title: 'Chapter Two — The Discovery of the Two Selves',
        summary: 'Meeting Self 1 (the verbal teller and critic) and Self 2 (the instinctive doer).',
        keyTakeaways: [
          'Self 1 issues verbal commands and criticizes outcomes.',
          'Self 2 coordinates thousands of muscles effortlessly when undisturbed.',
          'Peak performance begins when you align trust between Self 1 and Self 2.',
        ],
        body: 'Explains the central Inner Game model: improving your game requires improving the relationship between the conscious ego mind (Self 1) and the capable subconscious body-mind (Self 2).',
      },
      {
        title: 'Chapter Three — Quieting Self 1',
        summary: 'Letting go of harsh self-judgment and letting the mind become still.',
        keyTakeaways: [
          'Replace "good shot / bad shot" labels with neutral sensory observation.',
          'Judgment triggers defensive over-correction; neutral awareness invites natural adjustment.',
          'Use calm attention on ball trajectory, spin, and rhythm to quiet inner chatter.',
        ],
        body: 'Demonstrates practical ways to silence negative self-talk and mental evaluation so natural athletic adjustments emerge without muscular tightness.',
      },
      {
        title: 'Chapter Four — Trusting Self 2',
        summary: 'Stepping back so instinctive coordination can execute what it already knows.',
        keyTakeaways: [
          'Respect Self 2 by giving clear visual pictures rather than micromanaging muscle mechanics.',
          'Let mistakes happen without panic so natural feedback loops work.',
          'Experience effortless flow when mental interference pauses.',
        ],
        body: 'Shows how trusting Self 2 feels like "letting it happen" instead of "making it happen," liberating fluidity under competitive pressure.',
      },
      {
        title: 'Chapter Five — Discovering Technique',
        summary: 'Learning physical form through imagery, imitation, and feeling rather than rigid drills.',
        keyTakeaways: [
          'Pictures teach Self 2 far better than complex verbal checklists.',
          'Experiment playfully with grip, swing path, and follow-through.',
          'Pay close attention to tactile feedback and ball flight rather than textbook stiffness.',
        ],
        body: 'Reframes technical coaching around visual demonstration and experiential feel so learners absorb sound strokes rapidly.',
      },
      {
        title: 'Chapter Six — Changing Habits',
        summary: 'Replacing ingrained patterns effortlessly instead of fighting old muscle memory.',
        keyTakeaways: [
          'Fighting an old habit directly strengthens anxiety and resistance.',
          'Start a new groove consciously by picturing the desired outcome and observing without judgment.',
          'Follow the structured 4-step Inner Game learning loop for lasting change.',
        ],
        body: 'Outlines a calm alternative to forceful habit-breaking: observe the existing habit cleanly, visualize the desired result, trust Self 2, and note results objectively.',
      },
      {
        title: 'Chapter Seven — Concentration: Learning to Focus',
        summary: 'Training relaxed, absorbed attention through Bounce-Hit, sight, sound, and feel.',
        keyTakeaways: [
          'True concentration is effortless fascination rather than strained squinting or tension.',
          'Track seams of the ball, say "Bounce" and "Hit" mentally, and listen to crisp contact.',
          'Return attention gently to the ball whenever your mind wanders to the score.',
        ],
        body: 'Details timeless concentration anchors—visual focus, rhythmic auditory cues, and body sensation—that keep you anchored in the present point.',
      },
      {
        title: 'Chapter Eight — Games People Play on the Court',
        summary: 'Recognizing ego-driven motives, image protection, and excuse-making habits.',
        keyTakeaways: [
          'Notice subtle ego games: playing to impress, hiding weakness, or sabotaging focus.',
          'Spot fear of failure before it tightens key points.',
          'Detach self-worth from match score so you compete freely.',
        ],
        body: 'Examines the psychological traps athletes fall into—seeking validation, avoiding embarrassment, or inventing excuses—and how self-awareness dissolves them.',
      },
      {
        title: 'Chapter Nine — The Meaning of Competition',
        summary: 'Viewing opponents as partners who challenge you to reach your personal best.',
        keyTakeaways: [
          'Overcoming obstacles matters more than humiliating an opponent.',
          'Tough matches expose growth areas and deepen resilience.',
          'True winning means giving full effort with composure regardless of the scoreboard.',
        ],
        body: 'Redefines winning and losing around maximum effort and obstacle mastery rather than fragile status comparison.',
      },
      {
        title: 'Chapter Ten — The Inner Game Off the Court',
        summary: 'Applying nonjudgmental awareness, calm focus, and Self 2 trust to work, study, and life.',
        keyTakeaways: [
          'Calm stability under stress starts inside perception rather than external circumstances.',
          'The same focus principles apply to business, music, learning, and everyday challenges.',
          'Cultivate steady clarity wherever performance matters.',
        ],
        body: 'Brings the entire philosophy together for students, creators, leaders, and professionals seeking calm execution in every arena beyond athletics.',
      },
    ],
  },
  {
    id: 'book-the-back-of-the-napkin',
    slug: 'the-back-of-the-napkin-pdf',
    title: 'The Back of the Napkin (Expanded Edition): Solving Problems and Selling Ideas with Pictures',
    subtitle: 'Solve complex problems visually using the 4-Step Process, 6 W’s, SQVID, and <6><6> frameworks — by Dan Roam',
    author: 'Dan Roam',
    category: 'Productivity & Study',
    language: 'English',
    pages: 327,
    fileSizeLabel: 'PDF • 8.9 MB (327 Pages)',
    priceInr: 49,
    mrpInr: 399,
    priceUsd: 1,
    mrpUsd: 8,
    isbn: '978-1-59184-306-1',
    coverImage: '/assets/books/the-back-of-the-napkin.jpg',
    sourcePdfUrl: '/assets/aistudio/The_Back_of_the_Napkin__Solving_Problems_and_Selling_Ideas_with_Pictures__Expanded_Edition__-_PDF_Room_81027776.pdf',
    hasUploadedPdf: true,
    uploadedPdfFileName: 'The Back of the Napkin (Expanded Edition) - Dan Roam.pdf',
    seoTitle: 'The Back of the Napkin PDF Download (₹49) | Dan Roam Expanded Edition',
    seoDescription:
      'Download The Back of the Napkin (Expanded Edition) PDF (327 pages, ₹49) by Dan Roam. Learn Solving Problems and Selling Ideas with Pictures, SQVID, 6 W’s, and the Visual Thinking MBA.',
    keywords: [
      'the back of the napkin pdf',
      'the back of the napkin expanded edition pdf',
      'dan roam the back of the napkin book',
      'solving problems and selling ideas with pictures pdf',
      'sqvid visual thinking framework',
      'visual thinking mba dan roam pdf',
      'business visual problem solving ebook',
      'back of the napkin pdf download 49',
    ],
    description:
      'Get the complete 327-page Expanded Edition digital PDF of The Back of the Napkin: Solving Problems and Selling Ideas with Pictures by Dan Roam (Portfolio / Penguin Group, ISBN 978-1-59184-306-1). Learn how anyone can clarify messy business, product, and creative challenges on a simple napkin using the 4-Step Visual Thinking Process (Look, See, Imagine, Show), the Six Ways of Seeing (Who/What, How Much, Where, When, How, Why), the SQVID imagination lens, the <6><6> Codex, and the full Visual Thinking MBA case study.',
    highlights: [
      'Complete 327-page Expanded Edition digital PDF (₹49 instant download after confirmation)',
      'Master the 4 Steps of Visual Thinking: Look, See, Imagine, and Show without artistic talent',
      'Learn the Six Ways of Seeing (Portraits, Charts, Maps, Timelines, Flowcharts, Multi-Variable Plots)',
      'Apply the SQVID & <6><6> Rule toolkit across strategy, sales pitches, and team alignment',
      'Includes Foreword ("One Day on the MTA"), SAX Inc. Visual Thinking MBA, all 16 chapters & Appendices A–C',
    ],
    sampleExcerpt:
      'There is no more powerful way to prove that we know something well than to draw a simple picture of it. With just a pen, a napkin, and four repeatable steps—Look, See, Imagine, Show—any problem becomes clearer to solve and easier to sell.',
    isFeatured: true,
    published: true,
    updatedAt: '2026-12-04',
    chapters: [
      {
        title: 'Chapter 1 — A Whole New Way of Looking at Business',
        summary: 'Foreword ("One Day on the MTA") & why simple hand-drawn pictures solve tough problems faster than spreadsheets alone.',
        keyTakeaways: [
          'Drawing clarifies what you actually know—and exposes missing links immediately.',
          'You do not need artistic skill; clear sticks, circles, boxes, and arrows carry business insight.',
          'Visual thinking engages both analytical and spatial cognition at once.',
        ],
        body: 'Opens with Dan Roam’s MTA whiteboard story and introduces why business, strategy, and communication thrive when translated from dense walls of text into simple napkin sketches.',
      },
      {
        title: 'Chapter 2 — Which Problems, Which Pictures, and Who Is "We"?',
        summary: 'Identifying the three types of visual thinkers (Black Pen, Yellow Highlighter, Red Pen) and matching sketches to problems.',
        keyTakeaways: [
          'Every person naturally leans toward one visual thinking style: builder, highlighter, or connector.',
          'Big, vague challenges shrink fast once broken into concrete visual questions.',
          'Shared drawings get diverse teams aligned around the same mental model.',
        ],
        body: 'Classifies the challenges teams encounter and helps readers recognize their personal visual thinking personality so everyone in a meeting can contribute.',
      },
      {
        title: 'Chapter 3 — A Gamble We Can’t Lose: The Four Steps of Visual Thinking',
        summary: 'Introducing the core 4-step visual thinking engine: Look, See, Imagine, and Show.',
        keyTakeaways: [
          'Look means collecting raw visual inputs and surveying the complete situation.',
          'See means filtering patterns and selecting what truly matters.',
          'Imagine and Show turn insight into new combinations and audience-ready pictures.',
        ],
        body: 'Lays out the timeless Look -> See -> Imagine -> Show progression that transforms scattered facts into persuasive clarity.',
      },
      {
        title: 'Chapter 4 — No Thanks, Just Looking',
        summary: 'Mastering the four rules of "Looking" clearly without premature assumptions.',
        keyTakeaways: [
          'Collect as much raw visual evidence as possible before jumping to conclusions.',
          'Lay inputs out side by side where differences become obvious.',
          'Identify basic coordinates and orientation so nothing essential stays hidden.',
        ],
        body: 'Details practical techniques for active observation—collecting inputs openly, organizing workspace visuals, and establishing clean perspective.',
      },
      {
        title: 'Chapter 5 — The Six Ways of Seeing',
        summary: 'Connecting every human observation to the Six W’s: Who/What, How Much, Where, When, How, and Why.',
        keyTakeaways: [
          'Every problem reduces cleanly to six fundamental question families.',
          'Who/What & How Much explore objects and quantities; Where & When track space and time.',
          'How & Why reveal cause-and-effect dynamics and overarching strategic insights.',
        ],
        body: 'Shows how matching raw information to the Six Ways of Seeing prevents information overload and directs attention to the exact visual format needed.',
      },
      {
        title: 'Chapter 6 — The SQVID: A Practical Lesson in Applied Imagination',
        summary: 'Using the 5-axis SQVID toggle (Simple/Elaborate, Quality/Quantity, Vision/Execution, Individual/Comparison, Change/Status Quo).',
        keyTakeaways: [
          'SQVID gives you ten distinct ways to re-imagine any single problem or pitch.',
          'Toggle between big-picture vision and detailed execution depending on who is listening.',
          'Simple adjustments along SQVID turn dry data into a compelling story.',
        ],
        body: 'Demonstrates Dan Roam’s signature SQVID framework, showing step by step how shifting each slider unlocks fresh insights and persuasive framing.',
      },
      {
        title: 'Chapter 7 — Frameworks for Showing: The <6><6> Rule & Visual Thinking Codex',
        summary: 'Mapping the 6 W’s to 6 core picture types: Portrait, Chart, Map, Timeline, Flowchart, and Multi-Variable Plot.',
        keyTakeaways: [
          'Who/What -> Portrait; How Much -> Chart; Where -> Map.',
          'When -> Timeline; How -> Flowchart; Why -> Multi-Variable Plot.',
          'Use the Visual Thinking Codex to pick the exact right chart on the first try.',
        ],
        body: 'Unifies Part II into one memorable <6><6> decision rule—eliminating guesswork whenever you need to turn an idea into the clearest possible drawing.',
      },
      {
        title: 'Chapter 8 — Showing and the Visual Thinking MBA',
        summary: 'Launching Part III: Putting the entire visual toolkit to work on real business turnaround challenges (SAX Inc. case study).',
        keyTakeaways: [
          'Real corporate problems rarely require complicated software—clarity wins first.',
          'Follow one company’s realistic crisis across customer, revenue, location, timing, and operations.',
          'See how each of the six core picture frameworks solves a distinct leadership problem.',
        ],
        body: 'Sets up the hands-on Visual Thinking MBA through the SAX Inc. case study, proving how napkin sketches outperform bloated slide decks.',
      },
      {
        title: 'Chapter 9 — Who Are Our Customers? (Portraits)',
        summary: 'Using simple portraits to clarify buyers, stakeholders, roles, and relationships.',
        keyTakeaways: [
          'Draw key actors as simple faces or labeled shapes rather than abstract demographics.',
          'Map who influences whom inside a buying committee or user journey.',
          'Portraits make customer pain points concrete and memorable.',
        ],
        body: 'Shows how Portraits answer "Who and What?"—aligning product, marketing, and leadership teams around real human users.',
      },
      {
        title: 'Chapter 10 — How Many Are Buying? (Charts)',
        summary: 'Visualizing numbers, unit economics, market shares, and volume shifts cleanly with simple charts.',
        keyTakeaways: [
          'Bar charts, pie slices, and comparisons reveal magnitude gaps instantaneously.',
          'Focus each chart on one decisive numerical relationship.',
          'Use quantity comparisons to spot pricing leaks and top-performing segments.',
        ],
        body: 'Explains how straightforward hand-drawn quantitative charts communicate financial reality in seconds without spreadsheet fatigue.',
      },
      {
        title: 'Chapter 11 — Where Is Our Business? (Maps)',
        summary: 'Drawing Venn diagrams, overlap maps, positioning matrices, and geographic layouts.',
        keyTakeaways: [
          'Maps go beyond geography—Conceptual Maps show overlap, territories, and competitive gaps.',
          'Plot relationships spatially to spot crowded zones vs. open opportunities.',
          'Visual positioning makes market strategy self-evident.',
        ],
        body: 'Teaches how Map frameworks uncover relationships, overlaps, and strategic white space across markets and teams.',
      },
      {
        title: 'Chapter 12 — When Can We Fix Things? (Timelines & Time Series)',
        summary: 'Structuring roadmaps, milestones, sequences, and seasonal patterns along clear timelines.',
        keyTakeaways: [
          'Place events, dependencies, and deadlines along one clear horizontal or vertical axis.',
          'Separate "when things happened" (trend lines) from "when we act next" (project timelines).',
          'Timelines expose bottlenecks and unrealistic schedules early.',
        ],
        body: 'Guides teams in building actionable timelines that connect past performance directly to realistic execution schedules.',
      },
      {
        title: 'Chapter 13 — How Can We Improve Our Business? (Flowcharts)',
        summary: 'Tracing cause-and-effect chains, operational workflows, funnels, and feedback loops.',
        keyTakeaways: [
          'Flowcharts reveal broken handoffs, wasted steps, and leverage points in any system.',
          'Sketch how value, money, or work actually moves from step A to step Z.',
          'Once a system is visible, process fixes become obvious.',
        ],
        body: 'Walks through cause-and-effect flowcharts to diagnose bottlenecks across sales funnels, manufacturing, and digital workflows.',
      },
      {
        title: 'Chapter 14 — Why Should We Even Bother? (Multiple-Variable Plots)',
        summary: 'Combining multiple dimensions on one synthesis plot to answer strategic "Why?" questions.',
        keyTakeaways: [
          'Multi-variable plots layer Who, How Much, Where, When, and How to expose underlying truths.',
          'Compare trade-offs clearly along X/Y axes plus bubble size or color cues.',
          'Strategic conviction emerges when patterns align visibly across variables.',
        ],
        body: 'Wraps up the Visual Thinking MBA by showing how executives synthesize complex data into one compelling decision plot.',
      },
      {
        title: 'Chapter 15 — Everything I Know About Business I Learned in Show-and-Tell',
        summary: 'Part IV (Selling Ideas): Presenting drawings in live pitches, meetings, and executive rooms so audiences remember and act.',
        keyTakeaways: [
          'Draw live or reveal visuals step by step so your audience builds understanding with you.',
          'Pair a simple drawing with a crisp verbal story—never read crowded bullet slides.',
          'Invite listeners to point at and modify the napkin to build shared ownership.',
        ],
        body: 'Transforms presentation anxiety into high-engagement storytelling using simple live Show-and-Tell habits.',
      },
      {
        title: 'Chapter 16 — Drawing Conclusions & The 3-4-5-6 Swiss Army Knife Toolkit + Appendices A–C',
        summary: 'Uniting the 3 Built-In Tools, 4 Steps, 5 SQVID Questions, 6 Ways of Seeing, Ten (and a Half) Commandments & Visual Science Appendices.',
        keyTakeaways: [
          'Keep the 3-4-5-6 Swiss Army Knife formula ready before any brainstorm or pitch.',
          'Apply Appendix A ("The Ten and a Half Commandments") whenever you feel intimidated to draw.',
          'Explore Appendices B & C for visual perception science, recommended reading, and practice drills.',
        ],
        body: 'Closes the Expanded Edition by distilling the full book into the portable 3-4-5-6 Swiss Army Knife pocket toolkit along with Appendices A, B, and C for lifelong visual problem solving.',
      },
    ],
  },
  {
    id: 'book-web-tools-blueprint',
    slug: 'browser-tools-architecture-playbook',
    title: 'Client-Side Web Tools & Full-Stack Edge Architecture',
    subtitle: 'How to architect 300+ fast zero-upload utilities on React, Vite & Cloudflare Workers',
    author: 'Sohit Aarya',
    category: 'Web Development',
    language: 'English',
    pages: 64,
    fileSizeLabel: 'PDF • 2.4 MB',
    priceInr: 299,
    mrpInr: 499,
    priceUsd: 5,
    mrpUsd: 9,
    coverImage: '/assets/books/web-tools-blueprint.jpg',
    description:
      'A practical engineering manual documenting how modern client-side PDF, Image, Audio, and SEO utilities run directly inside browser memory with WebAssembly, Worker threads, and Cloudflare Edge SSR.',
    highlights: [
      'Modular pure-logic engine separation for zero-runtime regressions',
      'Client-side pdf-lib, Canvas, and Web Audio processing blueprints',
      'Clean-path routing, canonical SSR injection & dynamic sitemaps',
      'SSRF-safe backend proxy design for SEO & RDAP APIs',
    ],
    sampleExcerpt:
      'Chapter 1 explores why moving file processing into the visitor browser eliminates server bandwidth bills, guarantees privacy, and scales effortlessly across 300+ tool endpoints.',
    isFeatured: true,
    published: true,
    updatedAt: '2026-12-01',
    chapters: [
      {
        title: 'Chapter 1 — Zero-Upload Browser Processing Principles',
        summary: 'Why local execution in Blob URLs, TypedArrays, and Canvas outperforms legacy cloud converters.',
        keyTakeaways: [
          'Process binary files in memory via FileReader, ArrayBuffer, and URL.createObjectURL.',
          'Always revoke temporary object URLs after export to prevent browser memory leaks.',
          'Separate UI shells from deterministic conversion modules so unit tests run in Node.',
        ],
        body: 'Modern browsers natively support Web Workers, OffscreenCanvas, Web Audio decoding, and WebAssembly engines. By structuring every utility around pure transform functions that accept Uint8Array or typed parameters and return validated results, a single codebase can power both desktop and mobile browsers without sending private documents to external storage.',
      },
      {
        title: 'Chapter 2 — Multi-Tool Registry & Clean SEO Routing',
        summary: 'Scaling 331+ single-page routes with accurate HTTP 200 vs 404 responses and SSR meta tags.',
        keyTakeaways: [
          'Keep one single shared route matcher imported by React, Express, and Cloudflare Worker.',
          'Never serve index.html with HTTP 200 on missing images or unknown slugs.',
          'Inject route-specific title, description, and canonical links before sending HTML.',
        ],
        body: 'Search crawlers penalize soft-404 pages and duplicate canonical tags. Defining a shared route resolver ensures client navigation via pushState matches server-rendered HTTP status codes and structured JSON-LD metadata on every single page.',
      },
      {
        title: 'Chapter 3 — Edge Proxy Patterns & Auto-Updating Sitemaps',
        summary: 'Serving dynamic XML sitemaps cleanly without manual server file edits.',
        keyTakeaways: [
          'Route /sitemap.xml to Worker/server generators ahead of static assets.',
          'Configure Hostinger .htaccess and PHP proxy scripts so updates ship automatically.',
          'Guard upstream fetch utilities with strict URL & private-IP allowlist validation.',
        ],
        body: 'Static sitemaps drift out of date the day you launch a new page. Generating XML entries directly from your live catalog and proxying custom-domain requests transparently guarantees crawlers discover every new tool, post, or product immediately.',
      },
      {
        title: 'Chapter 4 — Security, Authentication & Digital Delivery Checklists',
        summary: 'Practical launch checklists covering input validation, CORS boundaries, and release testing.',
        keyTakeaways: [
          'Restrict CORS origins strictly to verified production hostnames.',
          'Validate every file type and payload size on both client and server.',
          'Automate build, typecheck, unit tests, and mobile viewport checks before every deploy.',
        ],
        body: 'Before deploying to production, verify that every interactive route returns clean markup at 1440px desktop and 390px mobile viewports with zero horizontal overflow, clean contrast, and zero console errors.',
      },
    ],
  },
  {
    id: 'book-video-ads-playbook',
    slug: 'ai-video-editing-and-high-converting-ads',
    title: 'AI Video Editing, Reels & High-Converting Ads Playbook',
    subtitle: 'Storyboarding, pacing, hooks, AI b-roll workflows, and commercial ad structures',
    author: 'Sohit Aarya',
    category: 'Video Editing & Ads',
    language: 'English + Hinglish Tips',
    pages: 52,
    fileSizeLabel: 'PDF • 1.9 MB',
    priceInr: 199,
    mrpInr: 399,
    priceUsd: 4,
    mrpUsd: 7,
    coverImage: '/assets/books/video-ads-playbook.jpg',
    description:
      'Step-by-step production manual covering 3-second hook retention, speed ramping, sound design layering, AI-assisted storyboard drafting, and ready-to-use commercial ad script templates.',
    highlights: [
      '3-second visual + audio hook formulas for Reels & Shorts',
      'Color grading & exposure balancing checklist for raw phone footage',
      'AI scene prompting & voiceover pacing workflows',
      '15s, 30s & 60s commercial ad breakdown templates',
    ],
    sampleExcerpt:
      'Great video ads win or lose in the first 1.8 seconds. Learn how motion contrast, kinetic typography, and crisp SFX risers lock attention before viewers swipe away.',
    isFeatured: true,
    published: true,
    updatedAt: '2026-12-01',
    chapters: [
      {
        title: 'Chapter 1 — The 3-Second Hook & Retention Architecture',
        summary: 'Structuring visual motion, pattern interrupts, and bold kinetic text from frame one.',
        keyTakeaways: [
          'Open with the end transformation or sharpest problem statement within 1.5 seconds.',
          'Use subtle micro-cuts every 2.0–3.2 seconds to reset viewer curiosity.',
          'Place readable high-contrast captions inside mobile safe zones away from UI icons.',
        ],
        body: 'Short-form feeds punish slow intros and fading titles. Pair an immediate visual action with a single bold headline and crisp whoosh/riser sound effect so viewers immediately grasp the payoff.',
      },
      {
        title: 'Chapter 2 — Color Correction, Grading & Sound Design Polish',
        summary: 'Turning flat smartphone footage into rich cinema-grade contrast and depth.',
        keyTakeaways: [
          'Balance exposure and white balance before applying creative LUT intensity.',
          'Protect natural skin tones on vectorscope before pushing teal-orange or film contrast.',
          'Layer ambience, dialogue EQ (-3dB ducking), and subtle low-end risers for impact.',
        ],
        body: 'Audio makes up half the perceived quality of any edit. Cleaning room noise, leveling spoken voice around -14 LUFS integrated, and timing risers to cut points makes even simple cuts feel studio-crafted.',
      },
      {
        title: 'Chapter 3 — Commercial Video Ads for Brands & E-Commerce',
        summary: 'Reusable 15-second and 30-second ad frameworks for products, food, apps, and local businesses.',
        keyTakeaways: [
          'Follow Hook -> Problem -> Product Proof -> Social/Feature Proof -> Clear CTA.',
          'Match aspect ratios (9:16 Reels, 1:1 Feed, 16:9 YouTube) with dedicated text layouts.',
          'Deliver raw cut, captioned variant, and thumbnail frame in one organized folder.',
        ],
        body: 'High-converting ads prioritize clarity over clutter. Keep product benefits visual, pair price/offer callouts with clean typography, and finish on a clean 2-second CTA card.',
      },
    ],
  },
  {
    id: 'book-seo-edge-mastery',
    slug: 'auto-sitemap-seo-and-cloudflare-growth',
    title: 'Zero-to-Rank Technical SEO & Auto-Sitemap Systems',
    subtitle: 'Canonical hygiene, Core Web Vitals, dynamic sitemaps, and indexation automation',
    author: 'Sohit Aarya',
    category: 'SEO & Digital Growth',
    language: 'English',
    pages: 48,
    fileSizeLabel: 'PDF • 1.6 MB',
    priceInr: 149,
    mrpInr: 299,
    priceUsd: 3,
    mrpUsd: 6,
    coverImage: '/assets/books/seo-edge-mastery.jpg',
    description:
      'Designed for indie builders and publishers running websites on Hostinger, Cloudflare Workers, or Node. Fix soft 404s, automate sitemap updates, and ship search-engine-ready Schema.org markup.',
    highlights: [
      'Dynamic sitemap.xml architecture requiring zero manual cPanel uploads',
      'Eliminating soft-404 SPA bugs and duplicate meta tags',
      'Schema.org JSON-LD blueprints for tools, services, and digital books',
      'Search Console inspection & IndexNow workflow checklist',
    ],
    sampleExcerpt:
      'Why static sitemap.xml files silently break growth—and how routing sitemap requests dynamically through your Worker or server proxy keeps Google synced forever.',
    published: true,
    updatedAt: '2026-12-01',
    chapters: [
      {
        title: 'Chapter 1 — Fixing Soft-404s & Canonical Conflicts',
        summary: 'Ensuring search bots receive genuine HTTP status codes and unique canonical headers.',
        keyTakeaways: [
          'Audit every route in curl/Search Console to confirm unknown URLs return real HTTP 404.',
          'Rewrite <title>, meta description, and <link rel="canonical"> dynamically on the edge.',
          'Include X-Robots-Tag: noindex, nofollow on private admin portals.',
        ],
        body: 'Single-page applications often return a generic index.html for every URL, confusing search crawlers with identical titles across hundreds of pages. Edge HTML injection solves this cleanly without heavy SSR frameworks.',
      },
      {
        title: 'Chapter 2 — Automated Dynamic Sitemaps Across Hostinger & Cloudflare',
        summary: 'Setting up auto-syncing PHP/Apache rewrite rules once and never editing XML by hand again.',
        keyTakeaways: [
          'Map sitemap.xml directly to a live upstream PHP/Worker endpoint ahead of static file checks.',
          'Register new tools, articles, and products in a single source-of-truth catalog.',
          'Use modest Cache-Control headers (300s) so updates propagate quickly to bots.',
        ],
        body: 'Once Hostinger .htaccess points ^sitemap.xml$ to sitemap.php fetching your live Worker XML, adding a book, article, or utility automatically includes it in search engine discovery.',
      },
      {
        title: 'Chapter 3 — Structured Data & Search Console Submission',
        summary: 'Practical JSON-LD schemas for web apps, books, FAQs, and creator profiles.',
        keyTakeaways: [
          'Combine WebApplication, Person, Book, and BreadcrumbList schemas cleanly.',
          'Validate canonical domain consistency across www/non-www and subdomains.',
          'Monitor coverage reports weekly for excluded or alternate canonical warnings.',
        ],
        body: 'Rich structured data clarifies page purpose directly to search crawlers, improving click-through presentation without stuffing spam keywords.',
      },
    ],
  },
  {
    id: 'book-creator-starter-guide',
    slug: 'digital-creator-productivity-starter-guide',
    title: 'Digital Creator & Student Productivity Starter Guide (Free PDF)',
    subtitle: 'Free sample edition: Study planners, AI prompts, and tool workflows to launch faster',
    author: 'Sohit Aarya',
    category: 'Productivity & Study',
    language: 'English + Hindi Notes',
    pages: 24,
    fileSizeLabel: 'PDF • Free Edition',
    priceInr: 0,
    priceUsd: 0,
    coverImage: '/assets/books/creator-starter-guide.jpg',
    description:
      'Download this complimentary multi-page PDF eBook instantly—test our PDF quality firsthand and learn practical daily time-blocking, prompt templates, and digital product launch checklists.',
    highlights: [
      '100% Free Instant Multi-Page PDF Download',
      'Weekly deep-work & study block template',
      '10 clean AI prompts for writing & planning',
      'Digital product launch pre-flight checklist',
    ],
    sampleExcerpt:
      'Focus beats hustle. Inside this compact starter PDF you get repeatable morning study blocks, distraction audits, and a straightforward 7-day launch checklist.',
    published: true,
    updatedAt: '2026-12-01',
    chapters: [
      {
        title: 'Chapter 1 — The 90-Minute Deep Focus Block',
        summary: 'Structuring distraction-free study and coding sessions that produce visible output daily.',
        keyTakeaways: [
          'Pick one measurable deliverable before starting your 90-minute timer.',
          'Keep phone notifications off and capture random thoughts on a scratchpad.',
          'Close every session by writing tomorrow’s first 5-minute action step.',
        ],
        body: 'Most wasted hours happen between switching tasks rather than inside hard work itself. Protecting just one 90-minute morning block compounds rapidly over 30 days.',
      },
      {
        title: 'Chapter 2 — Clean Prompt Frameworks for Creators & Students',
        summary: 'Reusable Role + Context + Constraints + Output Format prompting formulas.',
        keyTakeaways: [
          'Specify audience level, language tone, and exact output structure every time.',
          'Ask for edge cases and counter-arguments when reviewing technical plans.',
          'Always verify facts, figures, and citations before publishing.',
        ],
        body: 'Clear inputs yield clear outputs. Treat AI as a structured drafting partner rather than a magic button, keeping your own voice and judgment central.',
      },
    ],
  },
];

export function sanitizeBookSlug(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90);
}

export function formatBookPrice(
  book: Pick<BookDefinition, 'priceInr' | 'priceUsd' | 'mrpInr' | 'mrpUsd'>,
  currency: BookCurrency
): { current: string; original?: string; isFree: boolean } {
  const isFree = Number(book.priceInr) <= 0 && Number(book.priceUsd) <= 0;
  if (isFree) {
    return { current: 'Free PDF', isFree: true };
  }
  if (currency === 'USD') {
    const cur = `$${Number(book.priceUsd || Math.max(1, Math.round(book.priceInr / 80))).toFixed(0)}`;
    const orig = book.mrpUsd && book.mrpUsd > book.priceUsd ? `$${book.mrpUsd}` : undefined;
    return { current: cur, original: orig, isFree: false };
  }
  const cur = `₹${Number(book.priceInr || 0).toLocaleString('en-IN')}`;
  const orig = book.mrpInr && book.mrpInr > book.priceInr ? `₹${book.mrpInr.toLocaleString('en-IN')}` : undefined;
  return { current: cur, original: orig, isFree: false };
}

export interface BookFilterOptions {
  query?: string;
  category?: BookCategory;
  priceFilter?: 'all' | 'free' | 'paid';
  sort?: 'featured' | 'price-low' | 'price-high' | 'newest';
  includeUnpublished?: boolean;
}

export function filterAndSortBooks(books: BookDefinition[], opts: BookFilterOptions = {}): BookDefinition[] {
  const q = (opts.query || '').trim().toLowerCase();
  const cat = opts.category || 'All';
  const pf = opts.priceFilter || 'all';
  const sort = opts.sort || 'featured';

  const list = books.filter((b) => {
    if (!opts.includeUnpublished && !b.published) return false;
    if (cat !== 'All' && b.category !== cat) return false;
    const isFree = b.priceInr <= 0 && b.priceUsd <= 0;
    if (pf === 'free' && !isFree) return false;
    if (pf === 'paid' && isFree) return false;
    if (q) {
      const hay = `${b.title} ${b.subtitle} ${b.author} ${b.category} ${b.description} ${(b.keywords || []).join(' ')} ${b.isbn || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return [...list].sort((a, b) => {
    if (sort === 'price-low') return a.priceInr - b.priceInr;
    if (sort === 'price-high') return b.priceInr - a.priceInr;
    if (sort === 'newest') return (b.updatedAt || '').localeCompare(a.updatedAt || '');
    const featDiff = (b.isFeatured ? 1 : 0) - (a.isFeatured ? 1 : 0);
    if (featDiff !== 0) return featDiff;
    return a.title.localeCompare(b.title);
  });
}

export function getBookBySlugFromList(books: BookDefinition[], slug: string): BookDefinition | undefined {
  const clean = sanitizeBookSlug(slug);
  if (!clean) return undefined;
  return books.find((b) => sanitizeBookSlug(b.slug) === clean || sanitizeBookSlug(b.id) === clean);
}

export function buildUpiPaymentUri(params: {
  upiId: string;
  payeeName: string;
  amountInr: number;
  note: string;
}): string {
  const pa = params.upiId.trim();
  if (!pa) return '';
  const pn = params.payeeName.trim() || 'MultipleDarkNews';
  const am = Math.max(1, Number(params.amountInr) || 0).toFixed(2);
  const tn = params.note.trim().slice(0, 60) || 'PDF Book Purchase';
  const sp = new URLSearchParams({
    pa,
    pn,
    am,
    cu: 'INR',
    tn,
  });
  return `upi://pay?${sp.toString()}`;
}

export function buildManualBookPurchaseMailto(
  book: BookDefinition,
  supportEmail: string,
  currency: BookCurrency
): string {
  const price = formatBookPrice(book, currency).current;
  const subject = encodeURIComponent(`PDF Book Purchase Request: ${book.title} (${price})`);
  const body = encodeURIComponent(
    `Hello ${book.author},\n\nI would like to purchase the full PDF edition of:\n• Book: ${book.title}\n• Price: ${price}\n• Link: https://tools.multipledarknews.com/books/${book.slug}\n\nPlease share the UPI / payment details and PDF delivery access.\n\nName: \nEmail for PDF delivery: `
  );
  return `mailto:${supportEmail || 'contact@multipledarknews.com'}?subject=${subject}&body=${body}`;
}

export function buildManualBookPurchaseWhatsappUrl(
  book: BookDefinition,
  whatsappNumber: string,
  currency: BookCurrency
): string {
  const price = formatBookPrice(book, currency).current;
  const msg = encodeURIComponent(
    `Hi, I want to buy the PDF book "${book.title}" (${price}). Link: https://tools.multipledarknews.com/books/${book.slug}`
  );
  const digits = (whatsappNumber || '').replace(/[^0-9]/g, '');
  if (digits.length >= 10) {
    return `https://wa.me/${digits}?text=${msg}`;
  }
  return `https://wa.me/?text=${msg}`;
}

export function normalizePhoneDigits(raw: unknown): string {
  return String(raw || '').replace(/[^0-9]/g, '');
}

export function validateBuyerContact(input: {
  buyerName?: unknown;
  buyerEmail?: unknown;
  buyerPhone?: unknown;
}): {
  valid: boolean;
  errors: string[];
  sanitized: { buyerName: string; buyerEmail: string; buyerPhone: string };
} {
  const errors: string[] = [];
  const rawName = String(input.buyerName || '').trim();
  const buyerEmail = String(input.buyerEmail || '').trim().toLowerCase();
  const phoneDigits = normalizePhoneDigits(input.buyerPhone);

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail) || buyerEmail.length > 160) {
    errors.push('Please enter a valid email address.');
  }
  if (phoneDigits.length < 10 || phoneDigits.length > 15) {
    errors.push('Please enter a valid 10-digit mobile / WhatsApp phone number.');
  }
  const fallbackName = buyerEmail.includes('@') ? buyerEmail.split('@')[0].slice(0, 40) : 'Reader';
  const buyerName = rawName.length >= 2 ? rawName.slice(0, 100) : fallbackName || 'Reader';

  return {
    valid: errors.length === 0,
    errors,
    sanitized: { buyerName, buyerEmail, buyerPhone: phoneDigits },
  };
}

export function validateSupportClaimInput(input: {
  buyerEmail?: unknown;
  buyerPhone?: unknown;
  bookId?: unknown;
  referenceCode?: unknown;
  note?: unknown;
}): {
  valid: boolean;
  errors: string[];
  sanitized: {
    buyerEmail: string;
    buyerPhone: string;
    bookId: string;
    referenceCode: string;
    note: string;
  };
} {
  const contact = validateBuyerContact({
    buyerEmail: input.buyerEmail,
    buyerPhone: input.buyerPhone,
  });
  const errors = [...contact.errors];
  const bookId = String(input.bookId || '').trim();
  const referenceCode = String(input.referenceCode || '').trim().slice(0, 60);
  const note = String(input.note || '').trim().slice(0, 500);

  return {
    valid: errors.length === 0,
    errors,
    sanitized: {
      buyerEmail: contact.sanitized.buyerEmail,
      buyerPhone: contact.sanitized.buyerPhone,
      bookId,
      referenceCode,
      note,
    },
  };
}

export function validateOrderVerification(input: {
  buyerName?: string;
  buyerEmail?: string;
  buyerPhone?: string;
  paymentMethod?: PaymentMethodKind;
  referenceCode?: string;
}): {
  valid: boolean;
  errors: string[];
  sanitized: { buyerName: string; buyerEmail: string; buyerPhone: string; referenceCode: string };
} {
  const errors: string[] = [];
  const contact = validateBuyerContact(input);
  const referenceCode = String(input.referenceCode || '').trim();
  const method = input.paymentMethod || 'FREE';

  if (method !== 'FREE') {
    errors.push(...contact.errors);
    if (method === 'UPI_UTR' && !/^[0-9]{12,16}$/.test(referenceCode)) {
      errors.push('Please enter a valid 12-16 digit UPI UTR transaction reference number from your payment app.');
    }
    if (method === 'PAYMENT_LINK' && !/^[A-Za-z0-9_-]{6,40}$/.test(referenceCode)) {
      errors.push('Enter your Payment / Order ID from the payment confirmation.');
    }
    if (method === 'ACCESS_CODE' && referenceCode.length < 4) {
      errors.push('Please enter a valid Unlock / Access Code.');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    sanitized: {
      buyerName: contact.sanitized.buyerName,
      buyerEmail: contact.sanitized.buyerEmail,
      buyerPhone: contact.sanitized.buyerPhone,
      referenceCode,
    },
  };
}

export function validateNewBookInput(input: Partial<BookDefinition>): {
  valid: boolean;
  errors: string[];
  slug: string;
} {
  const errors: string[] = [];
  const title = String(input.title || '').trim();
  const slug = sanitizeBookSlug(input.slug || title);
  const description = String(input.description || '').trim();

  if (title.length < 3) errors.push('Book title must be at least 3 characters.');
  if (slug.length < 3) errors.push('URL slug must be at least 3 characters (letters, numbers, hyphens).');
  if (description.length < 15) errors.push('Book description must be at least 15 characters.');
  if (Number(input.priceInr) < 0 || Number(input.priceUsd) < 0) {
    errors.push('Prices cannot be negative (use 0 for Free PDF).');
  }
  if (Number(input.pages || 0) < 1) {
    errors.push('Page count must be at least 1.');
  }
  if (input.paymentLinkUrl && input.paymentLinkUrl.trim() !== '') {
    try {
      const parsed = new URL(input.paymentLinkUrl.trim());
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        errors.push('Payment link URL must begin with https:// or http://.');
      }
    } catch {
      errors.push('Payment link URL is not valid.');
    }
  }

  return { valid: errors.length === 0, errors, slug };
}

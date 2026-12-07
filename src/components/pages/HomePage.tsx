import React, { useState } from 'react';
import {
  FileText,
  Image as ImageIcon,
  Code,
  Type,
  Calculator,
  ArrowRightLeft,
  Search,
  ShieldCheck,
  GraduationCap,
  Share2,
  Video,
  Headphones,
  ArrowRight,
  Sparkles,
  Zap,
  Lock,
  CheckCircle2,
  Flame,
  Globe,
  Layers,
  ExternalLink,
  BookOpen
} from 'lucide-react';
import { CATEGORIES } from '../../data/categories';
import { ToolCategory } from '../../types/tools';
import { useI18n } from '../../utils/i18n';
import { BookDefinition, formatBookPrice } from '../../data/booksCatalogData';
import { fetchServerBooksCatalog, getBooksCatalog } from '../../services/booksStoreService';

interface HomePageProps {
  onNavigate: (view: string, param?: string) => void;
}

const CATEGORY_ICON_MAP: Record<ToolCategory, React.ElementType> = {
  pdf: FileText,
  image: ImageIcon,
  developer: Code,
  text: Type,
  calculator: Calculator,
  'unit-converter': ArrowRightLeft,
  seo: Search,
  security: ShieldCheck,
  education: GraduationCap,
  'social-media': Share2,
  video: Video,
  audio: Headphones,
};

export const HomePage: React.FC<HomePageProps> = ({ onNavigate }) => {
  const { t } = useI18n();
  const [heroSearch, setHeroSearch] = useState('');
  const [books, setBooks] = useState<BookDefinition[]>(() =>
    getBooksCatalog().filter((b) => b.published)
  );

  React.useEffect(() => {
    let active = true;
    fetchServerBooksCatalog()
      .then((serverBooks) => {
        if (active && Array.isArray(serverBooks) && serverBooks.length > 0) {
          setBooks(serverBooks.filter((b) => b.published));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (heroSearch.trim()) {
      onNavigate('category', 'pdf');
    }
  };

  return (
    <div className="space-y-14 sm:space-y-16 pb-16">
      {/* 1. Official MultipleDarkNews.com & Sohit Aarya Creator Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        <div
          onClick={() => onNavigate('portfolio')}
          className="group relative p-5 sm:p-8 rounded-2xl sm:rounded-3xl bg-gradient-to-r from-[#14080a] via-[#1c0d10] to-[#0d0708] border border-[#FF2638]/50 hover:border-[#FF2638] shadow-2xl transition-all duration-300 cursor-pointer overflow-hidden"
        >
          <div className="absolute top-0 right-0 w-96 h-96 bg-[#FF2638]/12 rounded-full blur-3xl pointer-events-none" />
          <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-5 sm:gap-6">
            <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5 text-center sm:text-left">
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-tr from-[#FF2638] to-[#990011] flex items-center justify-center text-white font-black text-xl sm:text-2xl shadow-xl shadow-[#FF2638]/50 shrink-0 group-hover:scale-105 transition-transform">
                SA
              </div>
              <div className="space-y-1">
                <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#FF2638]">
                  {t.founderBadge}
                </div>
                <h3 className="text-lg sm:text-2xl font-black text-white uppercase tracking-tight">
                  Sohit Aarya — Developer &amp; Creator
                </h3>
                <p className="text-xs sm:text-sm text-neutral-200 font-medium">
                  {t.founderSubtitle}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row w-full md:w-auto items-stretch sm:items-center gap-3">
              <a
                href="https://multipledarknews.com"
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="px-4 py-3 rounded-xl text-xs font-bold uppercase tracking-wider text-white bg-[#1a1a1a] hover:bg-[#252525] border border-[#333333] hover:border-[#FF2638]/60 transition-all flex items-center justify-center gap-2 min-h-[44px]"
              >
                <Globe className="w-4 h-4 text-[#FF2638] shrink-0" />
                <span>MultipleDarkNews.com</span>
                <ExternalLink className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
              </a>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onNavigate('portfolio');
                }}
                className="px-5 py-3 rounded-xl text-xs sm:text-sm font-black uppercase tracking-wider text-white bg-gradient-to-r from-[#FF2638] via-[#e61729] to-[#b30012] hover:from-[#ff3d4e] hover:to-[#cc0016] shadow-xl shadow-[#FF2638]/40 transition-all flex items-center justify-center gap-2 shrink-0 cursor-pointer min-h-[44px]"
              >
                <span>{t.founderCta}</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Hero Interactive Command Center */}
      <section className="relative overflow-hidden pt-8 pb-12 px-4 sm:px-6 lg:px-8 text-center max-w-5xl mx-auto">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[650px] h-[380px] bg-[#FF2638]/12 blur-[140px] rounded-full pointer-events-none" />

        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#121212] border border-[#262626] text-xs font-mono font-bold text-[#FF2638] mb-6 shadow-xl">
          <Sparkles className="w-4 h-4 text-[#FF2638]" />
          <span>{t.heroBadge}</span>
        </div>

        <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight uppercase leading-tight">
          {t.heroTitle}
        </h1>

        <p className="mt-4 sm:mt-5 text-sm sm:text-base text-neutral-300 max-w-2xl mx-auto leading-relaxed font-medium">
          {t.heroSubtitle}
        </p>

        {/* Quick Search Bar (Mobile-friendly stack, desktop inline) */}
        <div className="mt-8 max-w-xl mx-auto">
          <form
            onSubmit={handleSearchSubmit}
            className="flex flex-col sm:flex-row items-stretch gap-2 p-2 bg-[#111111] border border-[#2a2a2a] focus-within:border-[#FF2638] rounded-2xl shadow-2xl transition-colors"
          >
            <input
              type="text"
              placeholder={t.searchPlaceholder}
              value={heroSearch}
              onChange={(e) => setHeroSearch(e.target.value)}
              className="flex-1 px-4 py-3 bg-transparent text-sm text-white placeholder-neutral-500 focus:outline-none font-medium min-h-[44px]"
            />
            <button
              type="submit"
              onClick={() => {
                if (heroSearch.trim()) onNavigate('tool', 'pdf-compressor');
              }}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-[#FF2638] to-[#cc0016] hover:from-[#ff3d4e] hover:to-[#e6001a] text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-lg shadow-[#FF2638]/40 transition-all cursor-pointer min-h-[44px] shrink-0"
            >
              <span>{t.exploreTools}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </form>

          {/* Quick Category Tags */}
          <div className="flex flex-wrap items-center justify-center gap-2 mt-4 text-xs font-mono">
            <span className="font-bold text-neutral-500 flex items-center gap-1 uppercase">
              <Flame className="w-3.5 h-3.5 text-[#FF2638]" /> Top Suites:
            </span>
            {[
              { label: 'PDF Suite', slug: 'pdf' },
              { label: 'Image Suite', slug: 'image' },
              { label: 'Developer Suite', slug: 'developer' },
              { label: 'SEO Suite', slug: 'seo' },
              { label: 'Calculators', slug: 'calculator' },
              { label: 'Converters', slug: 'unit-converter' }
            ].map((tag) => (
              <button
                key={tag.slug}
                onClick={() => onNavigate('category', tag.slug)}
                className="px-3 py-1.5 rounded-lg bg-[#141414] hover:bg-[#1f1f1f] text-neutral-300 hover:text-white border border-[#262626] hover:border-[#FF2638]/50 transition-colors font-bold uppercase cursor-pointer"
              >
                {tag.label}
              </button>
            ))}
          </div>

          {/* Highlighted New Pro Workflows & PDF Store Shortcut */}
          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-center gap-2.5 mt-4 text-xs font-mono">
            <button
              type="button"
              onClick={() => onNavigate('books')}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#241b09] to-[#161209] hover:from-[#30240b] hover:to-[#1f190b] text-amber-200 hover:text-white border border-amber-500/50 transition-all font-bold flex items-center justify-center gap-2 cursor-pointer min-h-[44px]"
            >
              <BookOpen className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Official PDF Books Store</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('tool', 'amazon-pinterest-affiliate')}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#240a10] to-[#160a0d] hover:from-[#330d16] hover:to-[#1f0d12] text-rose-300 hover:text-white border border-[#FF2638]/50 transition-all font-bold flex items-center justify-center gap-2 cursor-pointer min-h-[44px]"
            >
              <Share2 className="w-4 h-4 text-[#FF2638] shrink-0" />
              <span>Amazon → Pinterest Affiliate Studio</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('tool', 'synthid-remover')}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#161024] to-[#0e0c18] hover:from-[#201633] hover:to-[#161224] text-sky-300 hover:text-white border border-sky-500/40 transition-all font-bold flex items-center justify-center gap-2 cursor-pointer min-h-[44px]"
            >
              <ShieldCheck className="w-4 h-4 text-sky-400 shrink-0" />
              <span>SynthID &amp; AI Watermark Remover</span>
            </button>
          </div>
        </div>
      </section>

      {/* 2B. Featured Official Digital PDF Books Store Directly on Home */}
      {books.length > 0 && (
        <section id="home-pdf-books-store" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 border-b border-[#222222] pb-5">
            <div className="space-y-1.5">
              <div className="text-xs font-mono text-amber-400 font-bold uppercase tracking-wider flex items-center gap-2">
                <BookOpen className="w-4 h-4" />
                <span>Digital Library · Instant PDF Download</span>
              </div>
              <h2 className="text-2xl sm:text-4xl font-black text-white uppercase tracking-tight">
                PDF Books Store &amp; Guides
              </h2>
              <p className="text-xs sm:text-sm text-neutral-400 max-w-2xl">
                Read free starter editions or unlock premium step-by-step playbooks &amp; bestselling PDFs with instant 1-click download.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('books')}
              className="w-full sm:w-auto px-5 py-3 rounded-xl text-xs font-black uppercase tracking-wider text-slate-950 bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-amber-200 shadow-lg shadow-amber-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer shrink-0 min-h-[44px]"
            >
              <BookOpen className="w-4 h-4" />
              <span>Open Full PDF Store ({books.length})</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {books.slice(0, 6).map((book) => {
              const isFree = book.priceInr <= 0;
              return (
                <article
                  key={book.id}
                  onClick={() => onNavigate('book', book.slug)}
                  className="group rounded-2xl bg-[#111114] border border-[#242428] hover:border-amber-500/60 transition-all duration-300 overflow-hidden flex flex-col justify-between shadow-xl cursor-pointer"
                >
                  <div>
                    {/* Book Cover Stage */}
                    <div className="relative aspect-[4/3] bg-[radial-gradient(circle_at_top,_rgba(245,158,11,0.14),_rgba(17,17,20,0.96)_72%)] overflow-hidden border-b border-[#222226] flex items-center justify-center p-3">
                      {book.coverImage ? (
                        <img
                          src={book.coverImage}
                          alt={`${book.title} PDF Book Cover`}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          className="relative z-10 w-full h-full object-contain drop-shadow-[0_12px_24px_rgba(0,0,0,0.75)] rounded-md group-hover:scale-[1.03] transition-transform duration-500"
                        />
                      ) : (
                        <div className="relative z-10 flex flex-col items-center justify-center p-4 text-center">
                          <BookOpen className="w-8 h-8 text-amber-400/60 mb-1.5" />
                          <span className="text-xs font-semibold text-neutral-400 line-clamp-2">
                            {book.title}
                          </span>
                        </div>
                      )}
                      <div className="absolute inset-x-0 bottom-0 z-20 h-8 bg-gradient-to-t from-black/40 to-transparent pointer-events-none" />
                    </div>

                    {/* Details */}
                    <div className="p-4 sm:p-5 space-y-2">
                      <div className="text-[11px] font-mono text-neutral-400 flex items-center gap-1.5 truncate">
                        <span className="text-amber-400 font-semibold">{book.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{book.pages} pages</span>
                        <span aria-hidden="true">·</span>
                        <span>{book.language}</span>
                      </div>

                      <h3 className="text-base sm:text-lg font-black text-white leading-snug line-clamp-2 group-hover:text-amber-300 transition-colors">
                        {book.title}
                      </h3>

                      <p className="text-xs text-neutral-400 line-clamp-2 leading-relaxed">
                        {book.subtitle || book.description}
                      </p>
                    </div>
                  </div>

                  {/* Price & Direct Action Bar */}
                  <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-3 border-t border-[#1e1e24] flex items-center justify-between gap-3">
                    <div className="flex items-baseline gap-2 tabular-nums">
                      {(() => {
                        const priceInfo = formatBookPrice(book, 'INR');
                        return (
                          <>
                            <span className={`text-base font-black ${isFree ? 'text-emerald-400' : 'text-amber-300'}`}>
                              {isFree ? 'Free PDF' : priceInfo.current}
                            </span>
                            {!isFree && priceInfo.original && (
                              <span className="text-xs text-neutral-500 line-through">
                                {priceInfo.original}
                              </span>
                            )}
                          </>
                        );
                      })()}
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onNavigate('book', book.slug);
                      }}
                      className="px-3.5 py-2.5 rounded-xl text-xs font-bold text-white bg-amber-600 hover:bg-amber-500 transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer min-h-[44px]"
                    >
                      <span>{isFree ? 'Get Free PDF' : 'View & Buy'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. 12 Master Category Hub Cards Grid (No redundant individual tool clutter below) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8 border-b border-[#222222] pb-6">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-mono text-[#FF2638] font-bold uppercase tracking-wider mb-1">
              <Layers className="w-4 h-4" />
              <span>ORGANIZED CATEGORY DIRECTORY</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-black text-white uppercase tracking-tight">
              {t.allCategoriesHeading}
            </h2>
          </div>
          <a
            href="https://multipledarknews.com"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-mono font-bold text-neutral-400 hover:text-white flex items-center gap-1.5 transition-colors"
          >
            <span>Powered by MultipleDarkNews.com</span>
            <ExternalLink className="w-3.5 h-3.5 text-[#FF2638]" />
          </a>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {CATEGORIES.map((cat) => {
            const Icon = CATEGORY_ICON_MAP[cat.id] || Layers;
            return (
              <button
                key={cat.id}
                onClick={() => onNavigate('category', cat.slug)}
                className="p-6 rounded-3xl bg-[#111111] border border-[#222222] hover:border-[#FF2638]/60 hover:bg-[#161616] text-left transition-all duration-300 group relative overflow-hidden flex flex-col justify-between shadow-xl hover:shadow-2xl hover:shadow-[#FF2638]/15 cursor-pointer"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="w-12 h-12 rounded-2xl bg-[#1c1c1c] text-[#FF2638] flex items-center justify-center border border-[#2b2b2b] group-hover:scale-110 group-hover:bg-[#FF2638] group-hover:text-white transition-all shadow-md">
                      <Icon className="w-6 h-6" />
                    </div>
                    <span className="text-xs font-mono font-bold px-3 py-1 rounded-full bg-[#181818] text-[#FF2638] border border-[#262626] uppercase">
                      {cat.toolCount} TOOLS
                    </span>
                  </div>

                  <div>
                    <h3 className="font-black text-lg text-white uppercase tracking-tight group-hover:text-[#FF2638] transition-colors">
                      {cat.name}
                    </h3>
                    <p className="text-xs text-neutral-400 leading-relaxed mt-1.5 line-clamp-2 font-medium">
                      {cat.shortDescription}
                    </p>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-[#1f1f1f] flex items-center justify-between text-xs font-bold text-[#FF2638] group-hover:text-white transition-colors">
                  <span>Open Category Suite</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1.5 transition-transform" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. Official MultipleDarkNews Publishing Hub Showcase */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="p-8 sm:p-12 rounded-3xl bg-gradient-to-br from-[#12080a] via-[#0e0e0e] to-[#080808] border-2 border-[#FF2638]/40 shadow-2xl relative overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-8 space-y-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#1c1c1c] border border-[#2e2e2e] text-xs font-mono text-[#FF2638] font-bold uppercase">
                <Globe className="w-4 h-4 text-[#FF2638]" />
                <span>OFFICIAL PUBLISHING &amp; MEDIA ECOSYSTEM</span>
              </div>
              <h2 className="text-2xl sm:text-4xl font-black text-white uppercase tracking-tight">
                MULTIPLEDARKNEWS.COM
              </h2>
              <p className="text-sm sm:text-base text-neutral-300 leading-relaxed font-medium max-w-2xl">
                MultipleDarkNews is the flagship digital news, technology analysis, and media publication founded by Sohit Aarya. Connecting readers worldwide with technology insights, digital product breakdowns, and instant in-browser software tools.
              </p>
              <div className="flex flex-wrap gap-2 pt-2">
                <span className="px-3 py-1 rounded-lg bg-[#181818] border border-[#2a2a2a] text-xs font-mono text-neutral-300">
                  Global Reader Network
                </span>
                <span className="px-3 py-1 rounded-lg bg-[#181818] border border-[#2a2a2a] text-xs font-mono text-neutral-300">
                  Tech News &amp; Tutorials
                </span>
                <span className="px-3 py-1 rounded-lg bg-[#181818] border border-[#2a2a2a] text-xs font-mono text-neutral-300">
                  331 Tools Suite Sync
                </span>
              </div>
            </div>

            <div className="lg:col-span-4 flex justify-center lg:justify-end">
              <a
                href="https://multipledarknews.com"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto px-8 py-4 rounded-2xl text-sm font-black uppercase tracking-wider text-white bg-gradient-to-r from-[#FF2638] via-[#e61729] to-[#b30012] hover:from-[#ff3d4e] hover:to-[#cc0016] shadow-xl shadow-[#FF2638]/40 transition-all flex items-center justify-center gap-3 cursor-pointer group active:scale-95"
              >
                <span>VISIT MULTIPLEDARKNEWS.COM</span>
                <ExternalLink className="w-4 h-4 group-hover:scale-110 transition-transform" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Security & Architectural Guarantees */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="p-8 sm:p-12 rounded-3xl bg-[#101010] border border-[#222222] grid grid-cols-1 md:grid-cols-3 gap-8 shadow-2xl">
          <div className="space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#FF2638]/10 text-[#FF2638] flex items-center justify-center font-bold border border-[#FF2638]/30">
              <Lock className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-black text-white uppercase tracking-tight">Browser-Isolated Sandbox</h3>
            <p className="text-xs text-neutral-400 leading-relaxed font-medium">
              Your confidential documents and photos never touch cloud servers. Everything is processed locally in WebAssembly and HTML5 Canvas sandboxes.
            </p>
          </div>

          <div className="space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center font-bold border border-emerald-500/30">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-black text-white uppercase tracking-tight">Strict ₹0 Budget Guarantee</h3>
            <p className="text-xs text-neutral-400 leading-relaxed font-medium">
              No hidden fees, no subscriptions, no paywalls, and no credit card required. Free and open source client libraries power all 331 tools.
            </p>
          </div>

          <div className="space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-sky-500/10 text-sky-400 flex items-center justify-center font-bold border border-sky-500/30">
              <Zap className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-black text-white uppercase tracking-tight">Zero Watermarks or Ads</h3>
            <p className="text-xs text-neutral-400 leading-relaxed font-medium">
              Downloads are clean, original, and unwatermarked. Perfect for official government filings, university submissions, and commercial work.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};

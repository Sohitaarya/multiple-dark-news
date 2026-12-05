import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, ExternalLink, FileCode2, FolderTree, Globe, Search } from 'lucide-react';
import { ALL_TOOLS } from '../../data/toolsRegistry';
import { CATEGORIES } from '../../data/categories';
import { BookDefinition } from '../../data/booksCatalogData';
import { fetchServerBooksCatalog, getBooksCatalog } from '../../services/booksStoreService';
import { CustomSitemapItem, getLocalCustomSitemapItems } from '../../services/dynamicSitemapStore';

interface HtmlSitemapPageProps {
  onNavigate: (view: string, param?: string) => void;
}

export const HtmlSitemapPage: React.FC<HtmlSitemapPageProps> = ({ onNavigate }) => {
  const [query, setQuery] = useState('');
  const [books, setBooks] = useState<BookDefinition[]>(() => getBooksCatalog().filter((b) => b.published));
  const [customItems, setCustomItems] = useState<CustomSitemapItem[]>(() => getLocalCustomSitemapItems());

  useEffect(() => {
    fetchServerBooksCatalog().then((srv) => {
      if (srv) setBooks(srv.filter((b) => b.published));
    });
    fetch('/api/sitemap/custom')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { success?: boolean; items?: CustomSitemapItem[] } | null) => {
        if (d?.success && Array.isArray(d.items)) {
          setCustomItems(d.items);
        }
      })
      .catch(() => {});
  }, []);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredCategories = useMemo(() => {
    return CATEGORIES.map((cat) => {
      const tools = ALL_TOOLS.filter((t) => {
        if (t.category !== cat.id) return false;
        if (!normalizedQuery) return true;
        return (
          t.name.toLowerCase().includes(normalizedQuery) ||
          t.slug.toLowerCase().includes(normalizedQuery) ||
          cat.name.toLowerCase().includes(normalizedQuery)
        );
      });
      return { category: cat, tools };
    }).filter((group) => group.tools.length > 0);
  }, [normalizedQuery]);

  const filteredBooks = useMemo(() => {
    if (!normalizedQuery) return books;
    return books.filter(
      (b) =>
        b.title.toLowerCase().includes(normalizedQuery) ||
        b.slug.toLowerCase().includes(normalizedQuery) ||
        b.category.toLowerCase().includes(normalizedQuery)
    );
  }, [books, normalizedQuery]);

  const filteredCustom = useMemo(() => {
    if (!normalizedQuery) return customItems;
    return customItems.filter(
      (c) =>
        c.name.toLowerCase().includes(normalizedQuery) ||
        c.path.toLowerCase().includes(normalizedQuery)
    );
  }, [customItems, normalizedQuery]);

  const totalListedUrls =
    6 + CATEGORIES.length + ALL_TOOLS.length + books.length + customItems.length;

  const corePages = [
    { path: '/', view: 'tools', label: 'Home — 331+ Free Online Tools Platform' },
    { path: '/books', view: 'books', label: 'Digital PDF Books Store & Guides' },
    { path: '/sohit-aarya', view: 'portfolio', label: 'Sohit Aarya — Official Developer Profile' },
    { path: '/video-editing', view: 'video-editing', label: 'Professional Video Editing Services' },
    { path: '/audit', view: 'audit', label: 'Technical Audit & Verification Report' },
    { path: '/integration', view: 'integration', label: 'Website Integration & Embed Hub' },
    { path: '/privacy', view: 'privacy', label: 'Privacy Policy & Zero-Data Deletion' },
    { path: '/terms', view: 'terms', label: 'Terms of Service' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      {/* Header Banner */}
      <div className="rounded-3xl bg-slate-900 border border-slate-800 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
            <Globe className="w-4 h-4" />
            <span>Auto-Sync Search Console Directory</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            Complete HTML Sitemap &amp; All Tools Directory
          </h1>
          <p className="text-sm text-slate-400">
            Direct crawlable index of all {totalListedUrls}+ live URLs — every tool, category, digital PDF book, and guide automatically updates here and inside{' '}
            <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" className="text-cyan-400 hover:underline font-mono">
              /sitemap.xml
            </a>.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 shrink-0">
          <a
            href="/sitemap.xml"
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <FileCode2 className="w-4 h-4" />
            <span>Open XML Sitemap</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <a
            href="/robots.txt"
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <span>View robots.txt</span>
          </a>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search any tool, category, or PDF book..."
          aria-label="Filter directory URLs"
          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
        />
      </div>

      {/* Core Pages & Digital PDF Books */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <FolderTree className="w-4 h-4 text-rose-400" />
            <span>Main Pages &amp; Platform Hubs</span>
          </h2>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            {corePages.map((p) => (
              <li key={p.path}>
                <a
                  href={p.path}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(p.view);
                  }}
                  className="block p-2.5 rounded-xl bg-slate-950/80 border border-slate-800/80 hover:border-rose-500/50 text-slate-200 hover:text-white transition-colors"
                >
                  <div className="font-semibold">{p.label}</div>
                  <div className="text-[11px] font-mono text-slate-500 mt-0.5">{p.path}</div>
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-amber-400" />
            <span>Published Digital PDF Books ({filteredBooks.length})</span>
          </h2>
          <ul className="space-y-2.5 text-xs">
            {filteredBooks.map((b) => (
              <li key={b.id}>
                <a
                  href={`/books/${b.slug}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('books', b.slug);
                  }}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950/80 border border-slate-800/80 hover:border-amber-500/50 text-slate-200 hover:text-white transition-colors"
                >
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{b.title}</div>
                    <div className="text-[11px] font-mono text-slate-500">/books/{b.slug}</div>
                  </div>
                  <span className="text-[11px] font-bold text-amber-400 shrink-0">{b.category}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Custom Registered Pages / Posts / Tools */}
      {filteredCustom.length > 0 && (
        <section className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4">
          <h2 className="text-base font-bold text-white">
            Newly Added Guides, Tools &amp; Custom URLs ({filteredCustom.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {filteredCustom.map((item) => (
              <a
                key={item.id}
                href={item.path}
                className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 hover:border-cyan-500/50 text-slate-200 hover:text-white transition-colors"
              >
                <div className="font-semibold truncate">{item.name}</div>
                <div className="text-[11px] font-mono text-cyan-400 mt-0.5 truncate">{item.path}</div>
              </a>
            ))}
          </div>
        </section>
      )}

      {/* All 12 Tool Categories & Every Individual Tool */}
      <div className="space-y-6">
        <h2 className="text-xl font-black text-white">
          All Tool Categories &amp; 331+ Free Tools
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredCategories.map(({ category, tools }) => (
            <section key={category.id} className="p-6 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <a
                  href={`/category/${category.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('category', category.id);
                  }}
                  className="text-base font-bold text-white hover:text-rose-400 transition-colors"
                >
                  {category.name}
                </a>
                <span className="text-xs font-mono text-slate-400">{tools.length} tools</span>
              </div>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                {tools.map((tool) => (
                  <li key={tool.id}>
                    <a
                      href={`/${tool.slug}`}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate('tool', tool.slug);
                      }}
                      className="block py-1 px-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800/70 truncate transition-colors"
                      title={tool.name}
                    >
                      {tool.name}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
};

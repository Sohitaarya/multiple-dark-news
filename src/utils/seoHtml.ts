import { getToolBySlug } from '../data/toolsRegistry';
import { getCategoryById } from '../data/categories';
import { BUILTIN_BOOKS_CATALOG, BookDefinition, getBookBySlugFromList } from '../data/booksCatalogData';
import { ToolCategory } from '../types/tools';
import { RouteMatch } from './routing';

import { CustomSitemapItem, normalizeSitemapPath } from '../services/dynamicSitemapStore';

export interface RouteSeoMeta {
  title: string;
  description: string;
  canonicalUrl: string;
  noIndex: boolean;
  keywords?: string[];
  ogImage?: string;
  ogType?: string;
  jsonLd?: Record<string, unknown>;
}

const BASE_ORIGIN = 'https://tools.multipledarknews.com';

export function resolveRouteSeoMeta(
  match: RouteMatch,
  booksList: BookDefinition[] = BUILTIN_BOOKS_CATALOG,
  customItems: CustomSitemapItem[] = []
): RouteSeoMeta {
  if (match.view === 'sitemap') {
    return {
      title: 'Complete HTML Sitemap & 331+ Tools Directory | MultipleDarkNews',
      description: 'Browse every free online PDF, image, developer, calculator, SEO tool, category, and digital PDF book on MultipleDarkNews Tools.',
      canonicalUrl: `${BASE_ORIGIN}/sitemap`,
      noIndex: false,
      keywords: ['html sitemap', 'all tools list', 'multipledarknews directory', 'free online tools'],
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'MultipleDarkNews Tools & Books Complete Directory',
        url: `${BASE_ORIGIN}/sitemap`,
      },
    };
  }

  if (match.view === 'custom-page' && match.param) {
    const clean = normalizeSitemapPath(match.param);
    const found = customItems.find((item) => normalizeSitemapPath(item.path) === clean);
    const titleText = found?.name || clean;
    return {
      title: `${titleText} | MultipleDarkNews Tools`,
      description: `${titleText} — Explore this guide, tool, or resource on MultipleDarkNews Tools (${clean}).`,
      canonicalUrl: `${BASE_ORIGIN}${clean}`,
      noIndex: false,
    };
  }

  if (match.is404 || match.view === '404') {
    return {
      title: '404 Page Not Found | MultipleDarkNews Tools Ecosystem',
      description: 'The requested tool or page route was not found in the 331-tool registry.',
      canonicalUrl: BASE_ORIGIN,
      noIndex: true,
    };
  }

  if (match.view === 'portfolio') {
    return {
      title: 'Sohit Aarya — Developer, Creator & Founder | 331 Online Tools Ecosystem',
      description: 'Official profile of Sohit Aarya. Full-stack developer, digital creator, and founder of MultipleDarkNews and the 331 in-browser tools platform.',
      canonicalUrl: `${BASE_ORIGIN}/sohit-aarya`,
      noIndex: false,
    };
  }

  if (match.view === 'video-editing') {
    return {
      title: 'Professional Video Editing Services | MultipleDarkNews',
      description: 'Professional video editing, cinematic color grading, Instagram Reels, YouTube videos, high-converting video advertisements, motion graphics, and AI-assisted production by Sohit Aarya.',
      canonicalUrl: `${BASE_ORIGIN}/video-editing`,
      noIndex: false,
    };
  }

  if (match.view === 'books') {
    if (match.param) {
      const book = getBookBySlugFromList(booksList, match.param);
      if (book) {
        const canonical = `${BASE_ORIGIN}/books/${book.slug}`;
        const coverUrl = book.coverImage.startsWith('http')
          ? book.coverImage
          : `${BASE_ORIGIN}${book.coverImage.startsWith('/') ? book.coverImage : `/${book.coverImage}`}`;
        const bookDesc =
          book.seoDescription ||
          `${book.subtitle}. Instant digital PDF download (${book.pages} pages, ${book.language}) by ${book.author}.`;
        return {
          title: book.seoTitle || `${book.title} — PDF Book | MultipleDarkNews Store`,
          description: bookDesc,
          canonicalUrl: canonical,
          noIndex: false,
          ogType: 'book',
          ogImage: coverUrl,
          keywords: book.keywords || [
            book.title.toLowerCase(),
            `${book.title.toLowerCase()} pdf`,
            book.author.toLowerCase(),
            book.category.toLowerCase(),
          ],
          jsonLd: {
            '@context': 'https://schema.org',
            '@type': 'Book',
            name: book.title,
            description: bookDesc,
            url: canonical,
            image: coverUrl,
            bookFormat: 'https://schema.org/EBook',
            numberOfPages: book.pages,
            inLanguage: book.language,
            ...(book.isbn ? { isbn: book.isbn } : {}),
            author: {
              '@type': 'Person',
              name: book.author,
            },
            publisher: {
              '@type': 'Organization',
              name: 'MultipleDarkNews Store',
              url: `${BASE_ORIGIN}/books`,
            },
            offers: {
              '@type': 'Offer',
              price: String(book.priceInr),
              priceCurrency: 'INR',
              availability: 'https://schema.org/InStock',
              url: canonical,
            },
          },
        };
      }
    }
    return {
      title: 'Digital PDF Books Store & Guides | MultipleDarkNews',
      description: 'Explore premium digital PDF books, engineering playbooks, mindset classics, video ad guides, SEO manuals, and free starter eBooks with instant PDF downloads.',
      canonicalUrl: `${BASE_ORIGIN}/books`,
      noIndex: false,
    };
  }

  if (match.view === 'tool' && match.param) {
    const tool = getToolBySlug(match.param);
    if (tool) {
      return {
        title: tool.seoTitle || `${tool.name} Online - Free & Private | MultipleDarkNews Tools`,
        description: tool.seoDescription || tool.description,
        canonicalUrl: `${BASE_ORIGIN}/${tool.slug}`,
        noIndex: false,
        keywords: tool.keywords,
      };
    }
  }

  if (match.view === 'category' && match.param) {
    const cat = getCategoryById(match.param as ToolCategory);
    if (cat) {
      return {
        title: `${cat.name} Online — 100% Free Client-Side Tools Suite | MultipleDarkNews`,
        description: `${cat.shortDescription} Access all ${cat.toolCount} free tools with zero file uploads and instant in-browser execution.`,
        canonicalUrl: `${BASE_ORIGIN}/category/${cat.id}`,
        noIndex: false,
      };
    }
  }

  if (match.view === 'admin') {
    return {
      title: 'Admin Dashboard & Central Tool Registry | MultipleDarkNews Tools',
      description: 'Platform governance and real-time monitoring dashboard for MultipleDarkNews central tool registry.',
      canonicalUrl: `${BASE_ORIGIN}/admin`,
      noIndex: true,
    };
  }

  if (match.view === 'audit') {
    return {
      title: 'Technical Audit Report & Verification | MultipleDarkNews Tools',
      description: 'Comprehensive engineering audit, test coverage verification, and privacy compliance report.',
      canonicalUrl: `${BASE_ORIGIN}/audit`,
      noIndex: false,
    };
  }

  if (match.view === 'privacy') {
    return {
      title: 'Privacy Policy & Zero-Data Deletion | MultipleDarkNews Tools',
      description: 'Privacy policy explaining 100% client-side in-browser processing with zero file uploads.',
      canonicalUrl: `${BASE_ORIGIN}/privacy`,
      noIndex: false,
    };
  }

  if (match.view === 'terms') {
    return {
      title: 'Terms of Service | MultipleDarkNews Tools',
      description: 'Terms of service for the MultipleDarkNews 331+ free online tools platform.',
      canonicalUrl: `${BASE_ORIGIN}/terms`,
      noIndex: false,
    };
  }

  if (match.view === 'integration') {
    return {
      title: 'Website Integration Guide — Add 331+ Tools to Your Website | MultipleDarkNews',
      description: 'Step-by-step guide to connect 331+ free tools to multipledarknews.com via Subdomain CNAME, Subfolder proxy, or embed.',
      canonicalUrl: `${BASE_ORIGIN}/integration`,
      noIndex: false,
    };
  }

  return {
    title: 'MultipleDarkNews Tools — 331+ Free Online PDF, Image, Developer & SEO Tools',
    description: 'Fast, 100% private online tools platform by Sohit Aarya & MultipleDarkNews. Compress PDFs, resize images, format JSON, test SEO, and convert units directly in your browser. Zero cloud uploads.',
    canonicalUrl: BASE_ORIGIN,
    noIndex: false,
  };
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function injectRouteSeoIntoHtml(html: string, meta: RouteSeoMeta): string {
  const safeTitle = escapeHtmlAttr(meta.title);
  const safeDesc = escapeHtmlAttr(meta.description);
  const safeUrl = escapeHtmlAttr(meta.canonicalUrl);
  const robotsValue = meta.noIndex
    ? 'noindex, nofollow'
    : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';

  let out = html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, `<meta name="description" content="${safeDesc}" />`)
    .replace(/<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i, `<meta name="robots" content="${robotsValue}" />`)
    .replace(/<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${safeTitle}" />`)
    .replace(/<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${safeDesc}" />`)
    .replace(/<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${safeTitle}" />`)
    .replace(/<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:description" content="${safeDesc}" />`)
    .replace(/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${safeUrl}" />`);

  if (meta.keywords && meta.keywords.length > 0) {
    const safeKeywords = escapeHtmlAttr(meta.keywords.join(', '));
    out = out.replace(/<meta\s+name="keywords"\s+content="[^"]*"\s*\/?>/i, `<meta name="keywords" content="${safeKeywords}" />`);
  }

  if (meta.ogType) {
    const safeOgType = escapeHtmlAttr(meta.ogType);
    out = out.replace(/<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:type" content="${safeOgType}" />`);
  }

  if (meta.ogImage) {
    const safeImg = escapeHtmlAttr(meta.ogImage);
    out = out
      .replace(/<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:image" content="${safeImg}" />`)
      .replace(/<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:image" content="${safeImg}" />`);
  }

  if (!/property="og:url"/i.test(out)) {
    out = out.replace(/<\/head>/i, `    <meta property="og:url" content="${safeUrl}" />\n  </head>`);
  }

  if (meta.jsonLd) {
    const safeJsonLd = JSON.stringify(meta.jsonLd).replace(/</g, '\\u003c');
    out = out.replace(
      /<\/head>/i,
      `    <script id="ssr-route-jsonld" type="application/ld+json">${safeJsonLd}</script>\n  </head>`
    );
  }

  return out;
}

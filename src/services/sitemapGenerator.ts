/**
 * MultipleDarkNews XML Sitemap & SEO Index Generator
 * Automatically builds complete standard XML sitemaps for all 331+ tools,
 * 12 categories, portfolio, video editing showcase, paid PDF books, and dynamic custom posts/URLs.
 */

import { ALL_TOOLS } from '../data/toolsRegistry';
import { CATEGORIES } from '../data/categories';
import { BUILTIN_BOOKS_CATALOG, BookDefinition, sanitizeBookSlug } from '../data/booksCatalogData';
import { CustomSitemapItem, normalizeSitemapPath } from './dynamicSitemapStore';

export interface SitemapEntry {
  loc: string;
  lastmod: string;
  changefreq: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly';
  priority: string;
  category?: string;
  name: string;
}

export interface SitemapGenerationOptions {
  books?: BookDefinition[];
  customItems?: CustomSitemapItem[];
}

/**
 * Generate all Sitemap entries for the site (deduplicated by loc)
 */
export function getSitemapEntries(
  domain = 'https://tools.multipledarknews.com',
  options?: SitemapGenerationOptions
): SitemapEntry[] {
  const cleanDomain = domain.replace(/\/+$/, '');
  const now = new Date().toISOString().split('T')[0];

  const rawEntries: SitemapEntry[] = [
    // 1. Home
    {
      loc: `${cleanDomain}/`,
      lastmod: now,
      changefreq: 'daily',
      priority: '1.0',
      name: 'Home - Free Online Tools Platform',
    },
    // 2. Sohit Aarya Official Profile
    {
      loc: `${cleanDomain}/sohit-aarya`,
      lastmod: now,
      changefreq: 'daily',
      priority: '1.0',
      name: 'Sohit Aarya - Developer, Creator & 331 Tools Ecosystem',
    },
    // 2b. Professional Video Editing Services
    {
      loc: `${cleanDomain}/video-editing`,
      lastmod: now,
      changefreq: 'weekly',
      priority: '0.95',
      name: 'Professional Video Editing Services | MultipleDarkNews',
    },
    // 2c. Paid Digital PDF Books Store
    {
      loc: `${cleanDomain}/books`,
      lastmod: now,
      changefreq: 'daily',
      priority: '0.95',
      name: 'Digital PDF Books Store | MultipleDarkNews',
    },
    // 3. Audit & Governance
    {
      loc: `${cleanDomain}/audit`,
      lastmod: now,
      changefreq: 'weekly',
      priority: '0.8',
      name: 'Engineering & Security Audit Report',
    },
    {
      loc: `${cleanDomain}/privacy`,
      lastmod: now,
      changefreq: 'monthly',
      priority: '0.7',
      name: 'Privacy Policy & Zero-Data Deletion',
    },
    {
      loc: `${cleanDomain}/terms`,
      lastmod: now,
      changefreq: 'monthly',
      priority: '0.7',
      name: 'Terms of Service',
    },
    {
      loc: `${cleanDomain}/sitemap`,
      lastmod: now,
      changefreq: 'daily',
      priority: '0.85',
      name: 'Complete HTML Sitemap & Tools Directory',
    },
    {
      loc: `${cleanDomain}/integration`,
      lastmod: now,
      changefreq: 'monthly',
      priority: '0.8',
      name: 'Website Integration Guide & Embed Hub',
    },
  ];

  // 4. Digital PDF Books (Merged Catalog)
  const bookList = options?.books && options.books.length > 0 ? options.books : BUILTIN_BOOKS_CATALOG;
  for (const book of bookList) {
    if (!book.published) continue;
    const slug = sanitizeBookSlug(book.slug || book.id);
    if (!slug) continue;
    rawEntries.push({
      loc: `${cleanDomain}/books/${slug}`,
      lastmod: book.updatedAt || now,
      changefreq: 'weekly',
      priority: book.isFeatured ? '0.92' : '0.88',
      category: 'books',
      name: `${book.title} (PDF Book)`,
    });
  }

  // 5. All 12 Categories
  for (const cat of CATEGORIES) {
    rawEntries.push({
      loc: `${cleanDomain}/category/${cat.id}`,
      lastmod: now,
      changefreq: 'daily',
      priority: '0.9',
      category: cat.id,
      name: `${cat.name} Category (${cat.toolCount} tools)`,
    });
  }

  // 6. All 331+ Tools
  for (const tool of ALL_TOOLS) {
    const priority = tool.isPopular || tool.isFeatured ? '0.9' : '0.8';
    rawEntries.push({
      loc: `${cleanDomain}/${tool.slug}`,
      lastmod: now,
      changefreq: 'weekly',
      priority,
      category: tool.category,
      name: tool.name,
    });
  }

  // 7. Dynamically Registered Posts, Articles, Custom Tools & URLs
  if (options?.customItems && Array.isArray(options.customItems)) {
    for (const item of options.customItems) {
      const p = normalizeSitemapPath(item.path);
      if (!p || p === '/admin') continue;
      rawEntries.push({
        loc: `${cleanDomain}${p === '/' ? '' : p}`,
        lastmod: item.lastmod || now,
        changefreq: item.changefreq || 'weekly',
        priority: item.priority || '0.85',
        category: item.category || 'custom',
        name: item.name || p,
      });
    }
  }

  // Deduplicate by exact <loc> preserving first occurrence priority
  const seen = new Set<string>();
  const deduped: SitemapEntry[] = [];
  for (const entry of rawEntries) {
    if (seen.has(entry.loc)) continue;
    seen.add(entry.loc);
    deduped.push(entry);
  }

  return deduped;
}

export interface SitemapStats {
  totalUrls: number;
  booksCount: number;
  categoriesCount: number;
  toolsCount: number;
  customCount: number;
  corePagesCount: number;
  lastGeneratedDate: string;
}

export function getSitemapStats(
  domain = 'https://tools.multipledarknews.com',
  options?: SitemapGenerationOptions
): SitemapStats {
  const entries = getSitemapEntries(domain, options);
  const bookList = (options?.books && options.books.length > 0 ? options.books : BUILTIN_BOOKS_CATALOG).filter(
    (b) => b.published
  );
  const customItems = (options?.customItems || []).filter((c) => {
    const p = normalizeSitemapPath(c.path);
    return Boolean(p && p !== '/admin');
  });
  const booksCount = bookList.length;
  const categoriesCount = CATEGORIES.length;
  const toolsCount = ALL_TOOLS.length;
  const knownLocs = new Set(entries.map((e) => e.loc));
  const cleanDomain = domain.replace(/\/+$/, '');
  const customCount = customItems.filter((c) => knownLocs.has(`${cleanDomain}${normalizeSitemapPath(c.path)}`)).length;
  const corePagesCount = Math.max(1, entries.length - booksCount - categoriesCount - toolsCount - customCount);

  return {
    totalUrls: entries.length,
    booksCount,
    categoriesCount,
    toolsCount,
    customCount,
    corePagesCount,
    lastGeneratedDate: new Date().toISOString().split('T')[0],
  };
}

/**
 * Generate XML string conforming to sitemaps.org protocol
 */
export function generateXmlSitemap(
  domain = 'https://tools.multipledarknews.com',
  options?: SitemapGenerationOptions
): string {
  const entries = getSitemapEntries(domain, options);

  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
  xml += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n`;
  xml += `        xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"\n`;
  xml += `        xsi:schemaLocation="http://www.sitemaps.org/schemas/sitemap/0.9\n`;
  xml += `        http://www.sitemaps.org/schemas/sitemap/0.9/sitemap.xsd">\n`;

  for (const entry of entries) {
    xml += `  <url>\n`;
    xml += `    <loc>${escapeXml(entry.loc)}</loc>\n`;
    xml += `    <lastmod>${entry.lastmod}</lastmod>\n`;
    xml += `    <changefreq>${entry.changefreq}</changefreq>\n`;
    xml += `    <priority>${entry.priority}</priority>\n`;
    xml += `  </url>\n`;
  }

  xml += `</urlset>`;
  return xml;
}

function escapeXml(unsafe: string): string {
  return unsafe.replace(/[<>&'"]/g, (c) => {
    switch (c) {
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '&': return '&amp;';
      case '\'': return '&apos;';
      case '"': return '&quot;';
      default: return c;
    }
  });
}

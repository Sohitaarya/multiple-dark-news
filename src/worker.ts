/**
 * Cloudflare Worker Entrypoint for MultipleDarkNews Tools
 * Handles:
 * - Static asset serving with strict HTTP 404 (never falls back to index.html for missing assets)
 * - Valid SPA routes (HTTP 200) vs unrecognized routes (HTTP 404 + X-Robots-Tag: noindex, nofollow)
 * - SSRF-protected server-side SEO inspection, RDAP WHOIS proxy, and Sitemap ping APIs
 */

import { GoogleGenAI } from '@google/genai';
import { ALL_TOOLS } from './data/toolsRegistry';
import { CATEGORIES } from './data/categories';
import { isStaticAssetPath, resolveAppRoute, RouteMatch } from './utils/routing';
import { normalizePublicDomain, validatePublicHttpUrl } from './utils/networkSafety';
import { injectRouteSeoIntoHtml, resolveRouteSeoMeta } from './utils/seoHtml';
import { generateXmlSitemap, getSitemapEntries, getSitemapStats } from './services/sitemapGenerator';
import { CustomSitemapItem, normalizeSitemapPath } from './services/dynamicSitemapStore';
import { INDEXNOW_KEY, dispatchSearchEngineIndexing, normalizeCanonicalOrigin } from './utils/indexingDispatcher';
import { buildVideoInquiryMailto, validateVideoEditingInquiry } from './data/videoEditingData';
import {
  BUILTIN_BOOKS_CATALOG,
  BookDefinition,
  BookOrderRecord,
  DEFAULT_SELLER_CONFIG,
  DownloadSupportClaim,
  formatBookPrice,
  getBookBySlugFromList,
  sanitizeBookSlug,
  validateNewBookInput,
  validateOrderVerification,
  validateSupportClaimInput,
} from './data/booksCatalogData';
import {
  PaymentGatewayRuntimeConfig,
  computeHmacSha256Hex,
  constantTimeEqualStr,
  createRazorpayOrderServer,
  createStripeCheckoutSessionServer,
  getPublicGatewayStatus,
  issueEdgeBookToken,
  verifyAndDecodeEdgeBookToken,
  verifyRazorpayPaymentServer,
  verifyStripeCheckoutSessionServer,
} from './utils/paymentGateways';
import {
  buildPinterestAuthUrlServer,
  extractAmazonProductServer,
  handlePinterestBoardsListServer,
  handlePinterestCallbackServer,
  handlePinterestCreateBoardServer,
  handlePinterestCreatePinServer,
  handlePinterestMeServer,
  PinterestRuntimeConfig,
  proxyAmazonImageServer,
  redeemPinterestExchangeTokenServer,
} from './utils/pinterestServer';

interface AssetsFetcher {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

interface WorkerEnv {
  ASSETS: AssetsFetcher;
  PINTEREST_CLIENT_ID?: string;
  PINTEREST_CLIENT_SECRET?: string;
  SESSION_SECRET?: string;
  ADMIN_PASSKEY?: string;
  APP_URL?: string;
  STRIPE_PUBLISHABLE_KEY?: string;
  STRIPE_SECRET_KEY?: string;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
}

function getEdgeCache(): any | null {
  try {
    return (globalThis as any).caches?.default || null;
  } catch {
    return null;
  }
}

async function readEdgeStateList<T>(keyPath: string): Promise<T[]> {
  const cache = getEdgeCache();
  if (!cache) return [];
  try {
    const res = await cache.match(new Request(`https://mdn-state.internal/${keyPath}`));
    if (!res) return [];
    const data = await res.json();
    return Array.isArray(data) ? (data as T[]) : [];
  } catch {
    return [];
  }
}

async function writeEdgeStateList<T>(keyPath: string, items: T[]): Promise<void> {
  const cache = getEdgeCache();
  if (!cache) return;
  try {
    await cache.put(
      new Request(`https://mdn-state.internal/${keyPath}`),
      new Response(JSON.stringify(items.slice(0, 200)), {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=2592000',
        },
      })
    );
  } catch {
    // ignore cache write issues
  }
}

async function isEdgeTokenConsumed(jti: string): Promise<boolean> {
  const cache = getEdgeCache();
  if (!cache || !jti) return false;
  try {
    const res = await cache.match(new Request(`https://mdn-state.internal/used-token/${encodeURIComponent(jti)}`));
    return Boolean(res);
  } catch {
    return false;
  }
}

async function markEdgeTokenConsumed(jti: string, orderId?: string): Promise<void> {
  const cache = getEdgeCache();
  if (!cache || !jti) return;
  try {
    await cache.put(
      new Request(`https://mdn-state.internal/used-token/${encodeURIComponent(jti)}`),
      new Response(JSON.stringify({ consumedAt: new Date().toISOString(), orderId }), {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=2592000',
        },
      })
    );
  } catch {
    // ignore
  }
  if (orderId) {
    const orders = await readEdgeStateList<BookOrderRecord>('admin-orders-v1');
    const updated = orders.map((o) =>
      o.orderId === orderId ? { ...o, downloadsUsed: (o.downloadsUsed || 0) + 1, maxDownloads: o.maxDownloads || 1 } : o
    );
    await writeEdgeStateList('admin-orders-v1', updated);
  }
}

async function issueEdgeAdminToken(secret: string): Promise<string> {
  const payload = btoa(JSON.stringify({ role: 'admin', exp: Date.now() + 24 * 60 * 60 * 1000 }));
  const sig = await computeHmacSha256Hex(secret, payload);
  return `${payload}.${sig}`;
}

async function verifyEdgeAdminHeader(authHeader: string | null, secret: string): Promise<boolean> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice(7).trim();
  const [payload, sig] = token.split('.');
  if (!payload || !sig || !/^[a-f0-9]{64}$/.test(sig)) return false;
  const expected = await computeHmacSha256Hex(secret, payload);
  if (!constantTimeEqualStr(expected, sig)) return false;
  try {
    const parsed = JSON.parse(atob(payload)) as { role?: string; exp?: number };
    return parsed.role === 'admin' && typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function toPaymentConfig(env: WorkerEnv): PaymentGatewayRuntimeConfig {
  return {
    stripePublishableKey: env.STRIPE_PUBLISHABLE_KEY,
    stripeSecretKey: env.STRIPE_SECRET_KEY,
    razorpayKeyId: env.RAZORPAY_KEY_ID,
    razorpayKeySecret: env.RAZORPAY_KEY_SECRET,
    sessionSecret: env.SESSION_SECRET,
    appUrl: env.APP_URL,
  };
}

function toRuntimeConfig(env: WorkerEnv): PinterestRuntimeConfig {
  return {
    clientId: env.PINTEREST_CLIENT_ID,
    clientSecret: env.PINTEREST_CLIENT_SECRET,
    sessionSecret: env.SESSION_SECRET,
    appUrl: env.APP_URL,
  };
}

async function getEdgeCustomSitemapItems(): Promise<CustomSitemapItem[]> {
  return readEdgeStateList<CustomSitemapItem>('admin-custom-sitemap-v1');
}

async function upsertEdgeCustomSitemapItem(
  item: Omit<CustomSitemapItem, 'id' | 'lastmod'> & { id?: string; lastmod?: string }
): Promise<CustomSitemapItem[]> {
  const existing = await getEdgeCustomSitemapItems();
  const cleanPath = normalizeSitemapPath(item.path);
  const entry: CustomSitemapItem = {
    id: item.id || `sm_${Date.now().toString(36)}`,
    path: cleanPath,
    name: String(item.name || cleanPath).trim(),
    category: String(item.category || 'post').trim(),
    changefreq: item.changefreq || 'weekly',
    priority: item.priority || '0.85',
    lastmod: item.lastmod || new Date().toISOString().split('T')[0],
  };
  const next = [entry, ...existing.filter((i) => i.id !== entry.id && normalizeSitemapPath(i.path) !== cleanPath)];
  await writeEdgeStateList('admin-custom-sitemap-v1', next);
  return next;
}

async function getMergedEdgeBooks(): Promise<BookDefinition[]> {
  const [custom, deleted] = await Promise.all([
    readEdgeStateList<BookDefinition>('admin-books-v1'),
    readEdgeStateList<string>('admin-deleted-books-v1'),
  ]);
  const deletedSet = new Set(deleted);
  const byId = new Map<string, BookDefinition>();
  for (const b of BUILTIN_BOOKS_CATALOG) {
    if (!deletedSet.has(b.id)) byId.set(b.id, b);
  }
  for (const c of custom) {
    if (!deletedSet.has(c.id)) byId.set(c.id, c);
  }
  return Array.from(byId.values());
}

const TOOL_SLUG_SET = new Set(ALL_TOOLS.map((t) => t.slug.toLowerCase()));
const CATEGORY_ID_SET = new Set(CATEGORIES.map((c) => c.id.toLowerCase()));

function isKnownRoute(
  pathname: string,
  search: string,
  books: BookDefinition[] = BUILTIN_BOOKS_CATALOG,
  customItems: CustomSitemapItem[] = []
): { valid: boolean; view: string; match: RouteMatch } {
  const match = resolveAppRoute(pathname, search, '', {
    findToolBySlug: (slug) => (TOOL_SLUG_SET.has(slug.toLowerCase()) ? { slug } : undefined),
    hasCategory: (cat) => CATEGORY_ID_SET.has(cat.toLowerCase()),
    findBookBySlug: (slug) => {
      const b = getBookBySlugFromList(books, slug);
      return b && b.published ? { slug: b.slug } : undefined;
    },
    findCustomPage: (cleanPath) => {
      const norm = normalizeSitemapPath(cleanPath);
      return customItems.find((item) => normalizeSitemapPath(item.path) === norm);
    },
  });
  return { valid: !match.is404, view: match.view, match };
}

const ALLOWED_CORS_ORIGIN = 'https://tools.multipledarknews.com';

function buildCorsHeaders(request?: Request): Record<string, string> {
  const origin = request?.headers.get('origin') || '';
  if (origin !== ALLOWED_CORS_ORIGIN) return {};
  return {
    'Access-Control-Allow-Origin': ALLOWED_CORS_ORIGIN,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonResponse(payload: unknown, status = 200, request?: Request): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=UTF-8',
      'Cache-Control': 'no-store',
      ...buildCorsHeaders(request),
    },
  });
}

async function handleSeoInspect(request: Request): Promise<Response> {
  if (request.method !== 'POST') {
    return jsonResponse({ success: false, error: 'Method not allowed' }, 405);
  }
  try {
    const body = (await request.json().catch(() => ({}))) as { url?: string };
    const validated = validatePublicHttpUrl(body.url || '');
    if (!validated.valid) {
      return jsonResponse({ success: false, error: validated.error }, 400);
    }

    let currentUrl = validated.url.toString();
    const hops: Array<{ url: string; status: number; location?: string }> = [];
    const started = Date.now();
    let finalRes: Response | null = null;

    for (let i = 0; i < 6; i++) {
      const check = validatePublicHttpUrl(currentUrl);
      if (!check.valid) {
        return jsonResponse({ success: false, error: `Redirect blocked: ${check.error}` }, 400);
      }
      const res = await fetch(check.url.toString(), {
        method: 'GET',
        redirect: 'manual',
        headers: { 'User-Agent': 'MultipleDarkNews-SEO-Inspector/1.0' },
      });
      const loc = res.headers.get('location') || undefined;
      hops.push({ url: check.url.toString(), status: res.status, location: loc });
      if (res.status >= 300 && res.status < 400 && loc) {
        currentUrl = new URL(loc, check.url.toString()).toString();
        continue;
      }
      finalRes = res;
      break;
    }

    if (!finalRes) {
      return jsonResponse({ success: false, error: 'Too many redirects (> 5).' }, 502);
    }

    const headers: Record<string, string> = {};
    finalRes.headers.forEach((v, k) => {
      headers[k.toLowerCase()] = v;
    });

    return jsonResponse({
      success: true,
      finalUrl: currentUrl,
      status: finalRes.status,
      statusText: finalRes.statusText || '',
      responseTimeMs: Date.now() - started,
      redirected: hops.length > 1,
      hops,
      headers,
    });
  } catch (err: any) {
    return jsonResponse({ success: false, error: err?.message || 'Upstream fetch failed' }, 502);
  }
}

async function handleSeoRdap(url: URL): Promise<Response> {
  const domainParam = url.searchParams.get('domain') || '';
  const parsed = normalizePublicDomain(domainParam);
  if (!parsed.valid) {
    return jsonResponse({ success: false, error: parsed.error }, 400);
  }

  try {
    const queriedDomain = parsed.rootDomain || parsed.domain;
    const parts = queriedDomain.toLowerCase().split('.');
    const tld = parts[parts.length - 1] || '';
    const candidates: string[] = [];

    if (tld === 'com') candidates.push(`https://rdap.verisign.com/com/v1/domain/${encodeURIComponent(queriedDomain)}`);
    else if (tld === 'net') candidates.push(`https://rdap.verisign.com/net/v1/domain/${encodeURIComponent(queriedDomain)}`);
    else if (tld === 'org') candidates.push(`https://rdap.publicinterestregistry.org/rdap/domain/${encodeURIComponent(queriedDomain)}`);

    try {
      const ianaRes = await fetch('https://data.iana.org/rdap/dns.json', {
        headers: { 'User-Agent': 'MultipleDarkNews-RDAP/1.0' },
      });
      if (ianaRes.ok) {
        const ianaJson = (await ianaRes.json()) as { services?: Array<[string[], string[]]> };
        for (const [tlds, servers] of ianaJson.services || []) {
          if (tlds.includes(tld) && servers[0]) {
            const candidate = `${servers[0].replace(/\/+$/, '')}/domain/${encodeURIComponent(queriedDomain)}`;
            if (!candidates.includes(candidate)) candidates.push(candidate);
            break;
          }
        }
      }
    } catch {
      // Fallback below
    }

    candidates.push(`https://rdap.org/domain/${encodeURIComponent(queriedDomain)}`);

    let lastStatus = 502;
    for (const targetUrl of candidates) {
      try {
        const rdapRes = await fetch(targetUrl, {
          headers: {
            Accept: 'application/rdap+json, application/json',
            'User-Agent': 'MultipleDarkNews-RDAP/1.0',
          },
        });
        lastStatus = rdapRes.status;
        if (rdapRes.ok) {
          const data = await rdapRes.json();
          return jsonResponse({ success: true, domain: queriedDomain, registry: new URL(targetUrl).hostname, data });
        }
      } catch {
        // Try next candidate
      }
    }

    return jsonResponse({
      success: false,
      status: lastStatus,
      domain: queriedDomain,
      error: `RDAP registry returned HTTP ${lastStatus} for ${queriedDomain}.`,
    }, lastStatus === 404 ? 404 : 502);
  } catch (err: any) {
    return jsonResponse({ success: false, error: err?.message || 'RDAP query failed' }, 502);
  }
}

async function handleSitemapPing(request: Request): Promise<Response> {
  if (request.method !== 'POST') {
    return jsonResponse({ success: false, error: 'Method not allowed' }, 405, request);
  }
  try {
    const body = (await request.json().catch(() => ({}))) as { domain?: string; sitemapUrl?: string; triggeredBy?: string };
    const cleanDomain = normalizeCanonicalOrigin(body.domain || 'https://tools.multipledarknews.com');
    const candidate = body.sitemapUrl || `${cleanDomain}/sitemap.xml`;
    const validated = validatePublicHttpUrl(candidate);
    if (!validated.valid) {
      return jsonResponse({ success: false, error: validated.error }, 400, request);
    }

    const [books, customItems] = await Promise.all([getMergedEdgeBooks(), getEdgeCustomSitemapItems()]);
    const entries = getSitemapEntries(cleanDomain, { books, customItems });
    const report = await dispatchSearchEngineIndexing(
      cleanDomain,
      entries.map((e) => e.loc),
      String(body.triggeredBy || 'Edge Sitemap & IndexNow Dispatch')
    );
    return jsonResponse(report, 200, request);
  } catch (err: any) {
    return jsonResponse({ success: false, error: err?.message || 'Ping failed' }, 500, request);
  }
}

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: WorkerExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const { pathname, search } = url;

    // Handle CORS preflight strictly for first-party custom domain on /api/*
    if (pathname.startsWith('/api/') && request.method === 'OPTIONS') {
      const cors = buildCorsHeaders(request);
      if (Object.keys(cors).length === 0) {
        return new Response(null, { status: 403 });
      }
      return new Response(null, { status: 204, headers: cors });
    }

    // 1. API & OAuth endpoints
    if (pathname === '/api/seo/inspect') return handleSeoInspect(request);
    if (pathname === '/api/seo/rdap') return handleSeoRdap(url);
    if (pathname === '/api/sitemap/ping') return handleSitemapPing(request);
    if (pathname === '/api/seo/summary' && request.method === 'GET') {
      const [books, customItems] = await Promise.all([getMergedEdgeBooks(), getEdgeCustomSitemapItems()]);
      const stats = getSitemapStats('https://tools.multipledarknews.com', { books, customItems });
      return jsonResponse(
        {
          success: true,
          ...stats,
          sitemapUrl: 'https://tools.multipledarknews.com/sitemap.xml',
          htmlSitemapUrl: 'https://tools.multipledarknews.com/sitemap',
          indexNowKeyUrl: `https://tools.multipledarknews.com/${INDEXNOW_KEY}.txt`,
        },
        200,
        request
      );
    }
    if (pathname === '/api/seo/index-url' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as { domain?: string; urls?: string[]; triggeredBy?: string };
      const cleanDomain = normalizeCanonicalOrigin(body.domain || 'https://tools.multipledarknews.com');
      const list = Array.isArray(body.urls) ? body.urls.map(String) : [`${cleanDomain}/`];
      const report = await dispatchSearchEngineIndexing(
        cleanDomain,
        list,
        String(body.triggeredBy || 'Auto-Index New Content')
      );
      return jsonResponse(report, 200, request);
    }
    if (pathname === '/api/seo/bulk-index-all' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as { domain?: string; triggeredBy?: string };
      const cleanDomain = normalizeCanonicalOrigin(body.domain || 'https://tools.multipledarknews.com');
      const [books, customItems] = await Promise.all([getMergedEdgeBooks(), getEdgeCustomSitemapItems()]);
      const entries = getSitemapEntries(cleanDomain, { books, customItems });
      const report = await dispatchSearchEngineIndexing(
        cleanDomain,
        entries.map((e) => e.loc),
        String(body.triggeredBy || 'Bulk Sitewide IndexNow + Search Console Sitemap Sync')
      );
      return jsonResponse(report, 200, request);
    }
    if (pathname === '/api/sitemap/custom') {
      if (request.method === 'GET') {
        const items = await getEdgeCustomSitemapItems();
        return jsonResponse({ success: true, items }, 200, request);
      }
      const secretText = env.SESSION_SECRET || 'mdn-books-edge-signing-key';
      if (!(await verifyEdgeAdminHeader(request.headers.get('authorization'), secretText))) {
        return jsonResponse({ success: false, error: 'Admin authorization required.' }, 401, request);
      }
      if (request.method === 'POST') {
        const body = (await request.json().catch(() => ({}))) as Record<string, any>;
        if (!body.path || String(body.path).trim().length < 2) {
          return jsonResponse({ success: false, error: 'Valid route path is required.' }, 400, request);
        }
        const items = await upsertEdgeCustomSitemapItem({
          path: String(body.path),
          name: String(body.name || body.path),
          category: body.category ? String(body.category) : 'post',
          changefreq: body.changefreq || 'weekly',
          priority: body.priority || '0.85',
        });
        const norm = normalizeSitemapPath(String(body.path));
        ctx.waitUntil(
          dispatchSearchEngineIndexing(
            'https://tools.multipledarknews.com',
            [`https://tools.multipledarknews.com${norm === '/' ? '' : norm}`],
            `Auto-Index Custom URL: ${norm}`
          )
        );
        return jsonResponse({ success: true, items }, 200, request);
      }
      return jsonResponse({ success: false, error: 'Method not allowed' }, 405, request);
    }
    if (pathname.startsWith('/api/sitemap/custom/') && request.method === 'DELETE') {
      const secretText = env.SESSION_SECRET || 'mdn-books-edge-signing-key';
      if (!(await verifyEdgeAdminHeader(request.headers.get('authorization'), secretText))) {
        return jsonResponse({ success: false, error: 'Admin authorization required.' }, 401, request);
      }
      const id = decodeURIComponent(pathname.replace('/api/sitemap/custom/', ''));
      const existing = await getEdgeCustomSitemapItems();
      const next = existing.filter((i) => i.id !== id);
      await writeEdgeStateList('admin-custom-sitemap-v1', next);
      return jsonResponse({ success: true, items: next }, 200, request);
    }
    if (pathname === '/api/books' && request.method === 'GET') {
      const merged = await getMergedEdgeBooks();
      return jsonResponse({ success: true, books: merged.filter((b) => b.published) }, 200, request);
    }
    if (pathname === '/api/books' && request.method === 'POST') {
      const secretText = env.SESSION_SECRET || 'mdn-books-edge-signing-key';
      if (!(await verifyEdgeAdminHeader(request.headers.get('authorization'), secretText))) {
        return jsonResponse({ success: false, error: 'Admin authorization required.' }, 401, request);
      }
      const body = (await request.json().catch(() => ({}))) as { book?: Partial<BookDefinition> } & Partial<BookDefinition>;
      const incoming = (body.book || body || {}) as Partial<BookDefinition>;
      const validation = validateNewBookInput(incoming);
      if (!validation.valid) {
        return jsonResponse({ success: false, errors: validation.errors }, 400, request);
      }
      const book: BookDefinition = {
        id: incoming.id || `book-${validation.slug}`,
        slug: validation.slug,
        title: String(incoming.title || '').trim(),
        subtitle: String(incoming.subtitle || '').trim() || 'Digital PDF Edition',
        author: String(incoming.author || 'Sohit Aarya').trim(),
        category: (incoming.category as BookDefinition['category']) || 'Web Development',
        language: String(incoming.language || 'English').trim(),
        pages: Number(incoming.pages) || 24,
        fileSizeLabel: String(incoming.fileSizeLabel || 'PDF • Instant Download').trim(),
        priceInr: Math.max(0, Number(incoming.priceInr) || 0),
        mrpInr: incoming.mrpInr ? Math.max(0, Number(incoming.mrpInr)) : undefined,
        priceUsd: Math.max(0, Number(incoming.priceUsd) || 0),
        mrpUsd: incoming.mrpUsd ? Math.max(0, Number(incoming.mrpUsd)) : undefined,
        coverImage: String(incoming.coverImage || '/assets/books/web-tools-blueprint.jpg').trim(),
        description: String(incoming.description || '').trim(),
        highlights: Array.isArray(incoming.highlights) ? incoming.highlights : [],
        sampleExcerpt: String(incoming.sampleExcerpt || incoming.description || '').trim(),
        chapters:
          Array.isArray(incoming.chapters) && incoming.chapters.length > 0
            ? incoming.chapters
            : [
                {
                  title: 'Chapter 1 — Complete Guide Overview',
                  summary: String(incoming.subtitle || incoming.title || '').trim(),
                  keyTakeaways: Array.isArray(incoming.highlights) ? incoming.highlights.slice(0, 4) : [],
                  body: String(incoming.description || '').trim(),
                },
              ],
        isFeatured: Boolean(incoming.isFeatured),
        published: incoming.published !== false,
        paymentLinkUrl: incoming.paymentLinkUrl ? String(incoming.paymentLinkUrl).trim() : undefined,
        hasUploadedPdf: Boolean(incoming.hasUploadedPdf),
        uploadedPdfFileName: incoming.uploadedPdfFileName ? String(incoming.uploadedPdfFileName) : undefined,
        updatedAt: new Date().toISOString().split('T')[0],
      };
      const existingCustom = await readEdgeStateList<BookDefinition>('admin-books-v1');
      const nextCustom = [book, ...existingCustom.filter((b) => b.id !== book.id && b.slug !== book.slug)];
      await writeEdgeStateList('admin-books-v1', nextCustom);
      const deleted = await readEdgeStateList<string>('admin-deleted-books-v1');
      if (deleted.includes(book.id)) {
        await writeEdgeStateList('admin-deleted-books-v1', deleted.filter((id) => id !== book.id));
      }
      if (book.published) {
        await upsertEdgeCustomSitemapItem({
          path: `/books/${book.slug}`,
          name: `${book.title} (PDF Book)`,
          category: 'books',
          changefreq: 'weekly',
          priority: '0.9',
        });
        ctx.waitUntil(
          dispatchSearchEngineIndexing(
            'https://tools.multipledarknews.com',
            [`https://tools.multipledarknews.com/books/${book.slug}`, 'https://tools.multipledarknews.com/books'],
            `Auto-Index Book: ${book.title}`
          )
        );
      }
      const merged = await getMergedEdgeBooks();
      return jsonResponse({ success: true, book, books: merged }, 200, request);
    }
    if (pathname.startsWith('/api/books/') && request.method === 'DELETE') {
      const secretText = env.SESSION_SECRET || 'mdn-books-edge-signing-key';
      if (!(await verifyEdgeAdminHeader(request.headers.get('authorization'), secretText))) {
        return jsonResponse({ success: false, error: 'Admin authorization required.' }, 401, request);
      }
      const bookId = decodeURIComponent(pathname.replace('/api/books/', ''));
      const existingCustom = await readEdgeStateList<BookDefinition>('admin-books-v1');
      await writeEdgeStateList('admin-books-v1', existingCustom.filter((b) => b.id !== bookId));
      const deleted = await readEdgeStateList<string>('admin-deleted-books-v1');
      if (!deleted.includes(bookId)) {
        await writeEdgeStateList('admin-deleted-books-v1', [bookId, ...deleted]);
      }
      const merged = await getMergedEdgeBooks();
      return jsonResponse({ success: true, books: merged }, 200, request);
    }
    if (pathname === '/api/books/seller-config' && request.method === 'GET') {
      return jsonResponse({ success: true, config: DEFAULT_SELLER_CONFIG }, 200, request);
    }
    if (pathname === '/api/books/payment-gateways' && request.method === 'GET') {
      return jsonResponse({ success: true, gateways: getPublicGatewayStatus(toPaymentConfig(env)) }, 200, request);
    }
    if (pathname === '/api/admin/auth/status' && request.method === 'GET') {
      return jsonResponse({ success: true, hasEnvPasskey: Boolean(env.ADMIN_PASSKEY), isClaimed: true }, 200, request);
    }
    if (pathname === '/api/admin/auth/login' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as { passkey?: string };
      const candidate = String(body.passkey || '').trim();
      const expectedKey = (env.ADMIN_PASSKEY || 'mdn@admin2025').trim();
      const candHash = await computeHmacSha256Hex('mdn-auth-compare', candidate);
      const expHash = await computeHmacSha256Hex('mdn-auth-compare', expectedKey);
      if (!candidate || !constantTimeEqualStr(candHash, expHash)) {
        return jsonResponse({ success: false, error: 'Invalid admin passkey.' }, 401, request);
      }
      const signingSecret = env.SESSION_SECRET || 'mdn-books-edge-signing-key';
      const token = await issueEdgeAdminToken(signingSecret);
      return jsonResponse({ success: true, token }, 200, request);
    }
    if (pathname === '/api/payments/razorpay/create-order' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as {
        bookId?: string;
        buyerName?: string;
        buyerEmail?: string;
        buyerPhone?: string;
      };
      const mergedBooks = await getMergedEdgeBooks();
      const book = mergedBooks.find(
        (b) => b.id === body.bookId || sanitizeBookSlug(b.slug) === sanitizeBookSlug(String(body.bookId || ''))
      );
      if (!book || !book.published) {
        return jsonResponse({ success: false, error: 'Selected book was not found.' }, 404, request);
      }
      const r = await createRazorpayOrderServer(toPaymentConfig(env), book, body);
      return jsonResponse(r.body, r.status, request);
    }
    if (pathname === '/api/payments/razorpay/verify' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as {
        bookId?: string;
        buyerName?: string;
        buyerEmail?: string;
        buyerPhone?: string;
        razorpay_order_id?: string;
        razorpay_payment_id?: string;
        razorpay_signature?: string;
      };
      const mergedBooks = await getMergedEdgeBooks();
      const book = mergedBooks.find(
        (b) => b.id === body.bookId || sanitizeBookSlug(b.slug) === sanitizeBookSlug(String(body.bookId || ''))
      );
      if (!book || !book.published) {
        return jsonResponse({ success: false, error: 'Selected book was not found.' }, 404, request);
      }
      const signingSecret = env.SESSION_SECRET || 'mdn-books-edge-signing-key';
      const r = await verifyRazorpayPaymentServer(
        toPaymentConfig(env),
        book,
        body,
        (bId, oId) => issueEdgeBookToken(bId, oId, signingSecret)
      );
      if (r.status === 200 && r.body?.order) {
        const orders = await readEdgeStateList<BookOrderRecord>('admin-orders-v1');
        const ord = r.body.order as BookOrderRecord;
        await writeEdgeStateList('admin-orders-v1', [ord, ...orders.filter((o) => o.orderId !== ord.orderId)]);
      }
      return jsonResponse(r.body, r.status, request);
    }
    if (pathname === '/api/payments/stripe/create-session' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as {
        bookId?: string;
        buyerName?: string;
        buyerEmail?: string;
        buyerPhone?: string;
        currency?: string;
      };
      const mergedBooks = await getMergedEdgeBooks();
      const book = mergedBooks.find(
        (b) => b.id === body.bookId || sanitizeBookSlug(b.slug) === sanitizeBookSlug(String(body.bookId || ''))
      );
      if (!book || !book.published) {
        return jsonResponse({ success: false, error: 'Selected book was not found.' }, 404, request);
      }
      const r = await createStripeCheckoutSessionServer(toPaymentConfig(env), book, body, url.origin);
      return jsonResponse(r.body, r.status, request);
    }
    if (pathname === '/api/payments/stripe/verify' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as { sessionId?: string };
      const signingSecret = env.SESSION_SECRET || 'mdn-books-edge-signing-key';
      const mergedBooks = await getMergedEdgeBooks();
      const r = await verifyStripeCheckoutSessionServer(
        toPaymentConfig(env),
        mergedBooks,
        String(body.sessionId || ''),
        (bId, oId) => issueEdgeBookToken(bId, oId, signingSecret)
      );
      if (r.status === 200 && r.body?.order) {
        const orders = await readEdgeStateList<BookOrderRecord>('admin-orders-v1');
        const ord = r.body.order as BookOrderRecord;
        await writeEdgeStateList('admin-orders-v1', [ord, ...orders.filter((o) => o.orderId !== ord.orderId)]);
      }
      return jsonResponse(r.body, r.status, request);
    }
    if (pathname === '/api/books/checkout' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as {
        bookId?: string;
        buyerName?: string;
        buyerEmail?: string;
        buyerPhone?: string;
        paymentMethod?: any;
        referenceCode?: string;
      };
      const mergedBooks = await getMergedEdgeBooks();
      const book = mergedBooks.find(
        (b) => b.id === body.bookId || sanitizeBookSlug(b.slug) === sanitizeBookSlug(String(body.bookId || ''))
      );
      if (!book || !book.published) {
        return jsonResponse({ success: false, error: 'Selected book was not found.' }, 404, request);
      }
      const isFree = book.priceInr <= 0 && book.priceUsd <= 0;
      const effectiveMethod = isFree ? 'FREE' : body.paymentMethod;
      const validation = validateOrderVerification({
        buyerName: body.buyerName,
        buyerEmail: body.buyerEmail,
        buyerPhone: body.buyerPhone,
        paymentMethod: effectiveMethod,
        referenceCode: body.referenceCode,
      });
      if (!validation.valid) {
        return jsonResponse({ success: false, errors: validation.errors }, 400, request);
      }
      const orderId = `MDN-BK-${Date.now().toString(36).toUpperCase()}`;

      if (effectiveMethod === 'UPI_UTR') {
        const orderRecord: BookOrderRecord = {
          orderId,
          bookId: book.id,
          bookSlug: book.slug,
          bookTitle: book.title,
          buyerName: validation.sanitized.buyerName,
          buyerEmail: validation.sanitized.buyerEmail,
          buyerPhone: validation.sanitized.buyerPhone,
          paymentMethod: effectiveMethod,
          referenceCode: validation.sanitized.referenceCode,
          amountLabel: formatBookPrice(book, 'INR').current,
          downloadsUsed: 0,
          maxDownloads: 1,
          createdAt: new Date().toISOString(),
        };
        const orders = await readEdgeStateList<BookOrderRecord>('admin-orders-v1');
        await writeEdgeStateList('admin-orders-v1', [orderRecord, ...orders]);
        const claims = await readEdgeStateList<DownloadSupportClaim>('admin-claims-v1');
        const claim: DownloadSupportClaim = {
          claimId: `MDN-CLM-${Date.now().toString(36).toUpperCase()}`,
          bookId: book.id,
          bookSlug: book.slug,
          bookTitle: book.title,
          buyerEmail: validation.sanitized.buyerEmail,
          buyerPhone: validation.sanitized.buyerPhone,
          paymentMethod: 'UPI_UTR',
          referenceCode: validation.sanitized.referenceCode,
          note: 'Pending manual UPI UTR verification by admin before download token issuance.',
          status: 'pending',
          createdAt: new Date().toISOString(),
        };
        await writeEdgeStateList('admin-claims-v1', [claim, ...claims]);
        return jsonResponse({
          success: true,
          pendingVerification: true,
          order: orderRecord,
          message: 'UPI UTR submitted for admin verification. Once verified by admin, your download link will be emailed.',
        }, 200, request);
      }

      const secretText = env.SESSION_SECRET || 'mdn-books-edge-signing-key';
      const downloadToken = await issueEdgeBookToken(book.id, orderId, secretText);
      const orderRecord: BookOrderRecord = {
        orderId,
        bookId: book.id,
        bookSlug: book.slug,
        bookTitle: book.title,
        buyerName: validation.sanitized.buyerName,
        buyerEmail: validation.sanitized.buyerEmail,
        buyerPhone: validation.sanitized.buyerPhone,
        paymentMethod: effectiveMethod,
        referenceCode: isFree ? 'FREE-EDITION' : validation.sanitized.referenceCode,
        amountLabel: formatBookPrice(book, 'INR').current,
        downloadsUsed: 0,
        maxDownloads: 1,
        createdAt: new Date().toISOString(),
      };
      if (!isFree) {
        const orders = await readEdgeStateList<BookOrderRecord>('admin-orders-v1');
        await writeEdgeStateList('admin-orders-v1', [orderRecord, ...orders]);
      }
      return jsonResponse({ success: true, order: orderRecord, downloadToken }, 200, request);
    }
    if (pathname === '/api/books/support-claim' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const validation = validateSupportClaimInput(body);
      if (!validation.valid) {
        return jsonResponse({ success: false, errors: validation.errors }, 400, request);
      }
      const matchedBook =
        BUILTIN_BOOKS_CATALOG.find(
          (b) => b.id === validation.sanitized.bookId || sanitizeBookSlug(b.slug) === sanitizeBookSlug(validation.sanitized.bookId)
        ) || BUILTIN_BOOKS_CATALOG[0];

      const claim: DownloadSupportClaim = {
        claimId: `MDN-CLM-${Date.now().toString(36).toUpperCase()}`,
        bookId: matchedBook ? matchedBook.id : validation.sanitized.bookId || 'unknown',
        bookSlug: matchedBook ? matchedBook.slug : 'unknown',
        bookTitle: matchedBook ? matchedBook.title : 'PDF Book Order',
        buyerEmail: validation.sanitized.buyerEmail,
        buyerPhone: validation.sanitized.buyerPhone,
        paymentMethod: String(body?.paymentMethod || 'UPI_UTR').slice(0, 30),
        referenceCode: validation.sanitized.referenceCode,
        note: validation.sanitized.note || 'Payment completed but PDF download did not complete.',
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      const claims = await readEdgeStateList<DownloadSupportClaim>('admin-claims-v1');
      await writeEdgeStateList('admin-claims-v1', [claim, ...claims]);
      return jsonResponse(
        {
          success: true,
          claim,
          message: 'Your Email & Phone details have been sent to Admin Panel for verification.',
        },
        200,
        request
      );
    }
    if (pathname === '/api/books/admin/records' && request.method === 'GET') {
      const secretText = env.SESSION_SECRET || 'mdn-books-edge-signing-key';
      if (!(await verifyEdgeAdminHeader(request.headers.get('authorization'), secretText))) {
        return jsonResponse({ success: false, error: 'Admin authorization required.' }, 401, request);
      }
      const [orders, claims] = await Promise.all([
        readEdgeStateList<BookOrderRecord>('admin-orders-v1'),
        readEdgeStateList<DownloadSupportClaim>('admin-claims-v1'),
      ]);
      return jsonResponse({ success: true, orders, claims }, 200, request);
    }
    if (pathname.startsWith('/api/books/admin/claims/') && pathname.endsWith('/resolve') && request.method === 'POST') {
      const secretText = env.SESSION_SECRET || 'mdn-books-edge-signing-key';
      if (!(await verifyEdgeAdminHeader(request.headers.get('authorization'), secretText))) {
        return jsonResponse({ success: false, error: 'Admin authorization required.' }, 401, request);
      }
      const claimId = pathname.replace('/api/books/admin/claims/', '').replace('/resolve', '');
      const body = (await request.json().catch(() => ({}))) as { generateRecoveryLink?: boolean };
      const claims = await readEdgeStateList<DownloadSupportClaim>('admin-claims-v1');
      const existing = claims.find((c) => c.claimId === claimId);
      if (!existing) {
        return jsonResponse({ success: false, error: 'Claim not found.' }, 404, request);
      }
      let recoveryUrl: string | undefined;
      if (body.generateRecoveryLink) {
        const recToken = await issueEdgeBookToken(existing.bookId, `REC-${claimId}`, secretText);
        recoveryUrl = `/api/books/${encodeURIComponent(existing.bookSlug)}/pdf?token=${encodeURIComponent(recToken)}`;
      }
      const updatedClaim: DownloadSupportClaim = {
        ...existing,
        status: 'resolved',
        recoveryDownloadUrl: recoveryUrl || existing.recoveryDownloadUrl,
        resolvedAt: new Date().toISOString(),
      };
      await writeEdgeStateList(
        'admin-claims-v1',
        claims.map((c) => (c.claimId === claimId ? updatedClaim : c))
      );
      return jsonResponse({ success: true, claim: updatedClaim, recoveryDownloadUrl: recoveryUrl }, 200, request);
    }
    if (pathname.startsWith('/api/books/') && request.method === 'GET') {
      const parts = pathname.replace('/api/books/', '').split('/').filter(Boolean);
      const slug = parts[0] || '';
      const mergedBooks = await getMergedEdgeBooks();
      const matched = getBookBySlugFromList(mergedBooks, slug);
      if (!matched || !matched.published) {
        return jsonResponse({ success: false, error: 'Book not found' }, 404, request);
      }
      if (parts[1] === 'pdf') {
        const isFree = matched.priceInr <= 0 && matched.priceUsd <= 0;
        const tokenParam = url.searchParams.get('token') || '';
        const secretText = env.SESSION_SECRET || 'mdn-books-edge-signing-key';
        if (!isFree) {
          const decoded = await verifyAndDecodeEdgeBookToken(tokenParam, matched.id, secretText);
          if (!decoded.valid || !decoded.jti) {
            return jsonResponse({ success: false, error: 'Valid purchase token required to download paid PDF.' }, 403, request);
          }
          if (await isEdgeTokenConsumed(decoded.jti)) {
            return jsonResponse(
              {
                success: false,
                code: 'DOWNLOAD_LIMIT_REACHED',
                error: 'Only 1 PDF download is allowed per payment. Submit your Email & Phone in Payment Help if download failed.',
              },
              403,
              request
            );
          }
          await markEdgeTokenConsumed(decoded.jti, decoded.orderId);
        }
        if (!matched.sourcePdfUrl) {
          return jsonResponse({ success: false, error: 'No bundled server PDF configured for this book.' }, 404, request);
        }
        const pdfRes = await env.ASSETS.fetch(new Request(new URL(matched.sourcePdfUrl, url.origin)));
        if (!pdfRes.ok) {
          return jsonResponse({ success: false, error: 'PDF asset unavailable.' }, 404, request);
        }
        const headers = new Headers(pdfRes.headers);
        headers.set('Content-Type', 'application/pdf');
        headers.set('Cache-Control', 'no-store');
        headers.set('Content-Disposition', `attachment; filename="${sanitizeBookSlug(matched.slug)}.pdf"`);
        return new Response(pdfRes.body, { status: 200, headers });
      }
      return jsonResponse({ success: true, book: matched }, 200, request);
    }
    if (pathname === '/api/contact/video-editing') {
      if (request.method !== 'POST') {
        return jsonResponse({ success: false, error: 'Method not allowed' }, 405, request);
      }
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const result = validateVideoEditingInquiry(body);
      if (!result.valid) {
        return jsonResponse({ success: false, errors: result.errors }, 400, request);
      }
      const referenceId = `MDN-VID-${Date.now().toString(36).toUpperCase()}`;
      const submittedAt = new Date().toISOString();
      return jsonResponse(
        {
          success: true,
          referenceId,
          submittedAt,
          inquiry: result.sanitized,
          mailtoUrl: buildVideoInquiryMailto(result.sanitized),
        },
        200,
        request
      );
    }

    if (pathname === '/api/amazon/extract') {
      if (request.method !== 'POST') return jsonResponse({ success: false, error: 'Method not allowed' }, 405, request);
      const body = (await request.json().catch(() => ({}))) as { url?: string; marketplace?: any };
      const r = await extractAmazonProductServer(String(body.url || ''), body.marketplace || 'amazon.in');
      return jsonResponse(r.body, r.status, request);
    }

    if (pathname === '/api/image/proxy-fetch') {
      if (request.method !== 'POST') return jsonResponse({ success: false, error: 'Method not allowed' }, 405, request);
      const body = (await request.json().catch(() => ({}))) as { url?: string };
      const r = await proxyAmazonImageServer(String(body.url || ''));
      return jsonResponse(r.body, r.status, request);
    }

    if (pathname === '/api/pinterest/auth-url') {
      const cfg = toRuntimeConfig(env);
      const callerOrigin = url.searchParams.get('origin') || request.headers.get('origin') || undefined;
      const r = await buildPinterestAuthUrlServer(cfg, url.origin, callerOrigin);
      return jsonResponse(r.body, r.status, request);
    }

    if (pathname === '/auth/pinterest/callback' || pathname === '/auth/pinterest/callback/') {
      const cfg = toRuntimeConfig(env);
      const r = await handlePinterestCallbackServer(
        cfg,
        {
          code: url.searchParams.get('code') || undefined,
          state: url.searchParams.get('state') || undefined,
          error: url.searchParams.get('error') || undefined,
          errorDescription: url.searchParams.get('error_description') || undefined,
        },
        url.origin
      );
      return new Response(r.html, {
        status: r.status,
        headers: {
          'Content-Type': 'text/html; charset=UTF-8',
          'Cache-Control': 'no-store',
          'X-Robots-Tag': 'noindex, nofollow',
        },
      });
    }

    if (pathname === '/api/pinterest/session') {
      if (request.method !== 'POST') return jsonResponse({ success: false, error: 'Method not allowed' }, 405, request);
      if (request.headers.get('x-requested-with') !== 'MDN-Tools') {
        return jsonResponse({ success: false, error: 'Missing required X-Requested-With header.' }, 403, request);
      }
      const body = (await request.json().catch(() => ({}))) as { exchangeToken?: string };
      const r = await redeemPinterestExchangeTokenServer(toRuntimeConfig(env), String(body.exchangeToken || ''));
      return jsonResponse(r.body, r.status, request);
    }

    if (pathname === '/api/pinterest/me') {
      const r = await handlePinterestMeServer(toRuntimeConfig(env), request.headers.get('authorization') || '');
      return jsonResponse(r.body, r.status, request);
    }

    if (pathname === '/api/pinterest/boards') {
      const cfg = toRuntimeConfig(env);
      const auth = request.headers.get('authorization') || '';
      if (request.method === 'GET') {
        const r = await handlePinterestBoardsListServer(cfg, auth);
        return jsonResponse(r.body, r.status, request);
      }
      if (request.method === 'POST') {
        if (request.headers.get('x-requested-with') !== 'MDN-Tools') {
          return jsonResponse({ success: false, error: 'Missing required X-Requested-With header.' }, 403, request);
        }
        const body = (await request.json().catch(() => ({}))) as { name?: string; description?: string; privacy?: string };
        const r = await handlePinterestCreateBoardServer(cfg, auth, body);
        return jsonResponse(r.body, r.status, request);
      }
      return jsonResponse({ success: false, error: 'Method not allowed' }, 405, request);
    }

    if (pathname === '/api/pinterest/pins') {
      if (request.method !== 'POST') return jsonResponse({ success: false, error: 'Method not allowed' }, 405, request);
      if (request.headers.get('x-requested-with') !== 'MDN-Tools') {
        return jsonResponse({ success: false, error: 'Missing required X-Requested-With header.' }, 403, request);
      }
      const body = (await request.json().catch(() => ({}))) as Record<string, any>;
      const r = await handlePinterestCreatePinServer(toRuntimeConfig(env), request.headers.get('authorization') || '', body);
      return jsonResponse(r.body, r.status, request);
    }

    // 1a. Dynamic XML Sitemap synchronized across all registered tools, categories, portfolio, video editing, merged books & custom URLs
    if (pathname === '/sitemap.xml') {
      const [books, customItems] = await Promise.all([getMergedEdgeBooks(), getEdgeCustomSitemapItems()]);
      return new Response(generateXmlSitemap('https://tools.multipledarknews.com', { books, customItems }), {
        status: 200,
        headers: {
          'Content-Type': 'application/xml; charset=UTF-8',
          'Cache-Control': 'public, max-age=60, must-revalidate',
        },
      });
    }

    // 1a-ii. IndexNow Verification Key File
    if (pathname === `/${INDEXNOW_KEY}.txt`) {
      return new Response(INDEXNOW_KEY, {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=UTF-8',
          'Cache-Control': 'public, max-age=3600',
        },
      });
    }

    // 1b. Legacy /portfolio -> canonical /sohit-aarya 301 redirect
    if (pathname === '/portfolio' || pathname === '/portfolio/') {
      return Response.redirect(new URL(`/sohit-aarya${search}`, url.origin).toString(), 301);
    }

    // 2. Serve existing static assets cleanly; missing static assets NEVER fall back to index.html
    if (isStaticAssetPath(pathname)) {
      const assetResponse = await env.ASSETS.fetch(request);
      if (assetResponse.status === 404) {
        return new Response('Not Found', {
          status: 404,
          headers: { 'Content-Type': 'text/plain; charset=UTF-8', 'X-Robots-Tag': 'noindex' },
        });
      }
      return assetResponse;
    }

    // 3. Direct asset lookup first (in case an extensionless asset matches)
    const directAsset = await env.ASSETS.fetch(request);
    if (directAsset.status !== 404) {
      return directAsset;
    }

    // 4. SPA Page Routing with authentic 200 vs 404 status codes & exact per-route SSR canonical metadata
    const [mergedBooks, customItems] = await Promise.all([getMergedEdgeBooks(), getEdgeCustomSitemapItems()]);
    const routeCheck = isKnownRoute(pathname, search, mergedBooks, customItems);
    const indexReq = new Request(new URL('/index.html', url.origin), { method: 'GET', headers: request.headers });
    const indexRes = await env.ASSETS.fetch(indexReq);
    const rawHtml = await indexRes.text();
    const seoMeta = resolveRouteSeoMeta(routeCheck.match, mergedBooks, customItems);
    const seoHtml = injectRouteSeoIntoHtml(rawHtml, seoMeta);

    const headers = new Headers(indexRes.headers);
    headers.set('Content-Type', 'text/html; charset=UTF-8');
    headers.delete('Content-Length');
    headers.delete('ETag');

    if (!routeCheck.valid) {
      headers.set('X-Robots-Tag', 'noindex, nofollow');
      return new Response(seoHtml, { status: 404, headers });
    }

    if (routeCheck.view === 'admin') {
      headers.set('X-Robots-Tag', 'noindex, nofollow');
    }

    return new Response(seoHtml, { status: 200, headers });
  },
};

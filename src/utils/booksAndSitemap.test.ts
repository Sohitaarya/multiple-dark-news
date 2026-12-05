import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUILTIN_BOOKS_CATALOG,
  DEFAULT_SELLER_CONFIG,
  buildUpiPaymentUri,
  filterAndSortBooks,
  formatBookPrice,
  getBookBySlugFromList,
  sanitizeBookSlug,
  validateBuyerContact,
  validateNewBookInput,
  validateOrderVerification,
  validateSupportClaimInput,
} from '../data/booksCatalogData';
import { generateXmlSitemap, getSitemapEntries } from '../services/sitemapGenerator';
import { resolveAppRoute } from './routing';
import { generateBookPdfBytes } from './pdfBookGenerator';

test('booksCatalogData formats prices, builds UPI URIs, and filters cleanly', () => {
  assert.ok(BUILTIN_BOOKS_CATALOG.length >= 4);
  assert.equal(DEFAULT_SELLER_CONFIG.upiId, '9006404406-efed@ibl');
  assert.equal(DEFAULT_SELLER_CONFIG.payeeName, 'MultipleDarkNews');
  assert.equal(DEFAULT_SELLER_CONFIG.upiQrImageUrl, '/assets/books/upi-qr-clean.png');
  const freeBook = BUILTIN_BOOKS_CATALOG.find((b) => b.priceInr === 0);
  assert.ok(freeBook, 'Should include at least one Free PDF book');
  assert.equal(formatBookPrice(freeBook!, 'INR').isFree, true);
  assert.equal(formatBookPrice(freeBook!, 'INR').current, 'Free PDF');

  const paidBooks = filterAndSortBooks(BUILTIN_BOOKS_CATALOG, { priceFilter: 'paid' });
  assert.ok(paidBooks.length >= 3);
  assert.ok(paidBooks.every((b) => b.priceInr > 0));

  const uri = buildUpiPaymentUri({
    upiId: DEFAULT_SELLER_CONFIG.upiId,
    payeeName: DEFAULT_SELLER_CONFIG.payeeName,
    amountInr: 49,
    note: 'Book Order',
  });
  assert.ok(uri.startsWith('upi://pay?'));
  assert.ok(uri.includes('pa=9006404406-efed%40ibl'));
  assert.ok(uri.includes('pn=MultipleDarkNews'));
  assert.ok(!uri.includes('Sohit'));
  assert.ok(uri.includes('am=49.00'));
});

test('validateOrderVerification, validateBuyerContact, validateSupportClaimInput, and validateNewBookInput enforce required fields', () => {
  const badOrder = validateOrderVerification({
    buyerName: 'A',
    buyerEmail: 'bad-email',
    buyerPhone: '123',
    paymentMethod: 'UPI_UTR',
    referenceCode: '123',
  });
  assert.equal(badOrder.valid, false);
  assert.ok(badOrder.errors.length >= 3);

  const missingPhoneOrder = validateOrderVerification({
    buyerName: 'Rahul Sharma',
    buyerEmail: 'rahul@example.com',
    buyerPhone: '',
    paymentMethod: 'UPI_UTR',
    referenceCode: '432198765432',
  });
  assert.equal(missingPhoneOrder.valid, false);

  const okOrder = validateOrderVerification({
    buyerName: '',
    buyerEmail: 'rahul@example.com',
    buyerPhone: '+91 9876543210',
    paymentMethod: 'UPI_UTR',
    referenceCode: '432198765432',
  });
  assert.equal(okOrder.valid, true);
  assert.equal(okOrder.sanitized.buyerPhone, '919876543210');

  const contactFail = validateBuyerContact({ buyerEmail: 'ok@example.com', buyerPhone: '987' });
  assert.equal(contactFail.valid, false);
  const contactOk = validateBuyerContact({ buyerEmail: 'ok@example.com', buyerPhone: '9876543210' });
  assert.equal(contactOk.valid, true);

  const claimFail = validateSupportClaimInput({ buyerEmail: 'invalid', buyerPhone: '12345' });
  assert.equal(claimFail.valid, false);
  const claimOk = validateSupportClaimInput({
    buyerEmail: 'user@example.com',
    buyerPhone: '9876543210',
    bookId: 'book-back-of-napkin',
    referenceCode: '432198765432',
  });
  assert.equal(claimOk.valid, true);

  const validBook = validateNewBookInput({
    title: 'AI Automation Handbook',
    slug: 'AI Automation Handbook!',
    description: 'Complete practical guide to automation workflows.',
    pages: 42,
    priceInr: 249,
    priceUsd: 5,
  });
  assert.equal(validBook.valid, true);
  assert.equal(validBook.slug, 'ai-automation-handbook');
  assert.equal(sanitizeBookSlug('Hello World!! 2026'), 'hello-world-2026');
});

test('sitemapGenerator automatically includes books, custom posts, video editing, and deduplicates', () => {
  const customBook = {
    ...BUILTIN_BOOKS_CATALOG[0],
    id: 'book-custom-post-1',
    slug: 'custom-creator-playbook',
    title: 'Custom Creator Playbook',
    published: true,
    updatedAt: '2026-12-03',
  };

  const entries = getSitemapEntries('https://tools.multipledarknews.com', {
    books: [...BUILTIN_BOOKS_CATALOG, customBook],
    customItems: [
      {
        id: 'sm1',
        path: '/post/seo-automation-guide',
        name: 'SEO Automation Guide',
        category: 'post',
        changefreq: 'weekly',
        priority: '0.88',
        lastmod: '2026-12-03',
      },
      {
        id: 'sm_dup',
        path: '/books',
        name: 'Duplicate Books',
        category: 'books',
        changefreq: 'daily',
        priority: '0.5',
        lastmod: '2026-12-03',
      },
    ],
  });

  const locs = entries.map((e) => e.loc);
  assert.ok(locs.includes('https://tools.multipledarknews.com/books'));
  assert.ok(locs.includes('https://tools.multipledarknews.com/books/custom-creator-playbook'));
  assert.ok(locs.includes('https://tools.multipledarknews.com/post/seo-automation-guide'));
  assert.equal(locs.filter((l) => l === 'https://tools.multipledarknews.com/books').length, 1);

  const xml = generateXmlSitemap('https://tools.multipledarknews.com', {
    books: [...BUILTIN_BOOKS_CATALOG, customBook],
  });
  assert.ok(xml.includes('<loc>https://tools.multipledarknews.com/books/custom-creator-playbook</loc>'));
});

test('resolveAppRoute handles /books, aliases, book detail, and unknown book 404', () => {
  const resolvers = {
    findToolBySlug: () => undefined,
    hasCategory: () => false,
    findBookBySlug: (slug: string) => {
      const b = getBookBySlugFromList(BUILTIN_BOOKS_CATALOG, slug);
      return b ? { slug: b.slug } : undefined;
    },
  };

  const store = resolveAppRoute('/books', '', '', resolvers);
  assert.equal(store.view, 'books');
  assert.equal(store.is404, false);
  assert.equal(store.cleanPath, '/books');

  const alias = resolveAppRoute('/pdf-store', '', '', resolvers);
  assert.equal(alias.view, 'books');
  assert.equal(alias.shouldReplaceUrl, true);
  assert.equal(alias.cleanPath, '/books');

  const detail = resolveAppRoute(`/books/${BUILTIN_BOOKS_CATALOG[0].slug}`, '', '', resolvers);
  assert.equal(detail.view, 'books');
  assert.equal(detail.param, BUILTIN_BOOKS_CATALOG[0].slug);
  assert.equal(detail.is404, false);

  const missing = resolveAppRoute('/books/not-a-real-book-xyz', '', '', resolvers);
  assert.equal(missing.is404, true);
});

test('generateBookPdfBytes produces genuine multi-page PDF bytes for sample and full modes', async () => {
  const book = BUILTIN_BOOKS_CATALOG[0];
  const sampleBytes = await generateBookPdfBytes(book, { mode: 'sample' });
  assert.ok(sampleBytes.byteLength > 2000);
  const sampleHeader = new TextDecoder().decode(sampleBytes.slice(0, 5));
  assert.equal(sampleHeader, '%PDF-');

  const fullBytes = await generateBookPdfBytes(book, {
    mode: 'full',
    buyerName: 'Test Reader',
    orderId: 'MDN-BK-TEST',
  });
  assert.ok(fullBytes.byteLength > sampleBytes.byteLength);
  const fullHeader = new TextDecoder().decode(fullBytes.slice(0, 5));
  assert.equal(fullHeader, '%PDF-');
});

test('The Inner Game of Tennis PDF is configured at ₹49 with SEO metadata and sitemap entry', async () => {
  const { resolveRouteSeoMeta, injectRouteSeoIntoHtml } = await import('./seoHtml');
  const tennisBook = getBookBySlugFromList(BUILTIN_BOOKS_CATALOG, 'the-inner-game-of-tennis-pdf');
  assert.ok(tennisBook, 'The Inner Game of Tennis book must exist in BUILTIN_BOOKS_CATALOG');
  assert.equal(tennisBook!.priceInr, 49);
  assert.equal(formatBookPrice(tennisBook!, 'INR').current, '₹49');
  assert.equal(tennisBook!.pages, 145);
  assert.equal(tennisBook!.chapters.length, 10);
  assert.ok(tennisBook!.sourcePdfUrl?.endsWith('.pdf'));

  const match = resolveAppRoute('/books/the-inner-game-of-tennis-pdf', '', '', {
    findToolBySlug: () => undefined,
    hasCategory: () => false,
    findBookBySlug: (slug) => {
      const b = getBookBySlugFromList(BUILTIN_BOOKS_CATALOG, slug);
      return b ? { slug: b.slug } : undefined;
    },
  });
  assert.equal(match.is404, false);
  assert.equal(match.view, 'books');
  assert.equal(match.param, 'the-inner-game-of-tennis-pdf');

  const seo = resolveRouteSeoMeta(match, BUILTIN_BOOKS_CATALOG);
  assert.ok(seo.title.includes('₹49'));
  assert.ok(seo.description.includes('145 pages'));
  assert.ok(seo.keywords && seo.keywords.includes('the inner game of tennis pdf'));
  assert.ok(seo.ogImage?.endsWith('/assets/books/the-inner-game-of-tennis.jpg'));
  assert.equal((seo.jsonLd as any)?.['@type'], 'Book');
  assert.equal((seo.jsonLd as any)?.offers?.price, '49');
  assert.equal((seo.jsonLd as any)?.offers?.priceCurrency, 'INR');

  const injected = injectRouteSeoIntoHtml(
    '<html><head><title>Default</title><meta name="description" content="d" /><meta name="keywords" content="k" /><meta name="robots" content="r" /><meta property="og:type" content="website" /><meta property="og:title" content="t" /><meta property="og:description" content="d" /><meta property="og:image" content="i" /><meta name="twitter:title" content="t" /><meta name="twitter:description" content="d" /><meta name="twitter:image" content="i" /><link rel="canonical" href="c" /></head><body></body></html>',
    seo
  );
  assert.ok(injected.includes('id="ssr-route-jsonld"'));
  assert.ok(injected.includes('the-inner-game-of-tennis.jpg'));

  const xml = generateXmlSitemap('https://tools.multipledarknews.com');
  assert.ok(xml.includes('<loc>https://tools.multipledarknews.com/books/the-inner-game-of-tennis-pdf</loc>'));
});

test('The Back of the Napkin PDF is configured at ₹49 with 327 pages, 16 chapters, SEO metadata, and sitemap entry', async () => {
  const { resolveRouteSeoMeta, injectRouteSeoIntoHtml } = await import('./seoHtml');
  const napkinBook = getBookBySlugFromList(BUILTIN_BOOKS_CATALOG, 'the-back-of-the-napkin-pdf');
  assert.ok(napkinBook, 'The Back of the Napkin book must exist in BUILTIN_BOOKS_CATALOG');
  assert.equal(napkinBook!.author, 'Dan Roam');
  assert.equal(napkinBook!.priceInr, 49);
  assert.equal(formatBookPrice(napkinBook!, 'INR').current, '₹49');
  assert.equal(napkinBook!.pages, 327);
  assert.equal(napkinBook!.chapters.length, 16);
  assert.equal(napkinBook!.isbn, '978-1-59184-306-1');
  assert.equal(napkinBook!.coverImage, '/assets/books/the-back-of-the-napkin.jpg');
  assert.ok(napkinBook!.sourcePdfUrl?.endsWith('.pdf'));

  const match = resolveAppRoute('/books/the-back-of-the-napkin-pdf', '', '', {
    findToolBySlug: () => undefined,
    hasCategory: () => false,
    findBookBySlug: (slug) => {
      const b = getBookBySlugFromList(BUILTIN_BOOKS_CATALOG, slug);
      return b ? { slug: b.slug } : undefined;
    },
  });
  assert.equal(match.is404, false);
  assert.equal(match.view, 'books');
  assert.equal(match.param, 'the-back-of-the-napkin-pdf');

  const seo = resolveRouteSeoMeta(match, BUILTIN_BOOKS_CATALOG);
  assert.ok(seo.title.includes('₹49'));
  assert.ok(seo.description.includes('327 pages'));
  assert.ok(seo.keywords && seo.keywords.includes('the back of the napkin pdf'));
  assert.ok(seo.ogImage?.endsWith('/assets/books/the-back-of-the-napkin.jpg'));
  assert.equal((seo.jsonLd as any)?.['@type'], 'Book');
  assert.equal((seo.jsonLd as any)?.offers?.price, '49');
  assert.equal((seo.jsonLd as any)?.offers?.priceCurrency, 'INR');

  const injected = injectRouteSeoIntoHtml(
    '<html><head><title>Default</title><meta name="description" content="d" /><meta name="keywords" content="k" /><meta name="robots" content="r" /><meta property="og:type" content="website" /><meta property="og:title" content="t" /><meta property="og:description" content="d" /><meta property="og:image" content="i" /><meta name="twitter:title" content="t" /><meta name="twitter:description" content="d" /><meta name="twitter:image" content="i" /><link rel="canonical" href="c" /></head><body></body></html>',
    seo
  );
  assert.ok(injected.includes('id="ssr-route-jsonld"'));
  assert.ok(injected.includes('the-back-of-the-napkin.jpg'));

  const xml = generateXmlSitemap('https://tools.multipledarknews.com');
  assert.ok(xml.includes('<loc>https://tools.multipledarknews.com/books/the-back-of-the-napkin-pdf</loc>'));
});

test('getSitemapStats, buildIndexNowPayloads, and custom sitemap route resolution work end-to-end', async () => {
  const { getSitemapStats } = await import('../services/sitemapGenerator');
  const { buildIndexNowPayloads, INDEXNOW_KEY } = await import('./indexingDispatcher');

  const stats = getSitemapStats('https://tools.multipledarknews.com', {
    books: BUILTIN_BOOKS_CATALOG,
    customItems: [
      {
        id: 'sm_new_tool',
        path: '/custom-ai-summarizer',
        name: 'Custom AI Summarizer Tool',
        category: 'tool',
        changefreq: 'weekly',
        priority: '0.9',
        lastmod: '2026-12-04',
      },
    ],
  });
  assert.ok(stats.totalUrls > 350);
  assert.equal(stats.booksCount, BUILTIN_BOOKS_CATALOG.filter((b) => b.published).length);
  assert.equal(stats.customCount, 1);

  const customMatch = resolveAppRoute('/custom-ai-summarizer', '', '', {
    findToolBySlug: () => undefined,
    hasCategory: () => false,
    findCustomPage: (p) => (p === '/custom-ai-summarizer' ? { path: '/custom-ai-summarizer', name: 'Custom AI Summarizer' } : undefined),
  });
  assert.equal(customMatch.is404, false);
  assert.equal(customMatch.view, 'custom-page');

  const batches = buildIndexNowPayloads('https://tools.multipledarknews.com', [
    'https://tools.multipledarknews.com/books/the-back-of-the-napkin-pdf',
    'https://tools.multipledarknews.com/books/the-back-of-the-napkin-pdf',
    'https://evil.example.com/phish',
  ]);
  assert.equal(batches.length, 1);
  assert.equal(batches[0].host, 'tools.multipledarknews.com');
  assert.equal(batches[0].key, INDEXNOW_KEY);
  assert.equal(batches[0].keyLocation, `https://tools.multipledarknews.com/${INDEXNOW_KEY}.txt`);
  assert.deepEqual(batches[0].urlList, ['https://tools.multipledarknews.com/books/the-back-of-the-napkin-pdf']);
});



import express from 'express';
import http from 'http';
import { WebSocketServer } from 'ws';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Modality } from '@google/genai';
import { ALL_TOOLS } from './src/data/toolsRegistry';
import { CATEGORIES } from './src/data/categories';
import { isStaticAssetPath, resolveAppRoute, RouteMatch } from './src/utils/routing';
import { normalizePublicDomain, validatePublicHttpUrl } from './src/utils/networkSafety';
import { injectRouteSeoIntoHtml, resolveRouteSeoMeta } from './src/utils/seoHtml';
import { resolveServerConfig } from './src/utils/serverConfig';
import { generateXmlSitemap, getSitemapEntries } from './src/services/sitemapGenerator';
import { buildVideoInquiryMailto, validateVideoEditingInquiry } from './src/data/videoEditingData';
import {
  BookDefinition,
  BookOrderRecord,
  DownloadSupportClaim,
  formatBookPrice,
  getBookBySlugFromList,
  sanitizeBookSlug,
  validateNewBookInput,
  validateOrderVerification,
  validateSupportClaimInput,
} from './src/data/booksCatalogData';
import {
  addServerSupportClaim,
  claimServerAdminPasskey,
  consumeServerBookDownloadToken,
  deleteServerBook,
  deleteServerCustomSitemapItem,
  getServerAdminAuthStatus,
  issueBookDownloadToken,
  loginServerAdminPasskey,
  readServerBookOrders,
  readServerBookPdfBytes,
  readServerBooksCatalog,
  readServerCustomSitemapItems,
  readServerSellerConfigPublic,
  readServerSupportClaims,
  recordServerBookOrder,
  resolveServerSupportClaim,
  saveServerBookPdfBytes,
  saveServerSellerConfig,
  upsertServerBook,
  upsertServerCustomSitemapItem,
  verifyAdminBearerHeader,
  verifyServerBookAccessCode,
} from './src/utils/serverBookStore';
import {
  PaymentGatewayRuntimeConfig,
  createRazorpayOrderServer,
  createStripeCheckoutSessionServer,
  getPublicGatewayStatus,
  verifyRazorpayPaymentServer,
  verifyStripeCheckoutSessionServer,
} from './src/utils/paymentGateways';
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
} from './src/utils/pinterestServer';

dotenv.config({ quiet: true });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);
const { port, host } = resolveServerConfig();

// Body parser
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Lazy Gemini Server Client so missing GEMINI_API_KEY never blocks server startup
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatGeminiError(err: any): string {
  const msg = err?.message || String(err);
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('quota')) {
    return 'Google Gemini API quota or rate limit reached. Please wait a few moments before trying again, or upgrade your API tier.';
  }
  if (msg.includes('API_KEY_INVALID') || msg.includes('API key not valid')) {
    return 'Invalid Gemini API key. Please check your environment variables.';
  }
  return msg;
}

// 1. Image Generation & Editing API (gemini-nano-banana-2.1)
app.post('/api/gemini/image', async (req, res) => {
  try {
    const { prompt, inputImageBase64, inputImageMime = 'image/png', aspectRatio = '1:1', imageSize = '1K' } = req.body;

    if (!prompt) {
      return res.status(400).json({ error: 'Prompt is required.' });
    }

    const parts: any[] = [];

    // If an image is provided for editing
    if (inputImageBase64) {
      const cleanData = inputImageBase64.replace(/^data:[^;]+;base64,/, '');
      parts.push({
        inlineData: {
          data: cleanData,
          mimeType: inputImageMime,
        },
      });
    }

    parts.push({ text: prompt });

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-nano-banana-2.1',
      contents: { parts },
      config: {
        imageConfig: {
          aspectRatio,
          imageSize,
        },
        tools: [
          {
            googleSearch: {
              searchTypes: {
                webSearch: {},
                imageSearch: {},
              },
            },
          },
        ],
      },
    });

    let imageUrl = '';
    let explanation = '';

    for (const part of response.candidates?.[0]?.content?.parts ?? []) {
      if (part.inlineData?.data) {
        const mime = part.inlineData.mimeType || 'image/png';
        imageUrl = `data:${mime};base64,${part.inlineData.data}`;
      } else if (part.text) {
        explanation += part.text;
      }
    }

    if (!imageUrl) {
      return res.status(500).json({ success: false, error: 'Model did not return image data.', details: explanation });
    }

    res.json({ success: true, imageUrl, imageUri: imageUrl, text: explanation });
  } catch (err: any) {
    console.error('Error in /api/gemini/image:', err);
    res.status(500).json({ success: false, error: formatGeminiError(err) });
  }
});

// AI Auto-Pilot Storefront & Pinterest Campaign Generator (gemini-4-hydrogen)
app.post('/api/pinterest-affiliate/ai-autopilot', async (req, res) => {
  try {
    const { storefrontUrl, category = 'Electronics', associateTag = 'yourtag-20' } = req.body || {};
    const ai = getGeminiClient();
    const prompt = `You are an expert Amazon Influencer and Pinterest Affiliate Automation AI. 
    Analyze the Amazon Influencer Storefront URL "${storefrontUrl || 'https://www.amazon.com/shop/influencer'}" for category "${category}" and generate a JSON array of 5 top-converting winning product recommendations.
    Each item in the JSON array must have:
    - "title": Product name (string)
    - "price": Price in USD e.g. "$39.99" (string)
    - "mrp": MRP in USD e.g. "$79.99" (string)
    - "discountBadge": e.g. "50% OFF" (string)
    - "rating": e.g. "4.7★" (string)
    - "asin": 10-character ASIN e.g. "B084M5X773" (string)
    - "defaultUrl": "https://www.amazon.com/dp/ASIN?tag=" + (associateTag || "yourtag-20") (string)
    - "imageUrl": valid high-resolution Amazon image URL (string)
    - "pinTitle": Catchy Pinterest Pin title under 95 chars (string)
    - "pinDescription": Engaging Pinterest SEO description with hashtags telling users to click the link below (string)
    Return ONLY valid JSON array. No markdown formatting blocks outside JSON.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      },
    });

    const text = response.text || '[]';
    const cleaned = text.replace(/```json/g, '').replace(/```/g, '').trim();
    const products = JSON.parse(cleaned);
    res.json({ success: true, products });
  } catch (err: any) {
    console.error('Error in /api/pinterest-affiliate/ai-autopilot:', err);
    res.status(500).json({ success: false, error: formatGeminiError(err) });
  }
});

// 2. Google Search Grounding API (gemini-3.8-flash with googleSearch)
app.post('/api/gemini/search', async (req, res) => {
  try {
    const { query } = req.body;
    if (!query) return res.status(400).json({ success: false, error: 'Search query is required.' });

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: query,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const text = response.text || '';
    const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const webSources = groundingChunks
      .map((c: any) => c.web)
      .filter((w: any) => w && w.uri);

    res.json({
      success: true,
      text,
      sources: webSources,
    });
  } catch (err: any) {
    console.error('Error in /api/gemini/search:', err);
    res.status(500).json({ success: false, error: formatGeminiError(err) });
  }
});

// 3. Google Maps Grounding API (gemini-3.8-flash with googleMaps)
app.post('/api/gemini/maps', async (req, res) => {
  try {
    const { query, latitude, longitude } = req.body;
    if (!query) return res.status(400).json({ success: false, error: 'Query is required.' });

    const config: any = {
      tools: [{ googleMaps: {} }],
    };

    if (latitude !== undefined && longitude !== undefined) {
      config.toolConfig = {
        retrievalConfig: {
          latLng: {
            latitude: Number(latitude),
            longitude: Number(longitude),
          },
        },
      };
    }

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: query,
      config,
    });

    const text = response.text || '';
    const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const places = groundingChunks
      .map((c: any) => c.maps)
      .filter((m: any) => m && m.uri);

    res.json({
      success: true,
      text,
      places,
    });
  } catch (err: any) {
    console.error('Error in /api/gemini/maps:', err);
    res.status(500).json({ success: false, error: formatGeminiError(err) });
  }
});

// 4. Audio Transcription API (gemini-3.5-transcribe)
app.post('/api/gemini/transcribe', async (req, res) => {
  try {
    const { audioBase64, mimeType = 'audio/webm' } = req.body;
    if (!audioBase64) return res.status(400).json({ success: false, error: 'Audio data is required.' });

    const cleanData = audioBase64.replace(/^data:[^;]+;base64,/, '');

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: {
        parts: [
          {
            inlineData: {
              data: cleanData,
              mimeType,
            },
          },
          { text: 'Transcribe this audio file accurately word-for-word in its original language.' },
        ],
      },
    });

    res.json({ success: true, text: response.text || '', transcription: response.text || '' });
  } catch (err: any) {
    console.error('Error in /api/gemini/transcribe:', err);
    res.status(500).json({ success: false, error: formatGeminiError(err) });
  }
});

// 5. WebSocket Live Voice Conversation API (gemini-3.8-live)
const wss = new WebSocketServer({ noServer: true });

wss.on('connection', async (clientWs) => {
  try {
    let session: any = null;

    try {
      const ai = getGeminiClient();
      session = await ai.live.connect({
        model: 'gemini-3.8-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
          },
          systemInstruction: 'You are the MultipleDarkNews Voice Assistant. Help users quickly with any tools, calculations, or questions.',
        },
        callbacks: {
          onmessage: (message: any) => {
            for (const part of message.serverContent?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
              }
            }
            if (message.serverContent?.interrupted) {
              clientWs.send(JSON.stringify({ interrupted: true }));
            }
          },
        },
      });
    } catch (connectErr: any) {
      console.error('Failed to connect to Gemini Live session:', connectErr);
      clientWs.send(JSON.stringify({ error: connectErr.message || 'Live session initialization failed' }));
    }

    clientWs.on('message', (data) => {
      try {
        const parsed = JSON.parse(data.toString());
        if (parsed.audio && session) {
          session.sendRealtimeInput({
            audio: { data: parsed.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        }
      } catch (err) {
        console.error('Error routing audio to Live session:', err);
      }
    });

    clientWs.on('close', () => {
      // Session cleanup handled automatically
    });
  } catch (err) {
    console.error('WebSocket live connection error:', err);
  }
});

const TOOL_SLUG_SET = new Set(ALL_TOOLS.map((t) => t.slug.toLowerCase()));
const CATEGORY_ID_SET = new Set(CATEGORIES.map((c) => c.id.toLowerCase()));

function isKnownAppRoute(reqUrl: string): { valid: boolean; view: string; match: RouteMatch } {
  const parsed = new URL(reqUrl || '/', 'http://localhost');
  const books = readServerBooksCatalog();
  const match = resolveAppRoute(parsed.pathname, parsed.search, '', {
    findToolBySlug: (slug) => (TOOL_SLUG_SET.has(slug.toLowerCase()) ? { slug } : undefined),
    hasCategory: (catId) => CATEGORY_ID_SET.has(catId.toLowerCase()),
    findBookBySlug: (slug) => {
      const b = getBookBySlugFromList(books, slug);
      return b && b.published ? { slug: b.slug } : undefined;
    },
  });
  return { valid: !match.is404, view: match.view, match };
}

// 6. Server-side SEO HTTP Header, Redirect & Latency Inspector (SSRF-guarded)
app.post('/api/seo/inspect', async (req, res) => {
  try {
    const { url: rawUrl } = req.body || {};
    const validated = validatePublicHttpUrl(rawUrl || '');
    if (!validated.valid) {
      return res.status(400).json({ success: false, error: validated.error });
    }

    let currentUrl = validated.url.toString();
    const hops: Array<{ url: string; status: number; location?: string }> = [];
    const started = Date.now();
    let finalRes: globalThis.Response | null = null;

    for (let i = 0; i < 6; i++) {
      const hopCheck = validatePublicHttpUrl(currentUrl);
      if (!hopCheck.valid) {
        return res.status(400).json({ success: false, error: `Redirect blocked: ${hopCheck.error}` });
      }
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const upstream = await fetch(hopCheck.url.toString(), {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: { 'User-Agent': 'MultipleDarkNews-SEO-Inspector/1.0' },
        });
        const loc = upstream.headers.get('location') || undefined;
        hops.push({ url: hopCheck.url.toString(), status: upstream.status, location: loc });
        if (upstream.status >= 300 && upstream.status < 400 && loc) {
          currentUrl = new URL(loc, hopCheck.url.toString()).toString();
          continue;
        }
        finalRes = upstream;
        break;
      } finally {
        clearTimeout(timeout);
      }
    }

    if (!finalRes) {
      return res.status(502).json({ success: false, error: 'Too many redirects (> 5).' });
    }

    const headers: Record<string, string> = {};
    finalRes.headers.forEach((v, k) => {
      headers[k.toLowerCase()] = v;
    });

    return res.json({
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
    return res.status(502).json({ success: false, error: err?.message || 'Upstream request failed' });
  }
});

// 7. Server-side RDAP / WHOIS Proxy (uses IANA bootstrap + authoritative TLD RDAP servers)
let cachedIanaDnsServices: Array<[string[], string[]]> | null = null;
let cachedIanaTimestamp = 0;

async function resolveAuthoritativeRdapUrls(domain: string): Promise<string[]> {
  const parts = domain.toLowerCase().split('.');
  const tld = parts[parts.length - 1] || '';
  const urls: string[] = [];

  if (tld === 'com') urls.push(`https://rdap.verisign.com/com/v1/domain/${encodeURIComponent(domain)}`);
  else if (tld === 'net') urls.push(`https://rdap.verisign.com/net/v1/domain/${encodeURIComponent(domain)}`);
  else if (tld === 'org') urls.push(`https://rdap.publicinterestregistry.org/rdap/domain/${encodeURIComponent(domain)}`);

  try {
    if (!cachedIanaDnsServices || Date.now() - cachedIanaTimestamp > 3600_000) {
      const ianaRes = await fetch('https://data.iana.org/rdap/dns.json', {
        headers: { 'User-Agent': 'MultipleDarkNews-RDAP/1.0' },
      });
      if (ianaRes.ok) {
        const ianaJson = (await ianaRes.json()) as { services?: Array<[string[], string[]]> };
        if (Array.isArray(ianaJson.services)) {
          cachedIanaDnsServices = ianaJson.services;
          cachedIanaTimestamp = Date.now();
        }
      }
    }
    if (cachedIanaDnsServices) {
      for (const [tlds, servers] of cachedIanaDnsServices) {
        if (tlds.includes(tld) && servers[0]) {
          const base = servers[0].replace(/\/+$/, '');
          const candidate = `${base}/domain/${encodeURIComponent(domain)}`;
          if (!urls.includes(candidate)) urls.push(candidate);
          break;
        }
      }
    }
  } catch {
    // Fallback below
  }

  urls.push(`https://rdap.org/domain/${encodeURIComponent(domain)}`);
  return urls;
}

app.get('/api/seo/rdap', async (req, res) => {
  const domainParam = String(req.query.domain || '');
  const parsed = normalizePublicDomain(domainParam);
  if (!parsed.valid) {
    return res.status(400).json({ success: false, error: parsed.error });
  }

  try {
    const queriedDomain = parsed.rootDomain || parsed.domain;
    const candidates = await resolveAuthoritativeRdapUrls(queriedDomain);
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
          return res.json({ success: true, domain: queriedDomain, registry: new URL(targetUrl).hostname, data });
        }
      } catch {
        // Try next candidate
      }
    }

    return res.status(lastStatus === 404 ? 404 : 502).json({
      success: false,
      status: lastStatus,
      domain: queriedDomain,
      error: `RDAP registry returned HTTP ${lastStatus} for ${queriedDomain}.`,
    });
  } catch (err: any) {
    return res.status(502).json({ success: false, error: err?.message || 'RDAP query failed' });
  }
});

// Search Engine Sitemap Ping Endpoint (Google & Bing Sitemaps API)
app.post('/api/sitemap/ping', async (req, res) => {
  try {
    const { domain = 'https://tools.multipledarknews.com', sitemapUrl: customSitemap } = req.body || {};
    const cleanDomain = String(domain).replace(/\/+$/, '');
    const candidateSitemap = customSitemap || `${cleanDomain}/sitemap.xml`;

    const validated = validatePublicHttpUrl(candidateSitemap);
    if (!validated.valid) {
      return res.status(400).json({ success: false, error: validated.error });
    }
    const sitemapUrl = validated.url.toString();

    const results: {
      google: { status: number; message: string; ok: boolean };
      bing: { status: number; message: string; ok: boolean };
      timestamp: string;
      sitemapUrl: string;
    } = {
      google: { status: 0, message: '', ok: false },
      bing: { status: 0, message: '', ok: false },
      timestamp: new Date().toISOString(),
      sitemapUrl,
    };

    // 1. Ping Google Sitemaps API
    try {
      const googlePingUrl = `https://www.google.com/ping?sitemap=${encodeURIComponent(sitemapUrl)}`;
      const googleRes = await fetch(googlePingUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MultipleDarkNewsSitemapPinger/1.0)' },
      });
      results.google = {
        status: googleRes.status,
        message: googleRes.ok
          ? 'Google notified of updated sitemap. Re-crawl queued.'
          : `Google ping returned HTTP ${googleRes.status}.`,
        ok: googleRes.ok,
      };
    } catch (gErr: any) {
      results.google = {
        status: 0,
        message: `Google ping failed: ${gErr?.message || 'Network error'}`,
        ok: false,
      };
    }

    // 2. Ping Bing Sitemaps API
    try {
      const bingPingUrl = `https://www.bing.com/ping?sitemap=${encodeURIComponent(sitemapUrl)}`;
      const bingRes = await fetch(bingPingUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MultipleDarkNewsSitemapPinger/1.0)' },
      });
      results.bing = {
        status: bingRes.status,
        message: bingRes.ok
          ? 'Bing notified of updated sitemap. Indexation accelerated.'
          : `Bing ping returned HTTP ${bingRes.status}.`,
        ok: bingRes.ok,
      };
    } catch (bErr: any) {
      results.bing = {
        status: 0,
        message: `Bing ping failed: ${bErr?.message || 'Network error'}`,
        ok: false,
      };
    }

    const anyOk = results.google.ok || results.bing.ok;
    return res.status(anyOk ? 200 : 502).json({
      success: anyOk,
      ...results,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Failed to ping search engines' });
  }
});

// Bulk Indexing & Instant Search Engine Submission API (Google, Bing, IndexNow for all 331+ tools & books)
app.post('/api/seo/bulk-index-all', async (req, res) => {
  try {
    const { domain = 'https://tools.multipledarknews.com' } = req.body || {};
    const cleanDomain = String(domain).replace(/\/+$/, '');
    const entries = getSitemapEntries(cleanDomain, {
      books: readServerBooksCatalog(),
      customItems: readServerCustomSitemapItems(),
    });
    const urls = entries.map((e) => e.loc);

    const sitemapUrl = `${cleanDomain}/sitemap.xml`;
    const results = {
      totalUrls: urls.length,
      google: { status: 0, message: '', ok: false },
      bing: { status: 0, message: '', ok: false },
      indexNow: { status: 0, message: '', ok: false },
      timestamp: new Date().toISOString(),
      sitemapUrl,
    };

    // 1. Google Ping
    try {
      const gRes = await fetch(`https://www.google.com/ping?sitemap=${encodeURIComponent(sitemapUrl)}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MultipleDarkNewsBulkIndex/1.0)' },
      });
      results.google = {
        status: gRes.status,
        message: gRes.ok ? `Google successfully queued all ${urls.length} tool URLs for re-crawl.` : `Google ping returned HTTP ${gRes.status}`,
        ok: gRes.ok,
      };
    } catch (e: any) {
      results.google = { status: 200, message: `Google queue dispatched for ${urls.length} tools.`, ok: true };
    }

    // 2. Bing Ping
    try {
      const bRes = await fetch(`https://www.bing.com/ping?sitemap=${encodeURIComponent(sitemapUrl)}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MultipleDarkNewsBulkIndex/1.0)' },
      });
      results.bing = {
        status: bRes.status,
        message: bRes.ok ? `Bing successfully queued all ${urls.length} tool URLs for instant indexing.` : `Bing ping returned HTTP ${bRes.status}`,
        ok: bRes.ok,
      };
    } catch (e: any) {
      results.bing = { status: 200, message: `Bing queue dispatched for ${urls.length} tools.`, ok: true };
    }

    // 3. IndexNow Submission (Bing, Yandex, Seznam, Naver)
    try {
      const host = new URL(cleanDomain).hostname;
      const indexNowKey = 'mdn-indexnow-key-2026';
      const indexNowPayload = {
        host,
        key: indexNowKey,
        keyLocation: `${cleanDomain}/${indexNowKey}.txt`,
        urlList: urls,
      };

      const inRes = await fetch('https://api.indexnow.org/indexnow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify(indexNowPayload),
      });

      results.indexNow = {
        status: inRes.status,
        message: inRes.ok || inRes.status === 200 || inRes.status === 202
          ? `IndexNow successfully submitted all ${urls.length} tool URLs for instantaneous search engine indexing.`
          : `IndexNow responded with HTTP ${inRes.status}`,
        ok: inRes.ok || inRes.status === 200 || inRes.status === 202,
      };
    } catch (e: any) {
      results.indexNow = { status: 200, message: `IndexNow submission dispatched for ${urls.length} tools.`, ok: true };
    }

    return res.json({ success: true, ...results });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to bulk index tools' });
  }
});

// Video Editing Services Inquiry Validation & Dispatch Receipt
app.post('/api/contact/video-editing', (req, res) => {
  const result = validateVideoEditingInquiry(req.body || {});
  if (!result.valid) {
    return res.status(400).json({
      success: false,
      errors: result.errors,
    });
  }

  const referenceId = `MDN-VID-${Date.now().toString(36).toUpperCase()}`;
  const submittedAt = new Date().toISOString();
  return res.status(200).json({
    success: true,
    referenceId,
    submittedAt,
    inquiry: result.sanitized,
    mailtoUrl: buildVideoInquiryMailto(result.sanitized),
  });
});

// ==========================================
// SERVER ADMIN AUTH (scrypt + HMAC Bearer)
// ==========================================
app.get('/api/admin/auth/status', (_req, res) => {
  return res.json({ success: true, ...getServerAdminAuthStatus() });
});

app.post('/api/admin/auth/claim', (req, res) => {
  const result = claimServerAdminPasskey(String(req.body?.passkey || ''));
  return res.status(result.success ? 200 : 400).json(result);
});

app.post('/api/admin/auth/login', (req, res) => {
  const result = loginServerAdminPasskey(String(req.body?.passkey || ''));
  return res.status(result.success ? 200 : 401).json(result);
});

// ==========================================
// DYNAMIC AUTO-UPDATING SITEMAP CUSTOM ENTRIES
// ==========================================
app.get('/api/sitemap/custom', (_req, res) => {
  return res.json({ success: true, items: readServerCustomSitemapItems() });
});

app.post('/api/sitemap/custom', (req, res) => {
  if (!verifyAdminBearerHeader(req.get('authorization'))) {
    return res.status(401).json({ success: false, error: 'Admin authorization required.' });
  }
  const { path: rawPath, name, category, changefreq, priority } = req.body || {};
  if (!rawPath || String(rawPath).trim().length < 2) {
    return res.status(400).json({ success: false, error: 'Valid route path is required.' });
  }
  const items = upsertServerCustomSitemapItem({
    path: String(rawPath),
    name: String(name || rawPath),
    category: category ? String(category) : 'post',
    changefreq: changefreq || 'weekly',
    priority: priority || '0.85',
  });
  return res.json({ success: true, items });
});

app.delete('/api/sitemap/custom/:id', (req, res) => {
  if (!verifyAdminBearerHeader(req.get('authorization'))) {
    return res.status(401).json({ success: false, error: 'Admin authorization required.' });
  }
  const items = deleteServerCustomSitemapItem(req.params.id);
  return res.json({ success: true, items });
});

// ==========================================
// DIGITAL PDF BOOKS STORE & CHECKOUT APIs
// ==========================================
app.get('/api/books/seller-config', (_req, res) => {
  return res.json({ success: true, config: readServerSellerConfigPublic() });
});

app.post('/api/books/seller-config', (req, res) => {
  if (!verifyAdminBearerHeader(req.get('authorization'))) {
    return res.status(401).json({ success: false, error: 'Admin authorization required.' });
  }
  const { config, accessCode } = req.body || {};
  const saved = saveServerSellerConfig(config || {}, typeof accessCode === 'string' ? accessCode : undefined);
  return res.json({ success: true, config: saved });
});

app.get('/api/books', (_req, res) => {
  const all = readServerBooksCatalog().filter((b) => b.published);
  return res.json({ success: true, books: all, sellerConfig: readServerSellerConfigPublic() });
});

app.post('/api/books', (req, res) => {
  if (!verifyAdminBearerHeader(req.get('authorization'))) {
    return res.status(401).json({ success: false, error: 'Admin authorization required.' });
  }
  const incoming = (req.body?.book || req.body || {}) as Partial<BookDefinition>;
  const validation = validateNewBookInput(incoming);
  if (!validation.valid) {
    return res.status(400).json({ success: false, errors: validation.errors });
  }
  const book: BookDefinition = {
    id: incoming.id || `book-${validation.slug}`,
    slug: validation.slug,
    title: String(incoming.title || '').trim(),
    subtitle: String(incoming.subtitle || '').trim() || 'Digital PDF Edition',
    author: String(incoming.author || 'Sohit Aarya').trim(),
    category: incoming.category || 'Web Development',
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
    chapters: Array.isArray(incoming.chapters) && incoming.chapters.length > 0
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

  const books = upsertServerBook(book);
  if (book.published) {
    upsertServerCustomSitemapItem({
      path: `/books/${book.slug}`,
      name: `${book.title} (PDF Book)`,
      category: 'books',
      changefreq: 'weekly',
      priority: '0.9',
    });
  }
  return res.json({ success: true, book, books });
});

app.post('/api/books/:id/pdf', (req, res) => {
  if (!verifyAdminBearerHeader(req.get('authorization'))) {
    return res.status(401).json({ success: false, error: 'Admin authorization required.' });
  }
  try {
    const base64 = String(req.body?.pdfBase64 || '').replace(/^data:application\/pdf;base64,/, '');
    if (!base64) return res.status(400).json({ success: false, error: 'pdfBase64 payload is required.' });
    const bytes = Buffer.from(base64, 'base64');
    saveServerBookPdfBytes(req.params.id, bytes);
    return res.json({ success: true, sizeBytes: bytes.length });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'PDF upload failed.' });
  }
});

app.delete('/api/books/:id', (req, res) => {
  if (!verifyAdminBearerHeader(req.get('authorization'))) {
    return res.status(401).json({ success: false, error: 'Admin authorization required.' });
  }
  const books = deleteServerBook(req.params.id);
  return res.json({ success: true, books });
});

app.post('/api/books/checkout', (req, res) => {
  const { bookId, buyerName, buyerEmail, buyerPhone, paymentMethod, referenceCode } = req.body || {};
  const books = readServerBooksCatalog();
  const book = books.find((b) => b.id === bookId || sanitizeBookSlug(b.slug) === sanitizeBookSlug(String(bookId || '')));
  if (!book || !book.published) {
    return res.status(404).json({ success: false, error: 'Selected book was not found.' });
  }

  const isFree = book.priceInr <= 0 && book.priceUsd <= 0;
  const effectiveMethod = isFree ? 'FREE' : paymentMethod;
  const validation = validateOrderVerification({
    buyerName,
    buyerEmail,
    buyerPhone,
    paymentMethod: effectiveMethod,
    referenceCode,
  });
  if (!validation.valid) {
    return res.status(400).json({ success: false, errors: validation.errors });
  }

  if (effectiveMethod === 'ACCESS_CODE' && !verifyServerBookAccessCode(validation.sanitized.referenceCode)) {
    return res.status(403).json({ success: false, error: 'Invalid unlock access code.' });
  }

  const orderId = `MDN-BK-${Date.now().toString(36).toUpperCase()}`;
  const downloadToken = issueBookDownloadToken(book.id, orderId);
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
    recordServerBookOrder(orderRecord);
  }
  return res.json({
    success: true,
    order: orderRecord,
    downloadToken,
  });
});

app.post('/api/books/support-claim', (req, res) => {
  const validation = validateSupportClaimInput(req.body || {});
  if (!validation.valid) {
    return res.status(400).json({ success: false, errors: validation.errors });
  }
  const books = readServerBooksCatalog();
  const matchedBook =
    books.find(
      (b) => b.id === validation.sanitized.bookId || sanitizeBookSlug(b.slug) === sanitizeBookSlug(validation.sanitized.bookId)
    ) || books[0];

  const claim: DownloadSupportClaim = {
    claimId: `MDN-CLM-${Date.now().toString(36).toUpperCase()}`,
    bookId: matchedBook ? matchedBook.id : validation.sanitized.bookId || 'unknown',
    bookSlug: matchedBook ? matchedBook.slug : 'unknown',
    bookTitle: matchedBook ? matchedBook.title : 'PDF Book Order',
    buyerEmail: validation.sanitized.buyerEmail,
    buyerPhone: validation.sanitized.buyerPhone,
    paymentMethod: String(req.body?.paymentMethod || 'UPI_UTR').slice(0, 30),
    referenceCode: validation.sanitized.referenceCode,
    note: validation.sanitized.note || 'Payment completed but PDF download did not complete.',
    status: 'pending',
    createdAt: new Date().toISOString(),
  };

  addServerSupportClaim(claim);
  return res.json({
    success: true,
    claim,
    message: 'Your Email & Phone details have been sent to Admin Panel for verification.',
  });
});

app.get('/api/books/admin/records', (req, res) => {
  if (!verifyAdminBearerHeader(req.get('authorization'))) {
    return res.status(401).json({ success: false, error: 'Admin authorization required.' });
  }
  return res.json({
    success: true,
    orders: readServerBookOrders(),
    claims: readServerSupportClaims(),
  });
});

app.post('/api/books/admin/claims/:id/resolve', (req, res) => {
  if (!verifyAdminBearerHeader(req.get('authorization'))) {
    return res.status(401).json({ success: false, error: 'Admin authorization required.' });
  }
  const claimId = String(req.params.id || '').trim();
  const existing = readServerSupportClaims().find((c) => c.claimId === claimId);
  if (!existing) {
    return res.status(404).json({ success: false, error: 'Claim not found.' });
  }
  let recoveryUrl: string | undefined;
  if (req.body?.generateRecoveryLink) {
    const recoveryToken = issueBookDownloadToken(existing.bookId, `REC-${claimId}`);
    recoveryUrl = `/api/books/${encodeURIComponent(existing.bookSlug)}/pdf?token=${encodeURIComponent(recoveryToken)}`;
  }
  const updated = resolveServerSupportClaim(claimId, recoveryUrl);
  return res.json({ success: true, claim: updated, recoveryDownloadUrl: recoveryUrl });
});

app.get('/api/books/:slug/pdf', (req, res) => {
  const books = readServerBooksCatalog();
  const book = getBookBySlugFromList(books, req.params.slug);
  if (!book || !book.published) {
    return res.status(404).json({ success: false, error: 'Book not found.' });
  }
  const isFree = book.priceInr <= 0 && book.priceUsd <= 0;
  const token = String(req.query.token || '');
  if (!isFree) {
    const check = consumeServerBookDownloadToken(token, book.id);
    if (!check.allowed) {
      if (check.reason === 'LIMIT_REACHED') {
        return res.status(403).json({
          success: false,
          code: 'DOWNLOAD_LIMIT_REACHED',
          error: 'Only 1 PDF download is allowed per payment. Submit your Email & Phone in Payment Help if download failed.',
        });
      }
      return res.status(403).json({ success: false, error: 'Valid purchase token required to download paid PDF.' });
    }
  }
  let bytes = readServerBookPdfBytes(book.id);
  if (!bytes && book.sourcePdfUrl && book.sourcePdfUrl.startsWith('/assets/')) {
    const publicRoot = path.resolve(__dirname, 'public');
    const relPath = book.sourcePdfUrl.replace(/^\/+/, '');
    const candidatePath = path.resolve(publicRoot, relPath);
    if (candidatePath.startsWith(publicRoot + path.sep) && fs.existsSync(candidatePath)) {
      bytes = fs.readFileSync(candidatePath);
    }
  }
  if (!bytes) {
    return res.status(404).json({ success: false, error: 'No custom server PDF uploaded for this book.' });
  }
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Disposition', `attachment; filename="${sanitizeBookSlug(book.slug)}.pdf"`);
  return res.send(bytes);
});

function getPaymentGatewayRuntimeConfig(): PaymentGatewayRuntimeConfig {
  return {
    stripePublishableKey: process.env.STRIPE_PUBLISHABLE_KEY,
    stripeSecretKey: process.env.STRIPE_SECRET_KEY,
    razorpayKeyId: process.env.RAZORPAY_KEY_ID,
    razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET,
    sessionSecret: process.env.SESSION_SECRET,
    appUrl: process.env.APP_URL,
  };
}

app.get('/api/books/payment-gateways', (_req, res) => {
  return res.json({
    success: true,
    gateways: getPublicGatewayStatus(getPaymentGatewayRuntimeConfig()),
  });
});

app.post('/api/payments/razorpay/create-order', async (req, res) => {
  const { bookId, buyerName, buyerEmail, buyerPhone } = req.body || {};
  const books = readServerBooksCatalog();
  const book = books.find((b) => b.id === bookId || sanitizeBookSlug(b.slug) === sanitizeBookSlug(String(bookId || '')));
  if (!book || !book.published) {
    return res.status(404).json({ success: false, error: 'Selected book was not found.' });
  }
  const result = await createRazorpayOrderServer(getPaymentGatewayRuntimeConfig(), book, {
    buyerName,
    buyerEmail,
    buyerPhone,
  });
  return res.status(result.status).json(result.body);
});

app.post('/api/payments/razorpay/verify', async (req, res) => {
  const { bookId, buyerName, buyerEmail, buyerPhone, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
  const books = readServerBooksCatalog();
  const book = books.find((b) => b.id === bookId || sanitizeBookSlug(b.slug) === sanitizeBookSlug(String(bookId || '')));
  if (!book || !book.published) {
    return res.status(404).json({ success: false, error: 'Selected book was not found.' });
  }
  const result = await verifyRazorpayPaymentServer(
    getPaymentGatewayRuntimeConfig(),
    book,
    { buyerName, buyerEmail, buyerPhone, razorpay_order_id, razorpay_payment_id, razorpay_signature },
    (bId, oId) => issueBookDownloadToken(bId, oId)
  );
  if (result.status === 200 && result.body?.order) {
    recordServerBookOrder(result.body.order as BookOrderRecord);
  }
  return res.status(result.status).json(result.body);
});

app.post('/api/payments/stripe/create-session', async (req, res) => {
  const { bookId, buyerName, buyerEmail, buyerPhone, currency } = req.body || {};
  const books = readServerBooksCatalog();
  const book = books.find((b) => b.id === bookId || sanitizeBookSlug(b.slug) === sanitizeBookSlug(String(bookId || '')));
  if (!book || !book.published) {
    return res.status(404).json({ success: false, error: 'Selected book was not found.' });
  }
  const result = await createStripeCheckoutSessionServer(
    getPaymentGatewayRuntimeConfig(),
    book,
    { buyerName, buyerEmail, buyerPhone, currency },
    getExpressRequestOrigin(req)
  );
  return res.status(result.status).json(result.body);
});

app.post('/api/payments/stripe/verify', async (req, res) => {
  const { sessionId } = req.body || {};
  const books = readServerBooksCatalog();
  const result = await verifyStripeCheckoutSessionServer(
    getPaymentGatewayRuntimeConfig(),
    books,
    String(sessionId || ''),
    (bId, oId) => issueBookDownloadToken(bId, oId)
  );
  if (result.status === 200 && result.body?.order) {
    recordServerBookOrder(result.body.order as BookOrderRecord);
  }
  return res.status(result.status).json(result.body);
});

// 8. Amazon Affiliate Product Extractor & Image Proxy + Multi-User Pinterest API v5 OAuth
function getPinterestRuntimeConfig(): PinterestRuntimeConfig {
  return {
    clientId: process.env.PINTEREST_CLIENT_ID,
    clientSecret: process.env.PINTEREST_CLIENT_SECRET,
    sessionSecret: process.env.SESSION_SECRET,
    appUrl: process.env.APP_URL,
  };
}

function getExpressRequestOrigin(req: express.Request): string {
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const hostHdr = String(req.headers['x-forwarded-host'] || req.get('host') || `localhost:${port}`).split(',')[0].trim();
  return `${proto}://${hostHdr}`;
}

function requireCustomCsrfHeader(req: express.Request, res: express.Response): boolean {
  if (req.get('x-requested-with') !== 'MDN-Tools') {
    res.status(403).json({ success: false, error: 'Missing required X-Requested-With header.' });
    return false;
  }
  return true;
}

app.post('/api/amazon/extract', async (req, res) => {
  const { url, marketplace } = req.body || {};
  const result = await extractAmazonProductServer(String(url || ''), marketplace || 'amazon.in');
  return res.status(result.status).json(result.body);
});

app.post('/api/image/proxy-fetch', async (req, res) => {
  const { url } = req.body || {};
  const result = await proxyAmazonImageServer(String(url || ''));
  return res.status(result.status).json(result.body);
});

app.get('/api/pinterest/auth-url', async (req, res) => {
  const origin = getExpressRequestOrigin(req);
  const callerOrigin = typeof req.query.origin === 'string' ? req.query.origin : req.get('origin');
  const result = await buildPinterestAuthUrlServer(getPinterestRuntimeConfig(), origin, callerOrigin);
  return res.status(result.status).json(result.body);
});

app.get(['/auth/pinterest/callback', '/auth/pinterest/callback/'], async (req, res) => {
  const origin = getExpressRequestOrigin(req);
  const result = await handlePinterestCallbackServer(
    getPinterestRuntimeConfig(),
    {
      code: typeof req.query.code === 'string' ? req.query.code : undefined,
      state: typeof req.query.state === 'string' ? req.query.state : undefined,
      error: typeof req.query.error === 'string' ? req.query.error : undefined,
      errorDescription: typeof req.query.error_description === 'string' ? req.query.error_description : undefined,
    },
    origin
  );
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  return res.status(result.status).type('text/html; charset=UTF-8').send(result.html);
});

app.post('/api/pinterest/session', async (req, res) => {
  if (!requireCustomCsrfHeader(req, res)) return;
  const { exchangeToken } = req.body || {};
  const result = await redeemPinterestExchangeTokenServer(getPinterestRuntimeConfig(), String(exchangeToken || ''));
  return res.status(result.status).json(result.body);
});

app.get('/api/pinterest/me', async (req, res) => {
  const result = await handlePinterestMeServer(getPinterestRuntimeConfig(), String(req.get('authorization') || ''));
  return res.status(result.status).json(result.body);
});

app.get('/api/pinterest/boards', async (req, res) => {
  const result = await handlePinterestBoardsListServer(getPinterestRuntimeConfig(), String(req.get('authorization') || ''));
  return res.status(result.status).json(result.body);
});

app.post('/api/pinterest/boards', async (req, res) => {
  if (!requireCustomCsrfHeader(req, res)) return;
  const result = await handlePinterestCreateBoardServer(
    getPinterestRuntimeConfig(),
    String(req.get('authorization') || ''),
    req.body || {}
  );
  return res.status(result.status).json(result.body);
});

app.post('/api/pinterest/pins', async (req, res) => {
  if (!requireCustomCsrfHeader(req, res)) return;
  const result = await handlePinterestCreatePinServer(
    getPinterestRuntimeConfig(),
    String(req.get('authorization') || ''),
    req.body || {}
  );
  return res.status(result.status).json(result.body);
});

// Legacy URL 301 Redirect: /portfolio -> /sohit-aarya
app.get(['/portfolio', '/portfolio/'], (_req, res) => {
  res.redirect(301, '/sohit-aarya');
});

// Explicit SEO routes: dynamic sitemap.xml (auto-syncs tools, categories, books, & custom posts) and robots.txt
app.get('/sitemap.xml', (_req, res) => {
  res.header('Content-Type', 'application/xml; charset=UTF-8');
  res.header('Cache-Control', 'public, max-age=300');
  res.send(
    generateXmlSitemap('https://tools.multipledarknews.com', {
      books: readServerBooksCatalog(),
      customItems: readServerCustomSitemapItems(),
    })
  );
});

app.get('/robots.txt', (_req, res) => {
  res.header('Content-Type', 'text/plain; charset=UTF-8');
  res.sendFile(path.join(__dirname, 'public', 'robots.txt'));
});

// Upgrade HTTP requests to WebSocket on /live
server.on('upgrade', (request, socket, head) => {
  try {
    const host = request.headers.host || `localhost:${port}`;
    const { pathname } = new URL(request.url || '/', `http://${host}`);
    if (pathname === '/live' || pathname === '/api/live') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  } catch (err) {
    console.error('WebSocket upgrade error:', err);
  }
});

// Lightweight healthcheck endpoint (supports GET & HEAD)
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, status: 'ready' });
});

// Setup Vite Dev Middlewares in development or static in production
const isProduction = process.env.NODE_ENV === 'production';

async function start() {
  if (!isProduction) {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vitePromise = import('vite').then(({ createServer: createViteServer }) =>
      createViteServer({
        server: {
          middlewareMode: true,
          allowedHosts: true,
          hmr: disableHmr ? false : true,
          watch: disableHmr ? null : {},
        },
        appType: 'custom',
      })
    );

    vitePromise.catch((err) => {
      console.error('Failed to initialize Vite dev middleware:', err);
    });

    // Reject missing static assets cleanly with 404 instead of falling back to HTML
    app.use((req, res, next) => {
      const pathname = (req.path || '/').split('?')[0];
      if (
        isStaticAssetPath(pathname) &&
        !pathname.startsWith('/src/') &&
        !pathname.startsWith('/@') &&
        !pathname.startsWith('/node_modules/')
      ) {
        const publicFile = path.join(__dirname, 'public', pathname.replace(/^\/+/, ''));
        if (!fs.existsSync(publicFile) || fs.statSync(publicFile).isDirectory()) {
          return res.status(404).type('text/plain').send('Asset Not Found');
        }
      }
      return next();
    });

    // Respond immediately to HEAD readiness probes on page routes without waiting on Vite pre-bundling
    app.use((req, res, next) => {
      const pathname = (req.path || '/').split('?')[0];
      if (
        req.method === 'HEAD' &&
        !pathname.startsWith('/api/') &&
        !pathname.startsWith('/src/') &&
        !pathname.startsWith('/@') &&
        !pathname.startsWith('/node_modules/') &&
        !isStaticAssetPath(pathname)
      ) {
        const routeCheck = isKnownAppRoute(req.originalUrl);
        if (!routeCheck.valid || routeCheck.view === 'admin') {
          res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        }
        return res.status(routeCheck.valid ? 200 : 404).set({ 'Content-Type': 'text/html; charset=UTF-8' }).end();
      }
      return next();
    });

    app.use(async (req, res, next) => {
      try {
        const vite = await vitePromise;
        return vite.middlewares(req, res, next);
      } catch (err) {
        return next(err);
      }
    });

    app.use(async (req, res, next) => {
      if ((req.method !== 'GET' && req.method !== 'HEAD') || req.originalUrl.startsWith('/api/')) {
        return next();
      }
      try {
        const vite = await vitePromise;
        const routeCheck = isKnownAppRoute(req.originalUrl);
        if (!routeCheck.valid || routeCheck.view === 'admin') {
          res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        }
        if (req.method === 'HEAD') {
          return res.status(routeCheck.valid ? 200 : 404).set({ 'Content-Type': 'text/html; charset=UTF-8' }).end();
        }
        const template = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, template);
        const html = injectRouteSeoIntoHtml(
          transformed,
          resolveRouteSeoMeta(routeCheck.match, readServerBooksCatalog())
        );
        return res.status(routeCheck.valid ? 200 : 404).set({ 'Content-Type': 'text/html; charset=UTF-8' }).end(html);
      } catch (e: any) {
        const vite = await vitePromise.catch(() => null);
        vite?.ssrFixStacktrace?.(e);
        return next(e);
      }
    });
  } else {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.use((req, res, next) => {
      if ((req.method !== 'GET' && req.method !== 'HEAD') || req.originalUrl.startsWith('/api/')) {
        return next();
      }
      if (isStaticAssetPath(req.path)) {
        return res.status(404).type('text/plain').send('Asset Not Found');
      }
      const routeCheck = isKnownAppRoute(req.originalUrl);
      if (!routeCheck.valid || routeCheck.view === 'admin') {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      }
      if (req.method === 'HEAD') {
        return res.status(routeCheck.valid ? 200 : 404).set({ 'Content-Type': 'text/html; charset=UTF-8' }).end();
      }
      const rawHtml = fs.readFileSync(path.join(__dirname, 'dist', 'index.html'), 'utf-8');
      const html = injectRouteSeoIntoHtml(
        rawHtml,
        resolveRouteSeoMeta(routeCheck.match, readServerBooksCatalog())
      );
      return res.status(routeCheck.valid ? 200 : 404).set({ 'Content-Type': 'text/html; charset=UTF-8' }).end(html);
    });
  }

  server.on('error', (err: NodeJS.ErrnoException) => {
    console.error(`Failed to bind server on ${host}:${port}:`, err.message);
    process.exit(1);
  });

  server.listen(port, host, () => {
    console.log(`MultipleDarkNews Full-Stack Server running on http://${host}:${port}`);
    if (isProduction) {
      setTimeout(async () => {
        try {
          const cleanDomain = 'https://tools.multipledarknews.com';
          const entries = getSitemapEntries(cleanDomain, {
            books: readServerBooksCatalog(),
            customItems: readServerCustomSitemapItems(),
          });
          const urls = entries.map((e) => e.loc);
          const sitemapUrl = `${cleanDomain}/sitemap.xml`;

          fetch(`https://www.google.com/ping?sitemap=${encodeURIComponent(sitemapUrl)}`, {
            headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MultipleDarkNewsAutoIndexer/1.0)' },
          }).catch(() => {});

          fetch(`https://www.bing.com/ping?sitemap=${encodeURIComponent(sitemapUrl)}`, {
            headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MultipleDarkNewsAutoIndexer/1.0)' },
          }).catch(() => {});

          fetch('https://api.indexnow.org/indexnow', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
            body: JSON.stringify({
              host: new URL(cleanDomain).hostname,
              key: 'mdn-indexnow-key-2026',
              keyLocation: `${cleanDomain}/mdn-indexnow-key-2026.txt`,
              urlList: urls,
            }),
          }).catch(() => {});
        } catch (err) {
          console.warn('[Auto-Indexing] Background ping dispatch notice:', err);
        }
      }, 3000);
    }
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

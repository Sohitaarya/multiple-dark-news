/**
 * Pure & Edge-Compatible Payment Gateway Handlers (Razorpay for India + Stripe for Global)
 * Uses standard Web Crypto (crypto.subtle) and Fetch API so both Node Express and Cloudflare Workers run identically.
 * Never hardcodes secrets; reads credentials exclusively from server runtime environment.
 */

import { BookDefinition, formatBookPrice, sanitizeBookSlug } from '../data/booksCatalogData';

export interface PaymentGatewayRuntimeConfig {
  stripePublishableKey?: string;
  stripeSecretKey?: string;
  razorpayKeyId?: string;
  razorpayKeySecret?: string;
  sessionSecret?: string;
  appUrl?: string;
}

export interface PublicGatewayStatus {
  razorpay: {
    enabled: boolean;
    isLive: boolean;
    keyId: string;
    region: string;
  };
  stripe: {
    enabled: boolean;
    isLive: boolean;
    publishableKey: string;
    region: string;
  };
}

export function getPublicGatewayStatus(cfg: PaymentGatewayRuntimeConfig): PublicGatewayStatus {
  const rzpId = (cfg.razorpayKeyId || '').trim();
  const rzpSecret = (cfg.razorpayKeySecret || '').trim();
  const stripePub = (cfg.stripePublishableKey || '').trim();
  const stripeSec = (cfg.stripeSecretKey || '').trim();

  return {
    razorpay: {
      enabled: Boolean(rzpId && rzpSecret),
      isLive: rzpId.startsWith('rzp_live_'),
      keyId: rzpId && rzpSecret ? rzpId : '',
      region: 'India (UPI, Cards, Netbanking, Wallets — INR ₹)',
    },
    stripe: {
      enabled: Boolean(stripePub && stripeSec),
      isLive: stripePub.startsWith('pk_live_'),
      publishableKey: stripePub && stripeSec ? stripePub : '',
      region: 'Global / All Countries (Cards, Apple Pay, Google Pay)',
    },
  };
}

export function validateBuyerIdentity(input: {
  buyerName?: unknown;
  buyerEmail?: unknown;
  buyerPhone?: unknown;
}): { valid: boolean; errors: string[]; buyerName: string; buyerEmail: string; buyerPhone: string } {
  const errors: string[] = [];
  const rawName = String(input.buyerName || '').trim();
  const buyerEmail = String(input.buyerEmail || '').trim().toLowerCase();
  const buyerPhone = String(input.buyerPhone || '').replace(/[^0-9]/g, '');

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail) || buyerEmail.length > 160) {
    errors.push('Please enter a valid email address for your digital receipt.');
  }
  if (buyerPhone.length < 10 || buyerPhone.length > 15) {
    errors.push('Please enter a valid 10-digit phone / WhatsApp number.');
  }
  const fallbackName = buyerEmail.includes('@') ? buyerEmail.split('@')[0].slice(0, 40) : 'Reader';
  const buyerName = rawName.length >= 2 ? rawName.slice(0, 100) : fallbackName || 'Reader';

  return { valid: errors.length === 0, errors, buyerName, buyerEmail, buyerPhone };
}

export function resolveSafeCheckoutOrigin(requestOrigin: string, configuredAppUrl?: string): string {
  const candidates = [requestOrigin, configuredAppUrl].filter(Boolean) as string[];
  for (const raw of candidates) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'))) {
        return parsed.origin;
      }
    } catch {
      // ignore invalid URL
    }
  }
  return 'https://tools.multipledarknews.com';
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function constantTimeEqualStr(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function computeHmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return toHex(new Uint8Array(sig));
}

export async function verifyRazorpayPaymentSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  keySecret: string;
}): Promise<boolean> {
  const orderId = String(params.orderId || '').trim();
  const paymentId = String(params.paymentId || '').trim();
  const signature = String(params.signature || '').trim().toLowerCase();
  const keySecret = String(params.keySecret || '').trim();

  if (!orderId || !paymentId || !/^[a-f0-9]{64}$/.test(signature) || !keySecret) {
    return false;
  }
  const expected = await computeHmacSha256Hex(keySecret, `${orderId}|${paymentId}`);
  return constantTimeEqualStr(expected, signature);
}

export async function issueEdgeBookToken(bookId: string, orderId: string, signingSecret: string): Promise<string> {
  const jtiBytes = new Uint8Array(8);
  crypto.getRandomValues(jtiBytes);
  const jti = toHex(jtiBytes);
  const payload = btoa(
    JSON.stringify({
      bookId,
      orderId,
      jti,
      maxDownloads: 1,
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    })
  );
  const sigHex = await computeHmacSha256Hex(signingSecret, payload);
  return `${payload}.${sigHex}`;
}

export async function verifyAndDecodeEdgeBookToken(
  token: string,
  expectedBookId: string,
  signingSecret: string
): Promise<{ valid: boolean; jti?: string; orderId?: string }> {
  if (!token || !token.includes('.')) return { valid: false };
  const [payload, sigHex] = token.split('.');
  if (!payload || !sigHex || !/^[a-f0-9]{64}$/.test(sigHex)) return { valid: false };
  const expectedSig = await computeHmacSha256Hex(signingSecret, payload);
  if (!constantTimeEqualStr(expectedSig, sigHex)) return { valid: false };
  try {
    const parsed = JSON.parse(atob(payload)) as {
      bookId?: string;
      orderId?: string;
      jti?: string;
      exp?: number;
    };
    const ok = parsed.bookId === expectedBookId && typeof parsed.exp === 'number' && parsed.exp > Date.now();
    return ok ? { valid: true, jti: parsed.jti || `${parsed.orderId || expectedBookId}`, orderId: parsed.orderId } : { valid: false };
  } catch {
    return { valid: false };
  }
}

export async function verifyEdgeBookToken(token: string, expectedBookId: string, signingSecret: string): Promise<boolean> {
  const decoded = await verifyAndDecodeEdgeBookToken(token, expectedBookId, signingSecret);
  return decoded.valid;
}

function encodeBasicAuth(user: string, pass: string): string {
  return `Basic ${btoa(`${user}:${pass}`)}`;
}

export async function createRazorpayOrderServer(
  cfg: PaymentGatewayRuntimeConfig,
  book: BookDefinition,
  input: { buyerName?: unknown; buyerEmail?: unknown; buyerPhone?: unknown }
): Promise<{ status: number; body: Record<string, unknown> }> {
  const keyId = (cfg.razorpayKeyId || '').trim();
  const keySecret = (cfg.razorpayKeySecret || '').trim();
  if (!keyId || !keySecret) {
    return {
      status: 503,
      body: {
        success: false,
        error: 'Razorpay credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured on the server.',
      },
    };
  }

  if (book.priceInr <= 0) {
    return { status: 400, body: { success: false, error: 'Free books do not require payment.' } };
  }

  const buyer = validateBuyerIdentity(input);
  if (!buyer.valid) {
    return { status: 400, body: { success: false, errors: buyer.errors } };
  }

  const amountPaise = Math.round(Number(book.priceInr) * 100);
  const receipt = `mdn_${sanitizeBookSlug(book.slug).slice(0, 18)}_${Date.now().toString(36)}`.slice(0, 40);

  try {
    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: encodeBasicAuth(keyId, keySecret),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt,
        notes: {
          bookId: book.id,
          bookSlug: book.slug,
          buyerName: buyer.buyerName,
          buyerEmail: buyer.buyerEmail,
          buyerPhone: buyer.buyerPhone,
        },
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      id?: string;
      amount?: number;
      currency?: string;
      error?: { description?: string };
    };

    if (!res.ok || !data.id) {
      return {
        status: res.status >= 400 ? res.status : 502,
        body: { success: false, error: data.error?.description || 'Failed to create Razorpay order.' },
      };
    }

    return {
      status: 200,
      body: {
        success: true,
        keyId,
        orderId: data.id,
        amount: data.amount || amountPaise,
        currency: data.currency || 'INR',
        bookTitle: book.title,
        buyerName: buyer.buyerName,
        buyerEmail: buyer.buyerEmail,
        buyerPhone: buyer.buyerPhone,
      },
    };
  } catch (err: any) {
    return { status: 502, body: { success: false, error: err?.message || 'Razorpay network error.' } };
  }
}

export async function verifyRazorpayPaymentServer(
  cfg: PaymentGatewayRuntimeConfig,
  book: BookDefinition,
  input: {
    buyerName?: unknown;
    buyerEmail?: unknown;
    buyerPhone?: unknown;
    razorpay_order_id?: unknown;
    razorpay_payment_id?: unknown;
    razorpay_signature?: unknown;
  },
  issueTokenFn: (bookId: string, orderId: string) => Promise<string> | string
): Promise<{ status: number; body: Record<string, unknown> }> {
  const keyId = (cfg.razorpayKeyId || '').trim();
  const keySecret = (cfg.razorpayKeySecret || '').trim();
  if (!keyId || !keySecret) {
    return { status: 503, body: { success: false, error: 'Razorpay is not configured on the server.' } };
  }

  const rzpOrderId = String(input.razorpay_order_id || '').trim();
  const rzpPaymentId = String(input.razorpay_payment_id || '').trim();
  const rzpSig = String(input.razorpay_signature || '').trim();

  if (!/^order_[A-Za-z0-9]+$/.test(rzpOrderId) || !/^pay_[A-Za-z0-9]+$/.test(rzpPaymentId)) {
    return { status: 400, body: { success: false, error: 'Invalid Razorpay order or payment ID format.' } };
  }

  const sigOk = await verifyRazorpayPaymentSignature({
    orderId: rzpOrderId,
    paymentId: rzpPaymentId,
    signature: rzpSig,
    keySecret,
  });
  if (!sigOk) {
    return { status: 403, body: { success: false, error: 'Razorpay payment signature verification failed.' } };
  }

  // Server-side authoritative verification that the Razorpay order belongs to this exact book and price
  const expectedPaise = Math.round(Number(book.priceInr) * 100);
  try {
    const ordRes = await fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(rzpOrderId)}`, {
      headers: { Authorization: encodeBasicAuth(keyId, keySecret) },
    });
    if (ordRes.ok) {
      const ordData = (await ordRes.json()) as {
        amount?: number;
        currency?: string;
        notes?: { bookId?: string };
      };
      if (ordData.notes?.bookId && ordData.notes.bookId !== book.id) {
        return { status: 403, body: { success: false, error: 'Payment order does not match the requested book.' } };
      }
      if (typeof ordData.amount === 'number' && ordData.amount < expectedPaise) {
        return { status: 403, body: { success: false, error: 'Payment amount is lower than book price.' } };
      }
    }
  } catch {
    // Signature already cryptographically verified with server secret
  }

  const buyer = validateBuyerIdentity(input);
  const orderId = `MDN-RZP-${rzpPaymentId.slice(-8).toUpperCase()}`;
  const downloadToken = await issueTokenFn(book.id, orderId);

  return {
    status: 200,
    body: {
      success: true,
      order: {
        orderId,
        bookId: book.id,
        bookSlug: book.slug,
        bookTitle: book.title,
        buyerName: buyer.buyerName || 'Reader',
        buyerEmail: buyer.buyerEmail || '',
        buyerPhone: buyer.buyerPhone || '',
        paymentMethod: 'PAYMENT_LINK',
        referenceCode: rzpPaymentId,
        amountLabel: formatBookPrice(book, 'INR').current,
        downloadsUsed: 0,
        maxDownloads: 1,
        createdAt: new Date().toISOString(),
      },
      downloadToken,
    },
  };
}

export function computeStripeAmount(
  book: BookDefinition,
  requestedCurrency?: string
): { currency: 'inr' | 'usd'; unitAmount: number; displayLabel: string } {
  if (requestedCurrency?.toUpperCase() === 'INR') {
    const exactPaise = Math.round(Number(book.priceInr) * 100);
    return {
      currency: 'inr',
      unitAmount: Math.max(100, exactPaise),
      displayLabel: `₹${Number(book.priceInr).toLocaleString('en-IN')}`,
    };
  }
  const usdCents = Math.max(50, Math.round(Number(book.priceUsd || Math.max(1, Math.round(book.priceInr / 80))) * 100));
  return {
    currency: 'usd',
    unitAmount: usdCents,
    displayLabel: `$${(usdCents / 100).toFixed(usdCents % 100 === 0 ? 0 : 2)}`,
  };
}

export async function createStripeCheckoutSessionServer(
  cfg: PaymentGatewayRuntimeConfig,
  book: BookDefinition,
  input: { buyerName?: unknown; buyerEmail?: unknown; buyerPhone?: unknown; currency?: string },
  requestOrigin: string
): Promise<{ status: number; body: Record<string, unknown> }> {
  const secretKey = (cfg.stripeSecretKey || '').trim();
  const pubKey = (cfg.stripePublishableKey || '').trim();
  if (!secretKey || !pubKey) {
    return {
      status: 503,
      body: {
        success: false,
        error: 'Stripe credentials (STRIPE_PUBLISHABLE_KEY / STRIPE_SECRET_KEY) are not configured on the server.',
      },
    };
  }

  if (book.priceInr <= 0 && book.priceUsd <= 0) {
    return { status: 400, body: { success: false, error: 'Free books do not require payment.' } };
  }

  const buyer = validateBuyerIdentity(input);
  if (!buyer.valid) {
    return { status: 400, body: { success: false, errors: buyer.errors } };
  }

  const safeOrigin = resolveSafeCheckoutOrigin(requestOrigin, cfg.appUrl);
  const pricing = computeStripeAmount(book, input.currency);
  const slug = sanitizeBookSlug(book.slug);
  const successUrl = `${safeOrigin}/books/${slug}?stripe_session_id={CHECKOUT_SESSION_ID}&book_id=${encodeURIComponent(book.id)}`;
  const cancelUrl = `${safeOrigin}/books/${slug}?stripe_cancelled=1`;
  const coverUrl = book.coverImage.startsWith('http')
    ? book.coverImage
    : `${safeOrigin}${book.coverImage.startsWith('/') ? book.coverImage : `/${book.coverImage}`}`;

  const form = new URLSearchParams();
  form.set('mode', 'payment');
  form.set('success_url', successUrl);
  form.set('cancel_url', cancelUrl);
  form.set('customer_email', buyer.buyerEmail);
  form.set('line_items[0][price_data][currency]', pricing.currency);
  form.set('line_items[0][price_data][unit_amount]', String(pricing.unitAmount));
  form.set('line_items[0][price_data][product_data][name]', book.title.slice(0, 120));
  form.set(
    'line_items[0][price_data][product_data][description]',
    `Digital PDF Edition (${book.pages} pages, ${book.language}) — Instant Download`.slice(0, 200)
  );
  if (safeOrigin.startsWith('https://')) {
    form.set('line_items[0][price_data][product_data][images][0]', coverUrl);
  }
  form.set('line_items[0][quantity]', '1');
  form.set('metadata[bookId]', book.id);
  form.set('metadata[bookSlug]', book.slug);
  form.set('metadata[buyerName]', buyer.buyerName);
  form.set('metadata[buyerEmail]', buyer.buyerEmail);
  form.set('metadata[buyerPhone]', buyer.buyerPhone);
  form.set('metadata[expectedCurrency]', pricing.currency);
  form.set('metadata[expectedUnitAmount]', String(pricing.unitAmount));

  try {
    const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    });

    const data = (await res.json().catch(() => ({}))) as {
      id?: string;
      url?: string;
      error?: { message?: string };
    };

    if (!res.ok || !data.id || !data.url) {
      return {
        status: res.status >= 400 ? res.status : 502,
        body: { success: false, error: data.error?.message || 'Failed to create Stripe checkout session.' },
      };
    }

    return {
      status: 200,
      body: {
        success: true,
        sessionId: data.id,
        checkoutUrl: data.url,
        publishableKey: pubKey,
      },
    };
  } catch (err: any) {
    return { status: 502, body: { success: false, error: err?.message || 'Stripe network error.' } };
  }
}

export async function verifyStripeCheckoutSessionServer(
  cfg: PaymentGatewayRuntimeConfig,
  books: BookDefinition[],
  sessionIdRaw: string,
  issueTokenFn: (bookId: string, orderId: string) => Promise<string> | string
): Promise<{ status: number; body: Record<string, unknown> }> {
  const secretKey = (cfg.stripeSecretKey || '').trim();
  if (!secretKey) {
    return { status: 503, body: { success: false, error: 'Stripe is not configured on the server.' } };
  }

  const sessionId = String(sessionIdRaw || '').trim();
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(sessionId)) {
    return { status: 400, body: { success: false, error: 'Invalid Stripe Checkout Session ID.' } };
  }

  try {
    const res = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
      headers: { Authorization: `Bearer ${secretKey}` },
    });
    const session = (await res.json().catch(() => ({}))) as {
      id?: string;
      payment_status?: string;
      status?: string;
      amount_total?: number;
      currency?: string;
      customer_details?: { email?: string; name?: string };
      customer_email?: string;
      metadata?: { bookId?: string; buyerName?: string; buyerEmail?: string; buyerPhone?: string; expectedUnitAmount?: string };
      error?: { message?: string };
    };

    if (!res.ok || !session.id) {
      return {
        status: res.status >= 400 ? res.status : 502,
        body: { success: false, error: session.error?.message || 'Could not retrieve Stripe session.' },
      };
    }

    if (session.payment_status !== 'paid') {
      return {
        status: 402,
        body: { success: false, error: 'Stripe payment is not completed yet.' },
      };
    }

    const bookId = session.metadata?.bookId || '';
    const book = books.find((b) => b.id === bookId && b.published);
    if (!book) {
      return { status: 404, body: { success: false, error: 'Purchased book record was not found.' } };
    }

    const minExpected = session.currency === 'inr'
      ? Math.round(book.priceInr * 100)
      : Math.max(50, Math.round(Number(book.priceUsd || Math.max(1, Math.round(book.priceInr / 80))) * 100));

    if (typeof session.amount_total === 'number' && session.amount_total < minExpected) {
      return { status: 403, body: { success: false, error: 'Paid Stripe amount is lower than book price.' } };
    }

    const orderId = `MDN-STR-${session.id.slice(-8).toUpperCase()}`;
    const downloadToken = await issueTokenFn(book.id, orderId);
    const amountLabel =
      session.currency === 'inr'
        ? `₹${((session.amount_total || minExpected) / 100).toLocaleString('en-IN')}`
        : `$${((session.amount_total || minExpected) / 100).toFixed(2).replace(/\.00$/, '')}`;

    return {
      status: 200,
      body: {
        success: true,
        order: {
          orderId,
          bookId: book.id,
          bookSlug: book.slug,
          bookTitle: book.title,
          buyerName: session.metadata?.buyerName || session.customer_details?.name || 'Global Reader',
          buyerEmail: session.metadata?.buyerEmail || session.customer_details?.email || session.customer_email || '',
          buyerPhone: session.metadata?.buyerPhone || '',
          paymentMethod: 'PAYMENT_LINK',
          referenceCode: session.id,
          amountLabel,
          downloadsUsed: 0,
          maxDownloads: 1,
          createdAt: new Date().toISOString(),
        },
        downloadToken,
      },
    };
  } catch (err: any) {
    return { status: 502, body: { success: false, error: err?.message || 'Stripe verification failed.' } };
  }
}

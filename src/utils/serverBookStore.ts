/**
 * Server-side persistence & security helpers for Digital PDF Books & Auto-Updating Sitemaps
 * Used strictly in Node/Express (server.ts).
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  BUILTIN_BOOKS_CATALOG,
  BookDefinition,
  BookOrderRecord,
  DEFAULT_SELLER_CONFIG,
  DownloadSupportClaim,
  SellerPaymentConfig,
  sanitizeBookSlug,
} from '../data/booksCatalogData';
import { CustomSitemapItem, normalizeSitemapPath } from '../services/dynamicSitemapStore';

const DATA_ROOT = path.resolve(process.cwd(), '.data');
const PDF_DIR = path.resolve(DATA_ROOT, 'books-pdfs');
const BOOKS_JSON_PATH = path.resolve(DATA_ROOT, 'books-store.json');
const SELLER_JSON_PATH = path.resolve(DATA_ROOT, 'seller-config.json');
const SITEMAP_JSON_PATH = path.resolve(DATA_ROOT, 'custom-sitemap.json');
const ADMIN_JSON_PATH = path.resolve(DATA_ROOT, 'admin-auth.json');
const CONSUMED_TOKENS_JSON_PATH = path.resolve(DATA_ROOT, 'consumed-tokens.json');
const ORDERS_JSON_PATH = path.resolve(DATA_ROOT, 'book-orders.json');
const CLAIMS_JSON_PATH = path.resolve(DATA_ROOT, 'download-claims.json');

let runtimeSigningSecret: string | null = null;
function getSigningSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16) {
    return process.env.SESSION_SECRET.trim();
  }
  if (!runtimeSigningSecret) {
    runtimeSigningSecret = crypto.randomBytes(32).toString('hex');
  }
  return runtimeSigningSecret;
}

function ensureDataDirs(): void {
  fs.mkdirSync(DATA_ROOT, { recursive: true });
  fs.mkdirSync(PDF_DIR, { recursive: true });
}

function resolveSafePdfPath(bookId: string): string {
  const safeId = sanitizeBookSlug(bookId);
  if (!safeId) throw new Error('Invalid book identifier.');
  const candidate = path.resolve(PDF_DIR, `${safeId}.pdf`);
  if (!candidate.startsWith(PDF_DIR + path.sep)) {
    throw new Error('Blocked unsafe PDF file path.');
  }
  return candidate;
}

function readJsonSafe<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonSafe(filePath: string, data: unknown): void {
  ensureDataDirs();
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

// ==========================================
// SERVER-SIDE ADMIN AUTH (scrypt + HMAC Bearer)
// ==========================================
interface StoredAdminRecord {
  saltHex: string;
  hashHex: string;
  claimedAt: string;
}

function scryptHashPassword(password: string, saltHex: string): string {
  return crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), 64).toString('hex');
}

function timingSafeHexEqual(aHex: string, bHex: string): boolean {
  const a = Buffer.from(aHex, 'hex');
  const b = Buffer.from(bHex, 'hex');
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

export function getServerAdminAuthStatus(): {
  hasEnvPasskey: boolean;
  isClaimed: boolean;
} {
  const hasEnvPasskey = Boolean(process.env.ADMIN_PASSKEY && process.env.ADMIN_PASSKEY.trim().length >= 6);
  const stored = readJsonSafe<StoredAdminRecord | null>(ADMIN_JSON_PATH, null);
  return {
    hasEnvPasskey,
    isClaimed: hasEnvPasskey || Boolean(stored?.hashHex),
  };
}

export function claimServerAdminPasskey(passkey: string): { success: boolean; token?: string; error?: string } {
  const status = getServerAdminAuthStatus();
  if (status.isClaimed) {
    return { success: false, error: 'Admin passkey is already claimed or configured via server environment.' };
  }
  const clean = String(passkey || '').trim();
  if (clean.length < 6) {
    return { success: false, error: 'Passkey must be at least 6 characters.' };
  }
  const saltHex = crypto.randomBytes(16).toString('hex');
  const hashHex = scryptHashPassword(clean, saltHex);
  writeJsonSafe(ADMIN_JSON_PATH, { saltHex, hashHex, claimedAt: new Date().toISOString() });
  return { success: true, token: issueAdminBearerToken() };
}

export function loginServerAdminPasskey(passkey: string): { success: boolean; token?: string; error?: string } {
  const clean = String(passkey || '').trim();
  if (!clean) return { success: false, error: 'Passkey is required.' };

  const envKey = (process.env.ADMIN_PASSKEY || '').trim();
  if (envKey.length >= 6) {
    const salt = crypto.randomBytes(16).toString('hex');
    const a = scryptHashPassword(clean, salt);
    const b = scryptHashPassword(envKey, salt);
    if (timingSafeHexEqual(a, b)) {
      return { success: true, token: issueAdminBearerToken() };
    }
    return { success: false, error: 'Invalid admin passkey.' };
  }

  const stored = readJsonSafe<StoredAdminRecord | null>(ADMIN_JSON_PATH, null);
  if (!stored) {
    return { success: false, error: 'Admin passkey has not been claimed yet. Claim it first.' };
  }
  const candidate = scryptHashPassword(clean, stored.saltHex);
  if (timingSafeHexEqual(candidate, stored.hashHex)) {
    return { success: true, token: issueAdminBearerToken() };
  }
  return { success: false, error: 'Invalid admin passkey.' };
}

export function issueAdminBearerToken(): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'admin',
      exp: Date.now() + 24 * 60 * 60 * 1000,
      jti: crypto.randomBytes(8).toString('hex'),
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyAdminBearerHeader(authHeader?: string): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice(7).trim();
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;
  const expected = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as { role?: string; exp?: number };
    return parsed.role === 'admin' && typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

// ==========================================
// SERVER BOOK CATALOG + PDF BINARY STORAGE
// ==========================================
interface StoredBooksFile {
  custom: BookDefinition[];
  deletedIds: string[];
}

export function readServerBooksCatalog(): BookDefinition[] {
  const state = readJsonSafe<StoredBooksFile>(BOOKS_JSON_PATH, { custom: [], deletedIds: [] });
  const deleted = new Set(state.deletedIds || []);
  const byId = new Map<string, BookDefinition>();
  for (const b of BUILTIN_BOOKS_CATALOG) {
    if (!deleted.has(b.id)) byId.set(b.id, b);
  }
  for (const c of state.custom || []) {
    if (!deleted.has(c.id)) byId.set(c.id, c);
  }
  return Array.from(byId.values()).map((b) => {
    try {
      const pdfPath = resolveSafePdfPath(b.id);
      if (fs.existsSync(pdfPath)) {
        return { ...b, hasUploadedPdf: true };
      }
    } catch {
      // ignore
    }
    return b;
  });
}

export function upsertServerBook(book: BookDefinition): BookDefinition[] {
  const state = readJsonSafe<StoredBooksFile>(BOOKS_JSON_PATH, { custom: [], deletedIds: [] });
  const normalized: BookDefinition = {
    ...book,
    id: book.id || `book-${sanitizeBookSlug(book.slug || book.title)}`,
    slug: sanitizeBookSlug(book.slug || book.title),
    updatedAt: new Date().toISOString().split('T')[0],
  };
  const custom = state.custom || [];
  const idx = custom.findIndex((b) => b.id === normalized.id || b.slug === normalized.slug);
  const nextCustom = idx >= 0 ? custom.map((b, i) => (i === idx ? normalized : b)) : [normalized, ...custom];
  const nextDeleted = (state.deletedIds || []).filter((id) => id !== normalized.id);
  writeJsonSafe(BOOKS_JSON_PATH, { custom: nextCustom, deletedIds: nextDeleted });
  return readServerBooksCatalog();
}

export function deleteServerBook(bookId: string): BookDefinition[] {
  const state = readJsonSafe<StoredBooksFile>(BOOKS_JSON_PATH, { custom: [], deletedIds: [] });
  const nextCustom = (state.custom || []).filter((b) => b.id !== bookId);
  const nextDeleted = Array.from(new Set([...(state.deletedIds || []), bookId]));
  writeJsonSafe(BOOKS_JSON_PATH, { custom: nextCustom, deletedIds: nextDeleted });
  try {
    const pdfPath = resolveSafePdfPath(bookId);
    if (fs.existsSync(pdfPath)) fs.unlinkSync(pdfPath);
  } catch {
    // ignore
  }
  return readServerBooksCatalog();
}

export function saveServerBookPdfBytes(bookId: string, bytes: Buffer): void {
  ensureDataDirs();
  // Verify %PDF- header
  if (bytes.length < 16 || bytes.subarray(0, 5).toString('ascii') !== '%PDF-') {
    throw new Error('Invalid PDF file: file header must begin with %PDF-.');
  }
  if (bytes.length > 35 * 1024 * 1024) {
    throw new Error('PDF exceeds 35 MB server upload limit.');
  }
  const dest = resolveSafePdfPath(bookId);
  fs.writeFileSync(dest, bytes);
}

export function readServerBookPdfBytes(bookId: string): Buffer | null {
  try {
    const target = resolveSafePdfPath(bookId);
    if (!fs.existsSync(target)) return null;
    return fs.readFileSync(target);
  } catch {
    return null;
  }
}

// ==========================================
// SELLER PAYMENT CONFIG & ORDER DOWNLOAD TOKENS
// ==========================================
interface StoredSellerFile extends SellerPaymentConfig {
  accessCodeSalt?: string;
  accessCodeHash?: string;
}

export function readServerSellerConfigPublic(): SellerPaymentConfig {
  const stored = readJsonSafe<StoredSellerFile>(SELLER_JSON_PATH, DEFAULT_SELLER_CONFIG);
  return {
    payeeName: stored.payeeName || DEFAULT_SELLER_CONFIG.payeeName,
    upiId: stored.upiId || DEFAULT_SELLER_CONFIG.upiId || '',
    upiQrImageUrl: stored.upiQrImageUrl || DEFAULT_SELLER_CONFIG.upiQrImageUrl || '',
    globalPaymentLink: stored.globalPaymentLink || '',
    whatsappNumber: stored.whatsappNumber || '',
    supportEmail: stored.supportEmail || DEFAULT_SELLER_CONFIG.supportEmail,
    hasAccessCode: Boolean(stored.accessCodeHash),
  };
}

export function saveServerSellerConfig(cfg: SellerPaymentConfig, newAccessCode?: string): SellerPaymentConfig {
  const prev = readJsonSafe<StoredSellerFile>(SELLER_JSON_PATH, DEFAULT_SELLER_CONFIG);
  const next: StoredSellerFile = {
    payeeName: (cfg.payeeName || '').trim() || DEFAULT_SELLER_CONFIG.payeeName,
    upiId: (cfg.upiId || '').trim(),
    upiQrImageUrl: (cfg.upiQrImageUrl || '').trim() || DEFAULT_SELLER_CONFIG.upiQrImageUrl,
    globalPaymentLink: (cfg.globalPaymentLink || '').trim(),
    whatsappNumber: (cfg.whatsappNumber || '').replace(/[^0-9]/g, ''),
    supportEmail: (cfg.supportEmail || '').trim() || DEFAULT_SELLER_CONFIG.supportEmail,
    accessCodeSalt: prev.accessCodeSalt,
    accessCodeHash: prev.accessCodeHash,
  };

  if (typeof newAccessCode === 'string') {
    const trimmed = newAccessCode.trim();
    if (trimmed === '') {
      delete next.accessCodeSalt;
      delete next.accessCodeHash;
    } else {
      const salt = crypto.randomBytes(16).toString('hex');
      next.accessCodeSalt = salt;
      next.accessCodeHash = scryptHashPassword(trimmed, salt);
    }
  }

  writeJsonSafe(SELLER_JSON_PATH, next);
  return readServerSellerConfigPublic();
}

export function verifyServerBookAccessCode(candidate: string): boolean {
  const stored = readJsonSafe<StoredSellerFile>(SELLER_JSON_PATH, DEFAULT_SELLER_CONFIG);
  if (!stored.accessCodeHash || !stored.accessCodeSalt) return false;
  const computed = scryptHashPassword(String(candidate || '').trim(), stored.accessCodeSalt);
  return timingSafeHexEqual(computed, stored.accessCodeHash);
}

export function issueBookDownloadToken(bookId: string, orderId: string): string {
  const jti = crypto.randomBytes(12).toString('hex');
  const payload = Buffer.from(
    JSON.stringify({
      bookId,
      orderId,
      jti,
      maxDownloads: 1,
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyBookDownloadToken(token: string, expectedBookId: string): boolean {
  return decodeServerDownloadToken(token, expectedBookId).valid;
}

function decodeServerDownloadToken(
  token: string,
  expectedBookId: string
): { valid: boolean; jti?: string; orderId?: string } {
  const [payload, sig] = String(token || '').split('.');
  if (!payload || !sig) return { valid: false };
  const expected = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { valid: false };
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      bookId?: string;
      orderId?: string;
      jti?: string;
      exp?: number;
    };
    const ok = parsed.bookId === expectedBookId && typeof parsed.exp === 'number' && parsed.exp > Date.now();
    return ok ? { valid: true, jti: parsed.jti || parsed.orderId || expectedBookId, orderId: parsed.orderId } : { valid: false };
  } catch {
    return { valid: false };
  }
}

export function consumeServerBookDownloadToken(
  token: string,
  expectedBookId: string
): { allowed: boolean; reason?: 'INVALID' | 'LIMIT_REACHED'; orderId?: string } {
  const decoded = decodeServerDownloadToken(token, expectedBookId);
  if (!decoded.valid || !decoded.jti) {
    return { allowed: false, reason: 'INVALID' };
  }
  const usedMap = readJsonSafe<Record<string, { orderId?: string; bookId: string; consumedAt: string }>>(
    CONSUMED_TOKENS_JSON_PATH,
    {}
  );
  if (usedMap[decoded.jti]) {
    return { allowed: false, reason: 'LIMIT_REACHED', orderId: decoded.orderId };
  }
  usedMap[decoded.jti] = {
    orderId: decoded.orderId,
    bookId: expectedBookId,
    consumedAt: new Date().toISOString(),
  };
  writeJsonSafe(CONSUMED_TOKENS_JSON_PATH, usedMap);
  if (decoded.orderId) {
    incrementServerOrderDownloadCount(decoded.orderId);
  }
  return { allowed: true, orderId: decoded.orderId };
}

// ==========================================
// SERVER ORDERS & FAILED-DOWNLOAD CLAIMS (ADMIN)
// ==========================================
export function readServerBookOrders(): BookOrderRecord[] {
  return readJsonSafe<BookOrderRecord[]>(ORDERS_JSON_PATH, []);
}

export function recordServerBookOrder(order: BookOrderRecord): BookOrderRecord[] {
  const orders = readServerBookOrders();
  const normalized: BookOrderRecord = {
    ...order,
    downloadsUsed: order.downloadsUsed ?? 0,
    maxDownloads: order.maxDownloads ?? 1,
  };
  const next = [normalized, ...orders.filter((o) => o.orderId !== normalized.orderId)].slice(0, 200);
  writeJsonSafe(ORDERS_JSON_PATH, next);
  return next;
}

export function incrementServerOrderDownloadCount(orderId: string): void {
  const orders = readServerBookOrders();
  let changed = false;
  const next = orders.map((o) => {
    if (o.orderId === orderId) {
      changed = true;
      return { ...o, downloadsUsed: (o.downloadsUsed || 0) + 1, maxDownloads: o.maxDownloads || 1 };
    }
    return o;
  });
  if (changed) writeJsonSafe(ORDERS_JSON_PATH, next);
}

export function readServerSupportClaims(): DownloadSupportClaim[] {
  return readJsonSafe<DownloadSupportClaim[]>(CLAIMS_JSON_PATH, []);
}

export function addServerSupportClaim(claim: DownloadSupportClaim): DownloadSupportClaim[] {
  const claims = readServerSupportClaims();
  const next = [claim, ...claims.filter((c) => c.claimId !== claim.claimId)].slice(0, 200);
  writeJsonSafe(CLAIMS_JSON_PATH, next);
  return next;
}

export function resolveServerSupportClaim(
  claimId: string,
  recoveryDownloadUrl?: string
): DownloadSupportClaim | null {
  const claims = readServerSupportClaims();
  let target: DownloadSupportClaim | null = null;
  const next = claims.map((c) => {
    if (c.claimId === claimId) {
      target = {
        ...c,
        status: 'resolved',
        recoveryDownloadUrl: recoveryDownloadUrl || c.recoveryDownloadUrl,
        resolvedAt: new Date().toISOString(),
      };
      return target;
    }
    return c;
  });
  if (target) writeJsonSafe(CLAIMS_JSON_PATH, next);
  return target;
}

// ==========================================
// DYNAMIC CUSTOM SITEMAP ENTRIES (SERVER DISK)
// ==========================================
export function readServerCustomSitemapItems(): CustomSitemapItem[] {
  return readJsonSafe<CustomSitemapItem[]>(SITEMAP_JSON_PATH, []);
}

export function upsertServerCustomSitemapItem(
  item: Omit<CustomSitemapItem, 'id' | 'lastmod'> & { id?: string; lastmod?: string }
): CustomSitemapItem[] {
  const items = readServerCustomSitemapItems();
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
  const idx = items.findIndex((i) => i.id === entry.id || i.path === entry.path);
  const next = idx >= 0 ? items.map((i, k) => (k === idx ? entry : i)) : [entry, ...items];
  writeJsonSafe(SITEMAP_JSON_PATH, next);
  return next;
}

export function deleteServerCustomSitemapItem(id: string): CustomSitemapItem[] {
  const items = readServerCustomSitemapItems();
  const next = items.filter((i) => i.id !== id);
  writeJsonSafe(SITEMAP_JSON_PATH, next);
  return next;
}

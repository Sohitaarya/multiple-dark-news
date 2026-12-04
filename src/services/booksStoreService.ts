/**
 * MultipleDarkNews — Paid Digital PDF Books Persistence & Delivery Service
 * Manages catalog books, uploaded binary PDF files in IndexedDB, seller payment settings, and purchase receipts.
 */

import {
  BUILTIN_BOOKS_CATALOG,
  BookDefinition,
  BookOrderRecord,
  DEFAULT_SELLER_CONFIG,
  DownloadSupportClaim,
  PaymentMethodKind,
  SellerPaymentConfig,
  sanitizeBookSlug,
} from '../data/booksCatalogData';
import { sha256 } from './adminAuthService';
import { upsertLocalCustomSitemapItem } from './dynamicSitemapStore';

const BOOKS_OVERRIDE_KEY = 'mdn_books_catalog_custom_v1';
const BOOKS_DELETED_KEY = 'mdn_books_deleted_ids_v1';
const SELLER_CONFIG_KEY = 'mdn_books_seller_config_v1';
const ACCESS_CODE_HASH_KEY = 'mdn_books_access_code_hash_v1';
const BOOK_ORDERS_KEY = 'mdn_books_orders_v1';
const SUPPORT_CLAIMS_KEY = 'mdn_books_support_claims_v1';

const IDB_NAME = 'mdn_pdf_books_db';
const IDB_STORE = 'pdf_blobs';

function openPdfDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveUploadedPdfBlob(bookId: string, bytes: Uint8Array): Promise<boolean> {
  const db = await openPdfDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(bytes, bookId);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function getUploadedPdfBlob(bookId: string): Promise<Uint8Array | null> {
  const db = await openPdfDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(bookId);
      req.onsuccess = () => {
        const val = req.result;
        if (val instanceof Uint8Array) resolve(val);
        else if (val instanceof ArrayBuffer) resolve(new Uint8Array(val));
        else resolve(null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function deleteUploadedPdfBlob(bookId: string): Promise<void> {
  const db = await openPdfDb();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(bookId);
  } catch {
    // ignore
  }
}

export function getBooksCatalog(): BookDefinition[] {
  if (typeof window === 'undefined') return BUILTIN_BOOKS_CATALOG;
  try {
    const rawCustom = localStorage.getItem(BOOKS_OVERRIDE_KEY);
    const rawDeleted = localStorage.getItem(BOOKS_DELETED_KEY);
    const customList: BookDefinition[] = rawCustom ? JSON.parse(rawCustom) : [];
    const deletedSet = new Set<string>(rawDeleted ? JSON.parse(rawDeleted) : []);

    const byId = new Map<string, BookDefinition>();
    for (const b of BUILTIN_BOOKS_CATALOG) {
      if (!deletedSet.has(b.id)) {
        byId.set(b.id, b);
      }
    }
    for (const c of customList) {
      if (!deletedSet.has(c.id)) {
        byId.set(c.id, c);
      }
    }
    return Array.from(byId.values());
  } catch {
    return BUILTIN_BOOKS_CATALOG;
  }
}

export function saveCustomBook(book: BookDefinition): BookDefinition[] {
  const cleanSlug = sanitizeBookSlug(book.slug || book.title);
  const normalized: BookDefinition = {
    ...book,
    slug: cleanSlug,
    updatedAt: new Date().toISOString().split('T')[0],
  };

  if (typeof window !== 'undefined') {
    try {
      const rawCustom = localStorage.getItem(BOOKS_OVERRIDE_KEY);
      const customList: BookDefinition[] = rawCustom ? JSON.parse(rawCustom) : [];
      const idx = customList.findIndex((b) => b.id === normalized.id || b.slug === normalized.slug);
      const nextCustom =
        idx >= 0 ? customList.map((b, i) => (i === idx ? normalized : b)) : [normalized, ...customList];
      localStorage.setItem(BOOKS_OVERRIDE_KEY, JSON.stringify(nextCustom));

      // Remove from deleted set if re-added
      const rawDeleted = localStorage.getItem(BOOKS_DELETED_KEY);
      if (rawDeleted) {
        const deleted = (JSON.parse(rawDeleted) as string[]).filter((id) => id !== normalized.id);
        localStorage.setItem(BOOKS_DELETED_KEY, JSON.stringify(deleted));
      }

      if (normalized.published) {
        upsertLocalCustomSitemapItem({
          path: `/books/${normalized.slug}`,
          name: `${normalized.title} (PDF Book)`,
          category: 'books',
          changefreq: 'weekly',
          priority: '0.9',
        });
      }
    } catch {
      // ignore storage errors
    }
  }

  return getBooksCatalog();
}

export function deleteCustomBook(bookId: string): BookDefinition[] {
  if (typeof window !== 'undefined') {
    try {
      const rawCustom = localStorage.getItem(BOOKS_OVERRIDE_KEY);
      const customList: BookDefinition[] = rawCustom ? JSON.parse(rawCustom) : [];
      const nextCustom = customList.filter((b) => b.id !== bookId);
      localStorage.setItem(BOOKS_OVERRIDE_KEY, JSON.stringify(nextCustom));

      if (BUILTIN_BOOKS_CATALOG.some((b) => b.id === bookId)) {
        const rawDeleted = localStorage.getItem(BOOKS_DELETED_KEY);
        const deleted: string[] = rawDeleted ? JSON.parse(rawDeleted) : [];
        if (!deleted.includes(bookId)) {
          deleted.push(bookId);
          localStorage.setItem(BOOKS_DELETED_KEY, JSON.stringify(deleted));
        }
      }
      deleteUploadedPdfBlob(bookId);
    } catch {
      // ignore
    }
  }
  return getBooksCatalog();
}

export function getSellerPaymentConfig(): SellerPaymentConfig {
  if (typeof window === 'undefined') return DEFAULT_SELLER_CONFIG;
  try {
    const raw = localStorage.getItem(SELLER_CONFIG_KEY);
    const hasAccessCode = Boolean(localStorage.getItem(ACCESS_CODE_HASH_KEY));
    if (!raw) return { ...DEFAULT_SELLER_CONFIG, hasAccessCode };
    const parsed = JSON.parse(raw) as Partial<SellerPaymentConfig>;
    const cleanQr =
      parsed.upiQrImageUrl && !parsed.upiQrImageUrl.includes('AccountQRCodeBank_Of_Baroda')
        ? parsed.upiQrImageUrl
        : DEFAULT_SELLER_CONFIG.upiQrImageUrl;
    const cleanPayee =
      parsed.payeeName && parsed.payeeName !== 'Sohit Kumar'
        ? parsed.payeeName
        : DEFAULT_SELLER_CONFIG.payeeName;
    return {
      ...DEFAULT_SELLER_CONFIG,
      ...parsed,
      upiQrImageUrl: cleanQr,
      payeeName: cleanPayee,
      hasAccessCode,
    };
  } catch {
    return DEFAULT_SELLER_CONFIG;
  }
}

export async function saveSellerPaymentConfig(
  cfg: SellerPaymentConfig,
  newAccessCode?: string
): Promise<SellerPaymentConfig> {
  if (typeof window !== 'undefined') {
    try {
      const clean: SellerPaymentConfig = {
        payeeName: cfg.payeeName.trim() || DEFAULT_SELLER_CONFIG.payeeName,
        upiId: cfg.upiId.trim(),
        upiQrImageUrl: cfg.upiQrImageUrl?.trim() || DEFAULT_SELLER_CONFIG.upiQrImageUrl,
        globalPaymentLink: cfg.globalPaymentLink.trim(),
        whatsappNumber: cfg.whatsappNumber.replace(/[^0-9]/g, ''),
        supportEmail: cfg.supportEmail.trim() || DEFAULT_SELLER_CONFIG.supportEmail,
      };
      localStorage.setItem(SELLER_CONFIG_KEY, JSON.stringify(clean));

      if (typeof newAccessCode === 'string') {
        const trimmed = newAccessCode.trim();
        if (trimmed === '') {
          localStorage.removeItem(ACCESS_CODE_HASH_KEY);
        } else {
          const hash = await sha256(trimmed);
          localStorage.setItem(ACCESS_CODE_HASH_KEY, hash);
        }
      }
    } catch {
      // ignore
    }
  }
  return getSellerPaymentConfig();
}

export async function verifySellerAccessCode(candidateCode: string): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  try {
    const storedHash = localStorage.getItem(ACCESS_CODE_HASH_KEY);
    if (!storedHash) return false;
    const candidateHash = await sha256(candidateCode);
    return candidateHash === storedHash;
  } catch {
    return false;
  }
}

export function getBookOrders(): BookOrderRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(BOOK_ORDERS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function getActiveOrderForBook(bookId: string): BookOrderRecord | undefined {
  const orders = getBookOrders();
  return orders.find((o) => o.bookId === bookId && (o.downloadsUsed || 0) < (o.maxDownloads || 1));
}

export function isBookUnlocked(bookId: string): boolean {
  return Boolean(getActiveOrderForBook(bookId));
}

export function recordBookOrder(input: {
  orderId?: string;
  book: BookDefinition;
  buyerName: string;
  buyerEmail: string;
  buyerPhone?: string;
  paymentMethod: PaymentMethodKind;
  referenceCode: string;
  amountLabel: string;
  downloadsUsed?: number;
  maxDownloads?: number;
  downloadToken?: string;
}): BookOrderRecord {
  const record: BookOrderRecord = {
    orderId: input.orderId || `MDN-BK-${Date.now().toString(36).toUpperCase()}`,
    bookId: input.book.id,
    bookSlug: input.book.slug,
    bookTitle: input.book.title,
    buyerName: input.buyerName,
    buyerEmail: input.buyerEmail,
    buyerPhone: input.buyerPhone || '',
    paymentMethod: input.paymentMethod,
    referenceCode: input.referenceCode,
    amountLabel: input.amountLabel,
    downloadsUsed: input.downloadsUsed ?? 0,
    maxDownloads: input.maxDownloads ?? 1,
    downloadToken: input.downloadToken,
    createdAt: new Date().toISOString(),
  };

  if (typeof window !== 'undefined') {
    try {
      const existing = getBookOrders();
      const updated = [record, ...existing.filter((o) => o.orderId !== record.orderId)].slice(0, 50);
      localStorage.setItem(BOOK_ORDERS_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }
  }
  return record;
}

export function markBookOrderDownloaded(orderIdOrBookId: string): BookOrderRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const existing = getBookOrders();
    let updatedFirst = false;
    const next = existing.map((o) => {
      if (!updatedFirst && (o.orderId === orderIdOrBookId || o.bookId === orderIdOrBookId)) {
        updatedFirst = true;
        return {
          ...o,
          downloadsUsed: Math.max(1, (o.downloadsUsed || 0) + 1),
          maxDownloads: o.maxDownloads || 1,
          downloadToken: undefined,
        };
      }
      return o;
    });
    localStorage.setItem(BOOK_ORDERS_KEY, JSON.stringify(next));
    return next;
  } catch {
    return getBookOrders();
  }
}

export function getLocalSupportClaims(): DownloadSupportClaim[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SUPPORT_CLAIMS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveLocalSupportClaim(claim: DownloadSupportClaim): DownloadSupportClaim[] {
  if (typeof window === 'undefined') return [];
  try {
    const existing = getLocalSupportClaims();
    const next = [claim, ...existing.filter((c) => c.claimId !== claim.claimId)].slice(0, 100);
    localStorage.setItem(SUPPORT_CLAIMS_KEY, JSON.stringify(next));
    return next;
  } catch {
    return getLocalSupportClaims();
  }
}

export async function submitDownloadSupportClaim(input: {
  bookId: string;
  bookSlug?: string;
  bookTitle?: string;
  buyerEmail: string;
  buyerPhone: string;
  paymentMethod?: string;
  referenceCode?: string;
  note?: string;
}): Promise<{ success: boolean; claim?: DownloadSupportClaim; errors?: string[]; message?: string }> {
  try {
    const res = await fetch('/api/books/support-claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const data = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      claim?: DownloadSupportClaim;
      errors?: string[];
      error?: string;
      message?: string;
    };
    if (res.ok && data.success && data.claim) {
      saveLocalSupportClaim(data.claim);
      return { success: true, claim: data.claim, message: data.message };
    }
    return {
      success: false,
      errors: data.errors || [data.error || 'Could not submit payment help request.'],
    };
  } catch {
    const fallbackClaim: DownloadSupportClaim = {
      claimId: `MDN-CLM-${Date.now().toString(36).toUpperCase()}`,
      bookId: input.bookId || 'unknown',
      bookSlug: input.bookSlug || 'unknown',
      bookTitle: input.bookTitle || 'PDF Book Order',
      buyerEmail: input.buyerEmail.trim().toLowerCase(),
      buyerPhone: input.buyerPhone.replace(/[^0-9]/g, ''),
      paymentMethod: input.paymentMethod || 'UPI_UTR',
      referenceCode: input.referenceCode?.trim() || '',
      note: input.note?.trim() || 'Payment completed but PDF download did not start.',
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    saveLocalSupportClaim(fallbackClaim);
    return {
      success: true,
      claim: fallbackClaim,
      message: 'Saved request for admin review.',
    };
  }
}

export async function fetchServerBooksCatalog(): Promise<BookDefinition[] | null> {
  try {
    const res = await fetch('/api/books');
    if (!res.ok) return null;
    const json = (await res.json()) as { success?: boolean; books?: BookDefinition[] };
    if (json.success && Array.isArray(json.books)) {
      return json.books;
    }
    return null;
  } catch {
    return null;
  }
}

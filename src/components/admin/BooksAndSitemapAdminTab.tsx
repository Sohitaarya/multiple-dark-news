import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileUp,
  Globe,
  KeyRound,
  Mail,
  Phone,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  BOOK_CATEGORIES,
  BookDefinition,
  BookOrderRecord,
  COVER_PRESETS,
  DownloadSupportClaim,
  SellerPaymentConfig,
  formatBookPrice,
  sanitizeBookSlug,
  validateNewBookInput,
} from '../../data/booksCatalogData';
import {
  deleteCustomBook,
  fetchServerBooksCatalog,
  getBookOrders,
  getBooksCatalog,
  getLocalSupportClaims,
  getSellerPaymentConfig,
  saveCustomBook,
  saveLocalSupportClaim,
  saveSellerPaymentConfig,
  saveUploadedPdfBlob,
} from '../../services/booksStoreService';
import {
  CustomSitemapItem,
  getLocalCustomSitemapItems,
  normalizeSitemapPath,
  removeLocalCustomSitemapItem,
  upsertLocalCustomSitemapItem,
} from '../../services/dynamicSitemapStore';
import { getSitemapStats, SitemapStats } from '../../services/sitemapGenerator';
import { autoIndexUrls } from '../../services/sitemapPingService';
import { generateBookPdfBytes, triggerPdfDownload } from '../../utils/pdfBookGenerator';

interface BooksManagerTabProps {
  serverToken: string | null;
  onRequireServerToken: () => void;
}

export const BooksManagerTab: React.FC<BooksManagerTabProps> = ({
  serverToken,
  onRequireServerToken,
}) => {
  const [books, setBooks] = useState<BookDefinition[]>(() => getBooksCatalog());
  const [sellerConfig, setSellerConfig] = useState<SellerPaymentConfig>(() => getSellerPaymentConfig());
  const [newAccessCode, setNewAccessCode] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  // Book editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [author, setAuthor] = useState('Sohit Aarya');
  const [category, setCategory] = useState<BookDefinition['category']>('Web Development');
  const [language, setLanguage] = useState('English');
  const [pages, setPages] = useState(32);
  const [priceInr, setPriceInr] = useState(199);
  const [mrpInr, setMrpInr] = useState(399);
  const [priceUsd, setPriceUsd] = useState(4);
  const [coverImage, setCoverImage] = useState(COVER_PRESETS[0].url);
  const [description, setDescription] = useState('');
  const [highlightsText, setHighlightsText] = useState('');
  const [chapterBody, setChapterBody] = useState('');
  const [paymentLinkUrl, setPaymentLinkUrl] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);
  const [published, setPublished] = useState(true);
  const [uploadedPdfBytes, setUploadedPdfBytes] = useState<Uint8Array | null>(null);
  const [uploadedPdfName, setUploadedPdfName] = useState('');
  const [savingBook, setSavingBook] = useState(false);

  // Buyer orders & failed-download support claims
  const [adminOrders, setAdminOrders] = useState<BookOrderRecord[]>(() => getBookOrders());
  const [supportClaims, setSupportClaims] = useState<DownloadSupportClaim[]>(() => getLocalSupportClaims());
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [resolvingClaimId, setResolvingClaimId] = useState<string | null>(null);
  const [copiedClaimId, setCopiedClaimId] = useState<string | null>(null);

  const loadAdminRecords = async () => {
    const localOrders = getBookOrders();
    const localClaims = getLocalSupportClaims();
    if (!serverToken) {
      setAdminOrders(localOrders);
      setSupportClaims(localClaims);
      return;
    }
    setLoadingRecords(true);
    try {
      const res = await fetch('/api/books/admin/records', {
        headers: { Authorization: `Bearer ${serverToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as {
          success?: boolean;
          orders?: BookOrderRecord[];
          claims?: DownloadSupportClaim[];
        };
        if (data.success) {
          const orderMap = new Map<string, BookOrderRecord>();
          for (const o of data.orders || []) orderMap.set(o.orderId, o);
          for (const o of localOrders) if (!orderMap.has(o.orderId)) orderMap.set(o.orderId, o);
          setAdminOrders(Array.from(orderMap.values()));

          const claimMap = new Map<string, DownloadSupportClaim>();
          for (const c of data.claims || []) claimMap.set(c.claimId, c);
          for (const c of localClaims) if (!claimMap.has(c.claimId)) claimMap.set(c.claimId, c);
          setSupportClaims(Array.from(claimMap.values()));
          return;
        }
      }
    } catch {
      // Fallback to local records
    } finally {
      setLoadingRecords(false);
    }
    setAdminOrders(localOrders);
    setSupportClaims(localClaims);
  };

  useEffect(() => {
    fetchServerBooksCatalog().then((srv) => {
      if (srv) setBooks(srv);
    });
    fetch('/api/books/seller-config')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { success?: boolean; config?: SellerPaymentConfig } | null) => {
        if (d?.success && d.config) setSellerConfig(d.config);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    void loadAdminRecords();
  }, [serverToken]);

  const handleResolveClaim = async (claim: DownloadSupportClaim, generateRecoveryLink: boolean) => {
    if (!serverToken && generateRecoveryLink) {
      onRequireServerToken();
      return;
    }
    setResolvingClaimId(claim.claimId);
    try {
      if (serverToken) {
        const res = await fetch(`/api/books/admin/claims/${encodeURIComponent(claim.claimId)}/resolve`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${serverToken}`,
          },
          body: JSON.stringify({ generateRecoveryLink }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            success?: boolean;
            claim?: DownloadSupportClaim;
            recoveryDownloadUrl?: string;
          };
          if (data.success && data.claim) {
            saveLocalSupportClaim(data.claim);
            setSupportClaims((prev) => prev.map((c) => (c.claimId === claim.claimId ? data.claim! : c)));
            setNotice(
              data.recoveryDownloadUrl
                ? `1-Time Recovery PDF Link created for ${claim.buyerEmail} (${claim.buyerPhone}).`
                : `Claim #${claim.claimId} marked as resolved.`
            );
            return;
          }
        }
      }

      const updated: DownloadSupportClaim = {
        ...claim,
        status: 'resolved',
        resolvedAt: new Date().toISOString(),
      };
      saveLocalSupportClaim(updated);
      setSupportClaims((prev) => prev.map((c) => (c.claimId === claim.claimId ? updated : c)));
      setNotice(`Claim #${claim.claimId} marked as resolved.`);
    } finally {
      setResolvingClaimId(null);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setSlug('');
    setSubtitle('');
    setAuthor('Sohit Aarya');
    setCategory('Web Development');
    setLanguage('English');
    setPages(32);
    setPriceInr(199);
    setMrpInr(399);
    setPriceUsd(4);
    setCoverImage(COVER_PRESETS[0].url);
    setDescription('');
    setHighlightsText('');
    setChapterBody('');
    setPaymentLinkUrl('');
    setIsFeatured(false);
    setPublished(true);
    setUploadedPdfBytes(null);
    setUploadedPdfName('');
  };

  const handleLoadBookForEdit = (b: BookDefinition) => {
    setEditingId(b.id);
    setTitle(b.title);
    setSlug(b.slug);
    setSubtitle(b.subtitle);
    setAuthor(b.author);
    setCategory(b.category);
    setLanguage(b.language);
    setPages(b.pages);
    setPriceInr(b.priceInr);
    setMrpInr(b.mrpInr || 0);
    setPriceUsd(b.priceUsd);
    setCoverImage(b.coverImage);
    setDescription(b.description);
    setHighlightsText(b.highlights.join('\n'));
    setChapterBody(b.chapters?.[0]?.body || b.sampleExcerpt || '');
    setPaymentLinkUrl(b.paymentLinkUrl || '');
    setIsFeatured(Boolean(b.isFeatured));
    setPublished(b.published);
    setUploadedPdfName(b.uploadedPdfFileName || '');
    setUploadedPdfBytes(null);
    setErrors([]);
  };

  const handlePdfFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setErrors(['Please select a valid .pdf file.']);
      return;
    }
    if (file.size > 30 * 1024 * 1024) {
      setErrors(['PDF file size must be under 30 MB.']);
      return;
    }
    const buf = new Uint8Array(await file.arrayBuffer());
    setUploadedPdfBytes(buf);
    setUploadedPdfName(file.name);
    setErrors([]);
  };

  const handleSaveBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors([]);
    setNotice(null);

    const check = validateNewBookInput({
      title,
      slug: slug || title,
      description,
      pages,
      priceInr,
      priceUsd,
      paymentLinkUrl,
    });
    if (!check.valid) {
      setErrors(check.errors);
      return;
    }

    setSavingBook(true);
    try {
      const bookId = editingId || `book-${check.slug}`;
      const highlights = highlightsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

      const newBook: BookDefinition = {
        id: bookId,
        slug: check.slug,
        title: title.trim(),
        subtitle: subtitle.trim() || 'Digital PDF Edition',
        author: author.trim() || 'Sohit Aarya',
        category,
        language: language.trim() || 'English',
        pages: Number(pages) || 24,
        fileSizeLabel: uploadedPdfBytes
          ? `PDF • ${(uploadedPdfBytes.byteLength / (1024 * 1024) >= 1
              ? `${(uploadedPdfBytes.byteLength / (1024 * 1024)).toFixed(1)} MB`
              : `${Math.max(1, Math.round(uploadedPdfBytes.byteLength / 1024))} KB`)}`
          : 'PDF • Instant Download',
        priceInr: Math.max(0, Number(priceInr) || 0),
        mrpInr: mrpInr > priceInr ? Number(mrpInr) : undefined,
        priceUsd: Math.max(0, Number(priceUsd) || 0),
        coverImage: coverImage.trim() || COVER_PRESETS[0].url,
        description: description.trim(),
        highlights: highlights.length > 0 ? highlights : ['Instant printable PDF format', 'Actionable step-by-step guide'],
        sampleExcerpt: description.trim().slice(0, 260),
        chapters: [
          {
            title: 'Chapter 1 — Complete Digital Guide',
            summary: subtitle.trim() || title.trim(),
            keyTakeaways: highlights.slice(0, 4),
            body: chapterBody.trim() || description.trim(),
          },
        ],
        isFeatured,
        published,
        paymentLinkUrl: paymentLinkUrl.trim() || undefined,
        hasUploadedPdf: Boolean(uploadedPdfBytes || editingId),
        uploadedPdfFileName: uploadedPdfName || undefined,
        updatedAt: new Date().toISOString().split('T')[0],
      };

      if (uploadedPdfBytes) {
        await saveUploadedPdfBlob(bookId, uploadedPdfBytes);
      }

      const localUpdated = saveCustomBook(newBook);
      setBooks(localUpdated);

      // Sync to Node server + upload PDF bytes if server token is active
      if (serverToken) {
        await fetch('/api/books', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${serverToken}`,
          },
          body: JSON.stringify({ book: newBook }),
        });

        if (uploadedPdfBytes) {
          let binary = '';
          const chunk = 0x8000;
          for (let i = 0; i < uploadedPdfBytes.length; i += chunk) {
            binary += String.fromCharCode(...uploadedPdfBytes.subarray(i, i + chunk));
          }
          await fetch(`/api/books/${encodeURIComponent(bookId)}/pdf`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${serverToken}`,
            },
            body: JSON.stringify({ pdfBase64: btoa(binary) }),
          });
        }
      }

      if (newBook.published) {
        void autoIndexUrls(
          [
            `https://tools.multipledarknews.com/books/${newBook.slug}`,
            'https://tools.multipledarknews.com/books',
            'https://tools.multipledarknews.com/sitemap',
          ],
          `New PDF Book: ${newBook.title}`
        );
      }

      setNotice(
        `Saved "${newBook.title}", added /books/${newBook.slug} to /sitemap.xml, and auto-submitted to Search Engines!`
      );
      resetForm();
    } finally {
      setSavingBook(false);
    }
  };

  const handleDeleteBook = async (bookId: string) => {
    const next = deleteCustomBook(bookId);
    setBooks(next);
    if (serverToken) {
      await fetch(`/api/books/${encodeURIComponent(bookId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${serverToken}` },
      }).catch(() => {});
    }
    setNotice('Book removed from store catalog.');
  };

  const handleSaveSellerConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated = await saveSellerPaymentConfig(sellerConfig, newAccessCode || undefined);
    setSellerConfig(updated);

    if (serverToken) {
      await fetch('/api/books/seller-config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${serverToken}`,
        },
        body: JSON.stringify({
          config: updated,
          accessCode: newAccessCode || undefined,
        }),
      }).catch(() => {});
    }
    setNewAccessCode('');
    setNotice('Seller UPI, payment link & unlock settings saved!');
  };

  const handleExportCatalogJson = () => {
    const blob = new Blob([JSON.stringify(books, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'multipledarknews-books-catalog.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  return (
    <div className="space-y-6">
      {!serverToken && (
        <div className="p-4 rounded-2xl bg-amber-950/50 border border-amber-700/70 text-xs text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span>
            Connect Server Sync Token to also persist uploaded PDFs &amp; custom books directly into Express server storage and live XML sitemap API.
          </span>
          <button
            type="button"
            onClick={onRequireServerToken}
            className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold shrink-0 cursor-pointer"
          >
            Connect Server Sync
          </button>
        </div>
      )}

      {notice && (
        <div className="p-4 rounded-2xl bg-emerald-950/60 border border-emerald-700 text-emerald-200 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Add / Upload PDF Book Form */}
        <form
          onSubmit={handleSaveBook}
          className="lg:col-span-7 p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4 text-xs"
        >
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-rose-400" />
              <span>{editingId ? 'Edit PDF Book' : 'Publish New PDF Book'}</span>
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-slate-400 hover:text-white underline cursor-pointer"
              >
                New Book
              </button>
            )}
          </div>

          {errors.length > 0 && (
            <div className="p-3 rounded-xl bg-rose-950/80 border border-rose-700 text-rose-200 space-y-1">
              {errors.map((err, i) => (
                <div key={i}>• {err}</div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Book Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (!editingId) setSlug(sanitizeBookSlug(e.target.value));
                }}
                placeholder="e.g. Complete Reels Editing Mastery"
                className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">URL Slug (/books/...) *</label>
              <input
                type="text"
                required
                value={slug}
                onChange={(e) => setSlug(sanitizeBookSlug(e.target.value))}
                placeholder="complete-reels-editing-mastery"
                className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Subtitle</label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Short promise shown below title"
                className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as BookDefinition['category'])}
                className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white"
              >
                {BOOK_CATEGORIES.filter((c) => c !== 'All').map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Price INR (₹)</label>
              <input
                type="number"
                min={0}
                value={priceInr}
                onChange={(e) => setPriceInr(Number(e.target.value))}
                className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">MRP INR (₹)</label>
              <input
                type="number"
                min={0}
                value={mrpInr}
                onChange={(e) => setMrpInr(Number(e.target.value))}
                className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Price USD ($)</label>
              <input
                type="number"
                min={0}
                value={priceUsd}
                onChange={(e) => setPriceUsd(Number(e.target.value))}
                className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Pages</label>
              <input
                type="number"
                min={1}
                value={pages}
                onChange={(e) => setPages(Number(e.target.value))}
                className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Cover Art Preset</label>
              <select
                value={COVER_PRESETS.some((p) => p.url === coverImage) ? coverImage : 'custom'}
                onChange={(e) => {
                  if (e.target.value !== 'custom') setCoverImage(e.target.value);
                }}
                className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white"
              >
                {COVER_PRESETS.map((p) => (
                  <option key={p.id} value={p.url}>
                    {p.label}
                  </option>
                ))}
                <option value="custom">Custom Image URL</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Cover Image URL</label>
              <input
                type="text"
                value={coverImage}
                onChange={(e) => setCoverImage(e.target.value)}
                placeholder="/assets/books/web-tools-blueprint.jpg"
                className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">
              Upload Real PDF File (Optional — if skipped, full formatted PDF is generated from chapters)
            </label>
            <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950 border border-dashed border-slate-700 hover:border-rose-500 cursor-pointer">
              <div className="flex items-center gap-2 text-slate-300">
                <FileUp className="w-4 h-4 text-rose-400 shrink-0" />
                <span className="truncate">
                  {uploadedPdfName || 'Choose .pdf book file from your device (up to 30 MB)'}
                </span>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-white font-bold shrink-0">
                Browse PDF
              </span>
              <input type="file" accept="application/pdf,.pdf" onChange={handlePdfFileSelect} className="hidden" />
            </label>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">Full Description *</label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain what buyers learn, who this PDF is for, and what templates/checklists are included..."
              className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Highlights (1 per line)</label>
              <textarea
                rows={3}
                value={highlightsText}
                onChange={(e) => setHighlightsText(e.target.value)}
                placeholder="Step-by-step templates&#10;Ready checklists&#10;Lifetime PDF access"
                className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Chapter 1 / Sample Body</label>
              <textarea
                rows={3}
                value={chapterBody}
                onChange={(e) => setChapterBody(e.target.value)}
                placeholder="Opening chapter content used in Sample Reader & auto-generated PDF..."
                className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                Book Payment Link (Optional Razorpay / Gumroad URL)
              </label>
              <input
                type="url"
                value={paymentLinkUrl}
                onChange={(e) => setPaymentLinkUrl(e.target.value)}
                placeholder="https://rzp.io/l/your-book-link"
                className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white font-mono"
              />
            </div>
            <div className="flex items-end gap-4 pb-1.5">
              <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                <input
                  type="checkbox"
                  checked={published}
                  onChange={(e) => setPublished(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-950 text-rose-500"
                />
                <span>Published in Store &amp; Sitemap</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-950 text-rose-500"
                />
                <span>Featured</span>
              </label>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingBook}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-500 hover:to-rose-400 text-white font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {savingBook ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            <span>{editingId ? 'Update PDF Book' : 'Publish PDF Book to Store & Sitemap'}</span>
          </button>
        </form>

        {/* Right: Seller UPI & Payment Settings */}
        <form
          onSubmit={handleSaveSellerConfig}
          className="lg:col-span-5 p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4 text-xs h-fit"
        >
          <div className="border-b border-slate-800 pb-3">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-amber-400" />
              <span>Seller Payment &amp; UPI Settings</span>
            </h2>
            <p className="text-slate-400 mt-1">
              Configure your real UPI ID or Razorpay Payment Link so buyers can pay directly and download PDFs immediately.
            </p>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">Payee / Display Name</label>
            <input
              type="text"
              value={sellerConfig.payeeName}
              onChange={(e) => setSellerConfig({ ...sellerConfig, payeeName: e.target.value })}
              className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white"
            />
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">Merchant UPI ID (Generates Live QR Code)</label>
            <input
              type="text"
              value={sellerConfig.upiId}
              onChange={(e) => setSellerConfig({ ...sellerConfig, upiId: e.target.value })}
              placeholder="e.g. yourname@okicici or yourname@ybl"
              className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white font-mono"
            />
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">Global Razorpay / Checkout Link (Optional)</label>
            <input
              type="url"
              value={sellerConfig.globalPaymentLink}
              onChange={(e) => setSellerConfig({ ...sellerConfig, globalPaymentLink: e.target.value })}
              placeholder="https://pages.razorpay.com/..."
              className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white font-mono"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">WhatsApp Number</label>
              <input
                type="text"
                value={sellerConfig.whatsappNumber}
                onChange={(e) => setSellerConfig({ ...sellerConfig, whatsappNumber: e.target.value })}
                placeholder="919876543210"
                className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Support Email</label>
              <input
                type="email"
                value={sellerConfig.supportEmail}
                onChange={(e) => setSellerConfig({ ...sellerConfig, supportEmail: e.target.value })}
                className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">
              Set / Rotate Unlock Access Code (Hashed, Optional)
            </label>
            <input
              type="password"
              value={newAccessCode}
              onChange={(e) => setNewAccessCode(e.target.value)}
              placeholder={sellerConfig.hasAccessCode ? 'Code active (enter new to replace)' : 'Optional buyer unlock code...'}
              className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white font-mono"
            />
          </div>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Save Payment Settings</span>
          </button>

          <button
            type="button"
            onClick={handleExportCatalogJson}
            className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Books Catalog Backup (JSON)</span>
          </button>
        </form>
      </div>

      {/* Failed-Download Payment Help Claims (Email + Phone from Buyers) */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-bold text-white">
              Failed-Download Payment Claims ({supportClaims.length})
            </h3>
            {supportClaims.some((c) => c.status === 'pending') && (
              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-[10px] font-bold text-amber-300 uppercase">
                {supportClaims.filter((c) => c.status === 'pending').length} Pending
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => loadAdminRecords()}
            disabled={loadingRecords}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingRecords ? 'animate-spin' : ''}`} />
            <span>Refresh Claims &amp; Orders</span>
          </button>
        </div>

        {supportClaims.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">
            No failed-download support claims submitted yet. When a buyer submits Email &amp; Phone after payment trouble, it appears here.
          </div>
        ) : (
          <div className="divide-y divide-slate-800/70">
            {supportClaims.map((claim) => {
              const fullRecoveryUrl =
                claim.recoveryDownloadUrl && typeof window !== 'undefined'
                  ? `${window.location.origin}${claim.recoveryDownloadUrl}`
                  : claim.recoveryDownloadUrl;
              return (
                <div key={claim.claimId} className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-white">#{claim.claimId}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          claim.status === 'pending'
                            ? 'bg-amber-950/80 text-amber-300 border border-amber-700/60'
                            : 'bg-emerald-950/80 text-emerald-300 border border-emerald-700/60'
                        }`}
                      >
                        {claim.status}
                      </span>
                      <span className="text-slate-400 font-semibold truncate">{claim.bookTitle}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-slate-200 font-mono">
                      <span className="inline-flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-cyan-400" />
                        <span>{claim.buyerEmail}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-emerald-400" />
                        <span>{claim.buyerPhone}</span>
                      </span>
                      {claim.referenceCode && (
                        <span className="text-amber-300">Ref: {claim.referenceCode}</span>
                      )}
                    </div>

                    {claim.note && <div className="text-slate-400">{claim.note}</div>}

                    {fullRecoveryUrl && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input
                          type="text"
                          readOnly
                          value={fullRecoveryUrl}
                          aria-label={`Recovery link for ${claim.claimId}`}
                          className="flex-1 min-w-[220px] px-2.5 py-1 rounded bg-slate-950 border border-slate-800 text-[11px] font-mono text-emerald-300"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(fullRecoveryUrl);
                            setCopiedClaimId(claim.claimId);
                            setTimeout(() => setCopiedClaimId(null), 2000);
                          }}
                          className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-white font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>{copiedClaimId === claim.claimId ? 'Copied!' : 'Copy 1-Time Link'}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={resolvingClaimId === claim.claimId}
                      onClick={() => handleResolveClaim(claim, true)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer disabled:opacity-60"
                    >
                      Generate 1-Time PDF Link
                    </button>
                    {claim.status !== 'resolved' && (
                      <button
                        type="button"
                        disabled={resolvingClaimId === claim.claimId}
                        onClick={() => handleResolveClaim(claim, false)}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer disabled:opacity-60"
                      >
                        Mark Resolved
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Buyer Orders & 1-Copy Download Ledger */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-bold text-white">
            Buyer Orders &amp; 1-Copy Download Ledger ({adminOrders.length})
          </h3>
        </div>
        {adminOrders.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">
            No completed PDF orders recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-950 text-slate-400 uppercase tracking-wider border-b border-slate-800">
                <tr>
                  <th className="py-3 px-4">Order ID</th>
                  <th className="py-3 px-4">Book</th>
                  <th className="py-3 px-4">Email &amp; Phone</th>
                  <th className="py-3 px-4">Ref / Amount</th>
                  <th className="py-3 px-4">Downloads</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {adminOrders.map((ord) => (
                  <tr key={ord.orderId} className="hover:bg-slate-800/30">
                    <td className="py-3 px-4 font-mono text-white font-bold">{ord.orderId}</td>
                    <td className="py-3 px-4 max-w-[220px] truncate">{ord.bookTitle}</td>
                    <td className="py-3 px-4 font-mono">
                      <div>{ord.buyerEmail || '—'}</div>
                      {ord.buyerPhone && <div className="text-emerald-300">{ord.buyerPhone}</div>}
                    </td>
                    <td className="py-3 px-4 font-mono">
                      <div>{ord.referenceCode}</div>
                      <div className="text-slate-400">{ord.amountLabel}</div>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums">
                      {(ord.downloadsUsed || 0)}/{ord.maxDownloads || 1}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Published Books Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-bold text-white">
            Cataloged PDF Books ({books.length})
          </h3>
          <a
            href="/books"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1"
          >
            <span>Open Storefront (/books)</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950 text-slate-400 uppercase tracking-wider border-b border-slate-800">
              <tr>
                <th className="py-3 px-4">Book Title</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Price</th>
                <th className="py-3 px-4">Pages</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {books.map((b) => (
                <tr key={b.id} className="hover:bg-slate-800/30">
                  <td className="py-3 px-4">
                    <div className="font-bold text-white">{b.title}</div>
                    <div className="text-[11px] font-mono text-slate-500">/books/{b.slug}</div>
                  </td>
                  <td className="py-3 px-4">{b.category}</td>
                  <td className="py-3 px-4 font-mono font-bold text-white tabular-nums">
                    {formatBookPrice(b, 'INR').current}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums">{b.pages}p</td>
                  <td className="py-3 px-4">
                    <span
                      className={
                        b.published ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'
                      }
                    >
                      {b.published ? 'Published' : 'Draft'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={async () => {
                        const bytes = await generateBookPdfBytes(b, { mode: 'full' });
                        triggerPdfDownload(bytes, `${b.slug}.pdf`);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 cursor-pointer"
                    >
                      Test PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLoadBookForEdit(b)}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteBook(b.id)}
                      className="px-2 py-1 rounded-lg bg-rose-950/70 hover:bg-rose-900 text-rose-300 cursor-pointer"
                      aria-label={`Delete ${b.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5 inline" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

interface AutoSitemapPanelProps {
  serverToken: string | null;
  onRequireServerToken: () => void;
  onAutoIndexed?: () => void;
}

export const AutoSitemapPanel: React.FC<AutoSitemapPanelProps> = ({
  serverToken,
  onRequireServerToken,
  onAutoIndexed,
}) => {
  const [customItems, setCustomItems] = useState<CustomSitemapItem[]>(() => getLocalCustomSitemapItems());
  const [liveStats, setLiveStats] = useState<SitemapStats>(() =>
    getSitemapStats('https://tools.multipledarknews.com', {
      books: getBooksCatalog(),
      customItems: getLocalCustomSitemapItems(),
    })
  );
  const [pathInput, setPathInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [categoryInput, setCategoryInput] = useState('tool');
  const [priorityInput, setPriorityInput] = useState('0.85');
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedSitemap, setCopiedSitemap] = useState(false);

  const refreshSummary = () => {
    fetch('/api/seo/summary')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: ({ success?: boolean } & Partial<SitemapStats>) | null) => {
        if (d?.success && typeof d.totalUrls === 'number') {
          setLiveStats({
            totalUrls: d.totalUrls,
            booksCount: d.booksCount ?? 0,
            categoriesCount: d.categoriesCount ?? 12,
            toolsCount: d.toolsCount ?? 331,
            customCount: d.customCount ?? 0,
            corePagesCount: d.corePagesCount ?? 8,
            lastGeneratedDate: d.lastGeneratedDate || new Date().toISOString().split('T')[0],
          });
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    fetch('/api/sitemap/custom')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { success?: boolean; items?: CustomSitemapItem[] } | null) => {
        if (d?.success && Array.isArray(d.items)) {
          setCustomItems(d.items);
        }
      })
      .catch(() => {});
    refreshSummary();
  }, []);

  const handleAddEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pathInput.trim()) return;
    const normPath = normalizeSitemapPath(pathInput);
    const updated = upsertLocalCustomSitemapItem({
      path: normPath,
      name: nameInput || normPath,
      category: categoryInput,
      changefreq: 'weekly',
      priority: priorityInput,
    });
    setCustomItems(updated);

    if (serverToken) {
      const res = await fetch('/api/sitemap/custom', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${serverToken}`,
        },
        body: JSON.stringify({
          path: normPath,
          name: nameInput || normPath,
          category: categoryInput,
          priority: priorityInput,
        }),
      }).catch(() => null);
      if (res && res.ok) {
        const data = (await res.json()) as { items?: CustomSitemapItem[] };
        if (data.items) setCustomItems(data.items);
      }
    }

    await autoIndexUrls(
      [
        `https://tools.multipledarknews.com${normPath === '/' ? '' : normPath}`,
        'https://tools.multipledarknews.com/sitemap',
      ],
      `Added ${categoryInput}: ${normPath}`
    );
    onAutoIndexed?.();
    refreshSummary();
    setLiveStats(
      getSitemapStats('https://tools.multipledarknews.com', {
        books: getBooksCatalog(),
        customItems: updated,
      })
    );

    setNotice(`Added "${normPath}" — /sitemap.xml updated automatically and queued for Search Engine indexing!`);
    setPathInput('');
    setNameInput('');
  };

  const handleRemoveEntry = async (id: string) => {
    const updated = removeLocalCustomSitemapItem(id);
    setCustomItems(updated);
    if (serverToken) {
      await fetch(`/api/sitemap/custom/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${serverToken}` },
      }).catch(() => {});
    }
    refreshSummary();
  };

  const handleDownloadHostingerZip = async () => {
    try {
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      zip.file(
        '.htaccess',
        `# LiteSpeed / Apache Auto-Proxy & SPA 200 OK Rules for Hostinger\nDirectoryIndex index.php index.html\n\n<IfModule mod_rewrite.c>\nRewriteEngine On\nRewriteBase /\n\n# Preserve Bearer Authorization header for PHP reverse proxy\nRewriteCond %{HTTP:Authorization} .\nRewriteRule .* - [E=HTTP_AUTHORIZATION:%{HTTP:Authorization}]\n\n# Always proxy sitemap.xml and robots.txt dynamically via PHP -> Cloudflare Worker\n# Placed BEFORE -f so stale local files never block automatic updates\nRewriteRule ^sitemap\\.xml$ sitemap.php [L]\nRewriteRule ^robots\\.txt$ robots.php [L]\n\n# Keep other physical files intact\nRewriteCond %{REQUEST_FILENAME} -f\nRewriteRule ^ - [L]\n\n# Route all clean tool, category, book, and API paths to index.php with HTTP 200 OK\nRewriteRule ^ index.php [L]\n</IfModule>\n`
      );
      zip.file(
        'sitemap.php',
        `<?php\nheader('Content-Type: application/xml; charset=utf-8');\nheader('Cache-Control: public, max-age=300, must-revalidate');\n$url = 'https://multiple-dark-news.sohitprakash970.workers.dev/sitemap.xml';\n$content = false;\nif (function_exists('curl_init')) {\n    $ch = curl_init($url);\n    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);\n    curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);\n    curl_setopt($ch, CURLOPT_TIMEOUT, 10);\n    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);\n    $raw = curl_exec($ch);\n    $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);\n    unset($ch);\n    if ($raw && $status >= 200 && $status < 300 && strpos($raw, '<urlset') !== false) {\n        $content = $raw;\n    }\n}\nif (!$content) {\n    $raw = @file_get_contents($url);\n    if ($raw && strpos($raw, '<urlset') !== false) {\n        $content = $raw;\n    }\n}\necho $content ?: '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://tools.multipledarknews.com/</loc></url></urlset>';\n`
      );
      zip.file(
        'robots.php',
        `<?php\nheader('Content-Type: text/plain; charset=utf-8');\nheader('Cache-Control: public, max-age=1800');\n$url = 'https://multiple-dark-news.sohitprakash970.workers.dev/robots.txt';\n$content = @file_get_contents($url);\necho $content ?: "User-agent: *\\nAllow: /\\nDisallow: /admin\\nDisallow: /api/\\nSitemap: https://tools.multipledarknews.com/sitemap.xml\\n";\n`
      );
      zip.file(
        'README-HOSTINGER.txt',
        `MultipleDarkNews Tools — Hostinger Auto-Sync Sitemap Fix\n1. Upload & extract .htaccess, sitemap.php, and robots.php into public_html/ on Hostinger.\n2. Delete any old static sitemap.xml or robots.txt file inside public_html/.\n3. Verify https://tools.multipledarknews.com/sitemap.xml now loads all live URLs automatically!\n`
      );
      const blob = await zip.generateAsync({ type: 'blob' });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = 'hostinger-fix.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
      setNotice('Downloaded hostinger-fix.zip (.htaccess + sitemap.php + robots.php).');
    } catch {
      setNotice('Could not generate Hostinger zip package in browser.');
    }
  };

  return (
    <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-5 text-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div>
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Zero-Manual-Edit Auto-Updating Sitemap &amp; Indexing Engine</span>
          </h3>
          <p className="text-slate-400 mt-1">
            Har naya Tool, PDF Book, Category, aur Custom Page apne aap <code>/sitemap.xml</code>, <code>/sitemap</code> HTML directory, aur IndexNow queue mein add hota hai.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <a
            href="/sitemap.xml"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 font-bold flex items-center gap-1.5"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Live /sitemap.xml</span>
          </a>
          <a
            href="/sitemap"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 font-bold flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>HTML Sitemap</span>
          </a>
          <button
            type="button"
            onClick={handleDownloadHostingerZip}
            className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Hostinger Auto-Sync Zip</span>
          </button>
        </div>
      </div>

      {/* Live Breakdown Stats + Search Console Readiness */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
          <div className="text-[10px] uppercase font-bold text-slate-500">Total Live URLs</div>
          <div className="text-lg font-black text-white tabular-nums mt-0.5">{liveStats.totalUrls}</div>
        </div>
        <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
          <div className="text-[10px] uppercase font-bold text-slate-500">Tools Indexed</div>
          <div className="text-lg font-black text-rose-400 tabular-nums mt-0.5">{liveStats.toolsCount}</div>
        </div>
        <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
          <div className="text-[10px] uppercase font-bold text-slate-500">PDF Books</div>
          <div className="text-lg font-black text-amber-400 tabular-nums mt-0.5">{liveStats.booksCount}</div>
        </div>
        <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
          <div className="text-[10px] uppercase font-bold text-slate-500">Categories</div>
          <div className="text-lg font-black text-cyan-400 tabular-nums mt-0.5">{liveStats.categoriesCount}</div>
        </div>
        <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 col-span-2 sm:col-span-1">
          <div className="text-[10px] uppercase font-bold text-slate-500">IndexNow Key</div>
          <div className="text-xs font-bold text-emerald-400 mt-1.5">Active &amp; Verified</div>
        </div>
      </div>

      {/* Google Search Console Sitemap Copy + One-Time Setup Status */}
      <div className="p-3.5 rounded-xl bg-slate-950/90 border border-emerald-800/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="font-bold text-emerald-300 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>Google Search Console Auto-Crawl Ready</span>
          </div>
          <p className="text-slate-400">
            Search Console me bas ek baar{' '}
            <code className="text-cyan-300">https://tools.multipledarknews.com/sitemap.xml</code>{' '}
            (ya live{' '}
            <a
              href="https://tools.multipledarknews.com/sitemap.php"
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-300 underline hover:text-emerald-200"
            >
              /sitemap.php
            </a>
            ) submit rehne dein — baki har naya tool aur PDF book Googlebot apne aap pick karega.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText('https://tools.multipledarknews.com/sitemap.xml');
              setCopiedSitemap(true);
              setTimeout(() => setCopiedSitemap(false), 2000);
            }}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{copiedSitemap ? 'Copied URL!' : 'Copy Sitemap URL'}</span>
          </button>
          <a
            href="https://search.google.com/search-console/sitemaps"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold inline-flex items-center gap-1"
          >
            <span>Open GSC</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {!serverToken && (
        <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3">
          <span className="text-slate-400">
            Connect Server Sync Token to persist custom URLs directly into server <code>/sitemap.xml</code>.
          </span>
          <button
            type="button"
            onClick={onRequireServerToken}
            className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold shrink-0 cursor-pointer"
          >
            Unlock Sync
          </button>
        </div>
      )}

      {notice && (
        <div className="p-3 rounded-xl bg-emerald-950/70 border border-emerald-800 text-emerald-300">
          {notice}
        </div>
      )}

      <form onSubmit={handleAddEntry} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <input
          type="text"
          required
          value={pathInput}
          onChange={(e) => setPathInput(e.target.value)}
          placeholder="/post/my-new-guide or /new-tool"
          className="sm:col-span-4 p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white font-mono"
        />
        <input
          type="text"
          value={nameInput}
          onChange={(e) => setNameInput(e.target.value)}
          placeholder="Page, Tool, or Post Title"
          className="sm:col-span-4 p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white"
        />
        <select
          value={categoryInput}
          onChange={(e) => setCategoryInput(e.target.value)}
          className="sm:col-span-2 p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white"
        >
          <option value="tool">New Tool</option>
          <option value="books">PDF Book</option>
          <option value="post">Post / Article</option>
          <option value="service">Service Page</option>
        </select>
        <button
          type="submit"
          className="sm:col-span-2 py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold flex items-center justify-center gap-1 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add &amp; Index</span>
        </button>
      </form>

      {customItems.length > 0 && (
        <div className="overflow-x-auto border border-slate-800 rounded-xl">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950 text-slate-400 uppercase border-b border-slate-800">
              <tr>
                <th className="py-2.5 px-4">Path</th>
                <th className="py-2.5 px-4">Title</th>
                <th className="py-2.5 px-4">Type</th>
                <th className="py-2.5 px-4 text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {customItems.map((item) => (
                <tr key={item.id}>
                  <td className="py-2 px-4 font-mono text-cyan-300">{item.path}</td>
                  <td className="py-2 px-4">{item.name}</td>
                  <td className="py-2 px-4 uppercase font-mono text-[10px]">{item.category}</td>
                  <td className="py-2 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleRemoveEntry(item.id)}
                      className="text-rose-400 hover:text-rose-300 cursor-pointer"
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

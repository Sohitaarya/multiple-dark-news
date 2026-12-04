import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  KeyRound,
  Library,
  Lock,
  Mail,
  MessageSquare,
  QrCode,
  Search,
  ShieldCheck,
  Unlock,
  X,
} from 'lucide-react';
import {
  BOOK_CATEGORIES,
  BookCategory,
  BookCurrency,
  BookDefinition,
  BookOrderRecord,
  PaymentMethodKind,
  SellerPaymentConfig,
  buildManualBookPurchaseMailto,
  buildManualBookPurchaseWhatsappUrl,
  buildUpiPaymentUri,
  filterAndSortBooks,
  formatBookPrice,
  getBookBySlugFromList,
  sanitizeBookSlug,
  validateOrderVerification,
} from '../../data/booksCatalogData';
import {
  fetchServerBooksCatalog,
  getBookOrders,
  getBooksCatalog,
  getSellerPaymentConfig,
  getUploadedPdfBlob,
  isBookUnlocked,
  recordBookOrder,
  verifySellerAccessCode,
} from '../../services/booksStoreService';
import { generateBookPdfBytes, triggerPdfDownload } from '../../utils/pdfBookGenerator';

interface BookStorePageProps {
  selectedBookSlug?: string;
  onNavigate: (view: string, param?: string) => void;
}

export const BookStorePage: React.FC<BookStorePageProps> = ({ selectedBookSlug, onNavigate }) => {
  const [books, setBooks] = useState<BookDefinition[]>(() => getBooksCatalog());
  const [sellerConfig, setSellerConfig] = useState<SellerPaymentConfig>(() => getSellerPaymentConfig());
  const [orders, setOrders] = useState<BookOrderRecord[]>(() => getBookOrders());

  // Storefront filters
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<BookCategory>('All');
  const [priceFilter, setPriceFilter] = useState<'all' | 'free' | 'paid'>('all');
  const [currency, setCurrency] = useState<BookCurrency>('INR');

  // Interactive modals & drawers
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const [previewBook, setPreviewBook] = useState<BookDefinition | null>(null);
  const [checkoutBook, setCheckoutBook] = useState<BookDefinition | null>(null);

  // Checkout state
  const [checkoutMethod, setCheckoutMethod] = useState<PaymentMethodKind>('UPI_UTR');
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [referenceCode, setReferenceCode] = useState('');
  const [upiQrDataUrl, setUpiQrDataUrl] = useState<string>('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [checkoutErrors, setCheckoutErrors] = useState<string[]>([]);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [latestOrder, setLatestOrder] = useState<{ order: BookOrderRecord; downloadToken?: string } | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Merge server catalog + seller config if backend is active
  useEffect(() => {
    let active = true;
    fetchServerBooksCatalog().then((serverBooks) => {
      if (!active || !serverBooks) return;
      const localList = getBooksCatalog();
      const map = new Map<string, BookDefinition>();
      for (const b of serverBooks) map.set(b.id, b);
      for (const l of localList) {
        if (!map.has(l.id)) map.set(l.id, l);
      }
      setBooks(Array.from(map.values()));
    });

    fetch('/api/books/seller-config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { success?: boolean; config?: SellerPaymentConfig } | null) => {
        if (!active || !data?.success || !data.config) return;
        setSellerConfig((prev) => ({
          payeeName: data.config?.payeeName || prev.payeeName,
          upiId: data.config?.upiId || prev.upiId,
          globalPaymentLink: data.config?.globalPaymentLink || prev.globalPaymentLink,
          whatsappNumber: data.config?.whatsappNumber || prev.whatsappNumber,
          supportEmail: data.config?.supportEmail || prev.supportEmail,
          hasAccessCode: Boolean(data.config?.hasAccessCode || prev.hasAccessCode),
        }));
      })
      .catch(() => {
        // Worker / offline fallback uses local seller config
      });

    return () => {
      active = false;
    };
  }, []);

  const selectedBook = useMemo(() => {
    if (!selectedBookSlug) return undefined;
    return getBookBySlugFromList(books, selectedBookSlug);
  }, [books, selectedBookSlug]);

  const filteredBooks = useMemo(
    () => filterAndSortBooks(books, { query, category, priceFilter, sort: 'featured' }),
    [books, query, category, priceFilter]
  );

  const featuredBook = useMemo(
    () => books.find((b) => b.published && b.isFeatured) || books.find((b) => b.published),
    [books]
  );

  // Generate scannable UPI QR whenever checkout modal opens for a paid book with UPI configured
  useEffect(() => {
    if (!checkoutBook || !sellerConfig.upiId) {
      setUpiQrDataUrl('');
      return;
    }
    const uri = buildUpiPaymentUri({
      upiId: sellerConfig.upiId,
      payeeName: sellerConfig.payeeName,
      amountInr: checkoutBook.priceInr,
      note: `MDN ${checkoutBook.slug.slice(0, 28)}`,
    });
    if (!uri) {
      setUpiQrDataUrl('');
      return;
    }
    QRCode.toDataURL(uri, { width: 220, margin: 1, color: { dark: '#080808', light: '#ffffff' } })
      .then(setUpiQrDataUrl)
      .catch(() => setUpiQrDataUrl(''));
  }, [checkoutBook, sellerConfig]);

  const handleDownloadBookPdf = async (
    book: BookDefinition,
    mode: 'sample' | 'full',
    orderInfo?: { buyerName?: string; buyerEmail?: string; orderId?: string; downloadToken?: string }
  ) => {
    const busyKey = `${book.id}:${mode}`;
    setDownloadingId(busyKey);
    try {
      const slug = sanitizeBookSlug(book.slug || book.id);
      if (mode === 'full') {
        // 1. Try IndexedDB uploaded custom PDF binary first
        const localBlob = await getUploadedPdfBlob(book.id);
        if (localBlob && localBlob.byteLength > 0) {
          triggerPdfDownload(localBlob, `${slug}.pdf`);
          setStatusMessage(`Downloaded "${book.title}" (${(localBlob.byteLength / 1024).toFixed(0)} KB PDF).`);
          return;
        }
        // 2. Try server/worker uploaded or bundled custom PDF if present
        if (book.hasUploadedPdf || book.sourcePdfUrl) {
          const tokenParam = orderInfo?.downloadToken ? `?token=${encodeURIComponent(orderInfo.downloadToken)}` : '';
          const res = await fetch(`/api/books/${encodeURIComponent(slug)}/pdf${tokenParam}`);
          if (res.ok) {
            const buf = new Uint8Array(await res.arrayBuffer());
            triggerPdfDownload(buf, `${slug}.pdf`);
            setStatusMessage(`Downloaded "${book.title}" PDF.`);
            return;
          }
          if (book.sourcePdfUrl) {
            const staticRes = await fetch(book.sourcePdfUrl);
            if (staticRes.ok) {
              const buf = new Uint8Array(await staticRes.arrayBuffer());
              triggerPdfDownload(buf, `${slug}.pdf`);
              setStatusMessage(`Downloaded "${book.title}" (${(buf.byteLength / 1024).toFixed(0)} KB PDF).`);
              return;
            }
          }
        }
      }

      // 3. Synthesize rich formatted multi-page PDF via pdf-lib
      const bytes = await generateBookPdfBytes(book, {
        mode,
        buyerName: orderInfo?.buyerName,
        buyerEmail: orderInfo?.buyerEmail,
        orderId: orderInfo?.orderId,
      });
      const suffix = mode === 'sample' ? '-sample-preview.pdf' : '.pdf';
      triggerPdfDownload(bytes, `${slug}${suffix}`);
      setStatusMessage(
        mode === 'sample'
          ? `Downloaded Free Sample Preview PDF for "${book.title}".`
          : `Downloaded Full PDF Edition of "${book.title}".`
      );
    } finally {
      setDownloadingId(null);
    }
  };

  const openCheckoutForBook = (book: BookDefinition) => {
    setCheckoutErrors([]);
    setLatestOrder(null);
    setReferenceCode('');
    const isFree = book.priceInr <= 0 && book.priceUsd <= 0;
    if (isFree) {
      const order = recordBookOrder({
        book,
        buyerName: 'Reader',
        buyerEmail: '',
        paymentMethod: 'FREE',
        referenceCode: 'FREE-EDITION',
        amountLabel: 'Free PDF',
      });
      setOrders(getBookOrders());
      handleDownloadBookPdf(book, 'full', { orderId: order.orderId });
      return;
    }

    if (sellerConfig.upiId) setCheckoutMethod('UPI_UTR');
    else if (book.paymentLinkUrl || sellerConfig.globalPaymentLink) setCheckoutMethod('PAYMENT_LINK');
    else if (sellerConfig.hasAccessCode) setCheckoutMethod('ACCESS_CODE');
    else setCheckoutMethod('UPI_UTR');

    setCheckoutBook(book);
  };

  const handleCheckoutVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutBook) return;
    setCheckoutErrors([]);

    const check = validateOrderVerification({
      buyerName,
      buyerEmail,
      paymentMethod: checkoutMethod,
      referenceCode,
    });
    if (!check.valid) {
      setCheckoutErrors(check.errors);
      return;
    }

    setCheckoutBusy(true);
    try {
      // Try backend checkout verification if server API is available
      try {
        const res = await fetch('/api/books/checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            bookId: checkoutBook.id,
            buyerName: check.sanitized.buyerName,
            buyerEmail: check.sanitized.buyerEmail,
            paymentMethod: checkoutMethod,
            referenceCode: check.sanitized.referenceCode,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            success?: boolean;
            order?: BookOrderRecord;
            downloadToken?: string;
            error?: string;
            errors?: string[];
          };
          if (data.success && data.order) {
            const saved = recordBookOrder({
              book: checkoutBook,
              buyerName: data.order.buyerName,
              buyerEmail: data.order.buyerEmail,
              paymentMethod: data.order.paymentMethod,
              referenceCode: data.order.referenceCode,
              amountLabel: formatBookPrice(checkoutBook, currency).current,
            });
            setOrders(getBookOrders());
            setLatestOrder({ order: saved, downloadToken: data.downloadToken });
            return;
          }
        } else if (res.status === 403 || res.status === 400) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string; errors?: string[] };
          setCheckoutErrors(errData.errors || [errData.error || 'Verification failed.']);
          return;
        }
      } catch {
        // Edge / static mode fallback below
      }

      if (checkoutMethod === 'ACCESS_CODE') {
        const ok = await verifySellerAccessCode(check.sanitized.referenceCode);
        if (!ok) {
          setCheckoutErrors(['Invalid unlock access code. Please check with the author and retry.']);
          return;
        }
      }

      const saved = recordBookOrder({
        book: checkoutBook,
        buyerName: check.sanitized.buyerName,
        buyerEmail: check.sanitized.buyerEmail,
        paymentMethod: checkoutMethod,
        referenceCode: check.sanitized.referenceCode,
        amountLabel: formatBookPrice(checkoutBook, currency).current,
      });
      setOrders(getBookOrders());
      setLatestOrder({ order: saved });
    } finally {
      setCheckoutBusy(false);
    }
  };

  const activePaymentLink = checkoutBook?.paymentLinkUrl || sellerConfig.globalPaymentLink;
  const hasDirectDigitalGateway = Boolean(
    sellerConfig.upiId || activePaymentLink || sellerConfig.hasAccessCode
  );

  return (
    <div className="min-h-screen bg-[#080808] text-slate-100 pb-20">
      {/* Top Status Banner */}
      {statusMessage && (
        <div className="bg-emerald-950/90 border-b border-emerald-700/60 px-4 py-2.5 text-xs text-emerald-200 flex items-center justify-between max-w-7xl mx-auto">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{statusMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-emerald-300 hover:text-white ml-4 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* =================================================== */}
      {/* VIEW B: BOOK PRODUCT DETAIL PAGE (/books/:slug)     */}
      {/* =================================================== */}
      {selectedBook ? (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-24 space-y-12">
          {/* Breadcrumb & Back */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onNavigate('books')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#121215] hover:bg-[#1a1a1f] border border-[#27272c] text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-[#FF2638]" />
              <span>All Digital PDF Books</span>
            </button>

            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-xl bg-[#121215] border border-[#27272c] p-0.5 text-xs font-mono">
                <button
                  type="button"
                  onClick={() => setCurrency('INR')}
                  className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                    currency === 'INR' ? 'bg-[#FF2638] text-white font-bold' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  INR ₹
                </button>
                <button
                  type="button"
                  onClick={() => setCurrency('USD')}
                  className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                    currency === 'USD' ? 'bg-[#FF2638] text-white font-bold' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  USD $
                </button>
              </div>
              <button
                type="button"
                onClick={() => setIsLibraryOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#121215] hover:bg-[#1a1a1f] border border-[#27272c] text-xs font-semibold text-slate-200 cursor-pointer"
              >
                <Library className="w-3.5 h-3.5 text-[#FF2638]" />
                <span>My Library ({orders.length})</span>
              </button>
            </div>
          </div>

          {/* Two-Column Contiguous PDP Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            {/* Sticky Left Gallery */}
            <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
              <div className="rounded-3xl bg-[#111114] border border-[#24242a] p-5 shadow-2xl">
                <div className="aspect-[3/4] rounded-2xl overflow-hidden bg-[#0a0a0c] border border-white/5">
                  <img
                    src={selectedBook.coverImage}
                    alt={selectedBook.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPreviewBook(selectedBook)}
                    className="py-2.5 px-3 rounded-xl bg-[#18181d] hover:bg-[#222229] border border-[#2e2e36] text-xs font-bold text-white flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-[#FF2638]" />
                    <span>Read Preview</span>
                  </button>
                  <button
                    type="button"
                    disabled={downloadingId === `${selectedBook.id}:sample`}
                    onClick={() => handleDownloadBookPdf(selectedBook, 'sample')}
                    className="py-2.5 px-3 rounded-xl bg-[#18181d] hover:bg-[#222229] border border-[#2e2e36] text-xs font-bold text-slate-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{downloadingId === `${selectedBook.id}:sample` ? 'Preparing...' : 'Sample PDF'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Sticky Right Contiguous Purchase Module */}
            <div className="lg:col-span-7 space-y-8">
              <div className="p-6 sm:p-8 rounded-3xl bg-[#111114] border border-[#24242a] space-y-6 shadow-2xl">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs font-mono uppercase tracking-widest text-[#FF2638]">
                    <span>{selectedBook.category}</span>
                    <span className="text-slate-400">{selectedBook.fileSizeLabel}</span>
                  </div>
                  <h1 className="text-2xl sm:text-4xl font-black text-white tracking-tight leading-tight">
                    {selectedBook.title}
                  </h1>
                  <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                    {selectedBook.subtitle}
                  </p>
                </div>

                {/* Specs Bar */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-b border-[#222228] py-4 text-xs">
                  <div>
                    <div className="text-slate-500 uppercase font-mono text-[10px]">Author</div>
                    <div className="font-bold text-white mt-0.5">{selectedBook.author}</div>
                  </div>
                  <div>
                    <div className="text-slate-500 uppercase font-mono text-[10px]">Length</div>
                    <div className="font-bold text-white mt-0.5 tabular-nums">{selectedBook.pages} Pages</div>
                  </div>
                  <div>
                    <div className="text-slate-500 uppercase font-mono text-[10px]">Language</div>
                    <div className="font-bold text-white mt-0.5">{selectedBook.language}</div>
                  </div>
                  <div>
                    <div className="text-slate-500 uppercase font-mono text-[10px]">Delivery</div>
                    <div className="font-bold text-emerald-400 mt-0.5">Instant PDF</div>
                  </div>
                </div>

                {/* Price & Primary CTA */}
                {(() => {
                  const p = formatBookPrice(selectedBook, currency);
                  const unlocked = isBookUnlocked(selectedBook.id);
                  return (
                    <div className="space-y-4">
                      <div className="flex items-baseline gap-3">
                        <span className="text-3xl sm:text-4xl font-black text-white font-mono tabular-nums">
                          {p.current}
                        </span>
                        {p.original && (
                          <span className="text-base text-slate-500 line-through font-mono tabular-nums">
                            {p.original}
                          </span>
                        )}
                        <span className="text-xs text-slate-400">
                          {p.isFree ? 'No account required' : 'One-time purchase • Lifetime download'}
                        </span>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-3">
                        {p.isFree || unlocked ? (
                          <button
                            type="button"
                            disabled={downloadingId === `${selectedBook.id}:full`}
                            onClick={() => handleDownloadBookPdf(selectedBook, 'full')}
                            className="flex-1 py-3.5 px-6 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/50 cursor-pointer"
                          >
                            <Download className="w-4 h-4" />
                            <span>
                              {downloadingId === `${selectedBook.id}:full`
                                ? 'Generating PDF...'
                                : unlocked
                                ? 'Download Full PDF (Unlocked)'
                                : 'Download Full PDF Free'}
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openCheckoutForBook(selectedBook)}
                            className="flex-1 py-3.5 px-6 rounded-xl bg-gradient-to-r from-[#FF2638] to-[#c81020] hover:from-[#ff3b4c] hover:to-[#e01426] text-white font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2 shadow-xl shadow-[#FF2638]/30 cursor-pointer"
                          >
                            <Lock className="w-4 h-4" />
                            <span>Buy Full PDF — {p.current}</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })()}

                <p className="text-sm text-slate-300 leading-relaxed pt-2 border-t border-[#222228]">
                  {selectedBook.description}
                </p>

                {/* Highlights */}
                {selectedBook.highlights.length > 0 && (
                  <div className="space-y-2.5">
                    <h2 className="text-xs font-mono uppercase tracking-wider text-slate-400 font-bold">
                      What You Will Learn Inside
                    </h2>
                    <ul className="space-y-2">
                      {selectedBook.highlights.map((h, i) => (
                        <li key={i} className="flex items-start gap-2.5 text-sm text-slate-200">
                          <CheckCircle2 className="w-4 h-4 text-[#FF2638] shrink-0 mt-0.5" />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Chapters / Table of Contents */}
              <div className="p-6 sm:p-8 rounded-3xl bg-[#111114] border border-[#24242a] space-y-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-black text-white uppercase tracking-tight">
                    Table of Contents
                  </h2>
                  <span className="text-xs font-mono text-slate-400">
                    {selectedBook.chapters.length} Chapters
                  </span>
                </div>
                <div className="space-y-3">
                  {selectedBook.chapters.map((ch, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-2xl bg-[#16161b] border border-[#25252e] space-y-1.5"
                    >
                      <div className="font-bold text-sm text-white flex items-center justify-between gap-2">
                        <span>{ch.title}</span>
                        <span className="text-[11px] font-mono text-slate-400 shrink-0">
                          {idx === 0 ? 'Preview Included' : 'Full PDF'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">{ch.summary}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Mobile Sticky Bottom Buy Bar */}
          <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0d0d10]/95 backdrop-blur-lg border-t border-[#24242a] px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">{selectedBook.title}</div>
              <div className="text-sm font-black font-mono text-[#FF2638] tabular-nums">
                {formatBookPrice(selectedBook, currency).current}
              </div>
            </div>
            <button
              type="button"
              onClick={() => openCheckoutForBook(selectedBook)}
              className="px-4 py-2.5 rounded-xl bg-[#FF2638] text-white text-xs font-black uppercase tracking-wider shrink-0 cursor-pointer"
            >
              {formatBookPrice(selectedBook, currency).isFree || isBookUnlocked(selectedBook.id)
                ? 'Download PDF'
                : 'Buy PDF'}
            </button>
          </div>
        </section>
      ) : (
        /* =================================================== */
        /* VIEW A: BOOKS STOREFRONT CATALOG (/books)           */
        /* =================================================== */
        <>
          {/* 1. Storefront Hero Showcase */}
          <section className="relative border-b border-[#1c1c22] bg-gradient-to-b from-[#12090b] via-[#0a0a0c] to-[#080808] pt-10 pb-14">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
                <div className="lg:col-span-7 space-y-5">
                  <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-[#FF2638]">
                    <BookOpen className="w-4 h-4" />
                    <span>MultipleDarkNews Digital Library</span>
                  </div>

                  <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight leading-[1.08]">
                    Practical Technical Books &amp; Creator Playbooks in Instant PDF
                  </h1>

                  <p className="text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed">
                    Download actionable engineering manuals, mindset classics, video advertisement frameworks, SEO
                    blueprints, and free study guides curated by Sohit Aarya. Read a real multi-page sample preview before buying.
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <a
                      href="#books-catalog"
                      className="px-5 py-3 rounded-xl bg-gradient-to-r from-[#FF2638] to-[#c81020] hover:from-[#ff3d4e] hover:to-[#e01426] text-white text-xs sm:text-sm font-black uppercase tracking-wider flex items-center gap-2 shadow-xl shadow-[#FF2638]/25"
                    >
                      <span>Browse All Books ({books.filter((b) => b.published).length})</span>
                      <ArrowRight className="w-4 h-4" />
                    </a>

                    <button
                      type="button"
                      onClick={() => setIsLibraryOpen(true)}
                      className="px-4 py-3 rounded-xl bg-[#141418] hover:bg-[#1c1c22] border border-[#2a2a32] text-xs sm:text-sm font-bold text-slate-200 flex items-center gap-2 cursor-pointer"
                    >
                      <Library className="w-4 h-4 text-[#FF2638]" />
                      <span>My Downloads ({orders.length})</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onNavigate('admin')}
                      className="px-4 py-3 rounded-xl bg-transparent hover:bg-[#141418] border border-[#26262e] text-xs font-semibold text-slate-400 hover:text-white cursor-pointer"
                    >
                      Seller Upload Portal
                    </button>
                  </div>
                </div>

                {featuredBook && (
                  <div className="lg:col-span-5">
                    <div className="p-5 rounded-3xl bg-[#111114] border border-[#282830] shadow-2xl flex flex-col sm:flex-row gap-5 items-center">
                      <div className="w-36 sm:w-40 shrink-0 aspect-[3/4] rounded-2xl overflow-hidden bg-[#0a0a0c] border border-white/10">
                        <img
                          src={featuredBook.coverImage}
                          alt={featuredBook.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="space-y-2.5 text-center sm:text-left min-w-0">
                        <div className="text-[11px] font-mono uppercase tracking-wider text-amber-400 font-bold">
                          Featured Edition
                        </div>
                        <h2 className="text-lg font-black text-white leading-snug">
                          {featuredBook.title}
                        </h2>
                        <div className="text-xs text-slate-400">
                          {featuredBook.pages} Pages • {featuredBook.language}
                        </div>
                        <div className="text-xl font-black font-mono text-white tabular-nums">
                          {formatBookPrice(featuredBook, currency).current}
                        </div>
                        <div className="pt-1 flex flex-wrap justify-center sm:justify-start gap-2">
                          <button
                            type="button"
                            onClick={() => onNavigate('books', featuredBook.slug)}
                            className="px-3.5 py-2 rounded-xl bg-[#FF2638] hover:bg-[#ff3b4c] text-white text-xs font-bold cursor-pointer"
                          >
                            View Book
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewBook(featuredBook)}
                            className="px-3.5 py-2 rounded-xl bg-[#1a1a20] hover:bg-[#24242c] border border-[#2e2e36] text-xs font-semibold text-slate-200 cursor-pointer"
                          >
                            Free Sample
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* 2. Search, Categories & Currency Controls */}
          <section id="books-catalog" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 space-y-8">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-[#1c1c22]">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search PDF books by title, topic, or author..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#111114] border border-[#27272e] text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#FF2638]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-xl bg-[#111114] border border-[#27272e] p-1 text-xs">
                  {(['all', 'free', 'paid'] as const).map((pf) => (
                    <button
                      key={pf}
                      type="button"
                      onClick={() => setPriceFilter(pf)}
                      className={`px-3 py-1 rounded-lg font-semibold capitalize transition-colors cursor-pointer ${
                        priceFilter === pf ? 'bg-[#FF2638] text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {pf === 'all' ? 'All Books' : pf === 'free' ? 'Free PDFs' : 'Premium'}
                    </button>
                  ))}
                </div>

                <div className="inline-flex rounded-xl bg-[#111114] border border-[#27272e] p-1 text-xs font-mono">
                  <button
                    type="button"
                    onClick={() => setCurrency('INR')}
                    className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                      currency === 'INR' ? 'bg-slate-800 text-white font-bold' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    INR ₹
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrency('USD')}
                    className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                      currency === 'USD' ? 'bg-slate-800 text-white font-bold' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    USD $
                  </button>
                </div>
              </div>
            </div>

            {/* Category Tabs */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {BOOK_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap border transition-colors cursor-pointer ${
                    category === cat
                      ? 'bg-[#FF2638]/15 border-[#FF2638] text-white'
                      : 'bg-[#111114] border-[#23232a] text-slate-400 hover:text-white hover:border-[#353540]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* 3. Uniform 3-Column Book Catalog Grid */}
            {filteredBooks.length === 0 ? (
              <div className="p-12 rounded-3xl bg-[#111114] border border-[#222229] text-center space-y-3">
                <BookOpen className="w-8 h-8 text-slate-500 mx-auto" />
                <h2 className="text-lg font-bold text-white">No matching PDF books found</h2>
                <p className="text-xs text-slate-400">
                  Clear your search filter or switch back to All Categories.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setCategory('All');
                    setPriceFilter('all');
                  }}
                  className="px-4 py-2 rounded-xl bg-[#FF2638] text-white text-xs font-bold cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
                {filteredBooks.map((book) => {
                  const p = formatBookPrice(book, currency);
                  const unlocked = isBookUnlocked(book.id);
                  const statusLabel = unlocked ? 'UNLOCKED' : p.isFree ? 'FREE PDF' : 'INSTANT PDF';
                  return (
                    <article
                      key={book.id}
                      className="group rounded-3xl bg-[#111114] border border-[#23232a] hover:border-[#FF2638]/60 hover:-translate-y-0.5 transition-all duration-200 overflow-hidden flex flex-col shadow-xl"
                    >
                      {/* Top Cover Frame (~68% visual focal weight) */}
                      <button
                        type="button"
                        onClick={() => onNavigate('books', book.slug)}
                        className="relative aspect-[3/4] w-full bg-[#0a0a0c] overflow-hidden text-left cursor-pointer"
                      >
                        <img
                          src={book.coverImage}
                          alt={book.title}
                          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                          loading="lazy"
                        />
                      </button>

                      {/* Clean Uniform Metadata & Actions */}
                      <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-[11px] font-mono uppercase tracking-wider">
                            <span className="text-slate-400 truncate">{book.category}</span>
                            <span
                              className={
                                unlocked || p.isFree ? 'text-emerald-400 font-bold' : 'text-[#FF2638] font-bold'
                              }
                            >
                              {statusLabel}
                            </span>
                          </div>
                          <h3 className="text-base font-bold text-white leading-snug line-clamp-2">
                            <button
                              type="button"
                              onClick={() => onNavigate('books', book.slug)}
                              className="text-left hover:text-[#FF2638] transition-colors cursor-pointer"
                            >
                              {book.title}
                            </button>
                          </h3>
                          <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                            {book.subtitle}
                          </p>
                        </div>

                        <div className="pt-3 border-t border-[#1e1e24] space-y-3">
                          <div className="flex items-center justify-between">
                            <div className="flex items-baseline gap-2">
                              <span className="text-lg font-black text-white font-mono tabular-nums">
                                {p.current}
                              </span>
                              {p.original && (
                                <span className="text-xs text-slate-500 line-through font-mono tabular-nums">
                                  {p.original}
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-slate-400 font-mono tabular-nums">
                              {book.pages} pages
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => onNavigate('books', book.slug)}
                              className="py-2.5 px-3 rounded-xl bg-[#18181d] hover:bg-[#222229] border border-[#2b2b34] text-xs font-bold text-slate-200 cursor-pointer"
                            >
                              Details &amp; Preview
                            </button>
                            <button
                              type="button"
                              onClick={() => openCheckoutForBook(book)}
                              className={`py-2.5 px-3 rounded-xl text-xs font-black uppercase tracking-wide flex items-center justify-center gap-1.5 cursor-pointer ${
                                p.isFree || unlocked
                                  ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                                  : 'bg-[#FF2638] hover:bg-[#ff3b4c] text-white'
                              }`}
                            >
                              {p.isFree || unlocked ? (
                                <>
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Download</span>
                                </>
                              ) : (
                                <>
                                  <Unlock className="w-3.5 h-3.5" />
                                  <span>Buy PDF</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* 4. Instant Delivery & Sample Transparency Section */}
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14">
            <div className="p-6 sm:p-8 rounded-3xl bg-[#111114] border border-[#23232a] grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="space-y-1.5">
                <div className="text-xs font-mono uppercase tracking-wider text-[#FF2638] font-bold">
                  01 / Sample Before Buying
                </div>
                <h3 className="text-base font-bold text-white">Inspect Real Chapter Previews</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Every book includes an interactive sample reader plus a downloadable multi-page Sample PDF so you can verify quality upfront.
                </p>
              </div>
              <div className="space-y-1.5">
                <div className="text-xs font-mono uppercase tracking-wider text-emerald-400 font-bold">
                  02 / Verified UPI &amp; Gateway Checkout
                </div>
                <h3 className="text-base font-bold text-white">Direct Creator Support</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Pay securely via seller UPI QR, configured Razorpay/payment link, or order unlock code—with instant PDF access upon confirmation.
                </p>
              </div>
              <div className="space-y-1.5">
                <div className="text-xs font-mono uppercase tracking-wider text-cyan-400 font-bold">
                  03 / Auto-Indexed Library
                </div>
                <h3 className="text-base font-bold text-white">Need Video Editing or Tools?</h3>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigate('video-editing')}
                    className="text-xs font-semibold text-white underline hover:text-[#FF2638] cursor-pointer"
                  >
                    Video Editing Services →
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('portfolio')}
                    className="text-xs font-semibold text-slate-300 underline hover:text-white cursor-pointer"
                  >
                    Sohit Aarya Portfolio →
                  </button>
                </div>
              </div>
            </div>
          </section>
        </>
      )}

      {/* =================================================== */}
      {/* MODAL 1: INTERACTIVE SAMPLE CHAPTER READER          */}
      {/* =================================================== */}
      {previewBook && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#121216] border border-[#2b2b34] rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#23232c] flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="text-[11px] font-mono text-[#FF2638] uppercase tracking-wider font-bold">
                  Free Sample Reader
                </div>
                <h3 className="text-base sm:text-lg font-black text-white truncate">{previewBook.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewBook(null)}
                className="p-2 rounded-xl bg-[#1c1c22] text-slate-400 hover:text-white cursor-pointer"
                aria-label="Close sample reader"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 bg-[#fafaf8] text-slate-900">
              <div className="border-b border-slate-200 pb-4 space-y-1">
                <div className="text-xs font-mono uppercase tracking-widest text-rose-600 font-bold">
                  {previewBook.category} • {previewBook.pages} Pages
                </div>
                <h4 className="text-xl font-black text-slate-950">{previewBook.title}</h4>
                <p className="text-xs text-slate-600">By {previewBook.author} • MultipleDarkNews Publishing</p>
              </div>

              <div className="p-4 rounded-xl bg-white border border-slate-200 text-sm text-slate-700 leading-relaxed">
                {previewBook.sampleExcerpt}
              </div>

              {previewBook.chapters[0] && (
                <div className="space-y-3">
                  <h5 className="text-base font-black text-slate-950">{previewBook.chapters[0].title}</h5>
                  <p className="text-xs font-bold text-rose-700">{previewBook.chapters[0].summary}</p>
                  <p className="text-sm text-slate-800 leading-relaxed">{previewBook.chapters[0].body}</p>
                  {previewBook.chapters[0].keyTakeaways.length > 0 && (
                    <div className="p-4 rounded-xl bg-slate-100 border border-slate-200 space-y-1.5">
                      <div className="text-[11px] font-mono font-bold uppercase text-slate-600">
                        Key Takeaways
                      </div>
                      <ul className="space-y-1 text-xs text-slate-800 list-disc pl-4">
                        {previewBook.chapters[0].keyTakeaways.map((t, idx) => (
                          <li key={idx}>{t}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {previewBook.chapters.length > 1 && (
                <div className="p-4 rounded-xl bg-slate-900 text-white space-y-1">
                  <div className="text-xs font-bold">
                    Remaining {previewBook.chapters.length - 1} chapter(s) included in Full Edition:
                  </div>
                  <ul className="text-xs text-slate-300 space-y-0.5">
                    {previewBook.chapters.slice(1).map((c, idx) => (
                      <li key={idx}>• {c.title}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-[#23232c] bg-[#121216] flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => handleDownloadBookPdf(previewBook, 'sample')}
                className="px-4 py-2.5 rounded-xl bg-[#1c1c22] hover:bg-[#26262e] border border-[#2f2f39] text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-emerald-400" />
                <span>Download Sample PDF</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = previewBook;
                  setPreviewBook(null);
                  openCheckoutForBook(target);
                }}
                className="px-5 py-2.5 rounded-xl bg-[#FF2638] hover:bg-[#ff3d4e] text-white text-xs font-black uppercase tracking-wider cursor-pointer"
              >
                {formatBookPrice(previewBook, currency).isFree
                  ? 'Download Full PDF Free'
                  : `Unlock Full PDF (${formatBookPrice(previewBook, currency).current})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================== */}
      {/* MODAL 2: HONEST CHECKOUT & PDF UNLOCK FLOW          */}
      {/* =================================================== */}
      {checkoutBook && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#111115] border border-[#2a2a34] rounded-3xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono text-[#FF2638] uppercase tracking-wider font-bold">
                  Instant Digital PDF Checkout
                </div>
                <h3 className="text-lg font-black text-white leading-snug mt-0.5">{checkoutBook.title}</h3>
                <div className="text-sm font-mono font-bold text-emerald-400 mt-1 tabular-nums">
                  Total: {formatBookPrice(checkoutBook, currency).current}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutBook(null)}
                className="p-2 rounded-xl bg-[#1a1a20] text-slate-400 hover:text-white cursor-pointer"
                aria-label="Close checkout"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {latestOrder ? (
              <div className="p-5 rounded-2xl bg-emerald-950/50 border border-emerald-700/70 space-y-4">
                <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  <span>PDF Book Unlocked — Receipt #{latestOrder.order.orderId}</span>
                </div>
                <div className="text-xs text-slate-300 space-y-1 font-mono">
                  <div>Reader: {latestOrder.order.buyerName}</div>
                  <div>Ref: {latestOrder.order.referenceCode}</div>
                  <div>Format: Full Printable PDF Edition</div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleDownloadBookPdf(checkoutBook, 'full', {
                      buyerName: latestOrder.order.buyerName,
                      buyerEmail: latestOrder.order.buyerEmail,
                      orderId: latestOrder.order.orderId,
                      downloadToken: latestOrder.downloadToken,
                    })
                  }
                  className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Full PDF Now</span>
                </button>
              </div>
            ) : !hasDirectDigitalGateway ? (
              /* Honest Pending Seller Payment Configuration State */
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-amber-950/40 border border-amber-700/60 text-xs text-amber-200 space-y-2 leading-relaxed">
                  <div className="font-bold text-amber-300">
                    Direct UPI / Gateway Checkout Not Yet Configured by Seller
                  </div>
                  <p>
                    The site owner has not added a UPI ID or Razorpay link yet in the Admin Portal. You can download
                    the Free Sample PDF right now or request direct UPI purchase via WhatsApp / Email below.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <a
                    href={buildManualBookPurchaseWhatsappUrl(
                      checkoutBook,
                      sellerConfig.whatsappNumber,
                      currency
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-2"
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>Buy via WhatsApp</span>
                  </a>
                  <a
                    href={buildManualBookPurchaseMailto(
                      checkoutBook,
                      sellerConfig.supportEmail,
                      currency
                    )}
                    className="py-3 px-4 rounded-xl bg-[#1a1a22] hover:bg-[#252530] border border-[#2f2f3c] text-white text-xs font-bold flex items-center justify-center gap-2"
                  >
                    <Mail className="w-4 h-4 text-[#FF2638]" />
                    <span>Buy via Email</span>
                  </a>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#22222a] text-xs">
                  <button
                    type="button"
                    onClick={() => handleDownloadBookPdf(checkoutBook, 'sample')}
                    className="text-emerald-400 hover:text-emerald-300 font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Free Sample PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCheckoutBook(null);
                      onNavigate('admin');
                    }}
                    className="text-slate-400 hover:text-white underline cursor-pointer"
                  >
                    Configure Seller UPI in Admin →
                  </button>
                </div>
              </div>
            ) : (
              /* Real Seller-Configured UPI QR / Payment Link / Access Code Verification */
              <form onSubmit={handleCheckoutVerifySubmit} className="space-y-4">
                {/* Payment Method Switcher */}
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#0a0a0d] border border-[#22222a] text-[11px] font-bold">
                  {sellerConfig.upiId && (
                    <button
                      type="button"
                      onClick={() => setCheckoutMethod('UPI_UTR')}
                      className={`py-2 px-2 rounded-lg flex items-center justify-center gap-1 cursor-pointer ${
                        checkoutMethod === 'UPI_UTR' ? 'bg-[#FF2638] text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>UPI QR</span>
                    </button>
                  )}
                  {activePaymentLink && (
                    <button
                      type="button"
                      onClick={() => setCheckoutMethod('PAYMENT_LINK')}
                      className={`py-2 px-2 rounded-lg flex items-center justify-center gap-1 cursor-pointer ${
                        checkoutMethod === 'PAYMENT_LINK'
                          ? 'bg-[#FF2638] text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Pay Link</span>
                    </button>
                  )}
                  {sellerConfig.hasAccessCode && (
                    <button
                      type="button"
                      onClick={() => setCheckoutMethod('ACCESS_CODE')}
                      className={`py-2 px-2 rounded-lg flex items-center justify-center gap-1 cursor-pointer ${
                        checkoutMethod === 'ACCESS_CODE'
                          ? 'bg-[#FF2638] text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Code</span>
                    </button>
                  )}
                </div>

                {/* Method Instructions */}
                {checkoutMethod === 'UPI_UTR' && sellerConfig.upiId && (
                  <div className="p-4 rounded-2xl bg-[#16161c] border border-[#282832] flex flex-col sm:flex-row items-center gap-4">
                    {upiQrDataUrl && (
                      <div className="p-2 rounded-xl bg-white shrink-0">
                        <img src={upiQrDataUrl} alt="UPI Payment QR" className="w-32 h-32" />
                      </div>
                    )}
                    <div className="space-y-2 text-xs min-w-0 flex-1">
                      <div className="font-bold text-white">Scan QR with GPay, PhonePe, or Paytm</div>
                      <div className="text-slate-400">
                        Pay <strong className="text-white">₹{checkoutBook.priceInr}</strong> to{' '}
                        <span className="text-slate-200">{sellerConfig.payeeName}</span>
                      </div>
                      <div className="flex items-center gap-2 bg-[#0c0c10] border border-[#24242c] px-2.5 py-1.5 rounded-lg font-mono text-[11px] text-amber-300">
                        <span className="truncate">{sellerConfig.upiId}</span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(sellerConfig.upiId);
                            setCopiedUpi(true);
                            setTimeout(() => setCopiedUpi(false), 1800);
                          }}
                          className="ml-auto text-slate-300 hover:text-white shrink-0 cursor-pointer"
                          aria-label="Copy UPI ID"
                        >
                          {copiedUpi ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-400">
                        After paying, enter your 12-digit UPI UTR / Reference Number below to download immediately.
                      </p>
                    </div>
                  </div>
                )}

                {checkoutMethod === 'PAYMENT_LINK' && activePaymentLink && (
                  <div className="p-4 rounded-2xl bg-[#16161c] border border-[#282832] space-y-3 text-xs">
                    <div className="font-bold text-white">Step 1: Complete Payment on Checkout Page</div>
                    <a
                      href={activePaymentLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black uppercase tracking-wider flex items-center justify-center gap-2"
                    >
                      <span>Open Payment Gateway ({formatBookPrice(checkoutBook, currency).current})</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <p className="text-slate-400">
                      Step 2: Paste your Payment ID / Order ID below to generate your PDF download.
                    </p>
                  </div>
                )}

                {checkoutErrors.length > 0 && (
                  <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-700 text-rose-200 text-xs space-y-1">
                    {checkoutErrors.map((err, i) => (
                      <div key={i}>• {err}</div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      placeholder="Your name on receipt"
                      className="w-full px-3 py-2 rounded-xl bg-[#0a0a0d] border border-[#282832] text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">Email Address</label>
                    <input
                      type="email"
                      required
                      value={buyerEmail}
                      onChange={(e) => setBuyerEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3 py-2 rounded-xl bg-[#0a0a0d] border border-[#282832] text-white"
                    />
                  </div>
                </div>

                <div className="text-xs">
                  <label className="block text-slate-300 font-semibold mb-1">
                    {checkoutMethod === 'UPI_UTR'
                      ? 'UPI Transaction / UTR Reference Number'
                      : checkoutMethod === 'PAYMENT_LINK'
                      ? 'Payment Order / Transaction ID'
                      : 'Seller Unlock / Access Code'}
                  </label>
                  <input
                    type="text"
                    required
                    value={referenceCode}
                    onChange={(e) => setReferenceCode(e.target.value)}
                    placeholder={
                      checkoutMethod === 'UPI_UTR'
                        ? 'e.g. 432198765432'
                        : checkoutMethod === 'PAYMENT_LINK'
                        ? 'e.g. pay_Q1w2E3r4T5'
                        : 'Enter unlock code'
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#0a0a0d] border border-[#282832] text-white font-mono"
                  />
                </div>

                <button
                  type="submit"
                  disabled={checkoutBusy}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-[#FF2638] to-[#c81020] hover:from-[#ff3b4c] hover:to-[#e01426] text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{checkoutBusy ? 'Verifying...' : 'Verify & Unlock Full PDF'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* =================================================== */}
      {/* DRAWER 3: MY LIBRARY / UNLOCKED DOWNLOADS           */}
      {/* =================================================== */}
      {isLibraryOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex justify-end">
          <div className="w-full max-w-md bg-[#111115] border-l border-[#272730] h-full p-6 flex flex-col justify-between overflow-y-auto">
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-[#22222a] pb-4">
                <div className="flex items-center gap-2">
                  <Library className="w-5 h-5 text-[#FF2638]" />
                  <h3 className="text-base font-black text-white uppercase tracking-wide">
                    My Downloaded Library
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsLibraryOpen(false)}
                  className="p-2 rounded-xl bg-[#1a1a20] text-slate-400 hover:text-white cursor-pointer"
                  aria-label="Close library"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {orders.length === 0 ? (
                <div className="py-12 text-center space-y-2 text-xs text-slate-400">
                  <FileText className="w-8 h-8 text-slate-600 mx-auto" />
                  <p>No unlocked books in this browser yet.</p>
                  <p>Download any free edition or unlock a book to keep instant access here.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {orders.map((ord) => {
                    const matched = books.find((b) => b.id === ord.bookId);
                    return (
                      <div
                        key={ord.orderId}
                        className="p-4 rounded-2xl bg-[#17171c] border border-[#272731] space-y-2"
                      >
                        <div className="text-sm font-bold text-white">{ord.bookTitle}</div>
                        <div className="text-[11px] font-mono text-slate-400">
                          Order #{ord.orderId} • {ord.amountLabel}
                        </div>
                        {matched && (
                          <button
                            type="button"
                            onClick={() =>
                              handleDownloadBookPdf(matched, 'full', {
                                buyerName: ord.buyerName,
                                buyerEmail: ord.buyerEmail,
                                orderId: ord.orderId,
                              })
                            }
                            className="w-full py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Re-download PDF</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-[#22222a] text-[11px] text-slate-500">
              Instant local PDF receipts stored privately in your browser.
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

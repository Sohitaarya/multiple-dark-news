import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Globe,
  KeyRound,
  Library,
  Lock,
  Mail,
  MessageSquare,
  Phone,
  QrCode,
  Search,
  ShieldCheck,
  Smartphone,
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
  validateBuyerContact,
  validateOrderVerification,
  validateSupportClaimInput,
} from '../../data/booksCatalogData';
import {
  fetchServerBooksCatalog,
  getActiveOrderForBook,
  getBookOrders,
  getBooksCatalog,
  getSellerPaymentConfig,
  getUploadedPdfBlob,
  isBookUnlocked,
  markBookOrderDownloaded,
  recordBookOrder,
  submitDownloadSupportClaim,
  verifySellerAccessCode,
} from '../../services/booksStoreService';
import { generateBookPdfBytes, triggerPdfDownload } from '../../utils/pdfBookGenerator';
import type { PublicGatewayStatus } from '../../utils/paymentGateways';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (res: any) => void) => void;
    };
  }
}

type CheckoutTabMode = 'RAZORPAY' | 'STRIPE' | PaymentMethodKind;

function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

interface BookStorePageProps {
  selectedBookSlug?: string;
  onNavigate: (view: string, param?: string) => void;
}

export const BookStorePage: React.FC<BookStorePageProps> = ({ selectedBookSlug, onNavigate }) => {
  const [books, setBooks] = useState<BookDefinition[]>(() => getBooksCatalog());
  const [sellerConfig, setSellerConfig] = useState<SellerPaymentConfig>(() => getSellerPaymentConfig());
  const [orders, setOrders] = useState<BookOrderRecord[]>(() => getBookOrders());
  const [gatewayStatus, setGatewayStatus] = useState<PublicGatewayStatus>({
    razorpay: { enabled: false, isLive: false, keyId: '', region: 'India (UPI, Cards, Netbanking — INR ₹)' },
    stripe: { enabled: false, isLive: false, publishableKey: '', region: 'Global / All Countries (Cards, Apple Pay, Google Pay)' },
  });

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
  const [checkoutMethod, setCheckoutMethod] = useState<CheckoutTabMode>('UPI_UTR');
  const [stripeCurrency, setStripeCurrency] = useState<'USD' | 'INR'>('USD');
  const [stripeRedirectUrl, setStripeRedirectUrl] = useState<string>('');
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [referenceCode, setReferenceCode] = useState('');
  const [upiQrDataUrl, setUpiQrDataUrl] = useState<string>('');
  const [upiQrViewMode, setUpiQrViewMode] = useState<'official' | 'amount'>('official');
  const [upiAppLaunched, setUpiAppLaunched] = useState(false);
  const [checkoutErrors, setCheckoutErrors] = useState<string[]>([]);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [latestOrder, setLatestOrder] = useState<{ order: BookOrderRecord; downloadToken?: string } | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Failed-download payment claim modal -> routes to Admin Panel
  const [isSupportClaimOpen, setIsSupportClaimOpen] = useState(false);
  const [supportBookId, setSupportBookId] = useState('');
  const [supportEmail, setSupportEmail] = useState('');
  const [supportPhone, setSupportPhone] = useState('');
  const [supportRef, setSupportRef] = useState('');
  const [supportNote, setSupportNote] = useState('');
  const [supportErrors, setSupportErrors] = useState<string[]>([]);
  const [supportBusy, setSupportBusy] = useState(false);
  const [supportSuccess, setSupportSuccess] = useState<{ claimId: string; message?: string } | null>(null);

  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);

  // Merge server catalog, seller config & active payment gateways (Razorpay + Stripe)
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
          upiQrImageUrl: data.config?.upiQrImageUrl || prev.upiQrImageUrl,
          globalPaymentLink: data.config?.globalPaymentLink || prev.globalPaymentLink,
          whatsappNumber: data.config?.whatsappNumber || prev.whatsappNumber,
          supportEmail: data.config?.supportEmail || prev.supportEmail,
          hasAccessCode: Boolean(data.config?.hasAccessCode || prev.hasAccessCode),
        }));
      })
      .catch(() => {
        // Fallback to local seller config
      });

    fetch('/api/books/payment-gateways')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { success?: boolean; gateways?: PublicGatewayStatus } | null) => {
        if (!active || !data?.success || !data.gateways) return;
        setGatewayStatus(data.gateways);
      })
      .catch(() => {
        // Gateway status optional fallback
      });

    return () => {
      active = false;
    };
  }, []);

  // Verify returning Stripe Checkout Session automatically
  const stripeVerifiedRef = useRef<string | null>(null);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    const sessionId = sp.get('stripe_session_id');
    const cancelled = sp.get('stripe_cancelled');

    if (cancelled === '1') {
      setStatusMessage('Stripe checkout was cancelled. You can preview a sample or try again anytime.');
      window.history.replaceState({}, '', window.location.pathname);
      return;
    }

    if (!sessionId || !/^cs_(test|live)_[A-Za-z0-9]+$/.test(sessionId)) return;
    if (stripeVerifiedRef.current === sessionId) return;
    stripeVerifiedRef.current = sessionId;

    let active = true;
    setStatusMessage('Verifying Stripe payment confirmation...');
    fetch('/api/payments/stripe/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId }),
    })
      .then(async (r) => ({ ok: r.ok, data: await r.json().catch(() => ({})) }))
      .then(({ ok, data }: { ok: boolean; data: { success?: boolean; order?: BookOrderRecord; downloadToken?: string; error?: string } }) => {
        if (!active) return;
        window.history.replaceState({}, '', window.location.pathname);
        if (!ok || !data.success || !data.order) {
          setStatusMessage(data.error || 'Could not confirm Stripe payment yet.');
          return;
        }
        const matched = books.find((b) => b.id === data.order?.bookId) || books[0];
        const saved = recordBookOrder({
          orderId: data.order.orderId,
          book: matched,
          buyerName: data.order.buyerName,
          buyerEmail: data.order.buyerEmail,
          buyerPhone: data.order.buyerPhone || '',
          paymentMethod: 'PAYMENT_LINK',
          referenceCode: data.order.referenceCode,
          amountLabel: data.order.amountLabel,
          downloadToken: data.downloadToken,
        });
        setOrders(getBookOrders());
        setCheckoutBook(matched);
        setLatestOrder({ order: saved, downloadToken: data.downloadToken });
        setStatusMessage(`Payment verified via Stripe! Auto-downloading your 1-time PDF copy of "${matched.title}"...`);
        void handleDownloadBookPdf(matched, 'full', {
          buyerName: saved.buyerName,
          buyerEmail: saved.buyerEmail,
          orderId: saved.orderId,
          downloadToken: data.downloadToken,
        });
      })
      .catch(() => {
        if (active) setStatusMessage('Network error while verifying Stripe payment.');
      });

    return () => {
      active = false;
    };
  }, [books]);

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

  const upiPaymentUri = useMemo(() => {
    if (!checkoutBook || !sellerConfig.upiId || checkoutBook.priceInr <= 0) return '';
    return buildUpiPaymentUri({
      upiId: sellerConfig.upiId,
      payeeName: sellerConfig.payeeName,
      amountInr: checkoutBook.priceInr,
      note: `MDN ${checkoutBook.slug.slice(0, 28)}`,
    });
  }, [checkoutBook, sellerConfig]);

  // Generate scannable UPI QR whenever checkout modal opens for a paid book with UPI configured
  useEffect(() => {
    if (!upiPaymentUri) {
      setUpiQrDataUrl('');
      return;
    }
    QRCode.toDataURL(upiPaymentUri, { width: 220, margin: 1, color: { dark: '#080808', light: '#ffffff' } })
      .then(setUpiQrDataUrl)
      .catch(() => setUpiQrDataUrl(''));
  }, [upiPaymentUri]);

  const contactCheck = useMemo(
    () => validateBuyerContact({ buyerName, buyerEmail, buyerPhone }),
    [buyerName, buyerEmail, buyerPhone]
  );

  const openSupportClaimForBook = (book?: BookDefinition) => {
    const defaultBook =
      book ||
      checkoutBook ||
      selectedBook ||
      books.find((b) => b.published && (b.priceInr > 0 || b.priceUsd > 0)) ||
      books[0];
    setSupportBookId(defaultBook?.id || '');
    setSupportEmail((prev) => prev || buyerEmail);
    setSupportPhone((prev) => prev || buyerPhone);
    setSupportRef((prev) => prev || referenceCode || latestOrder?.order.referenceCode || '');
    setSupportNote('');
    setSupportErrors([]);
    setSupportSuccess(null);
    setIsSupportClaimOpen(true);
  };

  const handleSupportClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSupportErrors([]);
    const check = validateSupportClaimInput({
      buyerEmail: supportEmail,
      buyerPhone: supportPhone,
      bookId: supportBookId,
      referenceCode: supportRef,
      note: supportNote,
    });
    if (!check.valid) {
      setSupportErrors(check.errors);
      return;
    }
    const matched = books.find((b) => b.id === check.sanitized.bookId) || books[0];
    setSupportBusy(true);
    try {
      const res = await submitDownloadSupportClaim({
        bookId: matched?.id || check.sanitized.bookId || 'unknown',
        bookSlug: matched?.slug || 'unknown',
        bookTitle: matched?.title || 'PDF Book Order',
        buyerEmail: check.sanitized.buyerEmail,
        buyerPhone: check.sanitized.buyerPhone,
        paymentMethod: checkoutMethod,
        referenceCode: check.sanitized.referenceCode,
        note: check.sanitized.note || 'Payment done, PDF download did not complete.',
      });
      if (!res.success || !res.claim) {
        setSupportErrors(res.errors || ['Could not submit your claim. Please check Email and Phone number.']);
        return;
      }
      setSupportSuccess({
        claimId: res.claim.claimId,
        message: res.message || 'Your Email & Phone details are saved in Admin Panel.',
      });
      setStatusMessage(`Support ticket #${res.claim.claimId} sent to Admin Panel for verification.`);
    } finally {
      setSupportBusy(false);
    }
  };

  const handleDownloadBookPdf = async (
    book: BookDefinition,
    mode: 'sample' | 'full',
    orderInfo?: { buyerName?: string; buyerEmail?: string; orderId?: string; downloadToken?: string }
  ): Promise<boolean> => {
    const busyKey = `${book.id}:${mode}`;
    setDownloadingId(busyKey);
    const isPaidBook = book.priceInr > 0 || book.priceUsd > 0;
    try {
      const slug = sanitizeBookSlug(book.slug || book.id);
      if (mode === 'full') {
        const activeOrder = orderInfo?.orderId
          ? orders.find((o) => o.orderId === orderInfo.orderId)
          : getActiveOrderForBook(book.id);
        const tokenToUse = orderInfo?.downloadToken || activeOrder?.downloadToken || '';

        if (isPaidBook && activeOrder && (activeOrder.downloadsUsed || 0) >= (activeOrder.maxDownloads || 1) && !orderInfo?.downloadToken) {
          const limitMsg =
            'Only 1 PDF download is allowed per payment. If your PDF did not download properly, submit your Email & Phone via Payment Help.';
          setStatusMessage(limitMsg);
          setCheckoutErrors([limitMsg]);
          return false;
        }

        const markOneDownloadConsumed = () => {
          if (!isPaidBook) return;
          const targetId = orderInfo?.orderId || activeOrder?.orderId || book.id;
          const nextList = markBookOrderDownloaded(targetId);
          setOrders(nextList);
          setLatestOrder((prev) => {
            if (!prev || prev.order.bookId !== book.id) return prev;
            if (orderInfo?.orderId && prev.order.orderId !== orderInfo.orderId) return prev;
            return {
              order: {
                ...prev.order,
                downloadsUsed: Math.max(1, (prev.order.downloadsUsed || 0) + 1),
                maxDownloads: prev.order.maxDownloads || 1,
                downloadToken: undefined,
              },
              downloadToken: undefined,
            };
          });
        };

        // 1. Try IndexedDB uploaded custom PDF binary first (for admin-uploaded local books)
        const localBlob = await getUploadedPdfBlob(book.id);
        if (localBlob && localBlob.byteLength > 0) {
          if (isPaidBook && !tokenToUse && !activeOrder) {
            setStatusMessage('Please complete payment first to download this PDF.');
            return false;
          }
          triggerPdfDownload(localBlob, `${slug}.pdf`);
          markOneDownloadConsumed();
          setStatusMessage(
            `Downloaded "${book.title}" (${(localBlob.byteLength / 1024).toFixed(0)} KB PDF). 1/1 copy per payment used.`
          );
          return true;
        }

        // 2. For uploaded/bundled PDF books, ALWAYS enforce single-use token verification via /api/books/:slug/pdf
        if (book.hasUploadedPdf || book.sourcePdfUrl) {
          const tokenParam = tokenToUse ? `?token=${encodeURIComponent(tokenToUse)}` : '';
          const res = await fetch(`/api/books/${encodeURIComponent(slug)}/pdf${tokenParam}`);
          if (res.ok) {
            const buf = new Uint8Array(await res.arrayBuffer());
            triggerPdfDownload(buf, `${slug}.pdf`);
            markOneDownloadConsumed();
            setStatusMessage(`Downloaded "${book.title}" PDF (1/1 copy per payment used).`);
            return true;
          }

          if (isPaidBook) {
            const errJson = (await res.json().catch(() => ({}))) as { code?: string; error?: string };
            if (errJson.code === 'DOWNLOAD_LIMIT_REACHED' || res.status === 403) {
              markOneDownloadConsumed();
              const msg =
                errJson.error ||
                'Only 1 PDF download is allowed per payment. If you did not receive your file, report with Email & Phone.';
              setStatusMessage(msg);
              setCheckoutErrors([msg]);
              return false;
            }
          }
        }

        // 3. Fallback synthesis ONLY for non-uploaded chapter-generated books (never bypasses paid server PDF 403)
        if (isPaidBook && !activeOrder && !orderInfo?.orderId && !tokenToUse) {
          setStatusMessage('Please complete payment first to download this PDF.');
          return false;
        }
        const bytes = await generateBookPdfBytes(book, {
          mode,
          buyerName: orderInfo?.buyerName,
          buyerEmail: orderInfo?.buyerEmail,
          orderId: orderInfo?.orderId,
        });
        triggerPdfDownload(bytes, `${slug}.pdf`);
        markOneDownloadConsumed();
        setStatusMessage(
          isPaidBook
            ? `Downloaded Full PDF Edition of "${book.title}" (1/1 copy per payment used).`
            : `Downloaded Free PDF Edition of "${book.title}".`
        );
        return true;
      }

      // Sample PDF mode
      const bytes = await generateBookPdfBytes(book, {
        mode: 'sample',
        buyerName: orderInfo?.buyerName,
        buyerEmail: orderInfo?.buyerEmail,
        orderId: orderInfo?.orderId,
      });
      triggerPdfDownload(bytes, `${slug}-sample-preview.pdf`);
      setStatusMessage(`Downloaded Free Sample Preview PDF for "${book.title}".`);
      return true;
    } finally {
      setDownloadingId(null);
    }
  };

  const requireValidContactBeforePayment = (): boolean => {
    if (contactCheck.valid) return true;
    setCheckoutErrors(contactCheck.errors);
    if (!buyerEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail.trim())) {
      emailInputRef.current?.focus();
    } else {
      phoneInputRef.current?.focus();
    }
    return false;
  };

  const openCheckoutForBook = (book: BookDefinition) => {
    setCheckoutErrors([]);
    setLatestOrder(null);
    setReferenceCode('');
    setStripeRedirectUrl('');
    setUpiAppLaunched(false);
    const isFree = book.priceInr <= 0 && book.priceUsd <= 0;
    if (isFree) {
      const order = recordBookOrder({
        book,
        buyerName: 'Reader',
        buyerEmail: '',
        buyerPhone: '',
        paymentMethod: 'FREE',
        referenceCode: 'FREE-EDITION',
        amountLabel: 'Free PDF',
        downloadsUsed: 0,
        maxDownloads: 1,
      });
      setOrders(getBookOrders());
      void handleDownloadBookPdf(book, 'full', { orderId: order.orderId });
      return;
    }

    if (currency === 'USD' && gatewayStatus.stripe.enabled) {
      setCheckoutMethod('STRIPE');
      setStripeCurrency('USD');
    } else if (gatewayStatus.razorpay.enabled && gatewayStatus.razorpay.isLive) {
      setCheckoutMethod('RAZORPAY');
    } else if (sellerConfig.upiId) {
      setCheckoutMethod('UPI_UTR');
    } else if (gatewayStatus.razorpay.enabled) {
      setCheckoutMethod('RAZORPAY');
    } else if (gatewayStatus.stripe.enabled) {
      setCheckoutMethod('STRIPE');
      setStripeCurrency(currency === 'INR' ? 'INR' : 'USD');
    } else if (book.paymentLinkUrl || sellerConfig.globalPaymentLink) {
      setCheckoutMethod('PAYMENT_LINK');
    } else if (sellerConfig.hasAccessCode) {
      setCheckoutMethod('ACCESS_CODE');
    } else {
      setCheckoutMethod('UPI_UTR');
    }

    setCheckoutBook(book);
  };

  const handleRazorpayPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutBook) return;
    setCheckoutErrors([]);
    if (!requireValidContactBeforePayment()) return;

    const { buyerName: trimmedName, buyerEmail: trimmedEmail, buyerPhone: cleanPhone } = contactCheck.sanitized;

    setCheckoutBusy(true);
    try {
      const [scriptLoaded, orderRes] = await Promise.all([
        loadRazorpayCheckoutScript(),
        fetch('/api/payments/razorpay/create-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            bookId: checkoutBook.id,
            buyerName: trimmedName,
            buyerEmail: trimmedEmail,
            buyerPhone: cleanPhone,
          }),
        }),
      ]);

      const orderData = (await orderRes.json().catch(() => ({}))) as {
        success?: boolean;
        keyId?: string;
        orderId?: string;
        amount?: number;
        currency?: string;
        error?: string;
        errors?: string[];
      };

      if (!orderRes.ok || !orderData.success || !orderData.orderId || !orderData.keyId) {
        setCheckoutErrors(orderData.errors || [orderData.error || 'Could not initiate Razorpay checkout.']);
        setCheckoutBusy(false);
        return;
      }

      if (!scriptLoaded || !window.Razorpay) {
        setCheckoutErrors(['Unable to load Razorpay Checkout SDK. Please allow checkout.razorpay.com and try again.']);
        setCheckoutBusy(false);
        return;
      }

      const rzp = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency || 'INR',
        name: 'MultipleDarkNews Digital Store',
        description: checkoutBook.title.slice(0, 100),
        order_id: orderData.orderId,
        prefill: {
          name: trimmedName,
          email: trimmedEmail,
          contact: cleanPhone,
        },
        theme: { color: '#FF2638' },
        modal: {
          ondismiss: () => setCheckoutBusy(false),
        },
        handler: async (resp: {
          razorpay_order_id?: string;
          razorpay_payment_id?: string;
          razorpay_signature?: string;
        }) => {
          try {
            const verifyRes = await fetch('/api/payments/razorpay/verify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                bookId: checkoutBook.id,
                buyerName: trimmedName,
                buyerEmail: trimmedEmail,
                buyerPhone: cleanPhone,
                razorpay_order_id: resp.razorpay_order_id,
                razorpay_payment_id: resp.razorpay_payment_id,
                razorpay_signature: resp.razorpay_signature,
              }),
            });
            const verifyData = (await verifyRes.json().catch(() => ({}))) as {
              success?: boolean;
              order?: BookOrderRecord;
              downloadToken?: string;
              error?: string;
            };
            if (!verifyRes.ok || !verifyData.success || !verifyData.order) {
              setCheckoutErrors([verifyData.error || 'Razorpay payment verification failed.']);
              return;
            }
            const saved = recordBookOrder({
              orderId: verifyData.order.orderId,
              book: checkoutBook,
              buyerName: verifyData.order.buyerName,
              buyerEmail: verifyData.order.buyerEmail,
              buyerPhone: verifyData.order.buyerPhone || cleanPhone,
              paymentMethod: 'PAYMENT_LINK',
              referenceCode: verifyData.order.referenceCode,
              amountLabel: verifyData.order.amountLabel,
              downloadToken: verifyData.downloadToken,
            });
            setOrders(getBookOrders());
            setLatestOrder({ order: saved, downloadToken: verifyData.downloadToken });
            await handleDownloadBookPdf(checkoutBook, 'full', {
              buyerName: saved.buyerName,
              buyerEmail: saved.buyerEmail,
              orderId: saved.orderId,
              downloadToken: verifyData.downloadToken,
            });
          } finally {
            setCheckoutBusy(false);
          }
        },
      });
      rzp.on('payment.failed', (failEvent: { error?: { description?: string } }) => {
        setCheckoutErrors([failEvent?.error?.description || 'Payment failed inside Razorpay. Please retry.']);
        setCheckoutBusy(false);
      });
      rzp.open();
    } catch (err: any) {
      setCheckoutErrors([err?.message || 'Razorpay checkout failed to start.']);
      setCheckoutBusy(false);
    }
  };

  const handleStripeCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutBook) return;
    setCheckoutErrors([]);
    setStripeRedirectUrl('');
    if (!requireValidContactBeforePayment()) return;

    const { buyerName: trimmedName, buyerEmail: trimmedEmail, buyerPhone: cleanPhone } = contactCheck.sanitized;

    setCheckoutBusy(true);
    try {
      const res = await fetch('/api/payments/stripe/create-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookId: checkoutBook.id,
          buyerName: trimmedName,
          buyerEmail: trimmedEmail,
          buyerPhone: cleanPhone,
          currency: stripeCurrency,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        checkoutUrl?: string;
        error?: string;
        errors?: string[];
      };

      if (!res.ok || !data.success || !data.checkoutUrl) {
        setCheckoutErrors(data.errors || [data.error || 'Could not start Stripe Checkout session.']);
        return;
      }

      setStripeRedirectUrl(data.checkoutUrl);
      if (window.top && window.top !== window) {
        try {
          window.top.location.href = data.checkoutUrl;
        } catch {
          // Cross-origin preview iframe blocks top navigation; backup button is shown below
        }
      } else {
        window.location.assign(data.checkoutUrl);
      }
    } catch (err: any) {
      setCheckoutErrors([err?.message || 'Network error while connecting to Stripe.']);
    } finally {
      setCheckoutBusy(false);
    }
  };

  const handleCheckoutVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutBook) return;
    if (checkoutMethod === 'RAZORPAY') {
      await handleRazorpayPay(e);
      return;
    }
    if (checkoutMethod === 'STRIPE') {
      await handleStripeCheckout(e);
      return;
    }
    setCheckoutErrors([]);

    const check = validateOrderVerification({
      buyerName,
      buyerEmail,
      buyerPhone,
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
            buyerPhone: check.sanitized.buyerPhone,
            paymentMethod: checkoutMethod,
            referenceCode: check.sanitized.referenceCode,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            success?: boolean;
            pendingVerification?: boolean;
            message?: string;
            order?: BookOrderRecord;
            downloadToken?: string;
            error?: string;
            errors?: string[];
          };
          if (data.success) {
            if (data.pendingVerification) {
              setCheckoutBusy(false);
              setStatusMessage(data.message || 'UPI UTR submitted for admin verification. Once verified, your download link will be emailed.');
              if (data.order) {
                setLatestOrder({ order: data.order });
              }
              return;
            }
            if (data.order) {
              const saved = recordBookOrder({
                orderId: data.order.orderId,
                book: checkoutBook,
                buyerName: data.order.buyerName,
                buyerEmail: data.order.buyerEmail,
                buyerPhone: data.order.buyerPhone || check.sanitized.buyerPhone,
                paymentMethod: data.order.paymentMethod,
                referenceCode: data.order.referenceCode,
                amountLabel: formatBookPrice(checkoutBook, currency).current,
                downloadToken: data.downloadToken,
              });
              setOrders(getBookOrders());
              setLatestOrder({ order: saved, downloadToken: data.downloadToken });
              await handleDownloadBookPdf(checkoutBook, 'full', {
                buyerName: saved.buyerName,
                buyerEmail: saved.buyerEmail,
                orderId: saved.orderId,
                downloadToken: data.downloadToken,
              });
              return;
            }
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
        buyerPhone: check.sanitized.buyerPhone,
        paymentMethod: checkoutMethod,
        referenceCode: check.sanitized.referenceCode,
        amountLabel: formatBookPrice(checkoutBook, currency).current,
      });
      setOrders(getBookOrders());
      setLatestOrder({ order: saved });
      await handleDownloadBookPdf(checkoutBook, 'full', {
        buyerName: saved.buyerName,
        buyerEmail: saved.buyerEmail,
        orderId: saved.orderId,
      });
    } finally {
      setCheckoutBusy(false);
    }
  };

  const activePaymentLink = checkoutBook?.paymentLinkUrl || sellerConfig.globalPaymentLink;
  const hasDirectDigitalGateway = Boolean(
    gatewayStatus.razorpay.enabled ||
      gatewayStatus.stripe.enabled ||
      sellerConfig.upiId ||
      activePaymentLink ||
      sellerConfig.hasAccessCode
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
                onClick={() => openSupportClaimForBook(selectedBook)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#121215] hover:bg-[#1a1a1f] border border-amber-600/40 text-xs font-semibold text-amber-300 cursor-pointer"
              >
                <AlertCircle className="w-3.5 h-3.5" />
                <span>Payment Help</span>
              </button>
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
                          {p.isFree ? 'No account required' : 'One-time payment • Auto PDF download (1 copy per payment)'}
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
                    blueprints, and free study guides. Read a real multi-page sample preview before buying.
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
                      onClick={() => openSupportClaimForBook()}
                      className="px-4 py-3 rounded-xl bg-[#141418] hover:bg-[#1c1c22] border border-amber-600/40 text-xs font-bold text-amber-300 flex items-center gap-2 cursor-pointer"
                    >
                      <AlertCircle className="w-4 h-4" />
                      <span>Payment Done, PDF Didn&apos;t Download?</span>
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
              (() => {
                const isPaidReceipt =
                  latestOrder.order.amountLabel !== 'Free PDF' &&
                  (checkoutBook.priceInr > 0 || checkoutBook.priceUsd > 0);
                const downloadsUsed = latestOrder.order.downloadsUsed || 0;
                const maxDownloads = latestOrder.order.maxDownloads || 1;
                const limitReached = isPaidReceipt && downloadsUsed >= maxDownloads;
                return (
                  <div className="p-5 rounded-2xl bg-emerald-950/50 border border-emerald-700/70 space-y-4">
                    <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
                      <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                      <span>PDF Book Unlocked — Receipt #{latestOrder.order.orderId}</span>
                    </div>
                    <div className="text-xs text-slate-300 space-y-1 font-mono">
                      <div>Email: {latestOrder.order.buyerEmail}</div>
                      {latestOrder.order.buyerPhone && <div>Phone: {latestOrder.order.buyerPhone}</div>}
                      <div>Ref: {latestOrder.order.referenceCode}</div>
                      <div>
                        Downloads Used: {downloadsUsed} / {maxDownloads} (1 PDF per payment)
                      </div>
                    </div>

                    {limitReached ? (
                      <div className="space-y-2.5">
                        <div className="p-3 rounded-xl bg-amber-950/60 border border-amber-700/60 text-xs text-amber-200 leading-relaxed">
                          Your 1-time PDF download for this payment is complete. If your PDF download failed or got
                          interrupted, submit your Email &amp; Phone below to send an alert to Admin Panel.
                        </div>
                        <button
                          type="button"
                          disabled
                          className="w-full py-3 rounded-xl bg-slate-800 text-slate-400 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-not-allowed"
                        >
                          <Lock className="w-4 h-4" />
                          <span>PDF Downloaded (1/1 Copy Limit Used)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openSupportClaimForBook(checkoutBook)}
                          className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <AlertCircle className="w-4 h-4" />
                          <span>PDF Didn&apos;t Download? Report to Admin</span>
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={downloadingId === `${checkoutBook.id}:full`}
                        onClick={() =>
                          handleDownloadBookPdf(checkoutBook, 'full', {
                            buyerName: latestOrder.order.buyerName,
                            buyerEmail: latestOrder.order.buyerEmail,
                            orderId: latestOrder.order.orderId,
                            downloadToken: latestOrder.downloadToken,
                          })
                        }
                        className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                      >
                        <Download className="w-4 h-4" />
                        <span>
                          {downloadingId === `${checkoutBook.id}:full`
                            ? 'Downloading Your PDF Copy...'
                            : 'Download Full PDF Now (1 Copy Only)'}
                        </span>
                      </button>
                    )}
                  </div>
                );
              })()
            ) : !hasDirectDigitalGateway ? (
              /* Honest Pending Seller Payment Configuration State */
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-amber-950/40 border border-amber-700/60 text-xs text-amber-200 space-y-2 leading-relaxed">
                  <div className="font-bold text-amber-300">
                    Direct UPI / Gateway Checkout Not Yet Configured by Seller
                  </div>
                  <p>
                    Online gateway secrets (Razorpay / Stripe) are not active in this runtime, and no manual UPI ID
                    or payment link is saved yet. Download the Free Sample PDF or complete order via WhatsApp / Email below.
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
              /* Real Gateway Checkout: Email + Phone Required Before Payment, Auto PDF Download (1/1 Copy) */
              <form onSubmit={handleCheckoutVerifySubmit} className="space-y-4">
                {/* Step 1: Mandatory Email & Phone BEFORE Payment */}
                <div className="p-4 rounded-2xl bg-[#16161c] border border-[#282832] space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white uppercase tracking-wider text-[11px]">
                      Step 1: Enter Email &amp; Phone to Unlock Payment
                    </span>
                    <span
                      className={`font-mono text-[10px] font-bold ${
                        contactCheck.valid ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {contactCheck.valid ? 'AUTO PAYMENT READY' : 'REQUIRED'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="checkout-buyer-email" className="block text-slate-300 font-semibold mb-1">
                        Email Address *
                      </label>
                      <input
                        id="checkout-buyer-email"
                        ref={emailInputRef}
                        type="email"
                        required
                        value={buyerEmail}
                        onChange={(e) => {
                          setBuyerEmail(e.target.value);
                          setCheckoutErrors([]);
                        }}
                        placeholder="you@example.com"
                        className="w-full px-3 py-2 rounded-xl bg-[#0a0a0d] border border-[#282832] focus:border-emerald-500 focus:outline-none text-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="checkout-buyer-phone" className="block text-slate-300 font-semibold mb-1">
                        Phone Number *
                      </label>
                      <input
                        id="checkout-buyer-phone"
                        ref={phoneInputRef}
                        type="tel"
                        required
                        value={buyerPhone}
                        onChange={(e) => {
                          setBuyerPhone(e.target.value);
                          setCheckoutErrors([]);
                        }}
                        placeholder="10-digit mobile number"
                        className="w-full px-3 py-2 rounded-xl bg-[#0a0a0d] border border-[#282832] focus:border-emerald-500 focus:outline-none text-white font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="checkout-buyer-name" className="block text-slate-400 font-semibold mb-1">
                      Full Name (Optional)
                    </label>
                    <input
                      id="checkout-buyer-name"
                      type="text"
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      placeholder="Your name on receipt"
                      className="w-full px-3 py-2 rounded-xl bg-[#0a0a0d] border border-[#282832] focus:border-[#FF2638] focus:outline-none text-white"
                    />
                  </div>

                  {!contactCheck.valid ? (
                    <div className="flex items-center gap-2 text-[11px] text-amber-300 bg-amber-950/40 border border-amber-700/40 rounded-xl px-3 py-2">
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>Enter a valid Email Address &amp; 10-digit Phone Number above to unlock Auto Payment &amp; QR.</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-[11px] text-emerald-300 bg-emerald-950/40 border border-emerald-700/40 rounded-xl px-3 py-2">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Details verified — click QR or Pay button below; PDF auto-downloads once (1 copy limit).</span>
                    </div>
                  )}
                </div>

                {/* Payment Method Switcher */}
                <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-[#0a0a0d] border border-[#22222a] text-[11px] font-bold">
                  {sellerConfig.upiId && (
                    <button
                      type="button"
                      onClick={() => {
                        setCheckoutMethod('UPI_UTR');
                        setCheckoutErrors([]);
                      }}
                      className={`flex-1 min-w-[125px] py-2 px-2.5 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer ${
                        checkoutMethod === 'UPI_UTR' ? 'bg-[#FF2638] text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>India (UPI QR / App)</span>
                    </button>
                  )}
                  {gatewayStatus.razorpay.enabled && (gatewayStatus.razorpay.isLive || !sellerConfig.upiId) && (
                    <button
                      type="button"
                      onClick={() => {
                        setCheckoutMethod('RAZORPAY');
                        setCheckoutErrors([]);
                      }}
                      className={`flex-1 min-w-[120px] py-2 px-2.5 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer ${
                        checkoutMethod === 'RAZORPAY' ? 'bg-[#FF2638] text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>India (Razorpay)</span>
                    </button>
                  )}
                  {gatewayStatus.stripe.enabled && (
                    <button
                      type="button"
                      onClick={() => {
                        setCheckoutMethod('STRIPE');
                        setCheckoutErrors([]);
                      }}
                      className={`flex-1 min-w-[120px] py-2 px-2.5 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer ${
                        checkoutMethod === 'STRIPE' ? 'bg-[#FF2638] text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Globe className="w-3.5 h-3.5" />
                      <span>Global (Stripe)</span>
                    </button>
                  )}
                  {activePaymentLink && (
                    <button
                      type="button"
                      onClick={() => setCheckoutMethod('PAYMENT_LINK')}
                      className={`flex-1 min-w-[90px] py-2 px-2 rounded-lg flex items-center justify-center gap-1 cursor-pointer ${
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
                      className={`flex-1 min-w-[80px] py-2 px-2 rounded-lg flex items-center justify-center gap-1 cursor-pointer ${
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
                {checkoutMethod === 'RAZORPAY' && (
                  <div className="p-4 rounded-2xl bg-[#16161c] border border-[#282832] space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white">India Auto-Pay Checkout — Razorpay</span>
                      <span className="font-mono text-emerald-400 font-bold">
                        ₹{checkoutBook.priceInr.toLocaleString('en-IN')} INR
                      </span>
                    </div>
                    <p className="text-slate-400 leading-relaxed">
                      Pay instantly via UPI (GPay, PhonePe, Paytm), Cards, or Netbanking. Your PDF starts downloading
                      automatically immediately after payment (1 copy per payment).
                    </p>
                  </div>
                )}

                {checkoutMethod === 'STRIPE' && (
                  <div className="p-4 rounded-2xl bg-[#16161c] border border-[#282832] space-y-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white">All Countries — Stripe Auto Checkout</span>
                      <div className="inline-flex rounded-lg bg-[#0c0c10] border border-[#24242c] p-0.5 font-mono text-[11px]">
                        <button
                          type="button"
                          onClick={() => setStripeCurrency('USD')}
                          className={`px-2 py-1 rounded-md cursor-pointer ${
                            stripeCurrency === 'USD' ? 'bg-slate-800 text-white font-bold' : 'text-slate-400'
                          }`}
                        >
                          USD ${checkoutBook.priceUsd || Math.max(1, Math.round(checkoutBook.priceInr / 80))}
                        </button>
                        <button
                          type="button"
                          onClick={() => setStripeCurrency('INR')}
                          className={`px-2 py-1 rounded-md cursor-pointer ${
                            stripeCurrency === 'INR' ? 'bg-slate-800 text-white font-bold' : 'text-slate-400'
                          }`}
                        >
                          INR ₹{checkoutBook.priceInr}
                        </button>
                      </div>
                    </div>
                    <p className="text-slate-400 leading-relaxed">
                      Secure global checkout (Visa, Mastercard, Amex, Apple Pay, Google Pay). Redirects back here and
                      auto-downloads 1 copy of your PDF immediately.
                    </p>
                    {stripeRedirectUrl && (
                      <a
                        href={stripeRedirectUrl}
                        target="_top"
                        className="w-full py-2.5 px-4 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-black uppercase tracking-wider flex items-center justify-center gap-2"
                      >
                        <span>Continue to Stripe Checkout Page</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                )}

                {checkoutMethod === 'UPI_UTR' && sellerConfig.upiId && (
                  <div className="p-4 rounded-2xl bg-[#16161c] border border-[#282832] flex flex-col sm:flex-row items-center gap-4">
                    {(sellerConfig.upiQrImageUrl || upiQrDataUrl) && (
                      <div className="flex flex-col items-center gap-2 shrink-0">
                        <div className="relative">
                          {contactCheck.valid ? (
                            <a
                              href={upiPaymentUri}
                              onClick={() => setUpiAppLaunched(true)}
                              aria-label={`Click QR code to open UPI app and pay ₹${checkoutBook.priceInr}`}
                              className="group relative block rounded-2xl bg-white p-2 border-2 border-[#2c2c38] hover:border-emerald-400 shadow-lg transition-all cursor-pointer"
                            >
                              {sellerConfig.upiQrImageUrl && upiQrViewMode === 'official' ? (
                                <img
                                  src={sellerConfig.upiQrImageUrl}
                                  alt="Scan or Tap QR Code to Pay via UPI"
                                  className="w-40 h-40 sm:w-44 sm:h-44 rounded-lg object-contain"
                                />
                              ) : (
                                upiQrDataUrl && (
                                  <img
                                    src={upiQrDataUrl}
                                    alt={`Scan or Tap QR Code to Pay ₹${checkoutBook.priceInr} via UPI`}
                                    className="w-40 h-40 sm:w-44 sm:h-44 rounded-lg object-contain"
                                  />
                                )
                              )}
                              <span className="mt-1.5 block text-center text-[10px] font-extrabold uppercase tracking-wide text-slate-900 group-hover:text-emerald-700">
                                Tap QR to Open UPI App →
                              </span>
                            </a>
                          ) : (
                            <button
                              type="button"
                              onClick={requireValidContactBeforePayment}
                              aria-label="Enter email and phone to unlock UPI QR code"
                              className="relative block rounded-2xl bg-white p-2 border-2 border-[#2c2c38] shadow-lg overflow-hidden cursor-pointer"
                            >
                              <img
                                src={sellerConfig.upiQrImageUrl || upiQrDataUrl}
                                alt="UPI Payment QR (Locked until Email and Phone entered)"
                                className="w-40 h-40 sm:w-44 sm:h-44 rounded-lg object-contain blur-sm opacity-45 select-none"
                              />
                              <div className="absolute inset-0 bg-slate-950/65 flex flex-col items-center justify-center p-3 text-center gap-1.5">
                                <Lock className="w-5 h-5 text-amber-400" />
                                <span className="text-[11px] font-extrabold text-white leading-tight">
                                  Enter Email &amp; Phone Above to Unlock QR
                                </span>
                              </div>
                            </button>
                          )}
                        </div>
                        {contactCheck.valid && sellerConfig.upiQrImageUrl && upiQrDataUrl && (
                          <div className="inline-flex items-center gap-1 rounded-lg bg-[#0c0c10] border border-[#24242c] p-0.5 text-[10px] font-semibold">
                            <button
                              type="button"
                              onClick={() => setUpiQrViewMode('official')}
                              className={`px-2 py-1 rounded-md cursor-pointer ${
                                upiQrViewMode === 'official' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
                              }`}
                            >
                              Standard QR
                            </button>
                            <button
                              type="button"
                              onClick={() => setUpiQrViewMode('amount')}
                              className={`px-2 py-1 rounded-md cursor-pointer ${
                                upiQrViewMode === 'amount' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
                              }`}
                            >
                              ₹{checkoutBook.priceInr} QR
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                    <div className="space-y-3 text-xs min-w-0 flex-1 w-full">
                      <div className="font-bold text-white text-sm">
                        Instant UPI Pay — <span className="text-emerald-400 font-mono">₹{checkoutBook.priceInr}</span>
                      </div>
                      <p className="text-slate-300 leading-relaxed">
                        Click the QR code or tap the UPI button below to launch your payment app (GPay, PhonePe, Paytm,
                        BHIM) automatically.
                      </p>
                      <div className="flex flex-col sm:flex-row gap-2">
                        {upiPaymentUri &&
                          (contactCheck.valid ? (
                            <a
                              href={upiPaymentUri}
                              onClick={() => setUpiAppLaunched(true)}
                              className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/40 transition-colors"
                            >
                              <Smartphone className="w-4 h-4 shrink-0" />
                              <span>Pay ₹{checkoutBook.priceInr} via UPI App</span>
                            </a>
                          ) : (
                            <button
                              type="button"
                              onClick={requireValidContactBeforePayment}
                              className="flex-1 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-amber-600/50 text-amber-200 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                            >
                              <Lock className="w-4 h-4 shrink-0" />
                              <span>Pay ₹{checkoutBook.priceInr} via UPI App</span>
                            </button>
                          ))}
                        {contactCheck.valid && sellerConfig.upiQrImageUrl && (
                          <a
                            href={sellerConfig.upiQrImageUrl}
                            download="upi-payment-qr.png"
                            className="py-2.5 px-3 rounded-xl bg-[#0c0c10] hover:bg-slate-800 border border-[#2c2c38] text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <Download className="w-3.5 h-3.5 shrink-0" />
                            <span>Save QR</span>
                          </a>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        {upiAppLaunched
                          ? 'UPI app opened! Once payment completes, paste your 12-digit UTR / Reference ID below for instant 1-copy PDF auto-download.'
                          : `After paying ₹${checkoutBook.priceInr}, paste your 12-digit UPI UTR below — PDF downloads automatically once (1 copy limit).`}
                      </p>
                    </div>
                  </div>
                )}

                {checkoutMethod === 'PAYMENT_LINK' && activePaymentLink && (
                  <div className="p-4 rounded-2xl bg-[#16161c] border border-[#282832] space-y-3 text-xs">
                    <div className="font-bold text-white">Step 2: Complete Payment on Checkout Page</div>
                    {contactCheck.valid ? (
                      <a
                        href={activePaymentLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full py-2.5 px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black uppercase tracking-wider flex items-center justify-center gap-2"
                      >
                        <span>Open Payment Gateway ({formatBookPrice(checkoutBook, currency).current})</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={requireValidContactBeforePayment}
                        className="w-full py-2.5 px-4 rounded-xl bg-slate-800 border border-amber-600/50 text-amber-200 font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>Enter Email &amp; Phone to Unlock Pay Link</span>
                      </button>
                    )}
                    <p className="text-slate-400">
                      After paying, paste your Payment ID / Order ID below to auto-download 1 PDF copy.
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

                {(checkoutMethod === 'UPI_UTR' ||
                  checkoutMethod === 'PAYMENT_LINK' ||
                  checkoutMethod === 'ACCESS_CODE') && (
                  <div className="text-xs">
                    <label htmlFor="checkout-reference-code" className="block text-slate-300 font-semibold mb-1">
                      {checkoutMethod === 'UPI_UTR'
                        ? 'UPI Transaction / UTR Reference Number *'
                        : checkoutMethod === 'PAYMENT_LINK'
                        ? 'Payment Order / Transaction ID *'
                        : 'Seller Unlock / Access Code *'}
                    </label>
                    <input
                      id="checkout-reference-code"
                      type="text"
                      required
                      value={referenceCode}
                      onChange={(e) => setReferenceCode(e.target.value)}
                      placeholder={
                        checkoutMethod === 'UPI_UTR'
                          ? 'e.g. 432198765432 (12-digit UTR)'
                          : checkoutMethod === 'PAYMENT_LINK'
                          ? 'e.g. pay_Q1w2E3r4T5'
                          : 'Enter unlock code'
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#0a0a0d] border border-[#282832] text-white font-mono"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={checkoutBusy}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-[#FF2638] to-[#c81020] hover:from-[#ff3b4c] hover:to-[#e01426] text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>
                    {checkoutBusy
                      ? 'Verifying & Starting Download...'
                      : checkoutMethod === 'RAZORPAY'
                      ? `Pay ₹${checkoutBook.priceInr.toLocaleString('en-IN')} with Razorpay`
                      : checkoutMethod === 'STRIPE'
                      ? `Pay ${
                          stripeCurrency === 'INR'
                            ? `₹${checkoutBook.priceInr.toLocaleString('en-IN')}`
                            : `$${checkoutBook.priceUsd || Math.max(1, Math.round(checkoutBook.priceInr / 80))}`
                        } via Stripe (Global)`
                      : 'Verify & Auto-Download Full PDF (1 Copy)'}
                  </span>
                </button>

                <div className="pt-2 border-t border-[#22222a] text-center">
                  <button
                    type="button"
                    onClick={() => openSupportClaimForBook(checkoutBook)}
                    className="text-xs text-amber-300 hover:text-amber-200 underline inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>Payment done, but PDF didn&apos;t download? Enter Email &amp; Phone for Admin Help →</span>
                  </button>
                </div>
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
                  <p>Download any free edition or unlock a book to view your receipts here.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {orders.map((ord) => {
                    const matched = books.find((b) => b.id === ord.bookId);
                    const isPaidOrder = ord.amountLabel !== 'Free PDF';
                    const downloadsUsed = ord.downloadsUsed || 0;
                    const maxDownloads = ord.maxDownloads || 1;
                    const limitUsed = isPaidOrder && downloadsUsed >= maxDownloads;
                    return (
                      <div
                        key={ord.orderId}
                        className="p-4 rounded-2xl bg-[#17171c] border border-[#272731] space-y-2.5"
                      >
                        <div className="text-sm font-bold text-white">{ord.bookTitle}</div>
                        <div className="text-[11px] font-mono text-slate-400">
                          Order #{ord.orderId} • {ord.amountLabel}
                          {isPaidOrder ? ` • ${downloadsUsed}/${maxDownloads} copy downloaded` : ''}
                        </div>
                        {matched &&
                          (limitUsed ? (
                            <div className="space-y-2">
                              <button
                                type="button"
                                disabled
                                className="w-full py-2 rounded-xl bg-slate-800 text-slate-400 font-black text-xs uppercase flex items-center justify-center gap-1.5 cursor-not-allowed"
                              >
                                <Lock className="w-3.5 h-3.5" />
                                <span>Downloaded (1/1 Copy Limit Used)</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setIsLibraryOpen(false);
                                  openSupportClaimForBook(matched);
                                }}
                                className="w-full py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <AlertCircle className="w-3.5 h-3.5" />
                                <span>Didn&apos;t Receive File? Report to Admin</span>
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                handleDownloadBookPdf(matched, 'full', {
                                  buyerName: ord.buyerName,
                                  buyerEmail: ord.buyerEmail,
                                  orderId: ord.orderId,
                                  downloadToken: ord.downloadToken,
                                })
                              }
                              className="w-full py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>{isPaidOrder ? 'Download PDF (1 Remaining)' : 'Download Free PDF'}</span>
                            </button>
                          ))}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-[#22222a] space-y-2 text-[11px] text-slate-500">
              <div>1 paid purchase entitles 1 instant single-file PDF download.</div>
              <button
                type="button"
                onClick={() => {
                  setIsLibraryOpen(false);
                  openSupportClaimForBook();
                }}
                className="text-amber-300 hover:text-amber-200 underline font-semibold cursor-pointer"
              >
                Paid, but PDF didn&apos;t download? Send Email &amp; Phone to Admin →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================== */}
      {/* MODAL 4: FAILED DOWNLOAD SUPPORT CLAIM -> ADMIN     */}
      {/* =================================================== */}
      {isSupportClaimOpen && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#111115] border border-[#2a2a34] rounded-3xl max-w-md w-full max-h-[92vh] overflow-y-auto p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono text-amber-400 uppercase tracking-wider font-bold">
                  Payment Done • PDF Didn&apos;t Download?
                </div>
                <h3 className="text-lg font-black text-white mt-0.5">Send Details to Admin Panel</h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Enter your Email &amp; Phone Number below. Your claim goes straight to the Admin Panel so your 1-time
                  PDF copy can be verified and delivered.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsSupportClaimOpen(false)}
                className="p-2 rounded-xl bg-[#1a1a20] text-slate-400 hover:text-white cursor-pointer"
                aria-label="Close payment help modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {supportSuccess ? (
              <div className="p-5 rounded-2xl bg-emerald-950/50 border border-emerald-700/70 space-y-3 text-xs">
                <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  <span>Request Sent — Ticket #{supportSuccess.claimId}</span>
                </div>
                <p className="text-slate-200 leading-relaxed">
                  {supportSuccess.message ||
                    'Your Email Address and Phone Number have been logged in the Admin Panel for priority PDF delivery.'}
                </p>
                <button
                  type="button"
                  onClick={() => setIsSupportClaimOpen(false)}
                  className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black uppercase tracking-wider cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleSupportClaimSubmit} className="space-y-3 text-xs">
                {supportErrors.length > 0 && (
                  <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-700 text-rose-200 space-y-1">
                    {supportErrors.map((err, idx) => (
                      <div key={idx}>• {err}</div>
                    ))}
                  </div>
                )}

                <div>
                  <label htmlFor="support-book-select" className="block text-slate-300 font-semibold mb-1">
                    Book Purchased *
                  </label>
                  <select
                    id="support-book-select"
                    value={supportBookId}
                    onChange={(e) => setSupportBookId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#0a0a0d] border border-[#282832] text-white"
                  >
                    {books
                      .filter((b) => b.published)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.title} ({formatBookPrice(b, currency).current})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="support-email" className="block text-slate-300 font-semibold mb-1">
                    Email Address Used for Payment *
                  </label>
                  <input
                    id="support-email"
                    type="email"
                    required
                    value={supportEmail}
                    onChange={(e) => setSupportEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3 py-2 rounded-xl bg-[#0a0a0d] border border-[#282832] text-white"
                  />
                </div>

                <div>
                  <label htmlFor="support-phone" className="block text-slate-300 font-semibold mb-1">
                    Phone / WhatsApp Number *
                  </label>
                  <div className="relative">
                    <Phone className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="support-phone"
                      type="tel"
                      required
                      value={supportPhone}
                      onChange={(e) => setSupportPhone(e.target.value)}
                      placeholder="10-digit mobile number"
                      className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#0a0a0d] border border-[#282832] text-white font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="support-ref" className="block text-slate-300 font-semibold mb-1">
                    UPI UTR / Payment ID (Optional)
                  </label>
                  <input
                    id="support-ref"
                    type="text"
                    value={supportRef}
                    onChange={(e) => setSupportRef(e.target.value)}
                    placeholder="e.g. 432198765432 or pay_..."
                    className="w-full px-3 py-2 rounded-xl bg-[#0a0a0d] border border-[#282832] text-white font-mono"
                  />
                </div>

                <div>
                  <label htmlFor="support-note" className="block text-slate-300 font-semibold mb-1">
                    What happened? (Optional)
                  </label>
                  <textarea
                    id="support-note"
                    rows={2}
                    value={supportNote}
                    onChange={(e) => setSupportNote(e.target.value)}
                    placeholder="e.g. Amount debited via UPI, browser closed before PDF downloaded"
                    className="w-full px-3 py-2 rounded-xl bg-[#0a0a0d] border border-[#282832] text-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={supportBusy}
                  className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <AlertCircle className="w-4 h-4" />
                  <span>{supportBusy ? 'Sending to Admin Panel...' : 'Send Email & Phone to Admin Panel'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

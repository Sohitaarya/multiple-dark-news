import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import {
  computeHmacSha256Hex,
  computeStripeAmount,
  getPublicGatewayStatus,
  issueEdgeBookToken,
  resolveSafeCheckoutOrigin,
  validateBuyerIdentity,
  verifyAndDecodeEdgeBookToken,
  verifyEdgeBookToken,
  verifyRazorpayPaymentSignature,
} from './paymentGateways';
import { issueBookDownloadToken, consumeServerBookDownloadToken } from './serverBookStore';
import { BUILTIN_BOOKS_CATALOG } from '../data/booksCatalogData';

test('getPublicGatewayStatus exposes only public keys, isLive flag, and never leaks secrets', () => {
  const status = getPublicGatewayStatus({
    razorpayKeyId: 'rzp_test_public123',
    razorpayKeySecret: 'super_secret_rzp',
    stripePublishableKey: 'pk_test_public123',
    stripeSecretKey: 'sk_test_super_secret',
  });
  assert.equal(status.razorpay.enabled, true);
  assert.equal(status.razorpay.isLive, false);
  assert.equal(status.razorpay.keyId, 'rzp_test_public123');
  assert.equal(status.stripe.enabled, true);
  assert.equal(status.stripe.isLive, false);
  assert.equal(status.stripe.publishableKey, 'pk_test_public123');
  const serialized = JSON.stringify(status);
  assert.equal(serialized.includes('super_secret_rzp'), false);
  assert.equal(serialized.includes('sk_test_super_secret'), false);

  const liveStatus = getPublicGatewayStatus({
    razorpayKeyId: 'rzp_live_public999',
    razorpayKeySecret: 'live_secret_rzp',
    stripePublishableKey: 'pk_live_public999',
    stripeSecretKey: 'sk_live_secret',
  });
  assert.equal(liveStatus.razorpay.isLive, true);
  assert.equal(liveStatus.stripe.isLive, true);
});

test('validateBuyerIdentity enforces valid email and 10-15 digit phone number', () => {
  const missingPhone = validateBuyerIdentity({
    buyerEmail: 'buyer@example.com',
    buyerPhone: '12345',
  });
  assert.equal(missingPhone.valid, false);

  const missingEmail = validateBuyerIdentity({
    buyerEmail: 'bad-email',
    buyerPhone: '+91 98765-43210',
  });
  assert.equal(missingEmail.valid, false);

  const validMinimal = validateBuyerIdentity({
    buyerEmail: 'Buyer@Example.com ',
    buyerPhone: '+91 98765-43210',
  });
  assert.equal(validMinimal.valid, true);
  assert.equal(validMinimal.buyerEmail, 'buyer@example.com');
  assert.equal(validMinimal.buyerPhone, '919876543210');
  assert.equal(validMinimal.buyerName, 'buyer');
});

test('verifyRazorpayPaymentSignature validates authentic HMAC signatures and rejects tampering', async () => {
  const secret = 'test_rzp_secret_key';
  const orderId = 'order_ABC123456';
  const paymentId = 'pay_XYZ987654';
  const validSig = await computeHmacSha256Hex(secret, `${orderId}|${paymentId}`);

  assert.equal(
    await verifyRazorpayPaymentSignature({
      orderId,
      paymentId,
      signature: validSig,
      keySecret: secret,
    }),
    true
  );

  assert.equal(
    await verifyRazorpayPaymentSignature({
      orderId,
      paymentId: 'pay_TAMPERED999',
      signature: validSig,
      keySecret: secret,
    }),
    false
  );
});

test('issueEdgeBookToken embeds unique jti and verifyAndDecodeEdgeBookToken prevents cross-book reuse', async () => {
  const signingSecret = 'edge-signing-secret-xyz';
  const tokenA = await issueEdgeBookToken('book-inner-game-of-tennis', 'MDN-RZP-1', signingSecret);
  const tokenB = await issueEdgeBookToken('book-inner-game-of-tennis', 'MDN-RZP-1', signingSecret);

  const decA = await verifyAndDecodeEdgeBookToken(tokenA, 'book-inner-game-of-tennis', signingSecret);
  const decB = await verifyAndDecodeEdgeBookToken(tokenB, 'book-inner-game-of-tennis', signingSecret);
  assert.equal(decA.valid, true);
  assert.equal(decB.valid, true);
  assert.ok(decA.jti && decB.jti);
  assert.notEqual(decA.jti, decB.jti);
  assert.equal(await verifyEdgeBookToken(tokenA, 'book-web-tools-blueprint', signingSecret), false);
  assert.equal(await verifyEdgeBookToken(tokenA, 'book-inner-game-of-tennis', 'wrong-secret'), false);
});

test('consumeServerBookDownloadToken allows exactly 1 download per issued token and rejects 2nd attempt', () => {
  const consumedPath = path.resolve(process.cwd(), '.data', 'consumed-tokens.json');
  const hadFile = fs.existsSync(consumedPath);
  const prevRaw = hadFile ? fs.readFileSync(consumedPath, 'utf-8') : null;
  try {
    const token = issueBookDownloadToken('book-back-of-napkin', 'MDN-UNIT-TEST-ORDER');
    const first = consumeServerBookDownloadToken(token, 'book-back-of-napkin');
    assert.equal(first.allowed, true);

    const second = consumeServerBookDownloadToken(token, 'book-back-of-napkin');
    assert.equal(second.allowed, false);
    assert.equal(second.reason, 'LIMIT_REACHED');

    const invalid = consumeServerBookDownloadToken('tampered.token', 'book-back-of-napkin');
    assert.equal(invalid.allowed, false);
    assert.equal(invalid.reason, 'INVALID');
  } finally {
    if (hadFile && prevRaw !== null) {
      fs.writeFileSync(consumedPath, prevRaw, 'utf-8');
    } else if (fs.existsSync(consumedPath)) {
      fs.unlinkSync(consumedPath);
    }
  }
});

test('computeStripeAmount & resolveSafeCheckoutOrigin compute server-enforced pricing and safe redirects', () => {
  const tennisBook = BUILTIN_BOOKS_CATALOG.find((b) => b.id === 'book-inner-game-of-tennis')!;
  assert.deepEqual(computeStripeAmount(tennisBook, 'INR'), {
    currency: 'inr',
    unitAmount: 4900,
    displayLabel: '₹49',
  });
  assert.deepEqual(computeStripeAmount(tennisBook, 'USD'), {
    currency: 'usd',
    unitAmount: 100,
    displayLabel: '$1',
  });

  assert.equal(resolveSafeCheckoutOrigin('https://tools.multipledarknews.com', undefined), 'https://tools.multipledarknews.com');
  assert.equal(resolveSafeCheckoutOrigin('javascript:alert(1)', 'https://tools.multipledarknews.com'), 'https://tools.multipledarknews.com');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeHmacSha256Hex,
  computeStripeAmount,
  getPublicGatewayStatus,
  issueEdgeBookToken,
  resolveSafeCheckoutOrigin,
  verifyEdgeBookToken,
  verifyRazorpayPaymentSignature,
} from './paymentGateways';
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

test('issueEdgeBookToken and verifyEdgeBookToken prevent cross-book token reuse', async () => {
  const signingSecret = 'edge-signing-secret-xyz';
  const token = await issueEdgeBookToken('book-inner-game-of-tennis', 'MDN-RZP-1', signingSecret);
  assert.equal(await verifyEdgeBookToken(token, 'book-inner-game-of-tennis', signingSecret), true);
  assert.equal(await verifyEdgeBookToken(token, 'book-web-tools-blueprint', signingSecret), false);
  assert.equal(await verifyEdgeBookToken(token, 'book-inner-game-of-tennis', 'wrong-secret'), false);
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

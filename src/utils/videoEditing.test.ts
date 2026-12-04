import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BEFORE_AFTER_DEMOS,
  EDITING_CAPABILITIES,
  PORTFOLIO_SAMPLES,
  PRICING_PACKAGES,
  PRODUCTION_WORKFLOW_STEPS,
  SHORT_EDITING_DEMOS,
  AD_FORMAT_SHOWCASES,
  AD_STUDIO_WORKFLOW_STEPS,
  buildVideoInquiryMailto,
  buildVideoInquiryWhatsappUrl,
  filterPortfolioSamples,
  validateVideoEditingInquiry,
} from '../data/videoEditingData';

test('videoEditingData ships complete structured service sections and sample labels', () => {
  assert.equal(EDITING_CAPABILITIES.length, 6);
  assert.equal(BEFORE_AFTER_DEMOS.length, 4);
  assert.equal(SHORT_EDITING_DEMOS.length, 12);
  assert.equal(PRODUCTION_WORKFLOW_STEPS.length, 9);
  assert.equal(AD_STUDIO_WORKFLOW_STEPS.length, 12);
  assert.equal(AD_FORMAT_SHOWCASES.length, 4);
  assert.equal(PRICING_PACKAGES.length, 6);

  for (const sample of PORTFOLIO_SAMPLES) {
    assert.equal(sample.isSampleDemo, true);
  }
});

test('filterPortfolioSamples filters accurately by category and all', () => {
  const all = filterPortfolioSamples(PORTFOLIO_SAMPLES, 'all');
  assert.equal(all.length, PORTFOLIO_SAMPLES.length);

  const cinematic = filterPortfolioSamples(PORTFOLIO_SAMPLES, 'cinematic');
  assert.ok(cinematic.length >= 1);
  assert.ok(cinematic.every((item) => item.category === 'cinematic'));

  const reels = filterPortfolioSamples(PORTFOLIO_SAMPLES, 'reels');
  assert.ok(reels.length >= 1);
  assert.ok(reels.every((item) => item.category === 'reels'));
});

test('validateVideoEditingInquiry rejects invalid fields and accepts valid submissions', () => {
  const bad = validateVideoEditingInquiry({
    name: 'A',
    email: 'not-an-email',
    description: 'short',
    referenceLink: 'ftp://invalid.example.com/file',
  });
  assert.equal(bad.valid, false);
  assert.equal(bad.errors.length, 4);

  const good = validateVideoEditingInquiry({
    name: 'Aarav Media',
    email: 'aarav@example.com',
    whatsapp: '+91 9876543210',
    projectType: 'Professional Video Ads',
    duration: '15s',
    platform: 'Reels / Shorts',
    description: 'Need a 15-second vertical product commercial with animated captions and punchy sound design.',
    referenceLink: 'https://drive.google.com/drive/folders/demo',
    deadline: 'Within 3-5 Days',
    budget: '$150 - $400',
  });
  assert.equal(good.valid, true);
  assert.equal(good.errors.length, 0);

  const mailto = buildVideoInquiryMailto(good.sanitized, 'contact@multipledarknews.com');
  assert.ok(mailto.startsWith('mailto:contact@multipledarknews.com?subject='));
  assert.ok(mailto.includes('Aarav%20Media'));

  const wa = buildVideoInquiryWhatsappUrl(good.sanitized, '');
  assert.ok(wa.startsWith('https://wa.me/?text='));

  const waDirect = buildVideoInquiryWhatsappUrl(good.sanitized, '919876543210');
  assert.ok(waDirect.startsWith('https://wa.me/919876543210?text='));
});

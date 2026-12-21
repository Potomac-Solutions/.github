import {test} from 'node:test';
import assert from 'node:assert/strict';
import {replacePricing} from './sync-pricing.mjs';

const original = 'intro\n<!-- pricing:start -->\nold\n<!-- pricing:end -->\nfooter';
const date = '2026-12-20';
const data = {version: 1, currency: 'USD', asOf: date, offers: [
  {id: 'website', name: 'Website | <x>', per: 'once', price: 499, regularPrice: 799, promotion: {label: 'Founding', until: '2027-01-31'}},
  {id: 'hosting', name: 'Hosting', per: 'month', price: 20, regularPrice: 20, annualPrice: 200, promotion: null},
]};
test('only the marked block changes, with safe Markdown and yearly prices', () => {
  const next = replacePricing(original, data, date);
  assert.match(next, /^intro\n<!-- pricing:start -->/);
  assert.match(next, /<!-- pricing:end -->\nfooter$/);
  assert.match(next, /Website &#124; &#60;x&#62; \| \$499 one-time/);
  assert.match(next, /Founding · through 2027-01-31 · regular \$799/);
  assert.match(next, /\$20\/mo or \$200\/yr/);
  assert.equal(replacePricing(next, data, date), next);
});
test('stale, malformed and empty feeds and missing markers fail', () => {
  assert.throws(() => replacePricing(original, data, '2026-12-21'));
  assert.throws(() => replacePricing(original, {...data, offers: []}, date));
  assert.throws(() => replacePricing(original, {...data, offers: [{...data.offers[0], price: -1}]}, date));
  assert.throws(() => replacePricing('intro', data, date));
});

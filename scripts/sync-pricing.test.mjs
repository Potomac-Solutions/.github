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
  assert.match(next, /\*\*Website &#124; &#60;x&#62;\*\*<br>\*\*\$499 one-time\*\*/);
  assert.match(next, /Founding · through 2027-01-31 · regular \$799/);
  assert.match(next, /\$20\/mo or \$200\/yr/);
  assert.match(next, /\| \| \| \|\n\| --- \| --- \| --- \|/);
  assert.match(next, /🛠️ \*\*Hosting and support\*\*/);
  assert.equal(replacePricing(next, data, date), next);
});
test('stale, malformed and empty feeds and missing markers fail', () => {
  assert.throws(() => replacePricing(original, data, '2026-12-21'));
  assert.throws(() => replacePricing(original, {...data, offers: []}, date));
  assert.throws(() => replacePricing(original, {...data, offers: [{...data.offers[0], price: -1}]}, date));
  assert.throws(() => replacePricing('intro', data, date));
});


test('known web tiers stay in the first row, all offers are present, and absent offers disappear', () => {
  const tier = (id, name) => ({id, name, per: 'once', price: 99, regularPrice: 99, promotion: null});
  const offers = [tier('business-website', 'Complete'), tier('custom-landing-page', 'Standout'), tier('business-page', 'Simple'), tier('cinematic-website', 'Cinematic'), tier('automation', 'Automation'), tier('new-service', 'New service')];
  const next = replacePricing(original, {...data, offers}, date);
  const rows = next.split('\n').filter(line => line.startsWith('| '));
  assert.match(rows[2], /🌐 \*\*Simple\*\*.*🎯 \*\*Standout\*\*.*🧭 \*\*Complete\*\*/);
  assert.match(next, /🎬 \*\*Cinematic\*\*/);
  assert.match(next, /Automation: \*\*From \$99 one-time\*\*/);
  assert.match(next, /\*\*New service\*\*/);
  assert.doesNotMatch(next, /Hosting and support/);
  for (const row of rows) assert.equal((row.match(/\|/g) || []).length, 4);
});

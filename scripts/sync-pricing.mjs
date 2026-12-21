import {readFileSync, writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const start = '<!-- pricing:start -->';
const end = '<!-- pricing:end -->';
const money = n => new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD', minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2}).format(n);
const safe = s => s.replace(/[&<>"'|\\`*[\]_~!\r\n]/g, c => '&#' + c.charCodeAt(0) + ';');
const amount = n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 12_000_000;
const day = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d));
const suffix = {once: ' one-time', month: '/mo', year: '/yr', hour: '/hr'};

export function renderPricing(data, expectedDate) {
  if (data?.version !== 1 || data.currency !== 'USD' || data.asOf !== expectedDate || !Array.isArray(data.offers) || !data.offers.length) throw new Error('Invalid or stale public pricing feed');
  const ids = new Set();
  const rows = data.offers.map(o => {
    if (!o || typeof o.id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(o.id) || ids.has(o.id) ||
        typeof o.name !== 'string' || !o.name.trim() || o.name.length > 80 || !Object.hasOwn(suffix, o.per) ||
        !amount(o.price) || !amount(o.regularPrice) || (o.per === 'month' && !amount(o.annualPrice))) throw new Error('Invalid offer');
    ids.add(o.id);
    let price = money(o.price) + suffix[o.per];
    if (o.id === 'custom-app' || o.id === 'automation') price = 'From ' + price;
    if (o.id === 'domain-fee') price = 'At cost + ' + price;
    if (o.per === 'month') price += ' or ' + money(o.annualPrice) + '/yr';
    let note = '';
    if (o.promotion !== null) {
      const p = o.promotion;
      if (!p || typeof p.label !== 'string' || !p.label.trim() || p.label.length > 200 ||
          (p.until !== null && (!day(p.until) || p.until < expectedDate)) ||
          (p.spotsLeft !== undefined && (!Number.isInteger(p.spotsLeft) || p.spotsLeft <= 0))) throw new Error('Invalid promotion');
      note = safe(p.label) + (p.until ? ' · through ' + p.until : '') + (p.spotsLeft ? ' · ' + p.spotsLeft + ' spots left' : '');
      if (o.price !== o.regularPrice) note += ' · regular ' + money(o.regularPrice) + suffix[o.per];
    }
    return '| ' + safe(o.name) + ' | ' + price + ' | ' + note + ' |';
  });
  return [start, '', '| Service | Price (USD) | Promotion |', '| --- | --- | --- |', ...rows, '', end].join('\n');
}

export function replacePricing(readme, data, expectedDate) {
  const first = readme.indexOf(start);
  const last = readme.indexOf(end);
  if (first < 0 || last < first || first !== readme.lastIndexOf(start) || last !== readme.lastIndexOf(end)) throw new Error('Missing or duplicate pricing markers');
  return readme.slice(0, first) + renderPricing(data, expectedDate) + readme.slice(last + end.length);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [feed, profile = 'profile/README.md'] = process.argv.slice(2);
  const date = new Intl.DateTimeFormat('en-CA', {timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date());
  const original = readFileSync(profile, 'utf8');
  const updated = replacePricing(original, JSON.parse(readFileSync(feed, 'utf8')), date);
  if (updated !== original) writeFileSync(profile, updated);
}

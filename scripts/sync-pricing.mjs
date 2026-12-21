import {readFileSync, writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const start = '<!-- pricing:start -->';
const end = '<!-- pricing:end -->';
const money = n => new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD', minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2}).format(n);
const safe = s => s.replace(/[&<>"'|\\`*[\]_~!\r\n]/g, c => '&#' + c.charCodeAt(0) + ';');
const amount = n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 12_000_000;
const day = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d));
const suffix = {once: ' one-time', month: '/mo', year: '/yr', hour: '/hr'};

// Preserve the original profile's three-column service cards. The copy is
// descriptive; prices, names and promotional details always come from the feed.
const groups = [
  {ids: ['business-page'], icon: '🌐', description: 'A polished one-page site with your photos, services, hours and contact details. Free shared hosting, or take the files.'},
  {ids: ['custom-landing-page'], icon: '🎯', description: 'A branded page with your prices, common questions, a request form and motion made for your business.'},
  {ids: ['business-website'], icon: '🧭', description: 'A full business website with separate pages, forms, visitor counts and smooth page transitions.'},
  {ids: ['cinematic-website'], icon: '🎬', description: 'A website built around motion, video and scroll-driven storytelling.'},
  {ids: ['hosting', 'hosting-maintenance', 'managed-website'], icon: '🛠️', title: 'Hosting and support', description: 'Keep your site online, maintained or managed. Bigger changes get their own quote.'},
  {ids: ['app-setup', 'app-monthly', 'custom-app', 'automation'], icon: '⚙️', title: 'Apps and automations', description: 'Ready-to-customize apps, bespoke software and n8n workflows. Custom work is quoted.'},
  {ids: ['hourly'], icon: '💬', title: 'Talk it through', description: 'Start with a free introductory call. Bring a problem, leave with a plain answer.'},
  {ids: ['marketing'], icon: '📣', description: 'Facebook, Instagram and LinkedIn content, a blog post and a customer newsletter.'},
  {ids: ['blog-setup'], icon: '📝', description: 'A blog matched to your site, so readers never feel they have left. Requires a hosting plan.'},
  {ids: ['domain-fee'], icon: '🔗', description: 'We register and manage your domain, and it stays yours.'},
  {ids: ['google-listing-setup'], icon: '📍', description: 'Set up or clean up your Google Business listing. Included with a paid website.'},
  {ids: ['page-update'], icon: '✏️', description: 'Keep the information on your existing page up to date.'},
];

function serviceCard(group, offers) {
  const items = group.ids.map(id => offers.get(id)).filter(Boolean);
  if (!items.length) return null;
  const heading = group.icon + ' **' + (group.title || safe(items[0].name)) + '**';
  const prices = items.map(o => {
    const label = group.ids.length > 1 ? safe(o.name) + ': ' : '';
    return label + '**' + o.displayPrice + '**' + (o.note ? '<br><sub>' + o.note + '</sub>' : '');
  });
  return [heading, ...prices, group.description].filter(Boolean).join('<br>');
}

export function renderPricing(data, expectedDate) {
  if (data?.version !== 1 || data.currency !== 'USD' || data.asOf !== expectedDate || !Array.isArray(data.offers) || !data.offers.length) throw new Error('Invalid or stale public pricing feed');
  const ids = new Set();
  const offers = new Map(data.offers.map(o => {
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
    return [o.id, {...o, displayPrice: price, note}];
  }));
  const known = new Set(groups.flatMap(group => group.ids));
  // New services still appear even before a custom description is added.
  const cards = [...groups, ...data.offers.filter(o => !known.has(o.id)).map(o => ({ids: [o.id], icon: '•'}))]
    .map(group => serviceCard(group, offers)).filter(Boolean);
  const rows = [];
  for (let i = 0; i < cards.length; i += 3) {
    const cells = cards.slice(i, i + 3);
    while (cells.length < 3) cells.push('');
    rows.push('| ' + cells.join(' | ') + ' |');
  }
  return [start, '', '| | | |', '| --- | --- | --- |', ...rows, '', end].join('\n');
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

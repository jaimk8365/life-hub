/* Travel: trips with their days, bookings, money, to-dos, packing, places to visit, things to buy and photos.
   Pure maths, templates and themes only (tested in tests/travel.test.mjs). The page (src/travel.html, encrypted)
   keeps trips in localStorage `trip_v1`; full-size photos and your own theme pictures stay on the device (IndexedDB). */

const round2 = n => Math.round((+n || 0) * 100) / 100;
export const num = v => { const n = parseFloat(String(v ?? '').replace(/[^0-9.\-]/g, '')); return Number.isFinite(n) ? n : 0; };
const at = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
export const addDays = (iso, n) => new Date(at(iso) + n * 864e5).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((at(b) - at(a)) / 864e5);
const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function money(n, cur = 'AUD') {
  if (n == null || n === '' || !Number.isFinite(+n)) return '';
  const v = +n;
  if (cur === 'IDR') return (v < 0 ? '−' : '') + 'Rp ' + Math.round(Math.abs(v)).toLocaleString('en-AU');
  const sym = { AUD: '$', USD: 'US$', NZD: 'NZ$', EUR: '€', GBP: '£', JPY: '¥', THB: '฿' }[cur] || (cur + ' ');
  return (v < 0 ? '−' : '') + sym + Math.abs(v).toLocaleString('en-AU', { minimumFractionDigits: cur === 'JPY' ? 0 : 2, maximumFractionDigits: cur === 'JPY' ? 0 : 2 });
}

/* ---------- themes: each kind of trip has its own look; your own picture can replace it ---------- */
export const THEMES = {
  tropical: { n: 'Tropical island', e: '🌴', bg: '#E6F7F4', ink: '#0E3B43', accent: '#0FA3A3', accent2: '#FF8A5B', soft: '#FFF4E6', hero: 'linear-gradient(135deg,#0FA3A3 0%,#38C6B5 45%,#FFB35C 100%)', motif: '🌺 🌴 🐚 🌊 🥥' },
  caravan: { n: 'Retro caravan', e: '🚐', bg: '#FFF6E9', ink: '#4A2C17', accent: '#E8743B', accent2: '#2FA4A9', soft: '#FDE7CF', hero: 'linear-gradient(135deg,#F5A65B 0%,#E8743B 50%,#2FA4A9 100%)', motif: '🚐 🌄 🔥 🌵 ☕' },
  camping: { n: 'Bush camping', e: '🏕️', bg: '#EEF5EA', ink: '#1F3A26', accent: '#3E8E41', accent2: '#C7772E', soft: '#E1EEDA', hero: 'linear-gradient(135deg,#2F6B3A 0%,#5FAE56 55%,#E7B04B 100%)', motif: '🏕️ 🌲 🔥 ⭐ 🦘' },
  herveybay: { n: 'Hervey Bay', e: '🐋', bg: '#EAF6FD', ink: '#0B3550', accent: '#1F8FD1', accent2: '#F2B84B', soft: '#DCF0FB', hero: 'linear-gradient(135deg,#0B6FB5 0%,#3BB4E8 55%,#F7D488 100%)', motif: '🐋 🌊 🐢 🏖️ ⛵' },
  roadtrip: { n: 'Road trip', e: '🚗', bg: '#FFF3EC', ink: '#3B1F2B', accent: '#D9485F', accent2: '#F2A541', soft: '#FFE3D6', hero: 'linear-gradient(135deg,#7B3F8C 0%,#D9485F 50%,#F2A541 100%)', motif: '🚗 🛣️ 🎶 🍦 📍' },
  city: { n: 'City break', e: '🏙️', bg: '#F1F0FA', ink: '#22204A', accent: '#5B5BD6', accent2: '#E85D9A', soft: '#E4E2F7', hero: 'linear-gradient(135deg,#2B2D6E 0%,#5B5BD6 50%,#E85D9A 100%)', motif: '🏙️ 🎡 ☕ 🛍️ 🎭' },
  snow: { n: 'Snow & mountains', e: '🏔️', bg: '#F0F6FB', ink: '#1B2E45', accent: '#3C78B5', accent2: '#9C6ADE', soft: '#E1ECF7', hero: 'linear-gradient(135deg,#3C78B5 0%,#8FB8DE 55%,#E8F1FA 100%)', motif: '🏔️ ❄️ 🎿 ☕ 🌲' },
};

/* ---------- templates: what each kind of trip needs ---------- */
const T = (cat, text, pri = 'Medium') => ({ cat, text, pri });
export const TEMPLATES = {
  overseas: {
    n: 'Overseas', e: '✈️', theme: 'tropical', currency: 'AUD',
    budget: ['Flights', 'Accommodation', 'Passports', 'Visas & entry', 'Travel insurance', 'Transfers & drivers', 'Activities & entry', 'Food & drinks', 'Shopping & souvenirs', 'Phone / eSIM', 'Travel essentials', 'Contingency'],
    todos: [T('Passports', 'Check passports are valid 6+ months after you come home', 'High'), T('Insurance', 'Buy travel insurance', 'High'), T('Entry', 'Check visa and entry rules (official government site)', 'High'), T('Bookings', 'Check names on tickets match passports', 'High'), T('Money', 'Tell the bank / check card fees overseas'), T('Money', 'Set the spending budget and travel money plan'), T('Connectivity', 'Choose an eSIM or roaming'), T('Connectivity', 'Download offline maps and key documents'), T('Health', 'Check travel health advice and medicines'), T('Transport', 'Airport parking or a lift'), T('Home', 'Arrange care for pets and the house'), T('Packing', 'Pack carry-ons: chargers, documents, snacks')],
    packing: [['Documents', 'Passports'], ['Documents', 'Printed bookings & insurance'], ['Tech', 'Power adapters'], ['Tech', 'Chargers & power bank'], ['Health', 'Medicines & first aid'], ['Health', 'Sunscreen & insect repellent'], ['Clothes', 'Swimwear'], ['Clothes', 'Hats & sunnies'], ['Kids', 'Headphones & entertainment']],
  },
  caravan: {
    n: 'Caravan trip', e: '🚐', theme: 'caravan', currency: 'AUD',
    budget: ['Caravan parks & sites', 'Fuel', 'Food & groceries', 'Gas & water', 'Activities', 'Eating out', 'Van repairs & parts', 'Contingency'],
    todos: [T('Van', 'Service the van and check bearings', 'High'), T('Van', 'Check tyres and tyre pressure (car and van)', 'High'), T('Van', 'Fill gas bottles', 'High'), T('Van', 'Check lights, brakes and the breakaway'), T('Bookings', 'Book powered sites for the busy nights', 'High'), T('Route', 'Plan the route, stops and fuel'), T('Food', 'Plan meals and stock the fridge'), T('Water', 'Fill and sanitise the water tanks'), T('Home', 'Arrange care for pets and the house')],
    packing: [['Van', 'Levelling ramps & chocks'], ['Van', 'Power lead & adaptors'], ['Van', 'Water hose & filter'], ['Van', 'Sewer / grey water hose'], ['Camp', 'Chairs & outdoor mat'], ['Camp', 'Torches & lantern'], ['Kitchen', 'BBQ tools & cleaning'], ['Health', 'First aid kit'], ['Fun', 'Games, bikes & fishing gear']],
  },
  camping: {
    n: 'Camping', e: '🏕️', theme: 'camping', currency: 'AUD',
    budget: ['Camping permits & sites', 'Fuel', 'Food & ice', 'Gear', 'Firewood', 'Activities', 'Contingency'],
    todos: [T('Bookings', 'Book the campsite (national parks need a permit)', 'High'), T('Gear', 'Check the tent, poles and pegs', 'High'), T('Rules', 'Check fire bans and firewood rules'), T('Food', 'Meal plan and esky list'), T('Water', 'Is there drinking water? Bring enough'), T('Car', 'Check the car, tyres and recovery gear'), T('Weather', 'Check the weather the day before'), T('Home', 'Arrange care for pets and the house')],
    packing: [['Shelter', 'Tent, pegs & mallet'], ['Shelter', 'Tarp & ropes'], ['Sleep', 'Swags / mattresses & sleeping bags'], ['Sleep', 'Pillows'], ['Kitchen', 'Stove, gas & lighter'], ['Kitchen', 'Esky & ice'], ['Kitchen', 'Water containers'], ['Camp', 'Head torches & lantern'], ['Camp', 'Chairs & table'], ['Health', 'First aid & insect repellent'], ['Rubbish', 'Bin bags (take it all home)']],
  },
  herveybay: {
    n: 'Hervey Bay', e: '🐋', theme: 'herveybay', currency: 'AUD',
    budget: ['Accommodation', 'Fuel', 'Whale watching', 'K’gari (Fraser Island) trip', 'Food & eating out', 'Activities', 'Treats & souvenirs', 'Contingency'],
    todos: [T('Bookings', 'Book accommodation (book early in school holidays)', 'High'), T('Whales', 'Whale season is about mid-July to late October: book a whale watch tour if it fits (book accommodation early then)', 'Medium'), T('K’gari', 'K’gari day trip or ferry from River Heads: book ahead', 'Medium'), T('Route', 'Plan the drive (about 1.5 hours from Gympie)'), T('Food', 'Pick a fish and chips night on the Esplanade'), T('Home', 'Arrange care for pets and the house')],
    packing: [['Beach', 'Swimmers & towels'], ['Beach', 'Hats, sunnies & sunscreen'], ['Beach', 'Beach umbrella / shade'], ['Fun', 'Bikes or scooters for the Esplanade'], ['Fun', 'Fishing gear'], ['Whales', 'Binoculars'], ['Health', 'Seasickness tablets for the boat']],
    ideas: [['visit', 'Urangan Pier walk', 'Long pier walk, great at sunset'], ['visit', 'Wetside Water Education Park, Pialba', 'Free water play for the kids'], ['visit', 'Adventureside playground (next to Wetside)', 'All-abilities playground and rope climbing'], ['do', 'Whale watching tour', 'Season about mid-July to late October; August–September is peak'], ['visit', 'K’gari (Fraser Island) day trip', 'Tour or ferry from River Heads'], ['eat', 'Fish and chips on the Esplanade', ''], ['do', 'Ride the Esplanade bike path', ''], ['visit', 'Hervey Bay Botanic Gardens', '']],
  },
  roadtrip: {
    n: 'Road trip', e: '🚗', theme: 'roadtrip', currency: 'AUD',
    budget: ['Fuel', 'Accommodation', 'Food & snacks', 'Attractions', 'Eating out', 'Car costs', 'Contingency'],
    todos: [T('Car', 'Service the car and check tyres', 'High'), T('Route', 'Plan the route and overnight stops', 'High'), T('Route', 'Mark rest stops every 2 hours'), T('Bookings', 'Book places to stay'), T('Fun', 'Make the road trip playlist and download it'), T('Food', 'Snack box and drinks'), T('Home', 'Arrange care for pets and the house')],
    packing: [['Car', 'Licence & roadside assistance details'], ['Car', 'Phone mount & car chargers'], ['Fun', 'Car games & headphones'], ['Food', 'Snacks, water & cooler bag'], ['Comfort', 'Pillows & blankets'], ['Health', 'First aid & travel sickness bags']],
  },
  interstate: {
    n: 'Interstate', e: '🏙️', theme: 'city', currency: 'AUD',
    budget: ['Flights / fuel', 'Accommodation', 'Car hire & transport', 'Attractions & tickets', 'Food & eating out', 'Shopping', 'Contingency'],
    todos: [T('Bookings', 'Book flights or plan the drive', 'High'), T('Bookings', 'Book accommodation', 'High'), T('Transport', 'Car hire or public transport cards'), T('Fun', 'Book tickets for the big attractions'), T('Weather', 'Check the weather: other states can be much colder'), T('Transport', 'Airport parking or a lift'), T('Home', 'Arrange care for pets and the house')],
    packing: [['Documents', 'ID & booking confirmations'], ['Clothes', 'Layers & a jacket'], ['Clothes', 'Comfy walking shoes'], ['Tech', 'Chargers & power bank'], ['Health', 'Medicines'], ['Kids', 'Entertainment for the trip']],
  },
  custom: { n: 'Something else', e: '🧳', theme: 'roadtrip', currency: 'AUD', budget: ['Travel', 'Accommodation', 'Food', 'Activities', 'Contingency'], todos: [T('Plan', 'Book the travel', 'High'), T('Plan', 'Book somewhere to stay', 'High'), T('Home', 'Arrange care for pets and the house')], packing: [['Essentials', 'Chargers'], ['Essentials', 'Medicines']] },
};
export const IDEA_KINDS = { visit: { e: '📍', n: 'To visit' }, do: { e: '🎢', n: 'To do' }, eat: { e: '🍜', n: 'To eat' }, inspo: { e: '✨', n: 'Inspiration' } };

/* A new trip from a template. */
export function newTrip(kind, f, uid) {
  const t = TEMPLATES[kind] || TEMPLATES.custom;
  return {
    id: uid(), kind, name: f.name || t.n, emoji: f.emoji || t.e, start: f.start || '', end: f.end || '', who: f.who || '', created: new Date().toISOString(),
    theme: { preset: t.theme, own: false, accent: '', image: '', thumb: '', motif: '' }, currency: t.currency, rate: {},
    stops: [], days: [], bookings: [],
    budget: t.budget.map(cat => ({ id: uid(), cat, currency: t.currency, planned: '', notes: '' })),
    payments: [], todos: t.todos.map(x => ({ id: uid(), ...x, due: '', done: false, notes: '' })),
    packing: t.packing.map(([cat, item]) => ({ id: uid(), cat, item, who: '', packed: false })),
    ideas: (t.ideas || []).map(([kind2, name, notes]) => ({ id: uid(), kind: kind2, name, stop: '', cost: '', currency: t.currency, link: '', notes, status: 'idea', day: '' })),
    tobuy: [], photos: [], travellers: [], notes: '',
  };
}

/* ---------- dates ---------- */
export function countdown(trip, today) {
  if (!ISO.test(trip.start || '')) return { phase: 'nodate', text: 'Pick your dates' };
  const n = daysBetween(today, trip.start), end = ISO.test(trip.end || '') ? trip.end : trip.start;
  if (n > 0) return { phase: 'before', n, text: n === 1 ? '1 sleep to go!' : n + ' sleeps to go' };
  if (today <= end) return { phase: 'during', n: daysBetween(trip.start, today) + 1, text: 'Day ' + (daysBetween(trip.start, today) + 1) + ' of ' + (daysBetween(trip.start, end) + 1) + ' 🎉' };
  return { phase: 'after', text: 'Memories 💛' };
}
export const nights = trip => ISO.test(trip.start || '') && ISO.test(trip.end || '') ? Math.max(0, daysBetween(trip.start, trip.end)) : 0;
export function stopOn(trip, date) { return (trip.stops || []).find(s => ISO.test(s.from || '') && date >= s.from && date < (ISO.test(s.to || '') ? s.to : s.from)) || (trip.stops || []).find(s => s.to === date && date === trip.end) || null; }
/* Every day of the trip, with what was planned for it. */
export function dayList(trip) {
  if (!ISO.test(trip.start || '')) return [];
  const end = ISO.test(trip.end || '') ? trip.end : trip.start, n = Math.min(120, daysBetween(trip.start, end)), out = [];
  for (let i = 0; i <= n; i++) {
    const date = addDays(trip.start, i), d = (trip.days || []).find(x => x.date === date) || { date }, stop = stopOn(trip, date);
    const planned = !!(d.morning || d.afternoon || d.evening || d.any);
    out.push({ ...d, date, n: i + 1, stop: d.stop || (stop ? stop.name : ''), planned });
  }
  return out;
}

/* ---------- money: each currency on its own, like the spreadsheet; a rate turns it into AUD when you give one ---------- */
export function moneyView(trip) {
  const budget = trip.budget || [], pays = trip.payments || [], ideas = trip.ideas || [];
  const cats = budget.map(b => {
    const paid = round2(pays.filter(p => p.cat === b.cat && (p.currency || 'AUD') === (b.currency || 'AUD') && p.status !== 'Cancelled').reduce((s, p) => s + num(p.amount), 0));
    const extra = round2(ideas.filter(i => i.budgetCat === b.cat && (i.currency || 'AUD') === (b.currency || 'AUD') && i.status !== 'skip').reduce((s, i) => s + num(i.cost), 0));
    const planned = round2(num(b.planned) + extra);
    return { ...b, currency: b.currency || 'AUD', planned, paid, left: round2(planned - paid), set: b.planned !== '' || extra > 0 };
  });
  // ideas with a cost but no budget line still count as planned, in their own currency ("Activities & ideas")
  const loose = ideas.filter(i => !i.budgetCat && num(i.cost) && i.status !== 'skip');
  const cur = {};
  const add = (c, k, v) => { cur[c] = cur[c] || { currency: c, planned: 0, paid: 0 }; cur[c][k] = round2(cur[c][k] + v); };
  cats.forEach(c => { add(c.currency, 'planned', c.planned); add(c.currency, 'paid', c.paid); });
  loose.forEach(i => add(i.currency || 'AUD', 'planned', num(i.cost)));
  pays.filter(p => p.status !== 'Cancelled' && !budget.some(b => b.cat === p.cat && (b.currency || 'AUD') === (p.currency || 'AUD'))).forEach(p => add(p.currency || 'AUD', 'paid', num(p.amount)));
  const currencies = Object.values(cur).map(c => ({ ...c, left: round2(c.planned - c.paid), pct: c.planned > 0 ? Math.min(100, Math.round(c.paid / c.planned * 100)) : 0 }));
  if (!currencies.length) currencies.push({ currency: trip.currency || 'AUD', planned: 0, paid: 0, left: 0, pct: 0 });
  const rate = trip.rate || {};
  const aud = currencies.reduce((s, c) => s + (c.currency === 'AUD' ? c.planned : num(rate[c.currency]) ? c.planned * num(rate[c.currency]) : 0), 0);
  const audPaid = currencies.reduce((s, c) => s + (c.currency === 'AUD' ? c.paid : num(rate[c.currency]) ? c.paid * num(rate[c.currency]) : 0), 0);
  const unconverted = currencies.filter(c => c.currency !== 'AUD' && c.planned + c.paid > 0 && !num(rate[c.currency])).map(c => c.currency);
  const due = (trip.bookings || []).filter(b => num(b.owing) > 0).map(b => ({ title: b.title, owing: num(b.owing), currency: b.currency || 'AUD', due: b.due || '' })).sort((a, b) => String(a.due || '9').localeCompare(String(b.due || '9')));
  return { cats, currencies, aud: round2(aud), audPaid: round2(audPaid), unconverted, due };
}

export function progress(trip) {
  const t = trip.todos || [], days = dayList(trip), pk = trip.packing || [];
  return {
    todos: { done: t.filter(x => x.done).length, total: t.length, high: t.filter(x => !x.done && x.pri === 'High').length },
    days: { planned: days.filter(d => d.planned).length, total: days.length },
    packing: { done: pk.filter(x => x.packed).length, total: pk.length },
    tobuy: { got: (trip.tobuy || []).filter(x => x.got).length, total: (trip.tobuy || []).length },
    ideas: (trip.ideas || []).length, photos: (trip.photos || []).length,
  };
}
/* Trips: on now first, then soonest, then ones with no dates, then memories (newest first). */
export function sortTrips(trips, today) {
  const rank = t => { const c = countdown(t, today); return c.phase === 'during' ? 0 : c.phase === 'before' ? 1 : c.phase === 'nodate' ? 2 : 3; };
  return (trips || []).slice().sort((a, b) => rank(a) - rank(b) || (rank(a) === 3 ? String(b.start).localeCompare(String(a.start)) : String(a.start || '9').localeCompare(String(b.start || '9'))));
}
/* The colours to use: your own picture's colour wins, then the preset. */
export function themeOf(trip) {
  const th = trip.theme || {}, base = THEMES[th.preset] || THEMES[(TEMPLATES[trip.kind] || TEMPLATES.custom).theme] || THEMES.tropical;
  const accent = /^#[0-9a-f]{6}$/i.test(th.accent || '') ? th.accent : base.accent;
  return { ...base, accent, motif: th.motif || base.motif, own: !!th.own };
}
/* Average colour of a picture's pixels (RGBA array), nudged darker so white text reads on it. */
export function accentFrom(px) {
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < px.length; i += 4) { if (px[i + 3] < 128) continue; r += px[i]; g += px[i + 1]; b += px[i + 2]; n++; }
  if (!n) return '#0FA3A3';
  const k = 0.72, h = v => Math.max(0, Math.min(255, Math.round(v / n * k))).toString(16).padStart(2, '0');
  return '#' + h(r) + h(g) + h(b);
}

/* ---------- payments from Finance (categories linked to this trip) ---------- */
export function finPending(items, trip) {
  const done = new Set((trip.payments || []).map(p => p.finId).filter(Boolean).concat(trip.finSkip || []));
  return (items || []).filter(x => x && String(x.tripId) === String(trip.id) && !done.has(String(x.id)));
}
/* The budget line a payment most likely belongs to: the most words in common with its description or category. */
export function guessLine(item, budget) {
  const words = s => new Set(String(s || '').toLowerCase().split(/[^a-z]+/).filter(w => w.length >= 4));
  const w = words(item.note + ' ' + (item.catName || ''));
  let best = '', score = 0;
  for (const b of budget || []) { let n = 0; for (const x of words(b.cat + ' ' + (b.notes || ''))) if (w.has(x)) n++; if (n > score) { score = n; best = b.cat; } }
  return best;
}
/* Payments already logged by hand that may be this one: same amount, within 10 days, not linked yet. */
export function sameAsLogged(item, trip) {
  const amt = Math.round(-(+item.amount || 0) * 100);
  return (trip.payments || []).filter(p => !p.finId && Math.round(num(p.amount) * 100) === amt && (!/^\d{4}/.test(p.date || '') || Math.abs(daysBetween(p.date, item.date)) <= 10));
}
/* Money put aside in Finance for this trip (sinking funds you ticked "show in tracker"). */
export function fundsFor(funds, trip) {
  const list = (funds || []).filter(f => f && f.kind === 'trip' && String(f.tripId) === String(trip && trip.id));
  return { saved: Math.round(list.reduce((s, f) => s + (+f.saved || 0), 0) * 100) / 100, target: Math.round(list.reduce((s, f) => s + (+f.target || 0), 0) * 100) / 100, list };
}

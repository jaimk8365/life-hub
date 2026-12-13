import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import * as O from '../occasions/core.mjs';
import * as T from '../travel/core.mjs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
let n = 0; const uid = () => 'id' + (++n);

test('Easter Sunday and the long weekend, Christmas countdown in sleeps, and which year to show', () => {
  assert.equal(O.easterSunday(2026), '2026-04-05');
  assert.equal(O.easterSunday(2027), '2027-03-28');
  assert.equal(O.easterSunday(2028), '2028-04-16');
  assert.deepEqual(O.easterDays(2027), { goodFriday: '2027-03-26', saturday: '2027-03-27', sunday: '2027-03-28', monday: '2027-03-29' });
  assert.equal(O.countdown('2026-12-25', '2026-12-13').text, '12 sleeps to go');
  assert.equal(O.countdown('2026-12-25', '2026-12-24').text, '1 sleep to go');
  assert.equal(O.countdown('2026-12-25', '2026-12-25').text, 'Today! 🎉');
  assert.equal(O.currentYear('christmas', '2026-12-13'), 2026);
  assert.equal(O.currentYear('christmas', '2026-12-27'), 2027, 'after Boxing Day it is next Christmas');
  assert.equal(O.currentYear('easter', '2026-12-13'), 2027);
});

test('birthdays: next one, the age they turn, unknown year, 29 February, soonest first', () => {
  assert.deepEqual(O.nextBirthday({ date: '2017-06-06' }, '2026-12-13'), { date: '2027-06-06', days: 175, turning: 10, year: 2027 });
  assert.deepEqual(O.nextBirthday({ date: '--12-20' }, '2026-12-13'), { date: '2026-12-20', days: 7, turning: null, year: 2026 });
  assert.equal(O.nextBirthday({ date: '2016-02-29' }, '2027-01-01').date, '2027-02-28');
  assert.equal(O.nextBirthday({ date: '2016-12-13' }, '2026-12-13').days, 0, 'today counts as today');
  assert.deepEqual(O.upcoming([{ name: 'B', date: '2015-03-01' }, { name: 'A', date: '--12-20' }, { name: 'C' }], '2026-12-13').map(p => p.name), ['A', 'B', 'C']);
});

test('Christmas money works like the spreadsheet: allowances per person and per group, Santa inside the child, shared counted once, next year + 3%', () => {
  const ev = {
    people: [{ id: 'm', name: 'Matt', group: 'home', allowance: 150 }, { id: 't', name: 'Thea', group: 'home', allowance: 350 }, { id: 's', name: 'Thea & Levi', group: 'home', allowance: '', shared: true }, { id: 'mum', name: 'Mum', group: 'family' }, { id: 'l', name: 'Lucia', group: 'friends' }],
    groupAllow: { family: 300, friends: 150 },
    gifts: [{ pid: 'm', spent: 249, status: 'bought' }, { pid: 't', spent: 100, status: 'bought' }, { pid: 't', spent: 51.99, status: 'ordered', santa: true }, { pid: 't', estimate: 20, spent: '', status: 'idea' }, { pid: 's', spent: 618.99, status: 'ordered' }, { pid: 'mum', spent: 55.37, status: 'ordered' }, { pid: 'l', spent: '', status: 'ordered' }],
    extras: [{ name: 'Wrapping', budget: 50, spent: '' }], inflation: 3,
  };
  const t = O.totals(ev);
  assert.equal(t.groups.home.allow, 500);
  assert.equal(t.groups.home.spent, 1019.98);
  assert.equal(t.groups.family.allow, 300);
  assert.equal(t.budget, 1000, '500 + 300 + 150 + 50 wrapping');
  assert.equal(t.spent, 1075.35);
  assert.equal(t.left, -75.35);
  const thea = t.people.find(p => p.id === 't');
  assert.deepEqual([thea.spent, thea.santa, thea.left, thea.estimate], [151.99, 51.99, 198.01, 171.99]);
  assert.equal(t.people.find(p => p.id === 's').allowance, null, 'shared gift has no allowance of its own');
  assert.deepEqual([t.toBuy, t.ordered, t.done, t.noPrice], [1, 4, 2, 1]);
  assert.equal(t.nextYear, 1107.61);
});

test('your Christmas 2026 from the spreadsheet adds up: $1,500 budget, the gift rows come to $3,202.21 (same as the sheet)', () => {
  const src = existsSync(new URL('../src/occasions.html', import.meta.url)) ? read('src/occasions.html') : null;
  if (!src) return; // src/ is private and not in the public repo
  const seed = Function('return ' + src.match(/const SEED_2026 = (\{[\s\S]*?\n\});/)[1])();
  const ids = {}, ev = { groupAllow: seed.groupAllow, extras: [{ budget: 50 }] };
  ev.people = seed.people.map(([name, group, allowance = '']) => { ids[name] = name; return { id: name, name, group, allowance }; });
  ev.gifts = seed.gifts.map(([who, item, shop, estimate, spent, status, santa]) => ({ pid: ids[who], spent, estimate, status, santa: !!santa }));
  assert.ok(ev.gifts.every(g => g.pid), 'every gift belongs to someone');
  const t = O.totals(ev);
  assert.equal(t.budget, 1500);
  assert.equal(t.spent, 3202.21);
  assert.equal(t.people.find(p => p.name === 'Levi').spent, 717.6);
  assert.equal(t.people.find(p => p.name === 'Thea').spent, 735.74);
  assert.equal(t.people.find(p => p.name === 'Thea').santa, 193.08);
  assert.equal(t.people.find(p => p.name === 'Levi').santa, 198.51);
  assert.equal(t.groups.family.spent, 520);
  assert.equal(t.groups.friends.spent, 53.9);
  assert.equal(t.toBuy, 1, 'the football training ball');
});

test('a new year carries people, budgets, menu, the plan and unbought ideas; to-dos start fresh', () => {
  const first = O.newOccasion('christmas', 2026, uid);
  assert.equal(first.todos.length, 17);
  assert.equal(first.extras.length, 10);
  first.people = [{ id: 'p1', name: 'Thea', group: 'home', allowance: 350 }];
  first.gifts = [{ id: 'g1', pid: 'p1', item: 'Scooter', status: 'bought', spent: 125 }, { id: 'g2', pid: 'p1', item: 'Roller skates', status: 'idea', estimate: 80 }];
  first.todos[0].done = true; first.menu = [{ id: 'm', meal: '🍗 Lunch', dish: 'Ham' }];
  const next = O.newOccasion('christmas', 2027, uid, first);
  assert.equal(next.year, 2027);
  assert.deepEqual(next.people.map(p => [p.name, p.allowance]), [['Thea', 350]]);
  assert.deepEqual(next.gifts.map(g => [g.item, g.status, g.pid === next.people[0].id]), [['Roller skates', 'idea', true]]);
  assert.equal(next.todos.filter(t => t.done).length, 0);
  assert.equal(next.menu[0].dish, 'Ham');
  const easter = O.newOccasion('easter', 2027, uid);
  assert.ok(easter.todos.some(t => /Hide the eggs/.test(t.text)));
  assert.equal(O.nextStatus('idea'), 'buy');
  assert.equal(O.nextStatus('given'), 'idea');
});

test('travel: a trip from a template, its days, countdown, and money in AUD and IDR kept apart (like the Bali sheet)', () => {
  const t = T.newTrip('overseas', { name: 'Bali', start: '2027-05-07', end: '2027-05-22' }, uid);
  assert.ok(t.todos.some(x => /passports/i.test(x.text)));
  assert.equal(t.theme.preset, 'tropical');
  assert.equal(T.nights(t), 15);
  assert.equal(T.dayList(t).length, 16);
  assert.equal(T.countdown(t, '2026-12-13').text, '145 sleeps to go', 'matches the Bali dashboard (145 days)');
  assert.equal(T.countdown(t, '2027-05-09').text, 'Day 3 of 16 🎉');
  assert.equal(T.countdown(t, '2027-06-01').phase, 'after');
  t.stops = [{ name: 'Kuta', from: '2027-05-07', to: '2027-05-13' }, { name: 'Ubud', from: '2027-05-13', to: '2027-05-17' }, { name: 'Amed', from: '2027-05-17', to: '2027-05-22' }];
  const days = T.dayList(t);
  assert.deepEqual([days[0].stop, days[5].stop, days[6].stop, days[10].stop, days[15].stop], ['Kuta', 'Kuta', 'Ubud', 'Amed', 'Amed']);
  t.budget = [{ cat: 'Flights & Dynasty', currency: 'AUD', planned: 4906.63 }, { cat: 'Sammira', currency: 'AUD', planned: 659 }, { cat: 'Abing', currency: 'AUD', planned: 1236 }, { cat: 'Passports', currency: 'AUD', planned: 1270 }, { cat: 'Insurance', currency: 'AUD', planned: '' }];
  t.payments = [{ cat: 'Flights & Dynasty', currency: 'AUD', amount: 2172.63 }, { cat: 'Flights & Dynasty', currency: 'AUD', amount: 150 }, { cat: 'Flights & Dynasty', currency: 'AUD', amount: 150 }, { cat: 'Passports', currency: 'AUD', amount: 1270 }, { cat: 'Old', currency: 'AUD', amount: 10, status: 'Cancelled' }];
  t.ideas = [{ name: 'Capybara brunch', cost: 2550000, currency: 'IDR' }, { name: 'Pool day', cost: '' }];
  t.bookings = [{ title: 'TravelOnline balance', owing: 2434, due: '2027-03-21' }, { title: 'Sammira', owing: 659 }];
  const m = T.moneyView(t);
  const aud = m.currencies.find(c => c.currency === 'AUD'), idr = m.currencies.find(c => c.currency === 'IDR');
  assert.deepEqual([aud.planned, aud.paid, aud.left], [8071.63, 3742.63, 4329], 'same as the sheet: $3,742.63 / $8,071.63');
  assert.deepEqual([idr.planned, idr.paid], [2550000, 0]);
  assert.equal(m.cats.find(c => c.cat === 'Flights & Dynasty').left, 2434);
  assert.deepEqual(m.unconverted, ['IDR']);
  assert.deepEqual(m.due.map(d => d.title), ['TravelOnline balance', 'Sammira']);
  t.rate = { IDR: 0.0001 };
  assert.equal(T.moneyView(t).aud, 8326.63, 'with a rate, one AUD total');
  assert.equal(T.money(2550000, 'IDR'), 'Rp 2,550,000');
});

test('travel templates and themes: each kind has its own to-dos, packing and look; your own photo sets the colour', () => {
  for (const [k, tpl] of Object.entries(T.TEMPLATES)) { assert.ok(T.THEMES[tpl.theme], k + ' theme'); assert.ok(tpl.todos.length >= 3 && tpl.packing.length >= 2 && tpl.budget.length >= 4, k); }
  const hb = T.newTrip('herveybay', {}, uid);
  assert.equal(hb.name, 'Hervey Bay');
  assert.ok(hb.ideas.some(i => /Urangan Pier/.test(i.name)) && hb.ideas.some(i => /Whale/.test(i.name)));
  assert.ok(T.newTrip('caravan', {}, uid).todos.some(x => /gas bottles/i.test(x.text)));
  assert.ok(T.newTrip('camping', {}, uid).packing.some(x => /Tent/.test(x.item)));
  const t = T.newTrip('roadtrip', {}, uid);
  assert.equal(T.themeOf(t).n, 'Road trip');
  t.theme = { preset: 'roadtrip', own: true, accent: '#123456' };
  assert.equal(T.themeOf(t).accent, '#123456');
  assert.equal(T.accentFrom([200, 100, 50, 255, 100, 50, 0, 255]), '#6c3612');
  const sorted = T.sortTrips([{ name: 'past', start: '2025-01-01', end: '2025-01-05' }, { name: 'later', start: '2027-05-07' }, { name: 'soon', start: '2027-01-02' }, { name: 'nodate' }], '2026-12-13').map(x => x.name);
  assert.deepEqual(sorted, ['soon', 'later', 'nodate', 'past']);
});

test('Celebrations and Travel are in Life Hub: menu, Life tiles, sync, offline; personal data only in the encrypted pages', () => {
  const hub = read('index.html');
  for (const k of ['occasions', 'travel']) {
    assert.match(hub, new RegExp(`id="f-${k}"`)); assert.match(hub, new RegExp(`id="b-${k}"`)); assert.match(hub, new RegExp(`showFromMore\\('${k}'\\)`)); assert.match(hub, new RegExp(`${k}:'\\./${k}/index\\.html'`));
  }
  const sync = read('sync.js');
  assert.match(sync, /prefix: 'occ_',\s+frame: 'f-occasions'/); assert.match(sync, /prefix: 'trip_',\s+frame: 'f-travel'/);
  const sw = read('sw.js'); for (const f of ['./occasions/core.mjs', './travel/core.mjs', './occasions/index.html', './travel/index.html']) assert.ok(sw.includes(`'${f}'`), f);
  for (const f of ['occasions/core.mjs', 'travel/core.mjs']) assert.doesNotMatch(read(f), /MRFZIA|QW5000964|Blueant|Aussie Pal/, f + ' holds no personal data');
  for (const f of ['occasions/index.html', 'travel/index.html']) if (existsSync(new URL('../' + f, import.meta.url))) assert.doesNotMatch(read(f), /MRFZIA|Blueant|Sammira/, f + ' is encrypted');
});

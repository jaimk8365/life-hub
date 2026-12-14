/* Celebrations: birthdays, Christmas and Easter. Pure maths and templates only (tested in tests/occasions.test.mjs).
   The page (src/occasions.html, encrypted) keeps everything in localStorage `occ_v1`, synced like every section. */

export const GIFT_STATUS = [
  ['idea', '💡', 'Idea'], ['buy', '🛒', 'To buy'], ['ordered', '📦', 'Ordered'],
  ['bought', '✅', 'Bought'], ['wrapped', '🎀', 'Wrapped'], ['given', '🎁', 'Given'],
];
export const STATUS = Object.fromEntries(GIFT_STATUS.map(([id, e, n]) => [id, { e, n }]));
export const GROUPS = {
  home: { e: '🏠', n: 'Immediate family' },
  family: { e: '🎁', n: 'Other family' },
  friends: { e: '✨', n: 'Friends' },
};
const round2 = n => Math.round((+n || 0) * 100) / 100;
export const num = v => { const n = parseFloat(String(v ?? '').replace(/[^0-9.\-]/g, '')); return Number.isFinite(n) ? n : 0; };

export function money(n, cents = true) {
  if (n == null || n === '' || !Number.isFinite(+n)) return '';
  const v = +n, s = Math.abs(v).toLocaleString('en-AU', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
  return (v < 0 ? '−$' : '$') + s;
}

/* ---------- dates ---------- */
const at = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
export const daysUntil = (iso, today) => Math.round((at(iso) - at(today)) / 864e5);
/* Easter Sunday (Western), anonymous Gregorian algorithm. */
export function easterSunday(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
    h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
    month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
export const easterDays = y => { const s = easterSunday(y), d = n => new Date(at(s) + n * 864e5).toISOString().slice(0, 10); return { goodFriday: d(-2), saturday: d(-1), sunday: s, monday: d(1) }; };
export const christmasDay = y => `${y}-12-25`;
/* The year to show: this year's until the day after, then next year's. */
export function currentYear(kind, today) {
  const y = +today.slice(0, 4), day = kind === 'easter' ? easterDays(y).monday : `${y}-12-26`;
  return today > day ? y + 1 : y;
}
/* "sleeps" is friendlier for kids' days; 0 = today. */
export function countdown(iso, today) {
  const n = daysUntil(iso, today);
  return n < 0 ? { n, text: 'Done for this year' } : n === 0 ? { n, text: 'Today! 🎉' } : n === 1 ? { n, text: '1 sleep to go' } : { n, text: n + ' sleeps to go' };
}

/* ---------- birthdays ---------- */
/* date is "YYYY-MM-DD" (year known) or "--MM-DD" (year unknown). */
export function nextBirthday(p, today) {
  const m = String(p && p.date || '').match(/^(\d{4}|-)-(\d{2})-(\d{2})$/); if (!m) return null;
  const y = +today.slice(0, 4), mmdd = m[2] + '-' + m[3];
  // 29 Feb in a normal year is kept on 28 Feb
  const fix = yr => (mmdd === '02-29' && !((yr % 4 === 0 && yr % 100 !== 0) || yr % 400 === 0)) ? '02-28' : mmdd;
  let date = `${y}-${fix(y)}`; if (date < today) date = `${y + 1}-${fix(y + 1)}`;
  const born = m[1] === '-' ? null : +m[1];
  return { date, days: daysUntil(date, today), turning: born ? +date.slice(0, 4) - born : null, year: +date.slice(0, 4) };
}
export function upcoming(people, today) {
  return (people || []).map(p => ({ ...p, next: nextBirthday(p, today) })).sort((a, b) => (a.next ? a.next.days : 9999) - (b.next ? b.next.days : 9999) || String(a.name).localeCompare(b.name));
}

/* ---------- money for one occasion (a Christmas, an Easter, one birthday) ---------- */
/* ev: { people:[{id,name,group,allowance}], groupAllow:{family,friends}, gifts:[{pid,spent,estimate,status,santa}], extras:[{budget,spent}], inflation } */
export function totals(ev) {
  ev = ev || {};
  const gifts = ev.gifts || [], people = ev.people || [], extras = ev.extras || [];
  const per = people.map(p => {
    const mine = gifts.filter(g => g.pid === p.id), spent = round2(mine.reduce((s, g) => s + num(g.spent), 0));
    const santa = round2(mine.filter(g => g.santa).reduce((s, g) => s + num(g.spent), 0)), estimate = round2(mine.reduce((s, g) => s + (num(g.spent) || num(g.estimate)), 0));
    const allowance = p.allowance === '' || p.allowance == null ? null : num(p.allowance);
    return { ...p, spent, santa, estimate, allowance, left: allowance == null ? null : round2(allowance - spent), count: mine.length, open: mine.filter(g => g.status === 'idea' || g.status === 'buy').length };
  });
  const groups = {};
  for (const g of Object.keys(GROUPS)) {
    const ps = per.filter(p => (p.group || 'home') === g), own = ev.groupAllow && ev.groupAllow[g];
    const allow = own != null && own !== '' ? num(own) : round2(ps.reduce((s, p) => s + (p.allowance || 0), 0));
    const spent = round2(ps.reduce((s, p) => s + p.spent, 0));
    groups[g] = { allow, spent, left: round2(allow - spent), people: ps.length };
  }
  const ex = { budget: round2(extras.reduce((s, x) => s + num(x.budget), 0)), spent: round2(extras.reduce((s, x) => s + num(x.spent), 0)) };
  const giftSpent = round2(gifts.reduce((s, g) => s + num(g.spent), 0));
  const budget = round2(Object.values(groups).reduce((s, g) => s + g.allow, 0) + ex.budget), spent = round2(giftSpent + ex.spent);
  const inflation = ev.inflation == null || ev.inflation === '' ? 3 : num(ev.inflation);
  return {
    people: per, groups, extras: ex, giftSpent, budget, spent, left: round2(budget - spent),
    count: gifts.length, toBuy: gifts.filter(g => g.status === 'idea' || g.status === 'buy').length,
    ordered: gifts.filter(g => g.status === 'ordered').length, done: gifts.filter(g => ['bought', 'wrapped', 'given'].includes(g.status)).length,
    noPrice: gifts.filter(g => g.status === 'ordered' && !num(g.spent)).length,
    santa: round2(gifts.filter(g => g.santa).reduce((s, g) => s + num(g.spent), 0)),
    inflation, nextYear: round2(spent * (1 + inflation / 100)), pct: budget > 0 ? Math.round(spent / budget * 100) : 0,
  };
}
export function todoProgress(todos) {
  const t = todos || [], done = t.filter(x => x.done).length;
  return { done, left: t.length - done, total: t.length, pct: t.length ? Math.round(done / t.length * 100) : 0, high: t.filter(x => !x.done && x.pri === 'High').length };
}
export const nextStatus = s => { const i = GIFT_STATUS.findIndex(x => x[0] === s); return GIFT_STATUS[(i + 1) % GIFT_STATUS.length][0]; };

/* ---------- templates ---------- */
export const CHRISTMAS_TODOS = [
  ['Money', 'Set final Christmas budget', 'High'], ['Money', 'Check Christmas savings account balance', 'High'],
  ['Presents', "Write Thea's gift wishlist", 'High'], ['Presents', "Write Levi's gift wishlist", 'High'],
  ['Presents', 'Check Black Friday gift specials', 'Medium'], ['Presents', 'Order gifts that need shipping', 'High'],
  ['Presents', 'Buy stocking fillers', 'Medium'], ['Presents', 'Check gifts received', 'Medium'], ['Presents', 'Wrap and label presents', 'Medium'],
  ['Food', 'Plan Christmas Day menu', 'Medium'], ['Food', 'Create Christmas food shopping list', 'Medium'],
  ['Events', 'Organise work Christmas party extras', 'Medium'], ['Presents', 'Check school / teacher gifts', 'Low'],
  ['Home', 'Check decorations and lights', 'Low'], ['Family', 'Plan Christmas Eve', 'Low'],
  ['Presents', 'Charge batteries / check assembly', 'Medium'], ['Christmas Eve', 'Set out Santa gifts', 'High'],
];
export const CHRISTMAS_EXTRAS = ['🎀 Wrapping & gift extras', '🍗 Christmas Day food', '🌟 Christmas Eve', '🥂 Work Christmas party', '🍎 School / teachers', '🎄 Decorations', '👗 Christmas outfits', '🗓️ Advent / activities', '📮 Postage', '🧾 Other'];
export const CHRISTMAS_MEALS = ['🌟 Christmas Eve', '🥞 Breakfast', '🍗 Lunch', '🍽️ Dinner', '🍰 Dessert', '🥂 Drinks', '🍪 Snacks & nibbles'];
export const CHRISTMAS_PLAN = [
  ['Christmas Eve', '5:00 pm', 'Christmas Eve box & new PJs'], ['Christmas Eve', '7:00 pm', 'Cookies & carrots out for Santa and the reindeer'],
  ['Christmas Eve', '9:00 pm', 'Set out Santa gifts · fill stockings'], ['Christmas Day', '6:00 am', 'Stockings & Santa presents'],
  ['Christmas Day', '8:00 am', 'Christmas breakfast'], ['Christmas Day', '12:00 pm', 'Christmas lunch'],
];
export const EASTER_TODOS = [
  ['Money', 'Set the Easter budget', 'High'], ['Treats', 'Buy Easter eggs for the hunt', 'High'], ['Treats', 'Buy Easter baskets / bags', 'Medium'],
  ['Gifts', 'Pick a small Easter gift for each kid', 'Medium'], ['Hunt', 'Plan hiding spots and clues', 'Medium'], ['Hunt', 'Hide the eggs (Saturday night)', 'High'],
  ['Food', 'Plan Easter Sunday lunch', 'Medium'], ['Food', 'Buy hot cross buns', 'Low'], ['Family', 'Easter craft / egg decorating', 'Low'],
  ['Family', 'Check the long weekend plans (Good Friday to Monday)', 'Low'],
];
export const EASTER_EXTRAS = ['🍫 Eggs for the hunt', '🧺 Baskets & bags', '🐰 Decorations & craft', '🍗 Easter food', '🧾 Other'];
export const EASTER_MEALS = ['🐟 Good Friday', '🥞 Easter breakfast', '🍗 Easter Sunday lunch', '🍰 Dessert', '🥯 Hot cross buns & treats'];
export const EASTER_PLAN = [['Saturday', '8:00 pm', 'Hide the eggs and set out baskets'], ['Easter Sunday', '7:00 am', 'Easter egg hunt'], ['Easter Sunday', '12:00 pm', 'Easter lunch']];
export const PARTY_TODOS = [['Plan', 'Pick the date and place', 'High'], ['Plan', 'Send invitations', 'High'], ['Food', 'Order or bake the cake', 'High'], ['Food', 'Plan party food', 'Medium'], ['Fun', 'Decorations & balloons', 'Medium'], ['Fun', 'Party games / activities', 'Low'], ['Fun', 'Lolly bags', 'Low']];

/* A fresh occasion. from = last year's, to carry people, allowances, menu, the day's plan and gift ideas forward. */
export function newOccasion(kind, year, uid, from) {
  const tpl = kind === 'easter' ? { todos: EASTER_TODOS, extras: EASTER_EXTRAS, plan: EASTER_PLAN } : { todos: CHRISTMAS_TODOS, extras: CHRISTMAS_EXTRAS, plan: CHRISTMAS_PLAN };
  const ev = { year, created: new Date().toISOString(), inflation: from ? from.inflation : 3, groupAllow: from ? { ...(from.groupAllow || {}) } : {}, people: [], gifts: [], extras: [], todos: [], menu: [], shop: [], plan: [], hunt: [], notes: '' };
  if (from) {
    const map = {};
    ev.people = (from.people || []).map(p => { const id = uid(); map[p.id] = id; return { ...p, id }; });
    ev.gifts = (from.gifts || []).filter(g => g.status === 'idea').map(g => ({ ...g, id: uid(), pid: map[g.pid] || g.pid, spent: '', status: 'idea' }));
    ev.extras = (from.extras || []).map(x => ({ id: uid(), name: x.name, budget: x.budget, spent: '', status: '', notes: '' }));
    ev.todos = (from.todos || []).map(t => ({ id: uid(), text: t.text, cat: t.cat, pri: t.pri, due: '', done: false, notes: '' }));
    ev.menu = (from.menu || []).map(m => ({ ...m, id: uid() }));
    ev.plan = (from.plan || []).map(m => ({ ...m, id: uid(), done: false }));
    ev.hunt = (from.hunt || []).map(h => ({ ...h, id: uid(), found: false }));
  } else {
    ev.extras = tpl.extras.map(name => ({ id: uid(), name, budget: '', spent: '', status: '', notes: '' }));
    ev.todos = tpl.todos.map(([cat, text, pri]) => ({ id: uid(), text, cat, pri, due: '', done: false, notes: '' }));
    ev.plan = tpl.plan.map(([day, time, what]) => ({ id: uid(), day, time, what, done: false }));
  }
  return ev;
}

/* ---------- payments from Finance (categories linked to Christmas or Easter) ---------- */
/* items: [{id,date,amount,note,kind}] from Finance. The ones for this occasion and year not yet sorted (allocated or "not this"). */
export function finPending(items, ev, kind, year) {
  const done = new Set(Object.keys((ev && ev.finAlloc) || {}).concat((ev && ev.finSkip) || []));
  return (items || []).filter(x => x && x.kind === kind && currentYear(kind, x.date) === +year && !done.has(String(x.id)));
}
/* What a payment adds to spending: money out is positive, a refund takes it back. */
export const spendOf = item => Math.round(-(+item.amount || 0) * 100) / 100;
/* A short gift name from a bank description ("V4074 24/11 KMART GYMPIE 123" → "Kmart Gympie"). */
export function shortName(note) {
  const s = String(note || '').replace(/\b(V\d{4}|EFTPOS|POS|VISA|DEBIT|PURCHASE|CARD)\b/gi, ' ').replace(/\b\d{1,2}\/\d{1,2}\b/g, ' ').replace(/\b\d{3,}\b/g, ' ').replace(/\s+/g, ' ').trim();
  return s ? s.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase()).slice(0, 40) : 'Gift';
}
/* Birthday payments from Finance: a person's own category (Thea, Levi), or "*" for everyone else. Last 12 months. */
export function birthdayFin(items, person, today) {
  const since = (+today.slice(0, 4) - 1) + today.slice(4), who = String(person || '*').toLowerCase();
  const list = (items || []).filter(x => x && x.kind === 'birthday' && String(x.person || '*').toLowerCase() === who && x.date > since && x.date <= today);
  return { total: Math.round(list.reduce((s, x) => s + spendOf(x), 0) * 100) / 100, list: list.slice().sort((a, b) => b.date.localeCompare(a.date)) };
}
/* Money put aside in Finance for this tracker (sinking funds you ticked "show in tracker"). */
export function fundsFor(funds, kind, person) {
  const list = (funds || []).filter(f => f && f.kind === kind && (kind !== 'birthday' || String(f.person || '*').toLowerCase() === String(person || '*').toLowerCase()));
  return { saved: Math.round(list.reduce((s, f) => s + (+f.saved || 0), 0) * 100) / 100, target: Math.round(list.reduce((s, f) => s + (+f.target || 0), 0) * 100) / 100, list };
}

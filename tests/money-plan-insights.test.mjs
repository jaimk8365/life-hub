import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const AP = require('../finance/account-plan.js');
const M = require('../finance/mindful.js');
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

const G = { groceries: 'essentials', eating: 'lifestyle', shopping: 'lifestyle', subs: 'fixed', income: 'transfers', transfer: 'transfers', fund_xmas: 'allocated' };
const groupOf = c => G[c] || 'other';
const t = (date, amount, cat, acct = 'everyday', note = '') => ({ id: date + cat + amount, date, amount, cat, acct, note });

test('money in and out: the last 4 weeks by kind, compared with the 4 weeks before, deleted lines left out', () => {
  const txns = [
    t('2026-11-25', 1650, 'income'), t('2026-12-02', 1650, 'income'), t('2026-12-09', 300, 'transfer'), t('2026-12-10', 20, 'refund'),
    t('2026-12-01', -200, 'groceries'), t('2026-12-08', -180, 'groceries'), t('2026-12-05', -90, 'eating'), t('2026-12-09', -700, 'transfer'),
    t('2026-12-06', -22.99, 'subs'), t('2026-12-07', -50, 'fund_xmas'),
    { ...t('2026-12-07', -999, 'shopping'), deleted: true }, t('2026-12-07', -5, 'shopping', 'bills'),
    t('2026-11-01', 1650, 'income'), t('2026-11-03', -400, 'groceries'),
  ];
  const f = AP.flows({ txns, acct: 'everyday', today: '2026-12-13', days: 28, groupOf });
  assert.equal(f.from, '2026-11-16');
  assert.deepEqual(f.in.map(x => [x.key, x.amount]), [['pay', 3300], ['transfers', 300], ['refund', 20]]);
  assert.deepEqual(f.out.map(x => [x.key, x.amount]), [['fixed', 22.99], ['essentials', 380], ['lifestyle', 90], ['allocated', 50], ['transfers', 700]]);
  assert.equal(f.totalIn, 3620);
  assert.equal(f.totalOut, 1242.99);
  assert.equal(f.net, 2377.01);
  assert.deepEqual([f.prevIn, f.prevOut], [1650, 400], 'the 4 weeks before, for the ▲▼');
});

test('regular payments say when they started, what they cost a month, and when the last one went up', () => {
  const s = (d, a, n) => ({ id: d + n, acct: 'everyday', date: d, amount: -a, note: n, cat: 'subs' });
  const txns = [
    s('2026-07-10', 22.99, 'NETFLIX.COM'), s('2026-08-10', 22.99, 'NETFLIX.COM'), s('2026-09-10', 22.99, 'NETFLIX.COM'), s('2026-10-10', 22.99, 'NETFLIX.COM'), s('2026-11-10', 26.99, 'NETFLIX.COM'), s('2026-12-10', 26.99, 'NETFLIX.COM'),
    s('2026-10-05', 15, 'KAYO SPORTS'), s('2026-11-05', 15, 'KAYO SPORTS'), s('2026-12-05', 15, 'KAYO SPORTS'),
  ];
  const r = M.regulars(txns.filter(x => x.date <= '2026-12-13'), { today: '2026-12-13' });
  const kayo = r.find(x => x.key.startsWith('kayo'));
  assert.ok(kayo.isNew, 'started 2 months ago: new');
  assert.equal(kayo.perMonth, 15);
  const nf = r.find(x => x.key.startsWith('netflix'));
  assert.equal(nf.isNew, false);
  assert.equal(nf.lastAmount, 26.99);
  assert.equal(nf.rose, true, 'went up last month');
  assert.equal(nf.wasAmount, 22.99);
  const old = [s('2026-07-10', 22.99, 'NETFLIX.COM'), s('2026-08-10', 22.99, 'NETFLIX.COM'), s('2026-09-10', 26.99, 'NETFLIX.COM'), s('2026-10-10', 26.99, 'NETFLIX.COM'), s('2026-11-10', 26.99, 'NETFLIX.COM'), s('2026-12-10', 26.99, 'NETFLIX.COM')];
  assert.equal(M.regulars(old, { today: '2026-12-13' })[0].rose, false, 'the rise was 3 months ago: old news, not flagged again');
});

test('ideas: over-budget lifestyle, rising spending, price rises, new regulars, subscriptions and money with no job, biggest first', () => {
  const plan = { name: 'Everyday', type: 'spend', gapWeekly: -60 };
  const cats = [
    { cat: 'eating', name: '🍔 Eating Out', group: 'lifestyle', spent: 420, prev: 300, budget: 280 },
    { cat: 'shopping', name: '🛍️ Shopping', group: 'lifestyle', spent: 250, prev: 120, budget: 0 },
    { cat: 'groceries', name: '🛒 Groceries', group: 'essentials', spent: 1500, prev: 1400, budget: 1400 },
    { cat: 'fuel', name: '⛽ Fuel', group: 'essentials', spent: 380, prev: 350, budget: 400 },
  ];
  const regulars = [
    { key: 'netflix com', name: 'NETFLIX.COM', cat: 'subs', amount: 22.99, lastAmount: 26.99, wasAmount: 22.99, every: 'monthly', perMonth: 22.99, rose: true, isNew: false, confirmed: false },
    { key: 'kayo sports', name: 'KAYO SPORTS', cat: 'subs', amount: 15, every: 'monthly', perMonth: 15, isNew: true, confirmed: false, first: '2026-10-15' },
  ];
  const ideas = AP.ideas({ plan, cats, regulars, days: 28 });
  const keys = ideas.map(x => x.key);
  assert.deepEqual(keys.slice(0, 3), ['gap', 'over:eating', 'up:shopping'], 'biggest weekly difference first');
  assert.ok(keys.includes('ess:groceries'));
  assert.ok(!keys.includes('ess:fuel'), 'under budget: nothing to say');
  assert.ok(keys.includes('rose:netflix com') && keys.includes('new:kayo sports') && keys.includes('subs'));
  assert.equal(ideas.find(x => x.key === 'over:eating').weekly, 35, '$140 over in 4 weeks = $35 a week');
  assert.match(ideas.find(x => x.key === 'subs').text, /2 subscriptions add up to \$38 a month/);
  const save = AP.ideas({ plan: { name: 'Sinking Funds', type: 'save', unassigned: 320 } });
  assert.deepEqual(save.map(x => x.key), ['nojob']);
  assert.deepEqual(AP.ideas({ plan: { name: 'Sinking Funds', type: 'save', unassigned: -80 } }).map(x => x.key), ['putback']);
  assert.deepEqual(AP.ideas({ plan: { type: 'spend', gapWeekly: 10 }, cats: [], regulars: [] }), [], 'all fine: no ideas');
});

test('category spending per account for 4 weeks and the 4 before; transfers, loans and funds are not spending', () => {
  const txns = [t('2026-12-01', -100, 'eating'), t('2026-11-01', -40, 'eating'), t('2026-12-02', -700, 'transfer'), t('2026-12-02', -300, 'loan_car'), t('2026-12-02', -50, 'fund_xmas'), t('2026-12-03', -60, 'eating', 'jspend')];
  const r = AP.catSpend({ txns, accts: ['everyday'], today: '2026-12-13', days: 28 });
  assert.deepEqual(r.map(x => [x.cat, x.spent, x.prev]), [['eating', 100, 40]]);
});

test('Money plan screen shows in and out, new regular money out with plan/keep/dismiss, and ideas', () => {
  const src = read('finance/account-plan.js');
  for (const s of ['Last 4 weeks · in and out', 'Last 4 weeks · all accounts', '🆕 New regular money out', '💡 Ideas to do better', 'Plan it as a bill', "Keep, it\\'s regular", 'Not regular', 'acctPlanRegular', 'acctPlanBill', 'Moves between your own accounts are left out'])
    assert.ok(src.includes(s), s);
  assert.match(src, /openBill\(null,prefill\)/, 'a new regular opens Add a bill already filled in');
  assert.match(src, /rememberRegular\(key,yes\)/, 'keep / not regular is remembered the same way as the Wednesday check-in');
});

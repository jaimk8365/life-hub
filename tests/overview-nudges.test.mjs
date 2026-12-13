import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as N from '../overview/nudges.mjs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const today = '2026-12-16'; // a Wednesday; the week runs Mon 14 to Sun 20
const block = (id, date, start, mins, extra = {}) => ({ id, title: id, icon: '•', start, mins, cat: 'other', pri: 'med', repeat: { type: 'once', date }, ...extra });
const walk = log => ({ habits: [{ id: 'h1', name: 'Walk', icon: '🚶' }], log: { h1: Object.fromEntries(log.map(d => [d, true])) } });

test('free slot: after work on weekdays, skips what is booked, rolls to tomorrow when the day is gone', () => {
  assert.deepEqual(N.freeSlot({ blocks: [], events: [], today, nowMin: 600 }), { date: today, start: '16:00', when: 'Today 4pm' });
  const busy = [block('swim', today, '16:00', 60)];
  assert.equal(N.freeSlot({ blocks: busy, events: [], today, nowMin: 600 }).start, '17:00');
  const ev = [{ date: today, start: '17:00', end: '18:10', title: 'Dentist' }];
  assert.equal(N.freeSlot({ blocks: busy, events: ev, today, nowMin: 600 }).start, '18:15', 'rounded up to the next quarter hour');
  assert.deepEqual(N.freeSlot({ blocks: [], events: [], today, nowMin: 1250 }), { date: '2026-12-17', start: '16:00', when: 'Tomorrow 4pm' });
  assert.equal(N.freeSlot({ blocks: [], events: [], today: '2026-12-19', nowMin: 400 }).start, '08:00', 'weekends start in the morning');
  const full = [block('a', today, '16:00', 300)];
  assert.equal(N.freeSlot({ blocks: full, events: [], today, nowMin: 600 }).start, '10:15', 'falls back to earlier in the day when the evening is full');
});

test('weekly aims: done, on track, tight, behind and out of reach', () => {
  const st = aim => ({ aims: { h1: aim } }), c = (aim, log = ['2026-12-14']) => N.habitCheckins(walk(log), st(aim), today)[0];
  assert.deepEqual([c(4).aim, c(4).done, c(4).left, c(4).daysLeft, c(4).status], [4, 1, 3, 5, 'ok']);
  assert.equal(c(5).status, 'tight'); assert.equal(c(6).status, 'behind'); assert.equal(c(7).status, 'missed');
  assert.equal(c(1).status, 'done'); assert.equal(c(1).pct, 100);
  const doneToday = c(5, ['2026-12-14', today]);
  assert.deepEqual([doneToday.doneToday, doneToday.daysLeft, doneToday.left, doneToday.status], [true, 4, 3, 'tight']);
  assert.equal(N.habitCheckins(walk([]), null, today)[0].aim, N.AIM_DEFAULT);
  assert.equal(N.setAim(null, 'h1', 9).aims.h1, undefined, 'only 1 to 7');
  assert.equal(N.setAim(null, 'h1', 3).aims.h1, 3);
  assert.deepEqual([N.nextAim(4), N.nextAim(7)], [5, 1]);
});

test('nudges: short sleep first, then what is due, then habits; never more than three; each says why', () => {
  const admin = [{ id: 'a1', name: 'Car rego', nextDue: '2026-12-17', freq: 'yearly' }, { id: 'a2', name: 'Passport', nextDue: '2026-12-28', freq: 'oneoff' }, { id: 'a3', name: 'Far away', nextDue: '2027-03-01', freq: 'yearly' }];
  const base = { admin, blocks: [], events: [], habits: walk(['2026-12-14']), state: { aims: { h1: 6 } }, health: { days: { [today]: { sleep: 5.2 } } }, today, nowMin: 600 };
  const n = N.nudges(base);
  assert.equal(n.length, 3);
  assert.deepEqual(n.map(x => x.kind), ['sleep', 'admin', 'habit']);
  for (const x of n) { assert.ok(x.why && x.why.length < 90, x.why); assert.ok(x.action && x.action.label, x.id); }
  assert.equal(n[1].title, 'Car rego'); assert.equal(n[1].tag, 'Tomorrow');
  assert.deepEqual([n[1].action.kind, n[1].action.date, n[1].action.start], ['admin', today, '16:00']);
  assert.match(n[1].action.label, /Plan it · Today 4pm/);
  assert.equal(n[2].title, 'Walk: 1 of 6 this week'); assert.match(n[2].why, /5 to go and 5 days left/);
  assert.equal(n[0].action.go, 'brain');
  // Not now hides one for today only
  const hidden = N.hide(null, n[0].id, today), after = N.nudges({ ...base, state: { ...hidden, aims: { h1: 6 } } });
  assert.ok(!after.some(x => x.id === n[0].id)); assert.equal(after.length, 3);
  assert.ok(N.nudges({ ...base, state: { ...hidden, aims: { h1: 6 } }, today: '2026-12-17' }).some(x => x.kind === 'sleep') === false, 'tomorrow has its own sleep');
  // already on the Planner: no nudge
  const planned = [{ ...block('b1', '2026-12-17', '09:00', 30), adminRef: 'a1' }, { ...block('b2', '2026-12-18', '17:00', 30), habitRef: 'h1' }];
  const k = N.nudges({ ...base, blocks: planned }).map(x => x.title);
  assert.ok(!k.includes('Car rego')); assert.ok(!k.some(t => t.startsWith('Walk')));
  // good sleep, nothing due, on track: quiet
  assert.deepEqual(N.nudges({ ...base, admin: [], state: { aims: { h1: 2 } }, health: { days: { [today]: { sleep: 8 } } } }), []);
});

test('hide keeps only the last two weeks', () => {
  const s = N.hide({ hidden: { old: '2026-11-01', recent: '2026-12-10' } }, 'x', today);
  assert.deepEqual(Object.keys(s.hidden).sort(), ['recent', 'x']);
});

test('patterns: needs a few days each way, compares sleep, steps and habits against habits and mood', () => {
  const days = {}, log = {}, entries = [];
  for (let i = 1; i <= 12; i++) {
    const d = new Date(Date.UTC(2026, 11, 16 - i, 12)).toISOString().slice(0, 10), good = i % 2 === 0;
    days[d] = { sleep: good ? 8 : 5.5, steps: good ? 9000 : 3000 };
    if (good) log[d] = true;
    entries.push({ id: 'e' + i, kind: 'night', date: d, at: d + 'T20:00', a: { mood: good ? 4 : 2 } });
  }
  const p = N.patterns({ health: { days }, habits: { habits: [{ id: 'h1', name: 'Walk', icon: '🚶' }], log: { h1: log } }, journal: { entries }, today });
  assert.ok(p.found.length >= 2 && p.found.length <= 3, String(p.found.length));
  const ids = p.found.map(x => x.id);
  assert.ok(ids.includes('sleep-habits')); assert.ok(ids.includes('sleep-mood'));
  const sh = p.found.find(x => x.id === 'sleep-habits');
  assert.match(sh.text, /7h\+ sleep/); assert.match(sh.text, /100%/); assert.match(sh.why, /Based on \d+ days/);
  for (const x of p.found) assert.match(x.why, /pattern, not a rule/);
  assert.equal(p.days, 12);
  const thin = N.patterns({ health: { days: Object.fromEntries(Object.entries(days).slice(0, 4)) }, habits: null, journal: null, today });
  assert.deepEqual(thin.found, []);
  assert.deepEqual(N.patterns({ today }), { found: [], days: 0 });
});

test('Overview shows the three features and the service worker keeps the module offline', () => {
  const html = read('overview/index.html');
  assert.ok(html.includes("from './nudges.mjs'"));
  for (const t of ['💡 For you', '🎯 Weekly aims', '🔍 Patterns']) assert.ok(html.includes(t), t);
  assert.ok(html.includes('esc(n.title)') && html.includes('esc(n.why)') && html.includes('esc(p.text)'), 'nudge text is escaped');
  assert.ok(read('sw.js').includes("'./overview/nudges.mjs'"));
});

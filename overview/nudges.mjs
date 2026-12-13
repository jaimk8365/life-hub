// Nudges for the Overview, after the Lucie idea: speak up only when something is worth it, say why, and offer one tap.
//  1. For you: up to three cards (short sleep, Life Admin not on the Planner yet, a habit falling behind its weekly aim).
//  2. Patterns: what tends to go together across sleep, steps, habits and mood. A pattern, not a rule.
//  3. Weekly aims: a target per habit, and a check-in that offers a free time slot.
// Pure logic, no DOM and no storage. Saved state: hq_nudges_v1 = { hidden: { nudgeId: 'YYYY-MM-DD' }, aims: { habitId: 1..7 } }.
import * as Day from '../plan/core.mjs';
import * as Admin from '../admin/core.mjs';

export const KEY = 'hq_nudges_v1';
export const MAX = 3;
export const AIM_DEFAULT = 4;
export const FACES = ['', '😣', '😕', '😐', '🙂', '😄'];
const list = v => Array.isArray(v) ? v : (v && Array.isArray(v.items) ? v.items : []);
const okAim = n => Number.isInteger(n) && n >= 1 && n <= 7;
const aimOf = (state, id) => { const n = Number(state && state.aims && state.aims[id]); return okAim(n) ? n : AIM_DEFAULT; };

/* ---------- saved choices ---------- */
export function setAim(state, id, n) { const aims = { ...((state && state.aims) || {}) }; if (okAim(Number(n))) aims[id] = Number(n); else delete aims[id]; return { ...(state || {}), aims }; }
export const nextAim = n => (okAim(n) && n < 7 ? n + 1 : 1);
/** "Not now": hidden for the rest of today. Old entries (over 2 weeks) are tidied away. */
export function hide(state, id, today) {
  const keep = Day.addDays(today, -14), hidden = {};
  for (const [k, v] of Object.entries((state && state.hidden) || {})) if (String(v) >= keep) hidden[k] = v;
  hidden[id] = today; return { ...(state || {}), hidden };
}
const isHidden = (state, id, today) => !!(state && state.hidden && state.hidden[id] && state.hidden[id] >= today);

/* ---------- a free half hour: after 4pm on weekdays, from 8am on weekends; earlier in the day if the evening is full ---------- */
export function freeSlot({ blocks, events, done, today, nowMin, mins = 30, days = 2 }) {
  for (let i = 0; i < days; i++) {
    const iso = Day.addDays(today, i), wd = Day.weekdayOf(iso), prefer = wd >= 1 && wd <= 5 ? 960 : 480;
    const items = Day.dayItems({ blocks: blocks || [], events: list(events).filter(e => e && e.date === iso), done: done || {}, iso });
    const earliest = i === 0 ? Math.max(420, Math.ceil(((nowMin || 0) + 15) / 15) * 15) : 420;
    for (const from of [Math.max(earliest, prefer), earliest]) {
      for (const g of Day.gaps(items, { from, to: 1260, min: mins })) {
        const st = Math.ceil(g.start / 15) * 15;
        if (g.start + g.mins - st >= mins) return { date: iso, start: Day.toHHMM(st), when: (i === 0 ? 'Today ' : i === 1 ? 'Tomorrow ' : '') + Day.to12(st) };
      }
    }
  }
  return null;
}

/* ---------- weekly aims (Monday to Sunday) ---------- */
export function habitCheckins(habits, state, today) {
  return Day.habitWeek(habits, today).map(h => {
    const aim = aimOf(state, h.id), done = h.days.filter(d => d.done).length, left = Math.max(0, aim - done);
    const daysLeft = h.days.filter(d => d.iso > today).length + (h.doneToday ? 0 : 1);
    const status = left === 0 ? 'done' : left > daysLeft ? 'missed' : left === daysLeft ? 'behind' : left === daysLeft - 1 ? 'tight' : 'ok';
    return { id: h.id, name: h.name, icon: h.icon, aim, done, left, daysLeft, status, doneToday: h.doneToday, pct: Math.min(100, Math.round(done / aim * 100)) };
  });
}
export const AIM_WORDS = { done: '🎉 Aim hit', ok: 'On track', tight: '1 spare day', behind: 'Every day from now', missed: 'Out of reach this week. That is OK.' };
/** A one-off Planner block for a habit. habitRef lets the nudge know it is planned. */
export const habitBlock = (h, { date, start, id, mins = 30 }) => ({ id, title: h.name, icon: h.icon || '🌱', start, mins, cat: 'selfcare', pri: 'med', note: 'Weekly aim', repeat: { type: 'once', date }, habitRef: h.id });

/* ---------- For you: the cards ---------- */
export function nudges({ admin, blocks, events, done, habits, health, state, today, nowMin }) {
  const out = [], bl = list(blocks), slot = freeSlot({ blocks: bl, events, done, today, nowMin });
  const plan = (kind, extra, label) => slot ? { kind, date: slot.date, start: slot.start, label: '🗓️ ' + label + ' · ' + slot.when, ...extra } : null;
  // short night
  const sleep = health && health.days && health.days[today] && health.days[today].sleep, goal = Number(health && health.goals && health.goals.sleep) || 7.5;
  if (sleep != null && sleep < Math.min(6, goal - 1)) out.push({ id: 'sleep:' + today, kind: 'sleep', score: 0, icon: '😴', title: 'Short night. Make today lighter', why: `You logged ${sleep}h of sleep. Your goal is ${goal}h.`, action: { go: 'brain', label: '🧰 Open the toolbox' } });
  // Life Admin due within 2 weeks that has no Planner time yet
  for (const i of list(admin).filter(Admin.isLive).filter(Admin.isDated)) {
    const d = Admin.daysAway(i.nextDue, today); if (d > 14 || d < -60) continue;
    if (Admin.linkedBlocks(bl, i.id, today).some(b => !b.past)) continue;
    out.push({ id: 'admin:' + i.id + ':' + i.nextDue, kind: 'admin', score: d <= 1 ? 1 : d <= 7 ? 3 : 5, icon: '📋', title: i.name, tag: Admin.dueWords(i.nextDue, today), tone: Admin.dueTone(i.nextDue, today), why: 'From Life Admin. It is not on your Planner yet.', action: plan('admin', { itemId: i.id }, 'Plan it') || { go: 'admin', label: '📋 Open Life Admin' } });
  }
  // habits falling behind their weekly aim
  const sunday = Day.addDays(Day.mondayOf(today), 6);
  for (const c of habitCheckins(habits, state, today)) {
    if (c.doneToday || (c.status !== 'behind' && c.status !== 'tight')) continue;
    if (bl.some(b => b && b.habitRef === c.id && b.repeat && b.repeat.date >= today && b.repeat.date <= sunday)) continue;
    out.push({ id: 'habit:' + c.id + ':' + Day.mondayOf(today), kind: 'habit', score: c.status === 'behind' ? 2 : 4, icon: c.icon || '🌱', title: `${c.name}: ${c.done} of ${c.aim} this week`, why: `${c.left} to go and ${c.daysLeft} days left, counting today.`, action: plan('habit', { habitId: c.id }, 'Block 30 min') || { go: 'cp:today', label: '🌱 Open Today' } });
  }
  return out.filter(n => !isHidden(state, n.id, today)).sort((a, b) => a.score - b.score).slice(0, MAX);
}

/* ---------- Patterns over the last 4 weeks (today left out: it is not finished) ---------- */
const avg = v => v.reduce((a, b) => a + b, 0) / v.length;
function split(rows, test, value, min) {
  const a = [], b = [];
  for (const r of rows) { const t = test(r), v = value(r); if (t == null || v == null) continue; (t ? a : b).push(v); }
  return a.length >= min && b.length >= min ? { a: avg(a), b: avg(b), n: a.length + b.length } : null;
}
const face = m => FACES[Math.max(1, Math.min(5, Math.round(m)))] + ' ' + m.toFixed(1);
export function patterns({ health, habits, journal, today, days = 28, min = 3 } = {}) {
  const hd = (health && health.days) || {}, hs = habits && Array.isArray(habits.habits) ? habits.habits : [], log = (habits && habits.log) || {};
  const first = {}; for (const h of hs) first[h.id] = Object.keys(log[h.id] || {}).filter(k => log[h.id][k]).sort()[0] || null;
  const moods = {}; for (const e of (journal && Array.isArray(journal.entries) ? journal.entries : []).filter(e => e && e.a && e.a.mood).sort((x, y) => String(x.at || '').localeCompare(String(y.at || '')))) moods[e.date] = Number(e.a.mood);
  const stepGoal = Number(health && health.goals && health.goals.steps) || 8000;
  const rows = Array.from({ length: days }, (_, i) => {
    const iso = Day.addDays(today, -(i + 1)), h = hd[iso] || {}, active = hs.filter(x => first[x.id] && first[x.id] <= iso);
    return { iso, sleep: h.sleep ?? null, steps: h.steps ?? null, mood: moods[iso] ?? null, rate: active.length ? active.filter(x => log[x.id] && log[x.id][iso]).length / active.length : null, did: Object.fromEntries(active.map(x => [x.id, !!(log[x.id] && log[x.id][iso])])) };
  });
  const why = n => `Based on ${n} days in the last 4 weeks. A pattern, not a rule.`, found = [];
  const goodSleep = r => r.sleep == null ? null : r.sleep >= 7;
  let s = split(rows, goodSleep, r => r.rate, min);
  if (s && Math.abs(s.a - s.b) >= 0.15) found.push({ id: 'sleep-habits', icon: '😴', text: `After 7h+ sleep you tick off ${Math.round(s.a * 100)}% of your habits. After less sleep, ${Math.round(s.b * 100)}%.`, why: why(s.n), strength: Math.abs(s.a - s.b) });
  s = split(rows, goodSleep, r => r.mood, min);
  if (s && Math.abs(s.a - s.b) >= 0.5) found.push({ id: 'sleep-mood', icon: '😴', text: `Your mood is ${face(s.a)} after 7h+ sleep, and ${face(s.b)} after less.`, why: why(s.n), strength: Math.abs(s.a - s.b) / 4 });
  s = split(rows, r => r.steps == null ? null : r.steps >= stepGoal, r => r.mood, min);
  if (s && Math.abs(s.a - s.b) >= 0.5) found.push({ id: 'steps-mood', icon: '👟', text: `On ${stepGoal.toLocaleString('en-AU')}+ step days your mood is ${face(s.a)}. Other days, ${face(s.b)}.`, why: why(s.n), strength: Math.abs(s.a - s.b) / 4 });
  let best = null;
  for (const h of hs) { const x = split(rows, r => h.id in r.did ? r.did[h.id] : null, r => r.mood, min); if (x && Math.abs(x.a - x.b) >= 0.5 && (!best || Math.abs(x.a - x.b) > Math.abs(best.x.a - best.x.b))) best = { h, x }; }
  if (best) found.push({ id: 'habit-mood:' + best.h.id, icon: best.h.icon || '🌱', text: `On days you tick "${best.h.name}", your mood is ${face(best.x.a)}. Other days, ${face(best.x.b)}.`, why: why(best.x.n), strength: Math.abs(best.x.a - best.x.b) / 4 });
  return { found: found.sort((a, b) => b.strength - a.strength).slice(0, 3), days: rows.filter(r => r.sleep != null || r.steps != null).length };
}

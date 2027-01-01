// The shell jar and streaks. Pure: what you ticked off in, shells and streak counts out.
const add = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const MODES = ['off', 'gentle', 'strict'];
export const AREAS = [['day', 'My Day'], ['habits', 'Habits'], ['home', 'Home'], ['money', 'Money']];
export const DEFAULTS = { day: 'strict', habits: 'gentle', home: 'off', money: 'gentle' };
export const K_STREAKS = 'lifehub_streaks_v1';

/** Dates (with a count) for each area, from what the other sections already save. */
export function activity({ done, habits, homeLog, visits }) {
  const out = { day: {}, habits: {}, home: {}, money: {} }, bump = (a, d) => { if (/^\d{4}-\d{2}-\d{2}$/.test(d)) out[a][d] = (out[a][d] || 0) + 1; };
  for (const [k, v] of Object.entries(done || {})) if (v) bump('day', k.split('|')[0]);
  for (const log of Object.values((habits && habits.log) || {})) for (const [d, v] of Object.entries(log || {})) if (v) bump('habits', d);
  for (const e of Array.isArray(homeLog) ? homeLog : []) if (e) bump('home', String(e.date));
  for (const v of Array.isArray(visits) ? visits : []) if (v) bump('money', String(v.id));
  return out;
}
export const shellsOn = (act, iso) => ['day', 'habits', 'home'].reduce((n, a) => n + (act[a][iso] || 0), 0);

/* Money is a weekly habit: a budget week starts on Wednesday. */
const weekOf = iso => add(iso, -((new Date(iso + 'T12:00:00Z').getUTCDay() + 4) % 7));

/** Strict: one miss and it is back to zero. Gentle: one missed day in any seven is forgiven. Today never breaks it. */
export function streak(dates, today, mode, weekly = false) {
  if (mode === 'off') return null;
  const set = new Set(Object.keys(dates || {}).map(d => weekly ? weekOf(d) : d));
  const step = weekly ? 7 : 1;
  let at = weekly ? weekOf(today) : today, n = 0, forgiven = -99;
  if (!set.has(at)) at = add(at, -step);
  for (let i = 0; i < 400; i++, at = add(at, -step)) {
    if (set.has(at)) { n++; continue; }
    if (mode === 'gentle' && !weekly && i - forgiven >= 7 && set.has(add(at, -1))) { forgiven = i; continue; }
    break;
  }
  return n;
}
export function readModes(raw) {
  let v = null; try { v = JSON.parse(raw || 'null'); } catch { v = null; }
  return Object.fromEntries(AREAS.map(([k]) => [k, v && MODES.includes(v[k]) ? v[k] : DEFAULTS[k]]));
}

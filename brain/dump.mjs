// Brain dump: dated, timed entries, then a plain-rules sorter that turns them into a plan you approve. Pure logic.
// Saved as brain_dumps_v1 = { entries: [{ id, at, text, plannedAt? }] }. Nothing is sent anywhere.
export const KEY = 'brain_dumps_v1';
export const MAX = 500;
const list = s => (s && Array.isArray(s.entries) ? s.entries : []);
export function entryAdd(state, text, id, at) {
  const t = String(text || '').trim().slice(0, 4000); if (!t) throw new Error('Say or type something first.');
  return { ...(state || {}), entries: [{ id, at, text: t }, ...list(state)].slice(0, MAX) };
}
export const entryRemove = (state, id) => ({ ...(state || {}), entries: list(state).filter(e => e.id !== id) });
export const markPlanned = (state, ids, at) => ({ ...(state || {}), entries: list(state).map(e => (ids.includes(e.id) ? { ...e, plannedAt: at } : e)) });
export const stamp = at => new Date(at).toLocaleString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** One thought per item. Dictation has few full stops, so also break on the words people use to move on. */
export function split(text) {
  return String(text || '').split(/\r?\n|(?<=[.!?;])\s+|\s+(?:and then|and also|oh and|also)\s+|\s+and\s+(?=(?:i\s+)?(?:need|have|must|should|want)\b)/i)
    .map(l => l.replace(/^[\s•*\-–]+/, '').replace(/^(?:and|then|also)\s+/i, '').replace(/[.;,]+$/, '').trim()).filter(l => l.length > 1);
}
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export function findDate(line, today) {
  const s = line.toLowerCase();
  if (/\b(today|tonight|this (morning|arvo|afternoon|evening))\b/.test(s)) return today;
  if (/\btomorrow\b/.test(s)) return addDays(today, 1);
  const named = s.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/);
  if (named) {
    const day = +named[1], month = MONTHS.indexOf(named[2]) + 1;
    for (const year of [+today.slice(0, 4), +today.slice(0, 4) + 1]) {
      const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const d = new Date(iso + 'T12:00:00Z'); if (!Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso && iso >= today) return iso;
    }
  }
  const wd = s.match(/\b(next\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/);
  if (wd) { const now = new Date(today + 'T12:00:00Z').getUTCDay(); return addDays(today, (DAYS.indexOf(wd[2]) - now + 7) % 7 || 7); }
  if (/\bnext week\b/.test(s)) { const now = new Date(today + 'T12:00:00Z').getUTCDay(); return addDays(today, (1 - now + 7) % 7 || 7); }
  return '';
}
export function findTime(line) {
  const m = line.toLowerCase().match(/\b(?:at\s+)?(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?m\b\.?|p\.?m\b\.?)/) || line.toLowerCase().match(/\bat\s+(\d{1,2})(?:[:.](\d{2}))?\b(?!\s*(?:%|dollars))/);
  if (!m) return '';
  let h = +m[1]; const min = +(m[2] || 0), ap = (m[3] || '')[0];
  if (h > 23 || min > 59 || (ap && (h < 1 || h > 12))) return '';
  if (ap === 'p' && h < 12) h += 12; if (ap === 'a' && h === 12) h = 0;
  if (!ap && h >= 1 && h <= 6) h += 12; // "at 3" means the afternoon
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}
export const HEAVY = /\b(suicid\w*|kill myself|end (it all|my life)|want to die|self[- ]?harm\w*|hurt(ing)? myself|can'?t go on|better off without me)\b/i;
const WORRY = /\b(worr(y|ied)|anxious|stress(ed)?|scared|nervous|overwhelm\w*|can'?t stop thinking|what if|i feel|i'?m feeling)\b/i;
const IDEA = /\b(idea|maybe (i|we) (could|should)|(i|we) could|would be (cool|nice|good)|one day|someday)\b/i;
const SHOP = /^(?:(?:i\s+)?(?:need|have|got) to\s+)?(?:buy|grab|get more|pick up)\b|\b(shopping|groceries)\b|^(?:we'?re |we are )?(?:out of|running low on)\b/i;
const DO = /^(?:(?:i|we)\s+)?(?:(?:really\s+)?(?:need|have|got|want) to|must|should|remember to|don'?t forget(?: to)?)\b|^(?:call|ring|email|text|message|book|pay|send|finish|clean|wash|fix|order|organise|organize|sort|check|write|make|plan|cancel|renew|return|drop|fill|submit|reply|ask|tell|print|pack|do|start|update|schedule|follow up|take|put)\b/i;
const URGENT = /\b(urgent|asap|today|tonight|overdue|due|before|deadline|important)\b/i;
export const KINDS = { date: '📅 Has a day or time', task: '✅ To do', shop: '🛒 To buy', idea: '💡 Ideas', worry: '💭 On your mind', note: '📝 Notes' };
export function classify(line, today) {
  const date = findDate(line, today), time = findTime(line), heavy = HEAVY.test(line);
  const doing = DO.test(line), shop = SHOP.test(line);
  const kind = heavy || (WORRY.test(line) && !doing) ? 'worry' : shop ? 'shop' : date || time ? 'date' : IDEA.test(line) ? 'idea' : doing ? 'task' : 'note';
  const title = line.replace(/^(?:(?:i|we)\s+)?(?:(?:really\s+)?(?:need|have|got|want) to|must|should|remember to|don'?t forget(?: to)?)\s+/i, '');
  const pri = URGENT.test(line) ? 'high' : 'med';
  const dest = kind === 'date' ? 'planner' : kind === 'task' || kind === 'shop' ? 'tasks' : 'keep';
  return { title: (title.charAt(0).toUpperCase() + title.slice(1)).slice(0, 140), kind, date: date || (time ? today : ''), time, pri, dest, heavy };
}
/** Sort one or more entries into a plan. Nothing is saved until you choose. */
export function plan(entries, today) {
  const seen = new Set(), items = [];
  for (const e of [...entries].sort((a, b) => String(a.at).localeCompare(String(b.at)))) for (const line of split(e.text)) {
    const item = classify(line, today), key = item.title.toLowerCase();
    if (!seen.has(key)) { seen.add(key); items.push({ n: items.length, ...item }); }
  }
  const doable = items.filter(i => i.dest !== 'keep');
  const first = doable.find(i => i.date && i.date <= today) || doable.find(i => i.pri === 'high') || doable[0] || null;
  return { items, first: first ? first.n : null, heavy: items.some(i => i.heavy) };
}
export function block(item, id, today) {
  const cat = item.kind === 'shop' ? 'admin' : /\b(school|kids?|swim|footy|practice)\b/i.test(item.title) ? 'kids' : /\b(work|client|invoice|meeting)\b/i.test(item.title) ? 'work' : 'other';
  return { id, title: item.title, icon: item.kind === 'shop' ? '🛒' : '🧠', start: item.time || '09:00', mins: 30, cat, pri: item.pri, note: 'From a brain dump', repeat: { type: 'once', date: item.date || today } };
}
export function task(item, id, today, at) {
  const soon = !item.date || item.date <= today;
  return { id, title: item.title, createdAt: at, status: item.pri === 'high' && soon ? 'today' : 'next', area: /\b(work|client|invoice|meeting)\b/i.test(item.title) ? 'work' : 'home', tier: item.pri === 'high' ? 'essential' : 'important', ...(item.date ? { dueDate: item.date } : {}) };
}
export function claudePrompt(entries) {
  return 'Help me make sense of my brain dump. I have ADHD, so keep it short. Group it, pick the one thing to do first, then give tiny next steps with days.\n\n' + entries.map(e => `[${stamp(e.at)}]\n${e.text}`).join('\n\n');
}

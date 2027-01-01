// What kind of day is it, and what is worth planning? Pure: dates and calendar titles in, plain words out.
// H is plan/qld-holidays.js (Queensland terms, school holidays and public holidays).
const add = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dow = iso => new Date(iso + 'T12:00:00Z').getUTCDay();
const nice = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

/* Your own time off, read from calendar titles such as "Annual leave", "RDO", "Holidays" or "Fiji holiday". */
export const LEAVE_RE = /\b(annual leave|on leave|a\/l|rdo|day off|on holidays?|my holidays?|family holiday|vacation)\b|^\W*(holidays?|leave)\W*$|\b(bali|fiji|caravan|camping|hervey bay|road)\b.*\b(trip|holiday)\b/i;
export const isLeave = title => { const t = String(title || ''); return !/school holidays?|public holiday/i.test(t) && LEAVE_RE.test(t); };

export function dayInfo(iso, events, H) {
  const on = H && H.on ? H.on(iso) : [];
  const title = kind => { const x = on.find(o => o.kind === kind); return x ? x.title.replace(/^\S+\s/, '').replace(/ (start|\(last day\)|· public holiday)$/, '') : ''; };
  const weekend = dow(iso) === 0 || dow(iso) === 6, holidays = title('holidays'), publicDay = /Christmas Eve/.test(title('public')) ? '' : title('public'), free = !!title('free') || on.some(o => o.kind === 'free');
  const mine = (events || []).find(e => e && e.date === iso && isLeave(e.title));
  const school = H && H.isSchoolDay ? H.isSchoolDay(iso) : !weekend;
  const kind = mine ? 'leave' : publicDay ? 'public' : holidays ? 'holidays' : weekend ? 'weekend' : free ? 'free' : school ? 'school' : 'weekday';
  const words = { leave: 'You are off', public: publicDay || 'Public holiday', holidays: holidays || 'School holidays', weekend: 'Weekend', free: 'Student-free day', school: 'School day', weekday: 'Weekday' }[kind];
  const icon = { leave: '🌴', public: '🇦🇺', holidays: '🏖️', weekend: '🌞', free: '🍎', school: '🎒', weekday: '🗓️' }[kind];
  return { iso, kind, words, icon, weekend, school, holidays, leave: mine ? mine.title : '' };
}

export const week = (today, events, H) => Array.from({ length: 7 }, (_, i) => dayInfo(add(today, i), events, H));

/* Up to four suggestions, most useful first. */
export function suggestions({ today, events = [], blocks = [], admin = [], inbox = 0, H }) {
  const out = [], put = (icon, text, why) => out.push({ icon, text, why });
  const now = dayInfo(today, events, H), next = dayInfo(add(today, 1), events, H);
  const count = iso => events.filter(e => e && e.date === iso).length + blocks.filter(b => b && b.date === iso).length;
  const due = (admin || []).filter(a => a && !a.done && a.nextDue && a.nextDue >= today && a.nextDue <= add(today, 3)).sort((a, b) => a.nextDue.localeCompare(b.nextDue));
  if (due.length) put('📋', `${due[0].name || due[0].title} is due ${due[0].nextDue === today ? 'today' : nice(due[0].nextDue)}. Do it first.`, 'Life Admin');
  if (count(today) >= 4) put('🐢', 'Full day. Pick one big thing and let the rest wait.', `${count(today)} things on today`);
  if (next.school && !now.school) put('🎒', 'School tomorrow: lunches, uniforms and bags tonight.', 'Calendar');
  if (!now.school && !next.school && (now.holidays || now.weekend)) put('🏖️', 'No school: plan one fun thing and one small job.', now.words);
  const ahead = n => Array.from({ length: n }, (_, i) => dayInfo(add(today, i + 1), events, H));
  if (!now.holidays) { const h = ahead(14).find(d => d.holidays); if (h) put('🗓️', `School holidays start ${nice(h.iso)}. Book activities and care now.`, h.holidays); }
  else { const back = ahead(10).find(d => d.school); if (back) put('✏️', `Back to school ${nice(back.iso)}. Check uniforms, shoes and book packs.`, 'Term dates'); }
  if (now.kind !== 'leave') { const off = ahead(14).find(d => d.kind === 'leave'); if (off) put('🌴', `You are off from ${nice(off.iso)}. Sort bills, Luna and packing before then.`, off.leave); }
  else put('🌴', 'You are off. Only the must-dos today, then rest.', now.leave);
  if (dow(today) === 0) put('🧭', 'Do your Sunday reset.', 'Sunday');
  if (dow(today) === 3) put('💰', 'Money check-in: 10 minutes.', 'Wednesday');
  if (count(add(today, 1)) === 0 && count(today) > 0) put('🌿', 'Tomorrow is clear. A good spot for a job you have been putting off.', 'Calendar');
  if (inbox >= 3) put('📥', `Sort your inbox (${inbox}).`, 'Two minutes');
  if (!out.length) put('🐚', 'Nothing pressing. One small job, then enjoy the day.', now.words);
  return out.slice(0, 4);
}

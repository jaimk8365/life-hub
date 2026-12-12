// Family Hub data for the kitchen iPad, read from the private jaimk8365/family-hub-data repo.
// The iPad has its own fine-grained key: family-hub-data only, Contents read-only.
// Deleting that key on GitHub cuts this iPad off; the calendar is wiped at the next check.
// Nothing here can reach Life Hub's own sync, Finance or any other repo.

export const TOKEN_KEY = 'fhd_token_v1';
export const CACHE_KEY = 'fhd_cal_v1';
export const STATE_KEY = 'fhd_state_v1';
export const CODE_KEY = 'fhd_grownup_v1';
export const CAL_URL = 'https://api.github.com/repos/jaimk8365/family-hub-data/contents/calendar.json?ref=live';
export const MAX_AGE_MS = 48 * 3600e3;

const get = (ls, k) => { try { return JSON.parse(ls.getItem(k)); } catch { return null; } };
const put = (ls, k, v) => { try { ls.setItem(k, JSON.stringify(v)); } catch {} };
const wipe = ls => { ls.removeItem(CACHE_KEY); };

export const on = ls => !!ls.getItem(TOKEN_KEY);

export function saveToken(ls, value) {
  const token = String(value || '').trim();
  if (!/^(github_pat_|ghp_)[A-Za-z0-9_]{20,250}$/.test(token)) return false;
  ls.setItem(TOKEN_KEY, token);
  wipe(ls); ls.removeItem(STATE_KEY);
  return true;
}

export function forget(ls) { ls.removeItem(TOKEN_KEY); wipe(ls); ls.removeItem(STATE_KEY); }

const DATE = /^\d{4}-\d{2}-\d{2}$/, TIME = /^\d{2}:\d{2}$/;
/* Keep only well-formed events, with plain text fields. */
export function cleanFeed(feed) {
  if (!feed || typeof feed !== 'object' || !Array.isArray(feed.events) || typeof feed.updatedISO !== 'string') return null;
  const txt = (v, n) => String(v ?? '').slice(0, n);
  const events = feed.events.filter(e => e && DATE.test(e.date) && (e.start == null || TIME.test(e.start)) && (e.end == null || TIME.test(e.end))).map(e => ({
    date: e.date, start: e.start ?? null, end: e.end ?? null,
    title: e.busy ? (e.free ? 'Free' : 'Busy') : txt(e.title, 120), location: e.busy ? '' : txt(e.location, 120),
    calendar: txt(e.calendar, 40), busy: !!e.busy, free: !!e.free
  }));
  return { updatedISO: feed.updatedISO, events };
}

/* The calendar to show. Older than 48 hours = removed from this iPad. */
export function calendar(ls, nowMs = Date.now()) {
  const c = get(ls, CACHE_KEY);
  if (!c || !Array.isArray(c.events)) return { events: [] };
  if (!(nowMs - Date.parse(c.fetchedISO) <= MAX_AGE_MS)) { wipe(ls); return { events: [], stale: true }; }
  return { events: c.events, updatedISO: c.updatedISO, fetchedISO: c.fetchedISO };
}

export function state(ls) { return get(ls, STATE_KEY) || {}; }

export async function refresh({ ls, fetchFn, nowMs = Date.now() }) {
  const token = ls.getItem(TOKEN_KEY);
  if (!token) return { none: true };
  const prev = get(ls, CACHE_KEY);
  let s;
  try {
    const r = await fetchFn(CAL_URL, { headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github.raw+json' }, cache: 'no-store' });
    if (r.status === 401 || r.status === 403) { wipe(ls); s = { error: 'key' }; }
    else if (r.status === 404) { wipe(ls); s = { error: 'off' }; }
    else if (!r.ok) s = { error: 'offline', updatedISO: prev?.updatedISO };
    else {
      const feed = cleanFeed(await r.json());
      if (!feed) s = { error: 'bad', updatedISO: prev?.updatedISO };
      else { put(ls, CACHE_KEY, { ...feed, fetchedISO: new Date(nowMs).toISOString() }); s = { updatedISO: feed.updatedISO }; }
    }
  } catch { s = { error: 'offline', updatedISO: prev?.updatedISO }; }
  s.at = new Date(nowMs).toISOString();
  put(ls, STATE_KEY, s);
  calendar(ls, nowMs); // drops anything too old
  return s;
}

const when = iso => new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Brisbane', weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
export function statusText(s) {
  if (!s || (!s.error && !s.updatedISO)) return 'Calendar: checking…';
  if (s.error === 'key') return '⚠️ Calendar key not working: a grown-up needs to add a new one';
  if (s.error === 'off') return 'Calendar sharing is off';
  if (s.error === 'bad') return '⚠️ Calendar file looks wrong';
  if (s.error === 'offline') return 'Offline' + (s.updatedISO ? ' · calendar updated ' + when(s.updatedISO) : '');
  return '✓ Calendar updated ' + when(s.updatedISO);
}

/* ---------- grown-up code (settings on this iPad) ---------- */
const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
async function derive(code, saltHex) {
  const salt = new Uint8Array(saltHex.match(/../g).map(h => parseInt(h, 16)));
  const key = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 210000, hash: 'SHA-256' }, key, 256));
}
export const hasGrownupCode = ls => !!get(ls, CODE_KEY)?.hash;
export async function setGrownupCode(ls, code) {
  const c = String(code || '').trim();
  if (!/^\d{6,12}$/.test(c)) return false;
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  put(ls, CODE_KEY, { salt, hash: await derive(c, salt) });
  return true;
}
export async function checkGrownupCode(ls, code) {
  const rec = get(ls, CODE_KEY);
  if (!rec?.hash) return false;
  return (await derive(String(code || '').trim(), rec.salt)) === rec.hash;
}

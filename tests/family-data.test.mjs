import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as FD from '../board/family-data.mjs';

const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), dump: () => [...m.values()].join('\n') }; };
const KEY = 'github_pat_' + 'A'.repeat(40);
const NOW = Date.parse('2026-12-11T10:00:00Z');
const FEED = { v: 2, source: 'family-hub-data', updatedISO: '2026-12-11T09:00:00Z', events: [{ date: '2026-12-15', start: '16:00', end: '16:30', title: 'Swimming', calendar: 'Kids', busy: false }] };
const ok = body => async () => ({ ok: true, status: 200, json: async () => body });
const status = code => async () => ({ ok: false, status: code, json: async () => ({}) });

test('family key: only a real-looking key is saved; forget removes key and calendar', async () => {
  const ls = mem();
  assert.equal(FD.saveToken(ls, 'nope'), false);
  assert.equal(FD.on(ls), false);
  assert.equal(FD.saveToken(ls, KEY), true);
  assert.equal(FD.on(ls), true);
  await FD.refresh({ ls, fetchFn: ok(FEED), nowMs: NOW });
  FD.forget(ls);
  assert.equal(FD.on(ls), false);
  assert.ok(!ls.dump().includes('Swimming'));
});

test('refresh asks GitHub for the live calendar with the read-only key', async () => {
  const ls = mem(); FD.saveToken(ls, KEY);
  let seen;
  await FD.refresh({ ls, fetchFn: async (url, opts) => { seen = { url, opts }; return ok(FEED)(); }, nowMs: NOW });
  assert.equal(seen.url, 'https://api.github.com/repos/jaimk8365/family-hub-data/contents/calendar.json?ref=live');
  assert.equal(seen.opts.headers.Authorization, 'Bearer ' + KEY);
  assert.equal(seen.opts.headers.Accept, 'application/vnd.github.raw+json');
  const cal = FD.calendar(ls, NOW);
  assert.equal(cal.events[0].title, 'Swimming');
  assert.equal(cal.updatedISO, FEED.updatedISO);
});

test('a revoked key (401/403) wipes the calendar straight away', async () => {
  for (const code of [401, 403]) {
    const ls = mem(); FD.saveToken(ls, KEY);
    await FD.refresh({ ls, fetchFn: ok(FEED), nowMs: NOW });
    const s = await FD.refresh({ ls, fetchFn: status(code), nowMs: NOW });
    assert.equal(s.error, 'key');
    assert.deepEqual(FD.calendar(ls, NOW).events, []);
    assert.ok(!ls.dump().includes('Swimming'));
  }
});

test('sharing turned off (404) wipes the calendar too', async () => {
  const ls = mem(); FD.saveToken(ls, KEY);
  await FD.refresh({ ls, fetchFn: ok(FEED), nowMs: NOW });
  const s = await FD.refresh({ ls, fetchFn: status(404), nowMs: NOW });
  assert.equal(s.error, 'off');
  assert.ok(!ls.dump().includes('Swimming'));
});

test('offline keeps the last calendar, but never past 48 hours', async () => {
  const ls = mem(); FD.saveToken(ls, KEY);
  await FD.refresh({ ls, fetchFn: ok(FEED), nowMs: NOW });
  const s = await FD.refresh({ ls, fetchFn: async () => { throw new TypeError('Failed to fetch'); }, nowMs: NOW + 3600e3 });
  assert.equal(s.error, 'offline');
  assert.equal(FD.calendar(ls, NOW + 3600e3).events.length, 1);
  const later = FD.calendar(ls, NOW + 49 * 3600e3);
  assert.deepEqual(later.events, []);
  assert.equal(later.stale, true);
  assert.ok(!ls.dump().includes('Swimming'), 'old calendar removed from the iPad');
});

test('a file that is not a calendar is ignored', async () => {
  const ls = mem(); FD.saveToken(ls, KEY);
  const s = await FD.refresh({ ls, fetchFn: ok({ hello: 'world' }), nowMs: NOW });
  assert.equal(s.error, 'bad');
  assert.deepEqual(FD.calendar(ls, NOW).events, []);
  await FD.refresh({ ls, fetchFn: ok({ ...FEED, events: [{ date: 'nope', title: '<b>' }] }), nowMs: NOW });
  assert.deepEqual(FD.calendar(ls, NOW).events, []);
});

test('grown-up code: at least 6 digits, stored only as a salted hash', async () => {
  const ls = mem();
  assert.equal(FD.hasGrownupCode(ls), false);
  assert.equal(await FD.setGrownupCode(ls, '1234'), false);
  assert.equal(await FD.setGrownupCode(ls, '482915'), true);
  assert.equal(FD.hasGrownupCode(ls), true);
  assert.ok(!ls.dump().includes('482915'));
  assert.equal(await FD.checkGrownupCode(ls, '482915'), true);
  assert.equal(await FD.checkGrownupCode(ls, '482916'), false);
});

test('status line says where the calendar came from, or what is wrong', () => {
  assert.match(FD.statusText({ updatedISO: '2026-12-11T09:00:00Z' }), /calendar updated/i);
  assert.match(FD.statusText({ error: 'key' }), /key/i);
  assert.match(FD.statusText({ error: 'off' }), /sharing/i);
  assert.match(FD.statusText({ error: 'offline', updatedISO: '2026-12-11T09:00:00Z' }), /offline/i);
});

test('board uses the family repo calendar when its key is set, and works without the old Gist setup', () => {
  const html = readFileSync(new URL('../board/index.html', import.meta.url), 'utf8');
  assert.match(html, /import \* as FD from '\.\/family-data\.mjs'/);
  assert.match(html, /const calFeed = \(\) => FD\.on\(localStorage\) \? FD\.calendar\(localStorage\)/);
  assert.match(html, /if \(\(!sync \|\| !sync\.on\(\)\) && !FD\.on\(localStorage\)\)/);
  assert.match(html, /data-act="fd-connect"/);
  assert.doesNotMatch(html, /scopes=gist/, 'the setup no longer asks for an all-gists key');
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.match(sw, /'\.\/board\/family-data\.mjs'/);
});

test('Free events from Apple Calendar stay marked free (and private ones say only "Free")', async () => {
  const ls = mem(); FD.saveToken(ls, KEY);
  await FD.refresh({ ls, fetchFn: ok({ ...FEED, events: [
    { date: '2026-12-14', start: '15:00', end: '15:30', title: 'School pick-up', calendar: 'Family', busy: false, free: true },
    { date: '2026-12-14', start: '06:00', end: '07:00', title: 'Free', calendar: 'Matthew', busy: true, free: true },
    { date: '2026-12-14', start: '09:00', end: '10:00', title: 'Sneaky', calendar: 'Jaimi', busy: true }
  ] }), nowMs: NOW });
  const ev = FD.calendar(ls, NOW).events;
  assert.deepEqual(ev.map(e => [e.title, e.free]), [['School pick-up', true], ['Free', true], ['Busy', false]]);
  const html = readFileSync(new URL('../board/index.html', import.meta.url), 'utf8');
  assert.match(html, /e\.free \? ' is-free' : ''/, 'free events are drawn faded');
});

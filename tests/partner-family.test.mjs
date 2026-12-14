import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function load() {
  const store = new Map();
  const ctx = { window: {}, localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    Intl, Date, JSON, Math, Number, String, Array, Object, Promise, TextEncoder, TextDecoder, btoa, atob, Uint8Array, fetch: async () => ({ status: 500, ok: false }), document: { getElementById: () => null } };
  vm.runInNewContext(readFileSync('partner/family.js', 'utf8'), ctx);
  return { F: ctx.window.PartnerFamily, store };
}

test('family tab: private calendars only ever say Busy/Free; people come from the feed', () => {
  const { F } = load();
  const c = F._test.cleanCalendar({ events: [
    { date: '2026-12-14', start: '13:00', title: 'Secret dentist', calendar: 'Mum', busy: true },
    { date: '2026-12-14', start: '08:30', title: 'Swim', calendar: 'Kid', busy: false },
    { date: 'nope', title: 'x' }], family: { people: [{ name: 'Mum', calendars: ['Mum'] }] } });
  assert.equal(c.events.length, 2);
  assert.equal(c.events[0].title, 'Busy');
  assert.equal(c.people[0].name, 'Mum');
});

test('family tab: kids today — quests, waiting, screen time (deleted and other days skipped)', () => {
  const { F } = load();
  const data = { users: [{ id: 'k', role: 'Child', displayName: 'Kid', passwordHash: 'SECRET' }, { id: 'p', role: 'Parent' }],
    quests: [{ id: 'a', active: true, assignedTo: ['k'], recurrence: 'EveryDay' }, { id: 'b', active: true, assignedTo: ['k'], recurrence: 'EveryDay' }],
    completions: [{ questId: 'a', userId: 'k', periodKey: '2026-12-14', status: 'Completed' }, { questId: 'b', userId: 'k', periodKey: '2026-12-14', status: 'PendingApproval' }],
    screen: [{ userId: 'k', start: '2026-12-14 15:05', stop: '2026-12-14 15:40', deleted: false }, { userId: 'k', start: '2026-12-14 17:00', stop: null, deleted: false },
             { userId: 'k', start: '2026-12-14 09:00', stop: '2026-12-14 10:00', deleted: true }, { userId: 'k', start: '2026-12-13 09:00', stop: '2026-12-13 10:00', deleted: false }],
    screenLimits: [{ userId: 'k', minutes: 90 }] };
  const [k] = F._test.kidsToday(data, '2026-12-14');
  assert.equal(k.done, 1); assert.equal(k.total, 2); assert.equal(k.waiting, 1); assert.equal(k.limit, 90);
  assert.equal(F._test.screenMinutes(k.screen, '17:20'), 55);
  assert.ok(!JSON.stringify(k).includes('SECRET'));
});

test('family tab: adding goes to the Family Hub inbox only, as one new item', async () => {
  const { F, store } = load();
  store.set('pf_family_key_v1', 'github_pat_' + 'x'.repeat(40));
  assert.equal(await F._test.addToInbox({ kind: 'shopping', text: 'Milk' }, async () => { throw new Error('no call without the add key'); }), 'nokey');
  store.set('pf_family_add_key_v1', 'github_pat_' + 'y'.repeat(40));
  const calls = []; let file = null;
  const fetchFn = async (url, opt = {}) => {
    calls.push([url, opt.method || 'GET']);
    if (!opt.method) return file ? { status: 200, ok: true, json: async () => ({ sha: 's1', content: Buffer.from(file).toString('base64') }) } : { status: 404, ok: false };
    file = Buffer.from(JSON.parse(opt.body).content, 'base64').toString(); return { status: 201, ok: true };
  };
  assert.equal(await F._test.addToInbox({ kind: 'shopping', text: ' Milk ' }, fetchFn), 'ok');
  assert.equal(await F._test.addToInbox({ kind: 'reminders', text: 'Car service', due: '2026-12-20' }, fetchFn), 'ok');
  assert.ok(calls.every(([u]) => u.includes('/family-hub-inbox/')));
  assert.deepEqual(JSON.parse(file).items.map(i => [i.kind, i.text]), [['shopping', 'Milk'], ['reminders', 'Car service']]);
  assert.equal(await F._test.addToInbox({ kind: 'evil', text: 'x' }, fetchFn), 'empty');
});

test('family tab reads nothing from Finance and sends nothing to it', () => {
  const src = readFileSync('partner/family.js', 'utf8');
  for (const word of ['finp_', 'fin_', 'PartnerSync', 'SHARED', 'gist']) assert.ok(!src.includes(word), word);
  for (const name of ['Thea', 'Levi', 'Jaimi', 'Matthew', 'Gympie']) assert.ok(!new RegExp(name).test(src.replace(/Matthew's|Ask Jaimi|Jaimi to/g, '')), name);
});

test('family tab patch is idempotent and only adds the tab', async () => {
  const { patchPartnerFamily } = await import('../tools/partner-family-patches.mjs');
  const src = readFileSync('src/partner-finance.html', 'utf8');
  assert.equal(patchPartnerFamily(src), src);
  assert.equal((src.match(/<button data-v="family"/g) || []).length, 1);
  assert.ok(src.includes("renderReview();pfExplain();"), 'the explain line still runs on every screen');
  assert.throws(() => patchPartnerFamily('<html></html>'), /Partner family patch/);
});

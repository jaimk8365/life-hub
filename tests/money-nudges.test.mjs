import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { webcrypto as C } from 'node:crypto';
const require = createRequire(import.meta.url);
const AP = require('../finance/account-plan.js');
const WC = require('../finance/widget-crypto.js');
const FW = require('../finance/widget.js');
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

const plan = {
  end: '2026-12-27',
  plans: [
    { id: 'everyday', name: 'Everyday', type: 'spend', spendingMoney: 931.4, daysToIn: 6, nextIn: { date: '2026-12-19' }, status: 'ok', short: 0 },
    { id: 'loanrepay', name: 'Loan Repay', type: 'spend', short: 240, firstBelow: { date: '2026-12-26' }, low: { date: '2026-12-26' } },
  ],
};

test('glance: Everyday spending money until pay, a day at a time, and whether the numbers are checked', () => {
  assert.deepEqual(AP.glance(plan, false), { safe: 931, daily: 155, until: '2026-12-19', status: 'ok', account: 'Everyday', trusted: false });
  assert.equal(AP.glance({ plans: [] }), null);
});

test('dot: only new things count, and each stays quiet once seen', () => {
  const al = AP.alerts(plan, { everyday: [{ key: 'kayo sports', name: 'KAYO', isNew: true, confirmed: false }, { key: 'netflix com', name: 'NETFLIX', rose: true, last: '2026-12-10' }, { key: 'arc swim', isNew: true, confirmed: true }] });
  assert.deepEqual(al.map(a => a.key), ['short:loanrepay:2026-12-26', 'new:kayo sports', 'rose:netflix com:2026-12-10']);
  assert.deepEqual(AP.unseen(al, ['new:kayo sports']).map(a => a.key), ['short:loanrepay:2026-12-26', 'rose:netflix com:2026-12-10']);
  assert.equal(AP.unseen(al, al.map(a => a.key)).length, 0);
});

test('Wednesdays in a row: this week counts once done; until then last week keeps the streak alive', () => {
  const done = { '2026-12-09': 1, '2026-12-02': 1, '2026-11-25': 1, '2026-11-11': 1 };
  assert.equal(AP.streak(done, '2026-12-13'), 3);
  assert.equal(AP.streak(done, '2026-12-16'), 3, 'Wednesday 16th, not done yet: still 3');
  assert.equal(AP.streak({ ...done, '2026-12-16': 1 }, '2026-12-16'), 4);
  assert.equal(AP.streak({ '2026-11-25': 1 }, '2026-12-13'), 0, 'missed a week: starts again');
});

test('one-tap actions and wins', () => {
  assert.deepEqual(AP.actions({ key: 'up:eating' }).map(a => a.kind), ['limit']);
  assert.deepEqual(AP.actions({ key: 'rose:netflix', billed: true }).map(a => a.kind), ['remind', 'bills']);
  assert.deepEqual(AP.actions({ key: 'new:kayo' }).map(a => a.kind), ['bill', 'remind']);
  assert.deepEqual(AP.actions({ key: 'subs' }).map(a => a.kind), ['remind']);
  const item = AP.remindItem({ key: 'over:eating', title: '🍔 Eating Out', text: 'Eating Out: $420 in 4 weeks' }, '2026-12-13', 'x1');
  assert.equal(item.name, 'Keep Eating Out to its budget this week');
  assert.equal(item.nextDue, '2026-12-16', 'on the Wednesday check-in');
  assert.deepEqual([item.cat, item.freq, item.done, item.source], ['money', 'oneoff', false, 'money-plan:over:eating']);
  assert.equal(AP.remindItem({ key: 'new:kayo', title: 'KAYO SPORTS' }, '2026-12-13', 'x2').name, 'Keep or cancel KAYO SPORTS');
  assert.deepEqual(AP.limitFor(190), { weekly: 50, mo: 216.67, freq: 'wk $50' }, '$190 over 4 weeks → $50 a week');
  const w = AP.winsSummary([{ at: '2026-12-13T01:00:00Z', kind: 'limit', weekly: 35 }, { at: '2026-12-14T01:00:00Z', kind: 'remind', weekly: 0 }, { at: '2026-12-15T01:00:00Z', kind: 'bill' }]);
  assert.deepEqual(w, { count: 3, limits: 1, reminders: 1, planned: 1, weekly: 35, first: '2026-12-13' });
});

test('iPhone widget: the note holds only numbers and short words, and is pushed only when it changed', () => {
  const n = FW.note({ at: '2026-12-13T02:00:00Z', glance: AP.glance(plan), unseen: [{ key: 'new:k', text: 'New regular payment: KAYO SPORTS' }], streak: 3 });
  assert.deepEqual(Object.keys(n).sort(), ['account', 'alerts', 'at', 'daily', 'first', 'safe', 'status', 'streak', 'trusted', 'until']);
  assert.equal(n.safe, 931);
  const now = Date.parse('2026-12-13T03:00:00Z');
  assert.equal(FW.due(n, null, now), true, 'first time');
  assert.equal(FW.due(n, { at: '2026-12-13T02:58:00Z', sig: 'x' }, now), false, 'not more than every 5 minutes');
  assert.equal(FW.due(n, { at: '2026-12-13T02:00:00Z', sig: FW.sigOf(n) }, now), false, 'same note: wait');
  assert.equal(FW.due({ ...n, safe: 900 }, { at: '2026-12-13T02:00:00Z', sig: FW.sigOf(n) }, now), true, 'changed: push');
  assert.equal(FW.due(n, { at: '2026-12-12T20:00:00Z', sig: FW.sigOf(n) }, now), true, 'every 6 hours anyway, so it shows fresh');
});

test('iPhone widget: what Finance encrypts, the script on the phone can read; a wrong key or changed file is refused', async () => {
  const key = C.getRandomValues(new Uint8Array(32)), iv = C.getRandomValues(new Uint8Array(12)), b64 = b => Buffer.from(b).toString('base64');
  const note = { safe: 931, until: '2026-12-19', status: 'tight', first: 'Café ☕ went up' };
  const k = await C.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await C.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(note))));
  const file = JSON.stringify({ v: 1, iv: b64(iv), ct: b64(ct) });
  const script = FW.script({ gist: 'abc123', owner: 'jaimk8365', key: b64(key), cryptoSource: WC.source });
  assert.match(script, /gist\.githubusercontent\.com\/jaimk8365\/abc123\/raw\/lifehub-widget\.enc\.json/);
  assert.match(script, /\?tab=money/);
  const shipped = eval(script.match(/const WC=(\(function[\s\S]*?\}\)\(\));\nconst fm=/)[1]);
  assert.deepEqual(shipped.open(file, b64(key)), note);
  assert.throws(() => shipped.open(file, b64(C.getRandomValues(new Uint8Array(32)))), /could not be read/);
  const bad = Uint8Array.from(ct); bad[0] ^= 1;
  assert.throws(() => shipped.open(JSON.stringify({ v: 1, iv: b64(iv), ct: b64(bad) }), b64(key)), /could not be read/);
  const hex = h => Uint8Array.from(h.match(/../g).map(x => parseInt(x, 16)));
  assert.equal(Buffer.from(WC.encryptBlock(WC.expand(hex('000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f')), hex('00112233445566778899aabbccddeeff'))).toString('hex'), '8ea2b7ca516745bfeafc49904b496089', 'AES-256 standard test vector');
});

test('Life Hub top bar: spending money and the dot show only on a device that remembers the passcode; family board never gets Finance', () => {
  const hub = read('index.html');
  assert.match(hub, /function refreshMoneyGlance\(\)/);
  assert.match(hub, /const unlocked=!!localStorage\.getItem\('hub_key'\)/);
  assert.match(hub, /g\.show!==false&&age<7/, 'switch in the Money plan, and an old number is not shown');
  assert.match(hub, /data-fin-count/);
  assert.match(hub, /query\.get\('tab'\)==='money'/, 'the widget opens the Money plan');
  assert.doesNotMatch(read('family-sync.js').match(/FAMILY_KEYS = \[[^\]]*\]/)[0], /fin_/);
  const ap = read('finance/account-plan.js');
  for (const s of ['Ideas to do better', 'acctPlanAct', 'acctPlanTopIdeaHtml', 'acctPlanNewRegularButtons', 'Wednesday', 'iPhone home screen widget', "wr('la_items',items)"]) assert.ok(ap.includes(s), s);
  const coach = read('finance/coach-ui.js');
  assert.match(coach, /One idea from your Money plan/);
  assert.match(coach, /acctPlanNewRegularButtons\(r\)/);
  assert.match(read('sw.js'), /finance\/widget-crypto\.js/);
});

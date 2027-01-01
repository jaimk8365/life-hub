import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../brain/dump.mjs';

const today = '2027-01-01'; // a Friday
test('an entry keeps its words and time, and an empty one is refused', () => {
  const s = D.entryAdd(null, '  call mum ', 'a', '2027-01-01T07:00:00Z');
  assert.deepEqual(s.entries[0], { id: 'a', at: '2027-01-01T07:00:00Z', text: 'call mum' });
  assert.throws(() => D.entryAdd(s, '   ', 'b', 'x'));
  assert.equal(D.markPlanned(s, ['a'], 'now').entries[0].plannedAt, 'now');
});
test('run-on dictation is split into thoughts', () => {
  assert.equal(D.split('call the dentist and then buy milk also I need to pay rego and I have to email Sam').length, 4);
});
test('days and times are read', () => {
  assert.equal(D.findDate('swimming tomorrow', today), '2027-01-02');
  assert.equal(D.findDate('dentist on Monday', today), '2027-01-04');
  assert.equal(D.findDate('party 12 January', today), '2027-01-12');
  assert.equal(D.findDate('meet 31 February', today), '');
  assert.equal(D.findTime('dentist at 3'), '15:00');
  assert.equal(D.findTime('ring at 9:30am'), '09:30');
  assert.equal(D.findTime('buy 3 apples'), '');
});
test('each thought gets a sensible home', () => {
  const p = D.plan([{ id: 'a', at: '1', text: 'Dentist Monday at 3\nI need to pay rego today\nbuy milk\nmaybe we could go camping one day\nI am worried about money' }], today);
  assert.deepEqual(p.items.map(i => i.kind), ['date', 'date', 'shop', 'idea', 'worry']);
  assert.deepEqual(p.items.map(i => i.dest), ['planner', 'planner', 'tasks', 'keep', 'keep']);
  assert.equal(p.items[1].title, 'Pay rego today');
  assert.equal(p.first, 1);
  assert.equal(p.heavy, false);
});
test('heavy words are never turned into a job', () => {
  const p = D.plan([{ id: 'a', at: '1', text: 'I want to die today' }], today);
  assert.equal(p.heavy, true); assert.equal(p.items[0].dest, 'keep'); assert.equal(p.first, null);
});
test('planner blocks match the planner shape', () => {
  const b = D.block({ title: 'Dentist', kind: 'date', date: '2027-01-04', time: '15:00', pri: 'med' }, 'x', today);
  assert.deepEqual(b.repeat, { type: 'once', date: '2027-01-04' }); assert.equal(b.start, '15:00'); assert.equal(b.cat, 'other');
});

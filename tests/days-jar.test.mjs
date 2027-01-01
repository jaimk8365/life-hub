import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { dayInfo, suggestions, isLeave } from '../overview/daykind.mjs';
import { activity, streak, shellsOn, readModes } from '../overview/jar.mjs';
import seasons from '../theme/season.js';
const H = createRequire(import.meta.url)('../plan/qld-holidays.js');

test('school days, weekends, school holidays and leave are told apart', () => {
  assert.equal(dayInfo('2027-02-03', [], H).kind, 'school');
  assert.equal(dayInfo('2027-02-06', [], H).kind, 'weekend');
  assert.equal(dayInfo('2027-01-05', [], H).kind, 'holidays');
  assert.equal(dayInfo('2027-01-26', [], H).kind, 'public');
  assert.equal(dayInfo('2027-02-03', [{ date: '2027-02-03', title: 'Annual leave' }], H).kind, 'leave');
});
test('only your own time off counts as leave', () => {
  for (const t of ['Annual leave', 'RDO', 'Holidays', 'Fiji family holiday']) assert.ok(isLeave(t), t);
  for (const t of ['School holidays start', 'Public holiday', 'Leave for swimming', 'Dentist']) assert.ok(!isLeave(t), t);
});
test('suggestions see school starting and never pass four', () => {
  const s = suggestions({ today: '2027-01-24', H, admin: [{ name: 'Rego', nextDue: '2027-01-25' }], inbox: 9 });
  assert.ok(s.length <= 4);
  assert.match(s.map(x => x.text).join(' '), /Rego/);
  assert.match(suggestions({ today: '2027-01-20', H }).map(x => x.text).join(' '), /Back to school/);
});
test('strict resets on a miss, gentle forgives one, off shows nothing', () => {
  const days = { '2027-01-01': 1, '2027-01-02': 1, '2027-01-04': 1, '2027-01-05': 1 };
  assert.equal(streak(days, '2027-01-05', 'strict'), 2);
  assert.equal(streak(days, '2027-01-05', 'gentle'), 4);
  assert.equal(streak(days, '2027-01-06', 'strict'), 2);
  assert.equal(streak(days, '2027-01-05', 'off'), null);
  assert.equal(streak({ '2026-12-30': 1, '2027-01-07': 1 }, '2027-01-07', 'strict', true), 2);
});
test('ticks become shells', () => {
  const a = activity({ done: { '2027-01-01|a': true, '2027-01-01|b': false }, habits: { log: { h: { '2027-01-01': true } } }, homeLog: [{ date: '2027-01-01' }] });
  assert.equal(shellsOn(a, '2027-01-01'), 3);
  assert.equal(readModes('junk').day, 'strict');
});
test('seasons follow Queensland unless picked', () => {
  assert.equal(seasons.seasonFor('auto', new Date(2027, 0, 1)), 'summer');
  assert.equal(seasons.seasonFor('auto', new Date(2027, 6, 1)), 'winter');
  assert.equal(seasons.seasonFor('spring', new Date(2027, 0, 1)), 'spring');
  assert.equal(seasons.seasonFor('off', new Date()), 'off');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const Q=require('../plan/qld-holidays.js');
test('QLD school holidays, terms, student-free days and public holidays', ()=>{
  assert.ok(Q.on('2026-12-18').some(x=>x.kind==='holidays'),'summer holidays now');
  assert.ok(Q.on('2027-01-26').some(x=>/Australia Day/.test(x.title)));
  assert.ok(Q.on('2027-01-27').some(x=>/Term 1 starts/.test(x.title)));
  assert.ok(Q.on('2027-05-14').some(x=>/Gympie Show/.test(x.title)));
  assert.ok(Q.on('2027-04-08').some(x=>x.kind==='free'));
  assert.deepEqual(Q.on('2027-02-10'),[]);
});
test('school days: not weekends, holidays, student-free days or public holidays', ()=>{
  assert.equal(Q.isSchoolDay('2027-02-10'),true);
  assert.equal(Q.isSchoolDay('2027-02-13'),false);
  assert.equal(Q.isSchoolDay('2026-12-18'),false);
  assert.equal(Q.isSchoolDay('2027-05-03'),false,'Labour Day');
  assert.equal(Q.isSchoolDay('2027-01-22'),false,'student-free');
  assert.ok(Q.SCHOOL_RE.test('School drop-off')&&!Q.SCHOOL_RE.test('Pilates'));
});
test('Planner uses them: holidays in the day lists, school-run blocks step aside', ()=>{
  const p=readFileSync(new URL('../src/plan.html',import.meta.url),'utf8');
  assert.match(p,/qld-holidays\.js/);assert.match(p,/QLDHolidays\.on\(iso\)/);assert.match(p,/noSchool&&r\.type!=='once'/);
  assert.ok(readFileSync(new URL('../sw.js',import.meta.url),'utf8').includes('./plan/qld-holidays.js'));
});

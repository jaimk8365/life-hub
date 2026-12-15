import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const W=require('../finance/wealth-pub.js');
const accts=[{id:'everyday',name:'Everyday',type:'spend'},{id:'savings',name:'Savings',type:'savings'},{id:'house',name:'House loan',type:'loan'},{id:'ts',name:'Thea Savings',type:'savings'},{id:'ls',name:'Levi Savings',type:'savings'},{id:'od',name:'Bills',type:'spend'}];
const bal={everyday:1200,savings:5000,house:-300000,ts:850,ls:420,od:-50};
const txns=[{id:1,acct:'ts',date:'2026-12-01',amount:20,note:'Pocket money'},{id:2,acct:'ts',date:'2026-12-05',amount:-15,note:'Toy shop'},{id:3,acct:'everyday',date:'2026-12-08',amount:-10,note:'Transfer to Thea Kit'},{id:4,acct:'everyday',date:'2026-12-09',amount:-60,note:'Woolworths'},{id:5,acct:'everyday',date:'2026-12-10',amount:-10,note:'Levi pocket money'}];
const snap=W.snapshot({accts,balance:id=>bal[id],txns,payoff:[{name:'Zip Pay',remaining:1000,private:true},{name:'Kubota loan',remaining:4000}],debtStatus:null,holdings:{worth:3000,put:2500},invest:{us:{worth:2000,putIn:1800},thea:{worth:500,putIn:400}},today:'2026-12-15'});
test('snapshot: kids accounts found by name; kids payments from us picked up; private plans not named', ()=>{
  assert.deepEqual(snap.accounts.filter(a=>a.kid).map(a=>a.kid),['Thea','Levi']);
  assert.deepEqual(snap.kidTx.Thea.map(t=>[t.amount,t.from||'acct']),[[20,'acct'],[-15,'acct'],[10,'parent']]);
  assert.equal(snap.kidTx.Levi[0].pocket,true);
  assert.deepEqual(snap.debts.map(d=>d.name),['Buy now pay later','Kubota loan']);
});
test('wealth position: own minus owe, super included, kids kept separate', ()=>{
  const w={super:{j:{entries:[{date:'2026-07-01',type:'value',amount:80000},{date:'2026-12-01',type:'value',amount:84000},{date:'2026-09-01',type:'employer',amount:2500}]},m:{entries:[{date:'2026-11-01',type:'value',amount:120000}]}},assets:[{name:'House',e:'🏠',entries:[{date:'2026-12-01',value:650000}]}]};
  const p=W.position(snap,w,'2026-12-15');
  assert.equal(p.cash,6200);assert.equal(p.overdrawn,50);assert.equal(p.loans,300000);assert.equal(p.debts,5000);
  assert.equal(p.invest,5000);assert.equal(p.super.total,204000);assert.equal(p.otherTotal,650000);
  assert.equal(p.net,6200+5000+204000+650000-300000-5000-50);
  assert.equal(p.super.j.growth,1500);assert.equal(p.super.j.inThisYear,2500);
});
test('a kid: savings, Kit, investing, pocket money, goals with a weekly amount', ()=>{
  const w={kids:{Thea:{kit:[{date:'2026-12-10',value:35}],pocket:{amount:10,freq:'weekly'},goals:[{id:'g',name:'Bike',type:'savings',target:1000,by:'2027-06-15'},{id:'h',name:'Invest',type:'investing',target:500}]}}};
  const k=W.kid('Thea',snap,w,'2026-12-15');
  assert.equal(k.savings,850);assert.equal(k.kit.value,35);assert.equal(k.invest.worth,500);assert.equal(k.total,1385);
  assert.equal(k.pocket.length,2,'pocket money in their account and the Kit transfer from us');assert.equal(k.pocketFY,30);
  assert.equal(k.goals[0].left,150);assert.ok(k.goals[0].perWeek>0);assert.equal(k.goals[1].done,true);
});
test('wiring: Wealth section, synced as wealth_ (never on the family board), Money card only for Jaimi', ()=>{
  const ix=readFileSync(new URL('../index.html',import.meta.url),'utf8'),sy=readFileSync(new URL('../sync.js',import.meta.url),'utf8'),fam=readFileSync(new URL('../family-sync.js',import.meta.url),'utf8'),pub=readFileSync(new URL('../finance/wealth-pub.js',import.meta.url),'utf8');
  assert.match(ix,/wealth:'\.\/wealth\/index\.html'/);assert.match(ix,/id="f-wealth"/);assert.match(ix,/show\('wealth'\)/);
  assert.match(sy,/prefix: 'wealth_'/);assert.ok(!/wealth/.test(fam));
  assert.match(pub,/FIN_PROFILE==='jaimi'/);
  assert.ok(readFileSync(new URL('../sw.js',import.meta.url),'utf8').includes('./wealth/index.html'));
});

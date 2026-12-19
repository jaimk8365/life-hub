import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const P=require('../finance/split.js'),I=require('../finance/investing.js'),C=require('../finance/categories.js'),CC=require('../finance/csv-check.js'),F=require('../finance/fix-numbers.js');
const bunnings={id:'b1',acct:'everyday',date:'2026-12-14',amount:-111.79,note:'POS 14/12 BUNNINGS GLANMIRE 8190',cat:'other',src:'pocketsmith'};
test('split: parts must add up; the bank line keeps part 1, the rest are their own lines; balance unchanged', ()=>{
  assert.match(P.check(bunnings,[{cat:'pets',amount:40},{cat:'custom_household_cleaning',amount:50}]),/need to add up to \$111.79/);
  const out=P.apply([bunnings],'b1',[{cat:'pets',amount:40,note:'dog bed'},{cat:'custom_household_cleaning',amount:51.79},{cat:'home',amount:20}],'x');
  const live=out.filter(t=>!t.deleted);
  assert.equal(live.length,3);assert.equal(Math.round(live.reduce((s,t)=>s+t.amount,0)*100),-11179);
  const p=live.find(t=>t.id==='b1');assert.equal(p.amount,-40);assert.equal(p.splitTotal,-111.79);assert.equal(p.amountOverride,-40,'the bank feed keeps part 1');
  assert.deepEqual(live.filter(t=>t.splitOf==='b1').map(t=>[t.cat,t.amount,t.acct,t.date]),[['custom_household_cleaning',-51.79,'everyday','2026-12-14'],['home',-20,'everyday','2026-12-14']]);
  // split again with fewer parts: the extra line goes, nothing doubles
  const again=P.apply(out,'b1',[{cat:'pets',amount:60},{cat:'home',amount:51.79}],'y').filter(t=>!t.deleted);
  assert.equal(again.length,2);assert.equal(Math.round(again.reduce((s,t)=>s+t.amount,0)*100),-11179);
  assert.deepEqual(P.parts(again,'b1').map(x=>x.amount),[60,51.79]);
  const undone=P.undo(again,'b1').filter(t=>!t.deleted);assert.equal(undone.length,1);assert.equal(undone[0].amount,-111.79);assert.equal(undone[0].amountOverride,undefined);
});
test('split payments are one line again for bank checks (no false doubles or missing lines)', ()=>{
  const out=P.apply([bunnings],'b1',[{cat:'pets',amount:40},{cat:'home',amount:71.79}],'x');
  const r=CC.run({rows:[{date:'2026-12-14',amount:-111.79,desc:'BUNNINGS'}],txns:out,acct:'everyday',from:'2026-12-14',to:'2026-12-14',openBal:0});
  assert.equal(r.matched.length,1,'the bank line matches the split payment');assert.equal(r.onlyApp.length,0);assert.equal(r.onlyBank.length,0);
  assert.equal(F.doubleUps(out,'everyday').length,0);
});
test('categories: Household & cleaning, and Investing · Thea, Levi and us in an Investing section', ()=>{
  const r=C.lifePlan({cats:[],links:{},trips:[]});const n=r.plan.filter(x=>x.make).map(x=>x.make.n+'@'+x.make.g);
  ['Household & cleaning@essentials','Investing · Thea@invest','Investing · Levi@invest','Investing · us@invest'].forEach(x=>assert.ok(n.includes(x),x));
  assert.ok(C.GROUPS.some(g=>g.id==='invest'));
});
test('investing & super: put in from Finance and by hand, worth, growth; super before-tax cap', ()=>{
  const tr=I.TRACKERS.find(t=>t.id==='thea');
  const s=I.summary(tr,[{date:'2026-01-01',type:'value',amount:1000},{date:'2026-12-01',type:'put',amount:200},{date:'2026-12-10',type:'value',amount:1500}],[{amount:-100,date:'2026-11-01'}],'2026-12-15');
  assert.equal(s.worth,1500);assert.equal(s.putIn,300);assert.equal(s.growth,1200);assert.equal(s.thisFY,300);
  assert.equal(I.TRACKERS.filter(t=>t.kind==='super').length,2);
  const c=I.capCheck([{date:'2026-08-01',type:'employer',amount:20000},{date:'2026-09-01',type:'sacrifice',amount:10000},{date:'2026-05-01',type:'employer',amount:9999}],'2026-12-15',30000);
  assert.equal(c.used,30000);assert.equal(c.left,0);assert.equal(c.over,false);
});
test('wiring: scripts loaded and cached; split buttons in Sort Miscellaneous', ()=>{
  const p=readFileSync(new URL('../tools/finance-phases-patches.mjs',import.meta.url),'utf8'),sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
  ['split.js','investing.js'].forEach(f=>{assert.ok(p.includes(f));assert.ok(sw.includes('./finance/'+f));});
  assert.match(readFileSync(new URL('../finance/fix-numbers.js',import.meta.url),'utf8'),/splitOpen\(/);
});
test('every sinking fund gets its own spending category with the same name; a same-name one is reused', ()=>{
  const r=C.fundSpendPlan([{id:'1',name:'Vehicle rego'},{id:'3',name:'Car maintenance'},{id:'6',name:'Braces'},{id:'7',name:'J spending money',kind:'spend'},{id:'2',name:'Christmas'},{id:'8',name:'Kids sport & rego'},{id:'9',name:'Makeup & skincare refills'}],[{id:'rego',n:'Rego'},{id:'car',n:'Car expenses'},{id:'custom_christmas',n:'Christmas'},{id:'fund_2',n:'Christmas (fund)',fund:'2'}],{'1':'rego'});
  const by=id=>r.find(x=>x.fund===id);
  assert.deepEqual(by('1').make,{n:'Vehicle rego',e:'🧾',g:'fixed'},'a fund paired with a different name gets its own');
  assert.equal(by('3').make.n,'Car maintenance');assert.equal(by('6').make.g,'fixed');
  assert.equal(by('2').use,'custom_christmas');assert.equal(by('7'),undefined);
  assert.equal(by('8').make.g,'essentials');assert.equal(by('9').make.g,'lifestyle');
  assert.equal(C.fundSpendPlan([{id:'6',name:'Braces'}],[{id:'custom_braces',n:'Braces'}],{'6':'custom_braces'}).length,0);
});

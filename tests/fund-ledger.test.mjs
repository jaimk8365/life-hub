import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const X=require('../finance/fund-ledger.js');
const funds=()=>[{id:'xm',name:'Christmas',annual:2600,saved:500,due:'2027-12-01',acct:'savings'},{id:'rego',name:'Vehicle rego',annual:1300,saved:300,due:'2027-03-01',acct:'savings'},{id:'kids',name:'Kids expenses',annual:0,saved:100,acct:'savings'},{id:'j',name:'J spending money',kind:'spend',owner:'J',acct:'spending-money'}];
test('top-ups: tagged money goes to its fund; an untagged transfer in is shared by weekly amount; each payment once', ()=>{
  const txns=[{id:'t1',acct:'savings',date:'2026-12-16',amount:100,cat:'fund_xm'},{id:'t2',acct:'savings',date:'2026-12-16',amount:90,cat:'transfer'},{id:'t0',acct:'savings',date:'2026-12-01',amount:999,cat:'transfer'},{id:'t3',acct:'everyday',date:'2026-12-16',amount:50,cat:'transfer'}];
  const r=X.topUps({funds:funds(),txns,ledger:{},start:'2026-12-15'});
  const by=id=>r.funds.find(f=>f.id===id).saved;
  assert.equal(by('xm'),500+100+60);assert.equal(by('rego'),300+30);assert.equal(by('kids'),100);
  assert.deepEqual(Object.keys(r.ledger).sort(),['t1','t2']);
  const again=X.topUps({funds:r.funds,txns,ledger:r.ledger,start:'2026-12-15'});assert.equal(again.changes.length,0);
});
test('dips: the shortfall comes off the matching fund first, then the least urgent; never below zero; noted on the fund', ()=>{
  const d=X.dip(funds(),'savings',350,'2026-12-16','QLD TRANSPORT REGO');
  const by=id=>d.funds.find(f=>f.id===id);
  assert.equal(by('rego').saved,0);assert.equal(by('kids').saved,50);assert.equal(by('xm').saved,500);
  assert.equal(by('rego').dips[0].amt,300);assert.equal(d.left,0);
  assert.equal(by('j').saved,undefined,'spending money is never dipped');
  assert.equal(X.shortfall(900,1000),100);assert.equal(X.shortfall(1100,1000),0);
});
test('alerts: not enough by the due date says how much a week to catch up', ()=>{
  const a=X.alertOf({name:'Vehicle rego',annual:1300,saved:300,due:'2027-03-01'},'2026-12-15');
  assert.equal(a.short,true);assert.equal(a.need,1000);assert.match(a.tip,/a week/);
  assert.equal(X.alertOf({annual:1300,saved:1300,due:'2027-03-01'},'2026-12-15').ok,true);
  assert.equal(X.alertOf({annual:520,saved:0,due:'2027-12-15',dips:[]},'2026-12-15').ok,true);
  assert.ok(X.alertOf({annual:520,saved:400,due:'2027-12-15',dips:[{date:'2026-12-10',amt:100}]},'2026-12-15').short,'a recent dip is always flagged');
});
test('M spending money adds up money sent to M Spendings', ()=>{
  assert.equal(X.sentTo([{amount:-50,note:'ONLINE G4577302523 M Spendings KYTE M',date:'2026-12-02'},{amount:-20,note:'Woolworths',date:'2026-12-02'},{amount:-50,note:'M Spendings',date:'2026-06-01'}],/\bm spendings?\b/i,'2026-07-01'),50);
});
test('wiring: script loaded and cached; J Ubank rename and J & M funds; trackers show dips and alerts; ✏️ and ⧉ new windows', ()=>{
  const p=readFileSync(new URL('../tools/finance-phases-patches.mjs',import.meta.url),'utf8'),sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8'),fl=readFileSync(new URL('../finance/fund-ledger.js',import.meta.url),'utf8');
  assert.ok(p.includes('fund-ledger.js')&&sw.includes('./finance/fund-ledger.js'));
  assert.match(fl,/a\.name='J Ubank'/);assert.match(fl,/owner:'J'/);assert.match(fl,/owner:'M'/);
  const cs=readFileSync(new URL('../finance/cat-sections.js',import.meta.url),'utf8');assert.match(cs,/class="cat-pen"/);assert.match(cs,/function catPopup/);
  const ix=readFileSync(new URL('../index.html',import.meta.url),'utf8');assert.match(ix,/function lhNewWindow/);assert.match(ix,/WIN_ACTS=\{[^}]*cats:'catManagerOpen'/);assert.match(ix,/lh_fin_commit/);
  const C=require('../finance/categories.js');const fs=C.fundShow([{id:'a',name:'Christmas',saved:100,annual:2600,due:'2027-01-01',dips:[{date:'2026-12-10',amt:40}]}],{fund_a:{kind:'christmas'}},X.alertOf,'2026-12-15');
  assert.equal(fs[0].dipped,40);assert.ok(fs[0].alert&&/Not enough/.test(fs[0].alert.msg));
});

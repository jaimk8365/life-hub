import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const Q=require('../finance/txn-search.js');
const txns=[{id:1,date:'2026-12-12',amount:-45.2,note:'KMART GYMPIE 1234',cat:'shopping',acct:'everyday'},{id:2,date:'2026-12-01',amount:-120,note:'PETSTOCK',cat:'pets',acct:'jspend',files:[{id:'f',name:'vet.pdf'}]},{id:3,date:'2026-11-20',amount:1650,note:'NESTLE PAY',cat:'income',acct:'everyday'},{id:4,date:'2026-12-02',amount:-45,note:'KMART',cat:'shopping',acct:'everyday',deleted:true}];
test('search like the bank: words, exact amounts, whole dollars, ranges, newest first, never deleted', ()=>{
  assert.deepEqual(Q.search(txns,'kmart').map(t=>t.id),[1]);
  assert.deepEqual(Q.search(txns,'45.20').map(t=>t.id),[1]);
  assert.deepEqual(Q.search(txns,'45').map(t=>t.id),[1]);
  assert.deepEqual(Q.search(txns,'100-2000').map(t=>t.id),[2,3]);
  assert.deepEqual(Q.search(txns,'>1000').map(t=>t.id),[3]);
  assert.deepEqual(Q.search(txns,'',{dir:'out'}).map(t=>t.id),[1,2]);
  assert.deepEqual(Q.search(txns,'',{files:true}).map(t=>t.id),[2]);
  assert.deepEqual(Q.search(txns,'vet').map(t=>t.id),[2],'file names are searched too');
  assert.deepEqual(Q.search(txns,'',{from:'2026-12-05'}).map(t=>t.id),[1]);
});
test('published: only payments you chose to save somewhere, names and amounts only', ()=>{
  const p=Q.published([{...txns[0],saveTo:[{kind:'christmas'},{kind:'admin',id:'la1'}],files:[{id:'x',name:'r.jpg',type:'image/jpeg'}]},txns[1]]);
  assert.equal(p.length,2);assert.deepEqual(p.map(x=>x.to.kind).sort(),['admin','christmas']);assert.deepEqual(p[0].files,[{id:'x',name:'r.jpg'}]);
  assert.ok(!JSON.stringify(p).includes('data:'),'no file contents');
});
test('wiring: Home search, More item, script, trackers and Life Admin show saved payments; categories set up by themselves once', ()=>{
  const h=readFileSync(new URL('../finance/home-redesign.js',import.meta.url),'utf8');assert.match(h,/fh_find_q/);assert.match(h,/a:'findpay'/);
  assert.match(readFileSync(new URL('../finance/phase-glue.js',import.meta.url),'utf8'),/findpay:'txnSearchOpen'/);
  assert.ok(readFileSync(new URL('../sw.js',import.meta.url),'utf8').includes('./finance/txn-search.js'));
  assert.match(readFileSync(new URL('../finance/cat-sections.js',import.meta.url),'utf8'),/fin_life_setup_auto_v1/);
});

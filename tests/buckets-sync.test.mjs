import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const require=createRequire(import.meta.url);
const B=require('../finance/buckets.js');

test('budget line frequency is read from the old note, and per month', ()=>{
  assert.deepEqual(B.parseFreq('wk $523.25',2267.42),{freq:'weekly',amt:523.25,guessed:false});
  assert.equal(B.parseFreq('Fortnightly $1,941').amt,1941);
  assert.equal(B.parseFreq('',120).freq,'monthly');assert.equal(B.parseFreq('',120).amt,120);
  assert.equal(B.perMonth(100,'weekly'),433.33);assert.equal(B.perMonth(1200,'yearly'),100);
});
test('next due rolls forward; paid moves it on and remembers it', ()=>{
  assert.equal(B.nextDue('2026-11-01','monthly','2026-12-15'),'2027-01-01');
  assert.equal(B.nextDue('2026-12-10','weekly','2026-12-15'),'2026-12-17');
  const p=B.markPaid({how:'manual',amt:80,freq:'monthly',due:'2026-12-14'},'2026-12-15');
  assert.equal(p.due,'2027-01-14');assert.equal(p.paid.length,1);assert.equal(p.paid[0].due,'2026-12-14');
});
test('bucket: set aside counts each due date in the window; no-date lines are a fair share; short when it does not cover', ()=>{
  const items=[{n:'Phone',mo:60,pay:{how:'dd',amt:60,freq:'monthly',due:'2026-12-20'}},{n:'Water',mo:100,pay:{how:'manual',amt:25,freq:'weekly',due:'2026-12-16'}},{n:'Rates',mo:304.4,freq:'Quarterly'}];
  const b=B.bucket('bills',items,200,'2026-12-15',14);
  assert.equal(b.setAside,60+25*2+140);// phone once, water on 16th and 23rd, rates 304.4×14/30.44
  assert.equal(b.estimate,140);assert.equal(b.short,true);assert.equal(b.free,-50);
  assert.deepEqual(b.due.map(d=>d.date),['2026-12-16','2026-12-20','2026-12-23']);
});
test('to pay yourself: only manual bills due within the week, overdue first', ()=>{
  const budget=[{acct:'bills',items:[{n:'Water',pay:{how:'manual',amt:25,freq:'weekly',due:'2026-12-13'}},{n:'Phone',pay:{how:'dd',amt:60,freq:'monthly',due:'2026-12-16'}},{n:'Gym',pay:{how:'manual',amt:20,freq:'monthly',due:'2027-01-20'}}]}];
  const r=B.toPay(budget,'2026-12-15',7);assert.deepEqual(r.map(x=>[x.name,x.overdue]),[['Water',true]]);
});
test('budget vs actual: any period, budgets scaled, money in and transfers left out, pace', ()=>{
  const cats=[{id:'groceries',n:'Groceries'},{id:'eating',n:'Eating Out'},{id:'transfer',n:'Transfer'},{id:'pets',n:'Pets'}];
  const txns=[{cat:'groceries',amount:-120,date:'2026-12-03'},{cat:'eating',amount:-80,date:'2026-12-10'},{cat:'transfer',amount:-500,date:'2026-12-04'},{cat:'groceries',amount:-50,date:'2026-11-30'},{cat:'eating',amount:10,date:'2026-12-11'}];
  const m=B.periodRange('month','2026-12-15','2026-12-09');
  const r=B.vsActual(txns,{groceries:600,eating:100},cats,m,'2026-12-15');
  assert.equal(r.actual,190);assert.equal(r.budget,700);
  assert.equal(r.rows.find(x=>x.id==='eating').actual,70);
  assert.ok(!r.rows.some(x=>x.id==='transfer'||x.id==='pets'));
  const y=B.periodRange('year','2026-12-15','2026-12-09');assert.equal(y.from,'2026-07-01');assert.equal(y.months,12);
  const w=B.periodRange('week','2026-12-15','2026-12-09');assert.equal(w.to,'2026-12-16');
});
test('sync: a clear winner is picked during the merge, so it never becomes a "changed on two devices" item', ()=>{
  const ctx={window:{},console,localStorage:{getItem(){return null;},setItem(){}},document:{addEventListener(){},getElementById(){return null;}},setTimeout,location:{pathname:'/'}};
  ctx.window=ctx;vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL('../finance/sync-advice.js',import.meta.url),'utf8'),ctx);
  const src=readFileSync(new URL('../sync.js',import.meta.url),'utf8');
  const start=src.indexOf('function fingerprint'),end=src.indexOf('\n',src.indexOf('function fingerprint'));
  const pick=src.slice(src.indexOf('function autoPick'),src.indexOf('\n',src.indexOf('function autoPick')));
  const merge=src.slice(src.indexOf('function mergeRecords'),src.indexOf('\n}\n',src.indexOf('function mergeRecords'))+2);
  const rec=src.slice(src.indexOf('function recordArray'),src.indexOf('\n',src.indexOf('function recordArray')));
  vm.runInContext(src.slice(start,end)+'\n'+rec+'\n'+pick+'\n'+merge+'\nthis.mergeRecords=mergeRecords;this.fingerprint=fingerprint;',ctx);
  const fp=ctx.fingerprint,mk=(rows,t,extra)=>({v:JSON.stringify(rows),t,records:Object.fromEntries(rows.map(r=>[String(r.id),{t,hash:fp(r),parentHash:'x'+(extra||''),deleted:false}]))});
  const mine={id:'bills',name:'Bills',openBal:750.4,sourceBalance:{date:'2026-12-14',amount:451.02}},old={id:'bills',name:'Bills',openBal:1013.43,pocketSmithSyncedAt:'2026-08-05'};
  const out=ctx.mergeRecords('fin_accounts',mk([mine],5,'a'),mk([old],9,'b'));
  assert.equal(out.conflicts.length,0);assert.equal(JSON.parse(out.v)[0].openBal,750.4,'the copy with the newest bank balance wins, even though the other was saved later');
  const t1={id:1,note:'X',amount:-5,cat:'other'},t2={id:1,note:'Y',amount:-5,cat:'other'};
  const out2=ctx.mergeRecords('fin_txns',mk([t1],5,'a'),mk([t2],6,'b'));
  assert.equal(out2.conflicts.length,1,'a real judgement call still waits');
});
test('Check all my accounts: tick which saved files to check', ()=>{
  const s=readFileSync(new URL('../finance/csv-check.js',import.meta.url),'utf8');
  assert.match(s,/csvMultiTick\(/);assert.match(s,/!skip\.has\(a\.id\)/);assert.match(s,/ticked account/);
  const sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8');assert.ok(sw.includes('./finance/buckets.js'));
  assert.ok(readFileSync(new URL('../index.html',import.meta.url),'utf8').includes('<script src="./finance/sync-advice.js"></script>\n<script src="./sync.js"></script>'));
});

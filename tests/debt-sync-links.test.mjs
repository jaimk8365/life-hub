import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const D=require('../finance/debt-plans.js');
const A=require('../finance/sync-advice.js');
const F=require('../finance/fix-numbers.js');
const C=require('../finance/categories.js');

/* ---------- Buy now pay later & loans ---------- */
test('kind and matcher: Zip, Latitude, Pay in 4, Kubota', ()=>{
  assert.equal(D.kindOf({name:'Zip Pay',provider:'Zip'}),'bnpl');
  assert.equal(D.kindOf({name:'Pay in 4',provider:'PayPal Pay in 4'}),'pay4');
  assert.equal(D.kindOf({name:'Kubota loan'}),'loan');
  assert.ok(D.matcher({name:'Zip Pay',provider:'Zip'}).test('ZIP PAY SYDNEY 1234'));
  assert.ok(!D.matcher({name:'Zip Pay',provider:'Zip'}).test('ZIPPY CAFE'));
  assert.ok(D.matcher({name:'Pay in 4',provider:'PayPal Pay in 4'}).test('PAYPAL *PAYIN4 4029357733'));
  assert.ok(D.matcher({name:'Kubota loan'}).test('Kubota equipment loan repayment'));
  assert.equal(D.emojiOf({name:'Kubota loan'}),'🚜');
});
test('payoff: interest and fees, and a repayment too small to ever pay it off', ()=>{
  const p=D.payoff({balance:1000,repay:100,freq:'fortnight',rate:0,from:'2026-12-14'});
  assert.equal(p.periods,10);assert.equal(p.end,'2027-05-03');assert.equal(p.interest,0);
  const q=D.payoff({balance:1000,repay:100,freq:'fortnight',rate:26,fee:9.95,feeFreq:'monthly',from:'2026-12-14'});
  assert.ok(q.periods>10&&q.interest>0&&q.fees>0);
  const n=D.payoff({balance:5000,repay:5,freq:'fortnight',rate:20,from:'2026-12-14'});
  assert.equal(n.never,true);assert.equal(n.why,'toosmall');
  assert.equal(D.payoff({balance:500,repay:0,freq:'wk'}).why,'norepay');
});
test('pay in 4: first payment on the day, then fortnightly; what is left today', ()=>{
  const ins=D.instalments({amount:100,date:'2026-12-01'});
  assert.deepEqual(ins.map(x=>x.date),['2026-12-01','2026-12-15','2026-12-29','2027-01-12']);
  assert.equal(ins.reduce((s,x)=>s+x.amount,0),100);
  const s=D.pay4Status({amount:100,date:'2026-12-01'},'2026-12-14');
  assert.equal(s.left,75);assert.equal(s.count,3);assert.equal(s.next.date,'2026-12-15');
});
test('status: a revolving plan takes off bank repayments and adds new purchases since the balance date', ()=>{
  const p={id:'z1',name:'Zip Pay',provider:'Zip',kind:'bnpl',remaining:1000,asOf:'2026-11-01',perPay:100,freq:'fortnight',cat:'debt_z1',
    purchases:[{id:'a',what:'Shoes',amount:800,date:'2026-10-01'},{id:'b',what:'Toaster',amount:200,date:'2026-11-20',freeUntil:'2026-12-20'}]};
  const txns=[{id:1,cat:'debt_z1',amount:-100,date:'2026-11-10',note:'ZIP PAY'},{id:2,cat:'debt_z1',amount:-100,date:'2026-11-24',note:'ZIP PAY'},{id:3,cat:'debt_z1',amount:-100,date:'2026-10-20',note:'old'},{id:4,cat:'debt_z1',amount:-50,date:'2026-11-12',deleted:true}];
  const s=D.status(p,txns,'2026-12-14');
  assert.equal(s.owing,1000);// 1000 + 200 bought − 200 repaid
  assert.equal(s.repaidSince,200);assert.equal(s.boughtSince,200);
  assert.equal(s.end,'2027-05-03');
  const toaster=s.purchases.find(x=>x.id==='b');assert.ok(toaster.warn&&toaster.warn.need>0,'warns when interest-free ends before it is cleared');
});
test('status: pay in 4 shows the next payment and the last date', ()=>{
  const s=D.status({id:'p4',name:'Pay in 4',kind:'pay4',purchases:[{id:'a',what:'Jeans',amount:80,date:'2026-12-01'},{id:'b',what:'Lego',amount:40,date:'2026-12-10'}]},[],'2026-12-14');
  assert.equal(s.owing,90);assert.equal(s.next.date,'2026-12-15');assert.equal(s.next.amount,20);assert.equal(s.end,'2027-01-21');
});
test('own categories: one per plan in the Loans section; never added twice', ()=>{
  const plans=[{id:'z1',name:'Zip Pay'},{id:'k1',name:'Kubota loan'}];
  const r=D.ensureCats(plans,[{id:'custom_x',n:'X'}]);
  assert.equal(r.added,2);assert.ok(r.custom.every(c=>c.id==='custom_x'||c.g==='loans'));
  assert.equal(D.ensureCats(plans,r.custom).added,0);
  assert.equal(C.groupOf(r.custom[1]),'loans');
});
test('auto-file: payments that name the plan move to its category; your own choices, money in and transfers stay', ()=>{
  const plans=[{id:'z1',name:'Zip Pay',provider:'Zip',autoFile:true,cat:'debt_z1'},{id:'k1',name:'Kubota loan',autoFile:false}];
  const txns=[{id:1,note:'ZIP PAY 123',amount:-50,cat:'bnpl'},{id:2,note:'ZIP PAY refund',amount:20,cat:'other'},{id:3,note:'ZIP PAY',amount:-40,cat:'groceries',categoryOverride:true},{id:4,note:'Transfer to Zip',amount:-10,cat:'transfer'},{id:5,note:'Kubota',amount:-79.6,cat:'loan'}];
  const r=D.autoFile(plans,txns);
  assert.equal(r.changed,1);assert.equal(r.txns[0].cat,'debt_z1');assert.equal(r.txns[2].cat,'groceries');assert.equal(r.txns[4].cat,'loan');
  assert.equal(D.matches(plans[1],txns,{any:true}).length,1);
});

/* ---------- Changed on two devices ---------- */
const conflict=(cur,alt)=>({conflict:{id:cur?cur.id:alt.id,key:'fin_txns',conflictId:'c'+Math.random(),alternative:alt},current:cur});
test('advice: the copy with your changes wins; same copies are cleared; deleted loses', ()=>{
  const base={id:1,note:'BLOOM',amount:-20,date:'2026-12-01',cat:'other'};
  let x=conflict(base,{...base,cat:'groceries',categoryOverride:true});
  let a=A.advise(x.conflict,x.current);assert.equal(a.pick,'alternative');assert.equal(a.kind,'yours');assert.match(a.why,/your changes/);
  x=conflict({...base,userNote:'gift for mum'},base);assert.equal(A.advise(x.conflict,x.current).pick,'current');
  x=conflict({...base,updatedAt:'2026-12-01'},{...base,updatedAt:'2026-12-02'});a=A.advise(x.conflict,x.current);assert.equal(a.kind,'same');assert.equal(a.pick,'current');
  x=conflict(base,{...base,deleted:true});assert.equal(A.advise(x.conflict,x.current).pick,'current');
  assert.equal(A.advise({id:1,alternative:base},null).kind,'gone');
});
test('advice: posted beats pending; newer bank balance wins; otherwise the newest change', ()=>{
  const base={id:1,note:'X',amount:-5,date:'2026-12-01'};
  let x=conflict({...base,sourceStatus:'pending'},{...base,sourceStatus:'posted'});assert.equal(A.advise(x.conflict,x.current).pick,'alternative');
  x=conflict({id:'a',name:'Everyday',sourceBalance:{date:'2026-12-10',amount:5}},{id:'a',name:'Everyday',sourceBalance:{date:'2026-12-12',amount:9}});assert.equal(A.advise(x.conflict,x.current).pick,'alternative');
  x=conflict({...base,note:'A',editedAt:'2026-12-03T01:00:00Z'},{...base,note:'B',editedAt:'2026-12-02T01:00:00Z'});const a=A.advise(x.conflict,x.current);assert.equal(a.pick,'current');assert.equal(a.sure,false);
});
test('apply: uses the other copy only where picked, records every resolution, leaves the rest', ()=>{
  const rows=[{id:1,cat:'other'},{id:2,cat:'fuel'}];
  const cs=[{id:1,key:'fin_txns',conflictId:'a',alternative:{id:1,cat:'groceries'}},{id:2,key:'fin_txns',conflictId:'b',alternative:{id:2,cat:'eating'}},{id:3,key:'fin_txns',conflictId:'c',alternative:{id:3}}];
  const r=A.apply(cs,{fin_txns:rows},new Map([['a','alternative'],['b','current']]),1);
  assert.deepEqual(r.stores.fin_txns,[{id:1,cat:'groceries'},{id:2,cat:'fuel'}]);
  assert.deepEqual(r.resolved.map(x=>x.id),['a','b']);assert.deepEqual(r.left.map(x=>x.conflictId),['c']);
  assert.equal(rows[0].cat,'other','does not change the original array');
});

/* ---------- Miscellaneous hints ---------- */
test('misc hints: own account is a transfer; "M Spendings" is spending money', ()=>{
  const accts=[{id:'everyday',name:'Everyday'},{id:'jspend',name:'J Spendings'}];
  assert.equal(F.moneyHint('ONLINE G123 J Spendings KYTE J',accts,'everyday').cat,'transfer');
  const m=F.moneyHint('ONLINE G4577302523 M Spendings KYTE M',accts,'everyday');
  assert.equal(m.cat,'personal');assert.match(m.why,/M Spendings/);
  assert.equal(F.moneyHint('WOOLWORTHS 1234',accts,'everyday'),null);
});

/* ---------- Categories linked to Christmas and trips ---------- */
test('linked payments: Christmas and trip categories publish their payments', async ()=>{
  const cats=[{id:'fund_x',n:'Christmas'},{id:'custom_bali',n:'Bali trip'},{id:'groceries',n:'Groceries'}];
  const links={fund_x:{kind:'christmas'},custom_bali:{kind:'trip',id:'t1'}};
  const txns=[{id:1,cat:'fund_x',amount:-55,date:'2026-12-12',note:'AUSSIE PAL',acct:'everyday'},{id:2,cat:'custom_bali',amount:-150,date:'2026-12-01',note:'TRAVEL',acct:'everyday'},{id:3,cat:'groceries',amount:-9,date:'2026-12-01'},{id:4,cat:'fund_x',amount:-9,date:'2026-01-01'}];
  const r=C.linkedPayments(txns,cats,links,[{id:'everyday',name:'Everyday'}],'2026-07-01');
  assert.deepEqual(r.occ.map(x=>String(x.id)),['1']);assert.deepEqual(r.trip.map(x=>[String(x.id),x.tripId]),[['2','t1']]);
});
test('every new script is loaded by Finance and cached for offline', ()=>{
  const sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
  assert.ok(sw.includes('./finance/debt-plans.js')&&sw.includes('./finance/sync-advice.js'));
  const p=readFileSync(new URL('../tools/finance-phases-patches.mjs',import.meta.url),'utf8');
  assert.ok(p.includes('debt-plans.js')&&p.includes('sync-advice.js'));
});

/* ---------- Christmas and trip allocation ---------- */
test('Christmas: payments to sort skip the ones sorted or skipped; short gift names', async ()=>{
  const O=await import('../occasions/core.mjs');
  const items=[{id:'1',kind:'christmas',date:'2026-12-12',amount:-55.37,note:'V4074 10/12 AUSSIE PAL 12345'},{id:'2',kind:'christmas',date:'2026-12-13',amount:-10},{id:'3',kind:'christmas',date:'2026-12-13',amount:-5},{id:'4',kind:'easter',date:'2026-12-01',amount:-5}];
  const left=O.finPending(items,{finAlloc:{'1':{}},finSkip:['2']},'christmas',2026);
  assert.deepEqual(left.map(x=>x.id),['3']);
  assert.equal(O.spendOf(items[0]),55.37);
  assert.match(O.shortName(items[0].note),/Aussie Pal/i);
});
test('Trips: payments to sort, a budget-line guess, and a hand-logged twin', async ()=>{
  const T=await import('../travel/core.mjs');
  const trip={id:'t1',payments:[{finId:'a'},{date:'2026-12-02',amount:150,desc:'Flights'}],finSkip:['b']};
  const items=[{id:'a',tripId:'t1'},{id:'b',tripId:'t1'},{id:'c',tripId:'t1',amount:-150,date:'2026-12-01',note:'PAYPAL TRAVELONLINE FLIGHTS'},{id:'d',tripId:'t2'}];
  assert.deepEqual(T.finPending(items,trip).map(x=>x.id),['c']);
  assert.equal(T.guessLine(items[2],[{cat:'Accommodation'},{cat:'Flights & Dynasty'}]),'Flights & Dynasty');
  assert.ok(T.sameAsLogged(items[2],trip).length>=1);
});

/* ---------- Your actions: simpler ---------- */
test('actions: repeats about one category merge, stale Miscellaneous limit becomes "sort first", at most 3', ()=>{
  const K=require('../finance/coach.js');
  const cats=[{id:'other',n:'Miscellaneous / one-offs'},{id:'eating',n:'Eating Out'}];
  const list=[{id:'a',text:'Plan for it next week'},{id:'b',text:'Spend less on miscellaneous / one-offs',check:{type:'category-limit',cat:'other',limit:87},verdict:'missed'},{id:'c',text:'Miscellaneous / one-offs has been over budget two months running. Either set a realistic limit of about $4,460 a month, or choose one thing to cut.'},{id:'d',text:'Eating Out twice a week max'},{id:'e',text:'Something else'}];
  const r=K.homeActions(list,cats,3);
  assert.equal(r.total,4);assert.equal(r.items.length,3);
  const misc=r.items.find(x=>x.topic==='cat:other');
  assert.deepEqual(misc.ids,['b','c']);assert.equal(misc.primary,'b');assert.equal(misc.fix,'misc');assert.match(misc.text,/Spend less/);
  const only=K.homeActions([list[2]],cats,3).items[0];assert.match(only.text,/Sort the payments in it first/);
});
test('actions: one row of buttons, and "How did it go?" only on check-in day', ()=>{
  const ui=readFileSync(new URL('../finance/coach-ui.js',import.meta.url),'utf8'),home=readFileSync(new URL('../finance/home-redesign.js',import.meta.url),'utf8');
  assert.match(ui,/✅ Did it/);assert.match(ui,/🔁 Try again/);assert.match(ui,/✕ Not for me/);assert.match(ui,/getDay\(\)===3/);
  assert.match(home,/coachActButtons\(ids,'home'/);assert.ok(!/↻ Missed it<\/button><button type="button" class="fh-act-drop"/.test(home));
});
test('advice for accounts: the copy with the newest bank balance wins, no tech words', ()=>{
  const cur={id:'bills',name:'Bills',openBal:750.4,openDate:'2025-06-30',sourceBalance:{date:'2026-12-14',amount:451.02},pocketSmithSyncedAt:'2026-12-14T01:00:00Z'};
  const alt={id:'bills',name:'Bills',openBal:1013.43,openDate:'2026-08-05',pocketSmithSyncedAt:'2026-08-05T01:00:00Z'};
  const a=A.advise({id:'bills',alternative:alt},cur);
  assert.equal(a.pick,'current');assert.equal(a.sure,true);assert.match(a.why,/newest bank balance \(2026-12-14\)/);assert.ok(!/pocketSmith/.test(a.why));
});

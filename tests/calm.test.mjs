import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const C=require('../finance/calm-home.js'),F=require('../finance/fix-numbers.js'),H=require('../finance/home-redesign.js');
test('safe to spend: only Everyday, J Spendings and J Ubank; minus bills due and this week\'s essentials', ()=>{
  const accs=C.spendAccounts([{id:'everyday',name:'Everyday'},{id:'bills',name:'Bills'},{id:'jspend',name:'J Spendings'},{id:'ju',name:'J Ubank'},{id:'house',name:'House loan',type:'loan'},{id:'savings',name:'Savings'}]);
  assert.deepEqual(accs.map(a=>a.id),['everyday','jspend','ju']);
  const s=C.safe([{name:'Everyday',balance:400},{name:'J Spendings',balance:70},{name:'J Ubank',balance:30}],[{setAside:250,estimate:150},{setAside:0,estimate:0}]);
  assert.equal(s.amount,250);assert.equal(s.due,100);assert.equal(s.essentials,150);
});
test('one thing to do: overdue bill first, then a bank gap, then the check-in, then sorting; otherwise nothing', ()=>{
  assert.match(C.oneThing({overdue:{name:'Water',amt:80,due:'Mon',act:'x'},gap:{acctName:'Bills',amount:20}}).text,/Pay Water/);
  assert.match(C.oneThing({gap:{acctName:'Bills',amount:20,explain:'x',act:'y'}}).text,/Bills is \$20.00 off/);
  assert.match(C.oneThing({checkinDue:true,misc:9}).text,/check-in/);
  assert.match(C.oneThing({misc:9}).text,/Sort 9/);
  assert.equal(C.oneThing({misc:2}).btn,undefined);
});
test('gaps explained without a bank file: a double-up, a pending payment, one matching payment', ()=>{
  const t=[{id:1,acct:'bills',date:'2026-12-10',amount:-20,note:'ORIGIN ENERGY'},{id:2,acct:'bills',date:'2026-12-10',amount:-20,note:'ORIGIN ENERGY'},{id:3,acct:'everyday',date:'2026-12-16',amount:-70,note:'KMART',sourceStatus:'pending'},{id:4,acct:'jspend',date:'2026-12-01',amount:-12.5,note:'SPOTIFY'}];
  assert.equal(F.explainGap(t,'bills',20,'2026-12-18').kind,'double');assert.deepEqual(F.explainGap(t,'bills',20,'2026-12-18').ids,['2']);
  assert.equal(F.explainGap(t,'everyday',70,'2026-12-18').kind,'pending');
  assert.equal(F.explainGap(t,'jspend',12.5,'2026-12-18').kind,'single');
  assert.equal(F.explainGap(t,'jspend',99,'2026-12-18').kind,'unknown');
});
test('balance-only accounts are never checked line by line; sorting jobs do not make it "not reliable"', ()=>{
  const accounts=[{id:'house',name:'House loan',type:'loan',openBal:-1000,sourceBalance:{date:'2026-12-18',amount:-900}},{id:'everyday',name:'Everyday',openBal:0,sourceBalance:{date:'2026-12-18',amount:0}}];
  const r=F.trustReport({today:'2026-12-18',accounts,txns:[],misc:12,unchecked:30,balanceOnly:['house'],calm:true});
  assert.deepEqual(r.accounts.map(a=>a.id),['everyday']);assert.equal(r.tone,'good');
});
test('calm home renders the three things, accounts, saving for and a Deep dive', ()=>{
  const html=H.homeHtml({today:'2026-12-18',safe:{trusted:true},alert:{count:0},jars:[],goals:[],funds:[],calm:{safe:{amount:250,accounts:[{name:'Everyday',bal:400}],due:100,essentials:50},coming:[{name:'Phone',amt:60,when:'Tomorrow',how:'dd',acct:'Bills'}],one:{icon:'✅',text:'Nothing to do today. Enjoy it.'}}});
  ['Safe to spend','Coming up','All done','Accounts','Saving for','Deep dive','Phone'].forEach(x=>assert.ok(html.includes(x),x));
  assert.ok(!html.includes('fh-hero'),'no busy week hero');
});
test('wiring: calm home script loaded and cached; planner chores can be deleted one by one or many at once', ()=>{
  assert.ok(readFileSync(new URL('../tools/finance-phases-patches.mjs',import.meta.url),'utf8').includes('calm-home.js'));
  assert.ok(readFileSync(new URL('../sw.js',import.meta.url),'utf8').includes('./finance/calm-home.js'));
  const p=readFileSync(new URL('../plan/pages.mjs',import.meta.url),'utf8');assert.match(p,/data-pg-del="\$\{esc\(c\.id\)\}"/);assert.match(p,/function tidySheet/);assert.match(p,/data-pg-tidydel/);
});

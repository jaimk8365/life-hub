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
test('trips are paid off, not saved for: paid of the trip plan, like Travel', ()=>{
  const r=C.tripPaid({budget:[{cat:'Flights',planned:3000},{cat:'Villa',planned:'2,000'},{cat:'Spending',planned:500,currency:'IDR'}],ideas:[{cost:200},{cost:100,status:'skip'}],payments:[{amount:2172.63},{amount:150,status:'Cancelled'},{amount:150}]});
  assert.deepEqual(r,{paid:2322.63,planned:5200,left:2877.37});
});
test('calm home: small search at the top, "This week so far" in its old place, paid-off bars', ()=>{
  const html=H.homeHtml({today:'2026-12-18',jars:[],goals:[{name:'🌴 Bali · paid off',saved:2322.63,target:5200,paidOff:true}],funds:[],calm:{safe:{amount:1,accounts:[]},coming:[],one:{text:'x'},week:{spent:180,budget:400,top:[{n:'Groceries',e:'🛒',actual:120}]}}});
  assert.ok(html.indexOf('fh-findtop')<html.indexOf('Safe to spend'));assert.ok(!html.includes('class="fh-find"'));
  assert.match(html,/This week so far/);assert.match(html,/\$2,323 paid of \$5,200/);
});

/* 🎯 Stay on track */
test('pace: where spending should be by today, gentle wording, a per-day number', () => {
  const g=C.pace(100,700,3); // day 3 of 7: expected 300
  assert.equal(g.state,'good'); assert.equal(g.expected,300); assert.equal(g.expectedPct,43); assert.equal(g.spentPct,14);
  assert.equal(g.perDay,120); // 600 left over the 5 days from today to Tuesday (8-3)
  assert.equal(C.pace(340,700,3).state,'watch'); // 40 over the marker, inside 10% of budget
  assert.equal(C.pace(500,700,3).state,'ahead');
  const o=C.pace(750,700,5); assert.equal(o.state,'over'); assert.equal(o.perDay,0); assert.ok(/Pause the extras/.test(o.text));
  assert.equal(C.pace(50,0,2).state,'none'); // no weekly budget: no marker, no guess
  assert.equal(C.pace(10,700,99).dayNum,7); assert.equal(C.pace(10,700,0).dayNum,1); // day is clamped to 1..7
});
test('week dots: seven days, today always counts, a gap is just an empty dot', () => {
  const days=['2026-12-16','2026-12-17','2026-12-18','2026-12-19','2026-12-20','2026-12-21','2026-12-22'].map((iso,i)=>({iso,letter:'WTFSSMT'[i]}));
  const w=C.weekDots(days,new Set(['2026-12-16']),'2026-12-18');
  assert.equal(w.dots.length,7); assert.equal(w.count,2); // Wed visited + today
  assert.ok(w.dots[1].done===false&&w.dots[1].future===false); assert.ok(w.dots[2].today&&w.dots[2].done); assert.ok(w.dots[3].future);
  assert.equal(C.weekDots(days,['2026-12-16','2026-12-17'],'2026-12-22').count,3);
});
test('habits follow what is true: check-in, bills, sort and file', () => {
  const none=C.habits({checkinDone:true,overdue:null,misc:0,files:0});
  assert.ok(none.every(h=>h.done)); assert.equal(none.length,3);
  const some=C.habits({checkinDone:false,checkinAct:"FinHome.act('checkin')",overdue:{name:'Phone',act:'bucketPaid(0,1)'},misc:7,miscAct:'fixMiscOpen()',files:2,filesAct:"FinHome.act('files')"});
  assert.deepEqual(some.map(h=>h.done),[false,false,false]);
  assert.equal(some[1].text,'Pay Phone'); assert.equal(some[1].act,'bucketPaid(0,1)'); assert.equal(some[2].act,'fixMiscOpen()'); assert.ok(/7 to sort/.test(some[2].sub)&&/2 files/.test(some[2].sub));
  assert.equal(C.habits({checkinDone:true,misc:0,files:3,filesAct:"FinHome.act('files')"})[2].act,"FinHome.act('files')"); // only receipts left: open receipts
  assert.equal(C.habits({misc:1,files:1})[2].sub,'1 to sort · 1 file');
});
test('headline: calm, never a red alarm', () => {
  const ok=C.pace(100,700,3),tight=C.pace(500,700,3),done=[{done:true},{done:true},{done:true}],one=[{done:true},{done:false},{done:true}];
  assert.equal(C.trackHeadline(ok,done).tone,'good'); assert.equal(C.trackHeadline(C.pace(1,0,1),done).tone,'good'); // no budget set still counts
  assert.ok(/One quick tick left/.test(C.trackHeadline(ok,one).text));
  assert.ok(/3 quick ticks left/.test(C.trackHeadline(ok,[{done:false},{done:false},{done:false}]).text));
  assert.equal(C.trackHeadline(tight,done).tone,'gentle'); assert.equal(C.trackHeadline(tight,one).tone,'gentle');
  for(const t of [C.trackHeadline(tight,one),C.trackHeadline(ok,one)]) assert.ok(!/late|overdue|fail|behind|missed/i.test(t.text));
});
test('calm home shows Stay on track after the one thing, with a marker, 7 dots and 3 ticks that open the right thing', () => {
  const p=C.pace(240,994,3),habits=C.habits({checkinDone:false,checkinAct:"FinHome.act('checkin')",overdue:null,misc:7,miscAct:'fixMiscOpen()',files:0});
  const days=['W','T','F','S','S','M','T'].map((letter,i)=>({iso:'2026-12-'+(16+i),letter}));
  const track={pace:p,habits,dots:C.weekDots(days,[],'2026-12-18').dots,count:1,head:C.trackHeadline(p,habits)};
  const html=H.homeHtml({today:'2026-12-18',jars:[],goals:[],funds:[],calm:{safe:{amount:1,accounts:[]},coming:[],one:{text:'x'},week:{spent:240,budget:994,top:[]},track}});
  assert.ok(html.includes('Stay on track')); assert.ok(html.indexOf('fh-calm-one')<html.indexOf('fh-calm-track')&&html.indexOf('fh-calm-track')<html.indexOf('fh-calm-week'));
  assert.ok(/By today <b>\$426/.test(html)); assert.ok(/left:calc\(43% - 1\.5px\)/.test(html)); assert.ok(/About <b>\$[\d,.]+ a day<\/b> left/.test(html));
  assert.equal(((html.split('Days you looked in this week')[1]||'').split('</div>')[0].match(/<small/g)||[]).length,7);
  assert.ok(html.includes('onclick="FinHome.act(&#39;checkin&#39;)"')); assert.ok(html.includes('onclick="fixMiscOpen()"')); assert.ok(html.includes('Nudge me'));
  assert.ok(!/Pace marker|NaN|undefined/.test(html));
  // the week card no longer repeats the bar when the pace bar is above it
  assert.equal(((html.split('fh-calm-week')[1]||'').match(/fh-bar/g)||[]).length,0);
  // no weekly budget: says so, no marker
  const none=H.homeHtml({today:'2026-12-18',jars:[],goals:[],funds:[],calm:{safe:{amount:1,accounts:[]},coming:[],one:{text:'x'},track:{...track,pace:C.pace(0,0,3)}}});
  assert.ok(/No weekly budget yet/.test(none)); assert.ok(!/By today/.test(none));
});
test('habits: the check-in tick says how long it really takes and what it includes', () => {
  const plain=C.habits({checkinDone:false,misc:0,files:0})[0];
  assert.equal(plain.mins,2); assert.equal(plain.sub,'');
  const wed=C.habits({checkinDone:false,checkinMins:10,checkinSub:'Includes your Wednesday reset',misc:0,files:0})[0];
  assert.equal(wed.mins,10); assert.equal(wed.sub,'Includes your Wednesday reset');
  const days=['W','T','F','S','S','M','T'].map((letter,i)=>({iso:'2026-12-'+(16+i),letter}));
  const p=C.pace(50,700,3),habits=C.habits({checkinDone:false,checkinMins:15,checkinSub:'Includes your month-end review',checkinAct:"FinHome.act('checkin')",misc:0,files:0});
  const html=H.homeHtml({today:'2026-12-18',jars:[],goals:[],funds:[],calm:{safe:{amount:1,accounts:[]},coming:[],one:{text:'x'},track:{pace:p,habits,dots:C.weekDots(days,[],'2026-12-18').dots,count:1,head:C.trackHeadline(p,habits)}}});
  assert.ok(html.includes('15 min')&&html.includes('Includes your month-end review'));
});

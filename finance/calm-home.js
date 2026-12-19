/* Calm Money home: one number (safe to spend, from Everyday and Jaimi's spending accounts), what is coming up in the
   next 7 days, and ONE thing to do. Everything else is one tap away in 🔍 Deep dive. The full home is still there
   (Deep dive → Show the full home). Pure logic is tested (module.exports); the rest runs only in Jaimi's Money page. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FinCalm=api;})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const round=n=>Math.round((+n||0)*100)/100;
 const m2=n=>'$'+Math.abs(+n||0).toLocaleString('en-AU',{minimumFractionDigits:2,maximumFractionDigits:2});
 /* Everyday and the spending accounts (J Spendings, J Ubank): never loans, savings or Matt's. */
 function spendAccounts(accts){return (accts||[]).filter(a=>a&&!a.hidden&&a.type!=='loan'&&(a.id==='everyday'||a.id==='jspend'||/^everyday$/i.test(a.name||'')||/ubank|j spending/i.test(a.name||'')));}
 /* safe = balances − bills due this week − this week's share of budgeted essentials (from those accounts) */
 function safe(accounts,buckets){
  const rows=accounts.map(a=>({name:a.name,bal:round(a.balance)})),b=buckets||[];
  const due=round(b.reduce((s,x)=>s+(+x.setAside||0)-(+x.estimate||0),0)),ess=round(b.reduce((s,x)=>s+(+x.estimate||0),0));
  return {amount:round(rows.reduce((s,r)=>s+r.bal,0)-due-ess),accounts:rows,due,essentials:ess};
 }
 /* The one thing, most important first. */
 function oneThing(o){
  if(o.overdue)return {icon:'🧾',text:'Pay '+o.overdue.name+' ('+m2(o.overdue.amt)+')',sub:'It was due '+o.overdue.due+'. Tap Paid once it is done.',btn:'Paid ✓',act:o.overdue.act};
  if(o.gap)return {icon:'🏦',text:o.gap.acctName+' is '+m2(o.gap.amount)+' off the bank',sub:o.gap.explain||'',btn:o.gap.btn||'Look',act:o.gap.act,btn2:o.gap.btn2,act2:o.gap.act2};
  if(o.checkinDue)return {icon:'🧭',text:'Do your 10-minute money check-in',sub:'It walks you through, one question at a time.',btn:'Start',act:o.checkinAct};
  if(o.misc>=5)return {icon:'🗂️',text:'Sort '+o.misc+' payments in Miscellaneous',sub:'Use all suggestions does most of it in one tap.',btn:'Sort them',act:o.miscAct};
  if(o.files)return {icon:'📥',text:o.files+' receipt'+(o.files===1?'':'s')+' waiting',btn:'Open',act:o.filesAct};
  return {icon:'✅',text:'Nothing to do today. Enjoy it.'};
 }
 /* What is paid of a trip and what is planned (AUD), the same way Travel adds it up. */
 function tripPaid(t){const num=v=>{const n=parseFloat(String(v==null?'':v).replace(/[^0-9.\-]/g,''));return Number.isFinite(n)?n:0;};const aud=x=>(x.currency||'AUD')==='AUD';
  const planned=(t.budget||[]).filter(aud).reduce((s,b)=>s+num(b.planned),0)+(t.ideas||[]).filter(i=>aud(i)&&i.status!=='skip'&&num(i.cost)).reduce((s,i)=>s+num(i.cost),0);
  const paid=(t.payments||[]).filter(p=>aud(p)&&p.status!=='Cancelled').reduce((s,p)=>s+num(p.amount),0);
  return {paid:round(paid),planned:round(planned),left:round(planned-paid)};}
 /* 🎯 Stay on track. Where this week's spending should be by today (the budget week starts on Wednesday, day 1), shown as a
    marker on one bar. Gentle by design: no red, no "late", no streak that snaps back to zero. */
 function pace(spent,budget,dayNum){
  spent=round(spent);budget=round(budget);const d=Math.min(7,Math.max(1,Math.round(+dayNum||1))),daysLeft=8-d;
  if(!(budget>0))return {state:'none',spent,budget:0,text:'No weekly budget set yet.',dayNum:d};
  const expected=round(budget*d/7),left=round(budget-spent),perDay=left>0?round(left/daysLeft):0;
  const state=spent>budget?'over':spent<=expected?'good':spent<=expected+budget*0.1?'watch':'ahead';
  const text={good:'On pace. Nice and steady.',watch:'A touch ahead of pace. No stress.',ahead:'Ahead of pace. Go gently for a few days.',over:'Over this week\'s budget. Pause the extras until Wednesday.'}[state];
  return {state,spent,budget,expected,left,perDay,dayNum:d,daysLeft,spentPct:Math.min(100,Math.round(spent/budget*100)),expectedPct:Math.round(d/7*100),text};
 }
 /* The seven days of the budget week as dots: which days you showed up. `days` is FinDates.budgetWeek(today).days. */
 function weekDots(days,visited,today){
  const v=visited instanceof Set?visited:new Set(visited||[]);
  const dots=(days||[]).map(d=>({iso:d.iso,letter:d.letter,today:d.iso===today,future:d.iso>today,done:v.has(d.iso)||d.iso===today}));
  return {dots,count:dots.filter(d=>d.done).length};
 }
 /* Three quick ticks that follow what is really true: nothing to tick by hand. */
 function habits(o){
  const misc=+o.misc||0,files=+o.files||0,sub=[misc?misc+' to sort':'',files?files+' file'+(files===1?'':'s'):''].filter(Boolean).join(' · ');
  return [
   {id:'checkin',emoji:'🧭',text:'Money check-in',sub:o.checkinSub||'',mins:o.checkinMins||2,done:!!o.checkinDone,act:o.checkinAct||''},
   {id:'bills',emoji:'🧾',text:o.overdue?'Pay '+o.overdue.name:'Bills paid',mins:1,done:!o.overdue,act:o.overdue?o.overdue.act:''},
   {id:'tidy',emoji:'🗂️',text:'Sort and file',sub,mins:3,done:!misc&&!files,act:misc?o.miscAct||'':o.filesAct||''}
  ];
 }
 /* One calm sentence for the top of the card. */
 function trackHeadline(p,hs){
  const left=(hs||[]).filter(h=>!h.done).length,tight=p&&(p.state==='ahead'||p.state==='over');
  if(!left&&!tight)return {tone:'good',icon:'🎉',text:'You are on track this week.'};
  if(tight&&!left)return {tone:'gentle',icon:'🌿',text:'Your ticks are done. Spending is a bit quick, so go gently.'};
  if(tight)return {tone:'gentle',icon:'🌿',text:'Go gently with spending, and pick one quick tick.'};
  return {tone:'nearly',icon:'👣',text:left===1?'Nearly there. One quick tick left.':'Nearly there. '+left+' quick ticks left.'};
 }
 return {spendAccounts,safe,oneThing,tripPaid,pace,weekDots,habits,trackHeadline};
});

(function(){
 if(typeof window==='undefined'||typeof document==='undefined'||typeof FinCalm==='undefined'||!/\/finance\//.test(location.pathname))return;
 const C=window.FinCalm,K_CALM='fin_home_calm_v1';
 const today=()=>{try{return todayISO();}catch(_){return new Date().toISOString().slice(0,10);}};
 const calmOn=()=>{try{return load(K_CALM,true)!==false&&(typeof FIN_PROFILE==='undefined'||FIN_PROFILE==='jaimi');}catch(_){return true;}};
 const day=d=>{try{return FinDates.short(d);}catch(_){return d;}};
 function data(){
  const t=today(),accs=C.spendAccounts(ACCTS).map(a=>({...a,balance:(()=>{try{return balance(a.id);}catch(_){return 0;}})()}));
  const groups=(()=>{try{return budgetAccountGroups();}catch(_){return [];}})();
  const bk=accs.map(a=>{const g=groups.find(([id])=>id===a.id);try{return FinBuckets.bucket(a.id,g?g[1].map(x=>x.i):[],a.balance,t,7);}catch(_){return {setAside:0,estimate:0};}});
  // coming up: every account's budget lines with a due date, plus Bills with a next due date
  const coming=[];
  groups.forEach(([id,items])=>{let b=null;try{b=FinBuckets.bucket(id,items.map(x=>x.i),0,t,7);}catch(_){}(b&&b.due||[]).forEach(x=>{const ref=items.find(y=>y.i.n===x.name)||{};coming.push({name:x.name,amt:x.amt,date:x.date,how:x.how,acct:(acctById(id)||{}).name||'',paid:x.how==='manual'&&ref.gi!=null?'bucketPaid('+ref.gi+','+ref.ii+')':''});});});
  try{(BILLS||[]).filter(b=>b.active!==false).forEach(b=>{const due=billNextDue(b);if(!due||due<t)return;const days=Math.round((Date.parse(due)-Date.parse(t))/864e5);if(days>7)return;if(coming.some(x=>x.name.toLowerCase()===String(b.name||'').toLowerCase()&&x.date===due))return;coming.push({name:b.name,amt:+b.amount||0,date:due,how:b.manual?'manual':'dd',acct:(acctById(b.acct||'everyday')||{}).name||''});});}catch(_){}
  coming.sort((a,b)=>a.date.localeCompare(b.date)).forEach(x=>{const n=Math.round((Date.parse(x.date)-Date.parse(t))/864e5);x.when=n<0?'Overdue · '+day(x.date):n===0?'Today':n===1?'Tomorrow':day(x.date);});
  // the one thing
  let overdue=null;try{const p=FinBuckets.toPay(BUDGET,t,0).find(x=>x.overdue);if(p)overdue={name:p.name,amt:p.amt,due:day(p.due),act:'bucketPaid('+p.gi+','+p.ii+')'};}catch(_){}
  let gap=null;try{const r=trustData();for(const a of r.accounts||[]){const c=a.checks.find(x=>x.key==='match'&&x.tone==='bad');if(!c)continue;const ex=c.explain||{};gap={acctName:a.name,amount:c.amount,explain:ex.text||'',act:"trustFix('match','"+a.id+"')",btn:'Look'};
    if(ex.kind==='double'){gap.btn='Remove the extra copy';gap.act="calmFixDouble('"+a.id+"')";gap.btn2='Look';gap.act2="trustFix('match','"+a.id+"')";}
    else if(ex.kind==='pending'){gap.btn='Fine, it will clear';gap.act="calmSnooze('"+a.id+"')";}
    if(!calmSnoozed(a.id))break;gap=null;}}catch(_){}
  let misc=0;try{misc=(fixHome()||{}).misc||0;}catch(_){}
  let files=0;try{files=finFilesWaiting();}catch(_){}
  const wed=new Date(t+'T12:00:00').getDay()===3;let checkinDue=false;try{const c=coachState();checkinDue=wed&&!(c&&c.lastDone===t);}catch(_){checkinDue=wed;}
  let week=null;try{const ws=FinDates.budgetWeek(t).start,r=FinBuckets.vsActual(TXNS,CAT_BUDGET||{},CATS,FinBuckets.periodRange('week',t,ws),t);week={spent:r.actual,budget:r.budget,top:r.rows.filter(x=>x.actual>0).sort((a,b)=>b.actual-a.actual).slice(0,3)};}catch(_){}
  // 🎯 Stay on track: pace against the week's budget, which days you showed up, and three ticks that follow what is true
  let track=null;try{
   const bw=FinDates.budgetWeek(t),p=C.pace(week?week.spent:0,week?week.budget:0,bw.dayNum);
   // the check-in opens whatever is due, so say how long that really is: 2 min daily, about 10 with the Wednesday reset, 15 with month-end
   let checkinDone=false,checkinMins=2,checkinSub='';try{const du=coachDue(coachState()),k=du.map(x=>x.kind);checkinDone=!k.includes('daily')&&!k.includes('payday');
    if(k.includes('month')){checkinMins=15;checkinSub='Includes your month-end review';}else if(k.includes('payday')){checkinMins=10;checkinSub='Includes your Wednesday reset';}}catch(_){checkinDone=!checkinDue;}
   const hs=C.habits({checkinDone,checkinMins,checkinSub,checkinAct:"FinHome.act('checkin')",overdue,misc,miscAct:'fixMiscOpen()',files,filesAct:"FinHome.act('files')"}),wd=C.weekDots(bw.days,visits(),t);
   track={pace:p,habits:hs,dots:wd.dots,count:wd.count,head:C.trackHeadline(p,hs)};
  }catch(_){}
  return {week,track,safe:C.safe(accs,bk),coming,one:C.oneThing({overdue,gap,checkinDue,checkinAct:"FinHome.act('checkin')",misc,miscAct:'fixMiscOpen()',files,filesAct:"FinHome.act('files')"})};
 }
 /* Days you opened Money (one tiny record per day, newest 8 weeks). Shown as dots; a gap is just an empty dot. */
 const K_DAYS='fin_ontrack_days_v1';
 function visits(){try{return new Set((load(K_DAYS,[])||[]).map(x=>x&&x.id).filter(Boolean));}catch(_){return new Set();}}
 function recordVisit(){try{if(!calmOn())return;const t=today(),rows=(load(K_DAYS,[])||[]).filter(x=>x&&x.id);if(rows.some(x=>x.id===t))return;
  rows.push({id:t});save(K_DAYS,rows.filter(x=>{try{return FinDates.diffDays(x.id,t)<=56;}catch(_){return true;}}));}catch(_){}}
 const K_SNOOZE='fin_calm_snooze_v1';
 function calmSnoozed(id){try{const s=load(K_SNOOZE,{})||{};return s[id]&&s[id]>=today();}catch(_){return false;}}
 window.calmSnooze=function(id){const s=load(K_SNOOZE,{})||{};const d=new Date(today()+'T12:00:00');d.setDate(d.getDate()+3);s[id]=d.toISOString().slice(0,10);save(K_SNOOZE,s);toastMsg('OK. I will check it again in 3 days.');render();};
 window.calmFixDouble=async function(id){
  try{const r=trustData(),a=(r.accounts||[]).find(x=>x.id===id),c=a&&a.checks.find(x=>x.key==='match'),ex=c&&c.explain;if(!ex||ex.kind!=='double')return;
   if(!confirm(ex.text+'\n\nRemove the extra copy? It can be brought back from Deleted.'))return;
   const ids=new Set(ex.ids),before=TXNS.slice();TXNS.forEach(t=>{if(ids.has(String(t.id))){t.deleted=true;t.deletedReason='Double-up (calm fix)';}});
   try{await saveAtomic({[K_TXNS]:TXNS});}catch(_){TXNS.length=0;before.forEach(t=>TXNS.push(t));toastMsg('Could not save. Nothing changed.');return;}
   toastMsg('Removed ✓');render();}catch(_){}
 };
 /* 🔍 Deep dive: everything else, one list. */
 window.calmDeepDive=function(){
  const items=[['🧭','Money check-in',"FinHome.act('checkin')"],['🧰','Fix my numbers',"FinHome.act('fixnumbers')"],['📋','This week\'s plan',"FinHome.act('plan')"],['✅','Your actions',"FinHome.act('actions')"],['🪣','Account buckets','bucketsOpen()'],['📊','Budget vs actual','bvaOpen()'],['💎','Wealth','openWealth()'],['💳','Buy now pay later & loans','debtOpen()'],['🐕','Luna','lunaOpen()'],['🔎','Find a payment','txnSearchOpen()'],['📂','Categories','catManagerOpen()'],['🗂️','Sort Miscellaneous','fixMiscOpen()'],['📥','Receipts and bills',"FinHome.act('files')"]];
  document.getElementById('sheet').innerHTML='<button class="close" onclick="closeSheet()">✕</button><h2>🔍 Deep dive</h2><p class="fx-small">Everything is still here. Home just shows the three things that matter day to day.</p>'
   +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px">'+items.map(([e,n,a])=>'<button type="button" class="btn ghost" style="text-align:left;padding:12px" onclick="closeSheet();'+a+'">'+e+' '+n+'</button>').join('')+'</div>'
   +'<button type="button" class="btn ghost" style="width:100%;margin-top:14px" onclick="calmSet(false)">Show the full home (everything)</button>';
  openSheet();
 };
 window.calmSet=function(on){try{save(K_CALM,!!on);}catch(_){}try{closeSheet();}catch(_){}render();toastMsg(on?'Calm home ✓':'Full home ✓');};
 /* Fix my numbers: which accounts just follow the bank balance. */
 function balOnlyCard(){
  const on=new Set((finBalanceOnly()||[]).map(String));
  return '<div class="card" style="margin-top:12px"><h3 style="margin:0 0 4px">🏦 Accounts that just follow the bank</h3><p class="fx-small">Ticked accounts use the bank balance and are never checked line by line. Good for loans and spending accounts.</p>'
   +ACCTS.filter(a=>!a.hidden).map(a=>'<label style="display:flex;gap:10px;align-items:center;padding:6px 0"><input type="checkbox" style="width:22px;height:22px" '+(on.has(String(a.id))?'checked':'')+' onchange="calmBalOnly(\''+String(a.id).replace(/'/g,'')+'\',this.checked)">'+(a.emoji||'🏦')+' '+String(a.name).replace(/[<>&]/g,'')+'</label>').join('')+'</div>';
 }
 window.calmBalOnly=function(id,on){const s=new Set((finBalanceOnly()||[]).map(String));if(on)s.add(id);else s.delete(id);save('fin_balance_only_v1',[...s]);toastMsg('Saved ✓');try{render();}catch(_){}};
 /* Trips are paid off, not saved for: a goal that matches a trip shows what is paid of the trip's plan (Travel). */
 function tripGoals(goals){
  let trips=[];try{trips=(JSON.parse(localStorage.getItem('trip_v1')||'null')||{}).trips||[];}catch(_){}
  return goals.map(g=>{const t=trips.find(x=>{const w=String(x.name||'').split(/\s+/).find(y=>y.length>=4&&!/^(trip|family|holiday|\d+)$/i.test(y));return w&&new RegExp(w,'i').test(g.name||'');});if(!t)return g;const r=C.tripPaid(t);return r.planned>0?{...g,name:(t.emoji||'✈️')+' '+String(g.name).replace(/^\W+/,'')+' · paid off',emoji:'',saved:r.paid,target:r.planned,paidOff:true}:g;});
 }
 function install(){
  if(typeof FinHome!=='undefined'&&!FinHome._calm){const o=FinHome.homeHtml;FinHome.homeHtml=function(d){try{if(d)d={...d,goals:tripGoals(d.goals||[])};if(calmOn()&&d&&!d.calm)d={...d,calm:data()};}catch(_){}return o(d);};FinHome._calm=true;}
  setTimeout(recordVisit,3000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)recordVisit();});
  const f=window.fixOpen;if(typeof f==='function'&&!f._calm){const w=function(){const r=f.apply(this,arguments);try{const s=document.getElementById('sheet');if(s&&!s.querySelector('.calm-balonly'))s.insertAdjacentHTML('beforeend','<div class="calm-balonly">'+balOnlyCard()+'</div>');}catch(_){}return r;};w._calm=true;window.fixOpen=w;}
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install);else install();
})();

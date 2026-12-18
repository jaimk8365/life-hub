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
 return {spendAccounts,safe,oneThing};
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
  return {safe:C.safe(accs,bk),coming,one:C.oneThing({overdue,gap,checkinDue,checkinAct:"FinHome.act('checkin')",misc,miscAct:'fixMiscOpen()',files,filesAct:"FinHome.act('files')"})};
 }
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
 function install(){
  if(typeof FinHome!=='undefined'&&!FinHome._calm){const o=FinHome.homeHtml;FinHome.homeHtml=function(d){try{if(calmOn()&&d&&!d.calm)d={...d,calm:data()};}catch(_){}return o(d);};FinHome._calm=true;}
  const f=window.fixOpen;if(typeof f==='function'&&!f._calm){const w=function(){const r=f.apply(this,arguments);try{const s=document.getElementById('sheet');if(s&&!s.querySelector('.calm-balonly'))s.insertAdjacentHTML('beforeend','<div class="calm-balonly">'+balOnlyCard()+'</div>');}catch(_){}return r;};w._calm=true;window.fixOpen=w;}
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install);else install();
})();

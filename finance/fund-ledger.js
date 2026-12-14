/* Allocated money that keeps itself up to date.
   - Money in: a payment into a fund's account tagged with that fund goes to it; an untagged transfer in is shared across
     that account's funds by their weekly amount. Each bank payment is counted once (fin_fund_ledger_v1).
   - Dips: when an account holds less than what is allocated in it, the gap is taken off its funds (the fund that matches
     what was paid first, then the least urgent), and each fund notes it. The first time, it asks before taking anything.
   - Alerts: a fund that will not be ready by its due date says by how much, and what to put in each week to catch up.
   - J & M spending money: two allocated funds. J's is the J Spendings account balance; M's adds up money sent to M Spendings.
   Pure logic is tested (module.exports). Screens run only in Jaimi's Finance page. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FinFunds=api;})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const round=n=>Math.round((+n||0)*100)/100;
 const live=t=>t&&!t.deleted;
 const holder=f=>f.acct||'savings';
 const isSpend=f=>f&&f.kind==='spend';
 const days=(a,b)=>Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/864e5);
 /* New bank payments into or out of fund accounts, tagged or shared. Returns new funds, the ledger and what changed. */
 function topUps({funds,txns,ledger,start}){
  const L={...(ledger||{})},out=(funds||[]).map(f=>({...f})),changes=[];const byId=new Map(out.map(f=>['fund_'+f.id,f]));
  const accts=new Set(out.filter(f=>!isSpend(f)).map(holder));
  for(const t of txns||[]){
   if(!live(t)||L[t.id]||!t.date||(start&&t.date<start)||!accts.has(t.acct))continue;
   const amt=+t.amount||0;if(!amt)continue;
   const tagged=byId.get(t.cat);
   if(tagged&&!isSpend(tagged)){tagged.saved=round(Math.max(0,(+tagged.saved||0)+amt));L[t.id]={[tagged.id]:round(amt)};changes.push({id:tagged.id,amt:round(amt),why:amt>0?'tagged':'spent',date:t.date,note:t.note||''});continue;}
   if(amt>0&&/^(transfer|savings)$/.test(t.cat||'')){
    const list=out.filter(f=>!isSpend(f)&&holder(f)===t.acct&&(+f.annual||0)>0&&!f.archived),tot=list.reduce((s,f)=>s+(+f.annual||0),0);if(!tot)continue;
    const rec={};let left=round(amt);
    list.forEach((f,i)=>{const share=i===list.length-1?left:round(amt*(+f.annual||0)/tot);left=round(left-share);f.saved=round((+f.saved||0)+share);rec[f.id]=share;changes.push({id:f.id,amt:share,why:'shared',date:t.date,note:t.note||''});});
    L[t.id]=rec;
   }
  }
  return {funds:out,ledger:L,changes};
 }
 /* Least urgent first: no due date, then the furthest due date. A fund that matches what was paid comes first. */
 function dipOrder(funds,hint){
  const h=String(hint||'').toLowerCase();
  const match=f=>h&&String(f.name||'').toLowerCase().split(/[^a-z]+/).some(w=>w.length>=4&&h.includes(w));
  return funds.slice().sort((a,b)=>(match(b)-match(a))||((a.due?1:0)-(b.due?1:0))||String(b.due||'').localeCompare(String(a.due||'')));
 }
 /* Take a shortfall off an account's funds. Returns new funds and the dips. */
 function dip(funds,acct,shortfall,today,hint){
  const out=(funds||[]).map(f=>({...f}));let left=round(shortfall);const dips=[];
  for(const f of dipOrder(out.filter(f=>!isSpend(f)&&holder(f)===acct&&(+f.saved||0)>0&&!f.archived),hint)){
   if(left<=0)break;const take=round(Math.min(left,+f.saved||0));f.saved=round((+f.saved||0)-take);left=round(left-take);
   const d={date:today,amt:take,acct,why:hint||''};f.dips=(f.dips||[]).concat(d).slice(-12);dips.push({id:f.id,name:f.name,...d});
  }
  return {funds:out,dips,left};
 }
 /* How short an account is: what it holds against everything set aside in it. */
 function shortfall(balance,reserved){return round(Math.max(0,(+reserved||0)-(+balance||0)));}
 /* Will it be ready by its due date? */
 function alertOf(f,today){
  if(!f||isSpend(f)||!f.due||!(+f.annual>0))return null;
  const d=days(today,String(f.due).slice(0,10)),need=round((+f.annual||0)-(+f.saved||0));if(need<=0)return {ok:true};
  const weeks=Math.max(1,Math.ceil(Math.max(0,d)/7)),per=round(need/weeks),plan=round((+f.annual||0)/52);
  const recent=(f.dips||[]).filter(x=>days(x.date,today)<=60).reduce((s,x)=>s+(+x.amt||0),0);
  if(d<0)return {late:true,need,msg:'Due date has passed and '+aud(need)+' is still missing.',tip:'Pay the bill from the fund and top up the rest, then set the next due date.'};
  if(per<=plan*1.05&&!recent)return {ok:true,per,plan};
  return {short:true,need,per,plan,weeks,recent:round(recent),msg:'Not enough by '+String(f.due).slice(0,10)+': '+aud(need)+' still to go.'+(recent?' '+aud(recent)+' was taken out recently.':''),tip:'Put about '+aud(per)+' a week in until then'+(per>plan?' ('+aud(per-plan)+' more than the usual '+aud(plan)+')':'')+', or move it from a fund that is not due for a while.'};
 }
 const aud=n=>'$'+(Math.round((+n||0)*100)/100).toLocaleString('en-AU',{minimumFractionDigits:0,maximumFractionDigits:2});
 /* M's spending money: payments out that name M Spendings, since a date. */
 function sentTo(txns,re,since){return round((txns||[]).filter(t=>live(t)&&+t.amount<0&&re.test(t.note||'')&&(!since||t.date>=since)).reduce((s,t)=>s-(+t.amount||0),0));}
 return {topUps,dip,dipOrder,shortfall,alertOf,sentTo,isSpend};
});

/* ---------------- Finance page ---------------- */
(function(){
 if(typeof window==='undefined'||typeof document==='undefined'||typeof FinFunds==='undefined'||!/\/finance\//.test(location.pathname))return;
 const X=window.FinFunds,K_LEDGER='fin_fund_ledger_v1',K_START='fin_fund_ledger_start_v1',K_ASKED='fin_fund_dip_ok_v1',K_ONCE='fin_jubank_jm_funds_v1';
 const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const today=()=>{try{return todayISO();}catch(_){return new Date().toISOString().slice(0,10);}};
 const money0=n=>{try{return AUD0(n);}catch(_){return '$'+Math.round(+n||0);}};
 const trusted=id=>{try{const a=financeEvidence().accounts.find(x=>x.id===id);return !!(a&&(a.trusted||a.current));}catch(_){return false;}};
 const M_RE=/\bm spendings?\b/i;
 /* Once: rename J Spending 2 to J Ubank; add J and M spending money as allocated funds. */
 async function once(){
  if(load(K_ONCE,false)||typeof ACCTS==='undefined'||typeof FUNDS==='undefined')return;
  const recs={[K_ONCE]:true};let msg=[];
  const a=ACCTS.find(x=>/^j spendings? ?2$/i.test(String(x.name||'').trim()));if(a){a.name='J Ubank';recs[K_ACCTS]=ACCTS;msg.push('J Spending 2 is now J Ubank');}
  const js=ACCTS.find(x=>x.id==='jspend')||ACCTS.find(x=>/^j spendings?$/i.test(x.name||''));
  const add=[];
  if(!FUNDS.some(f=>f.kind==='spend'&&f.owner==='J'))add.push({id:(typeof uid==='function'?uid():'fj'+Date.now()),name:'J spending money',emoji:'💜',kind:'spend',owner:'J',acct:'spending-money',from:js?js.id:'jspend',annual:0,saved:0,due:null,note:'J Spendings balance and wishlist'});
  if(!FUNDS.some(f=>f.kind==='spend'&&f.owner==='M'))add.push({id:(typeof uid==='function'?uid()+'m':'fm'+Date.now()),name:'M spending money',emoji:'💙',kind:'spend',owner:'M',acct:'spending-money',annual:0,saved:0,due:null,note:'Money sent to M Spendings'});
  if(add.length){add.forEach(f=>FUNDS.push(f));recs[K_FUNDS]=FUNDS;msg.push('J and M spending money added to allocated funds');}
  try{await saveAtomic(recs);}catch(_){return;}
  try{FinCats.sync(CATS,CUSTOM_CATS,FUNDS);}catch(_){}
  if(msg.length)try{toastMsg(msg.join(' · ')+' ✓');}catch(_){}
 }
 /* J's running balance is her J Spendings account; M's is what has been sent to M Spendings this financial year. */
 function spendSaved(){
  const t=today(),y=+t.slice(0,4),m=+t.slice(5,7),fy=(m>=7?y:y-1)+'-07-01';let changed=false;
  FUNDS.forEach(f=>{if(!X.isSpend(f))return;let v=f.saved;
   if(f.owner==='J'&&f.from){try{v=Math.max(0,Math.round(balance(f.from)*100)/100);}catch(_){}}
   if(f.owner==='M')v=X.sentTo(TXNS,M_RE,fy);
   if(v!==f.saved){f.saved=v;changed=true;}});
  return changed;
 }
 let busy=false;
 async function run(){
  if(busy||typeof FUNDS==='undefined'||typeof TXNS==='undefined'||typeof saveAtomic!=='function')return;busy=true;
  try{
   await once();
   let start=load(K_START,null);const recs={};if(!start){start=today();recs[K_START]=start;}
   const r=X.topUps({funds:FUNDS,txns:TXNS,ledger:load(K_LEDGER,{}),start});
   let funds=r.funds,dips=[];
   // dips: an account holding less than what is set aside in it (only when its balance can be trusted)
   const accts=[...new Set(funds.filter(f=>!X.isSpend(f)).map(f=>f.acct||'savings'))];const ask=[];
   for(const id of accts){
    if(!trusted(id))continue;let bal=0,res=0;try{bal=balance(id);res=funds.filter(f=>!X.isSpend(f)&&(f.acct||'savings')===id).reduce((s,f)=>s+(+f.saved||0),0)+(typeof reservedForAccount==='function'?reservedForAccount(id)-FUNDS.filter(f=>(f.acct||'savings')===id).reduce((s,f)=>s+(+f.saved||0),0):0);}catch(_){continue;}
    const gap=X.shortfall(bal,res);if(gap<1)continue;
    const last=TXNS.filter(t=>!t.deleted&&t.acct===id&&+t.amount<0).sort((a,b)=>String(b.date).localeCompare(String(a.date)))[0];
    if(!load(K_ASKED,false)){ask.push({id,gap});continue;}
    const d=X.dip(funds,id,gap,today(),last?(last.userNote||last.note||''):'');funds=d.funds;dips=dips.concat(d.dips);
   }
   const changed=r.changes.length||dips.length;
   FUNDS.length=0;funds.forEach(f=>FUNDS.push(f));
   const spendChanged=spendSaved();
   if(changed||spendChanged||recs[K_START]){Object.assign(recs,{[K_FUNDS]:FUNDS,[K_LEDGER]:r.ledger});await saveAtomic(recs);}
   if(r.changes.length)try{toastMsg('🐖 '+r.changes.length+' allocation'+(r.changes.length===1?'':'s')+' updated from the bank');}catch(_){}
   if(dips.length)try{toastMsg('⚠️ '+money0(dips.reduce((s,d)=>s+d.amt,0))+' was taken out of allocated money. Open Sinking funds to see what it affects.');}catch(_){}
   window._fundAsk=ask;
   if(changed||spendChanged)try{render();}catch(_){}
  }catch(_){}finally{busy=false;}
 }
 async function fundDipOk(){
  const ask=window._fundAsk||[];await saveAtomic({[K_ASKED]:true});let funds=FUNDS.slice(),n=0;
  for(const a of ask){const d=X.dip(funds,a.id,a.gap,today(),'Account holds less than is set aside');funds=d.funds;n+=d.dips.length;}
  FUNDS.length=0;funds.forEach(f=>FUNDS.push(f));await saveAtomic({[K_FUNDS]:FUNDS});window._fundAsk=[];try{toastMsg('Allocations now match what is in the bank ✓');render();}catch(_){}
 }
 /* Sinking funds: the overview of all allocated money on top. */
 function overviewHtml(){
  const t=today(),real=FUNDS.filter(f=>!X.isSpend(f)&&!f.archived),sp=FUNDS.filter(X.isSpend);
  const tot=real.reduce((s,f)=>s+(+f.saved||0),0),alerts=real.map(f=>({f,a:X.alertOf(f,t)})).filter(x=>x.a&&(x.a.short||x.a.late));
  const recent=real.flatMap(f=>(f.dips||[]).filter(d=>Math.round((Date.parse(t)-Date.parse(d.date))/864e5)<=60).map(d=>({f,d}))).sort((a,b)=>b.d.date.localeCompare(a.d.date));
  const acctName=id=>{try{return (acctById(id)||{}).name||id;}catch(_){return id;}};
  const byAcct=[...new Set(real.map(f=>f.acct||'savings'))].map(id=>{let bal=null;try{bal=balance(id);}catch(_){}const s=real.filter(f=>(f.acct||'savings')===id).reduce((x,f)=>x+(+f.saved||0),0);return {id,bal,s};});
  let h='<div class="card" style="background:#fff7ec;border-color:#efd9bd"><h2 style="margin:0 0 6px">🐖 All allocated money</h2><div style="font-family:Fredoka,system-ui,sans-serif;font-weight:600;font-size:26px">'+money0(tot)+'</div>'
   +byAcct.map(a=>'<div class="brow"><span>'+e(acctName(a.id))+'<div class="f">'+money0(a.s)+' set aside'+(a.bal!=null?' · bank '+money0(a.bal):'')+'</div></span><span class="r '+(a.bal!=null&&a.bal<a.s-1?'neg':'pos')+'">'+(a.bal!=null?(a.bal<a.s-1?money0(a.s-a.bal)+' short':money0(a.bal-a.s)+' free'):'')+'</span></div>').join('')
   +'<p class="tiny" style="text-transform:none;font-weight:600;margin-top:6px">Money in tagged to a fund is added by itself; an untagged transfer in is shared by each fund\'s weekly amount. Money taken out is taken off (least urgent first).</p>';
  if((window._fundAsk||[]).length)h+='<div class="flag" style="margin-top:8px;background:var(--t-warn);border-color:var(--t-warn-line)"><span class="fi">⚖️</span><div style="flex:1">'+window._fundAsk.map(a=>e(acctName(a.id))+' holds '+money0(a.gap)+' less than your funds say.').join(' ')+' Take it off the least urgent funds so they match the bank?<button class="btn dark" style="margin-top:8px" onclick="fundDipOk()">Yes, match the bank</button></div></div>';
  h+='</div>';
  if(alerts.length)h+='<div class="card" style="background:var(--t-bad);border-color:var(--t-bad-line)"><h2 style="margin:0 0 6px">⚠️ Not on track</h2>'+alerts.map(x=>'<div class="brow" style="display:block"><b>'+e((x.f.emoji||'🪙')+' '+x.f.name)+'</b><div class="f">'+e(x.a.msg)+'</div><div class="f" style="font-weight:700">💡 '+e(x.a.tip)+'</div></div>').join('')+'</div>';
  if(recent.length)h+='<div class="card"><h2 style="margin:0 0 6px">↘️ Taken out lately</h2>'+recent.slice(0,6).map(x=>'<div class="brow"><span>'+e((x.f.emoji||'🪙')+' '+x.f.name)+'<div class="f">'+e(x.d.date)+(x.d.why?' · '+e(String(x.d.why).slice(0,40)):'')+'</div></span><span class="r neg">−'+money0(x.d.amt)+'</span></div>').join('')+'</div>';
  {let P={};try{P=load('fin_fund_spend_v1',{})||{};}catch(_){}const y=+t.slice(0,4),mo=+t.slice(5,7),fy=(mo>=7?y:y-1)+'-07-01';
   const rows=real.filter(f=>P[f.id]).map(f=>{const c=(CATS||[]).find(x=>x.id===P[f.id]);const spent=(TXNS||[]).filter(x=>x&&!x.deleted&&x.cat===P[f.id]&&x.date>=fy&&x.date<=t).reduce((s2,x)=>s2-(+x.amount||0),0);return {f,c,spent};}).filter(r=>r.c);
   if(rows.length)h+='<div class="card"><h2 style="margin:0 0 6px">🧾 Saved vs spent this financial year</h2>'+rows.map(r=>'<div class="brow"><span>'+e((r.f.emoji||'🪙')+' '+r.f.name)+'<div class="f">Spent from '+e((r.c.e||'')+' '+r.c.n)+': '+money0(r.spent)+'</div></span><span class="r">'+money0(r.f.saved)+' saved</span></div>').join('')+'</div>';}
  if(sp.length){const wishJ=(typeof WISH!=='undefined'?WISH:[]).filter(w=>(w.acct||'jspend')==='jspend'&&!w.bought),wj=wishJ.reduce((s,w)=>s+(+w.cost||0),0);
   h+='<div class="card"><h2 style="margin:0 0 6px">💜💙 Spending money</h2>'+sp.map(f=>'<div class="brow"><span>'+e((f.emoji||'')+' '+f.name)+'<div class="f">'+(f.owner==='J'?'J Spendings balance'+(wishJ.length?' · wishlist '+money0(wj)+' ('+wishJ.length+' items)':''):'Sent to M Spendings this financial year')+'</div></span><span class="r">'+money0(f.saved)+'</span></div>').join('')+'</div>';}
  return h;
 }
 function install(){
  const o=window.renderFunds;
  if(typeof o==='function'&&!o._fl){const w=function(){o.apply(this,arguments);const box=document.getElementById('funds');if(box)box.insertAdjacentHTML('afterbegin',overviewHtml());};w._fl=true;window.renderFunds=w;}
  setTimeout(run,2000);window.addEventListener('finance-data-updated',()=>setTimeout(run,1200));
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install);else install();
 Object.assign(window,{fundDipOk,fundLedgerRun:run});
})();

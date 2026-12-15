/* 💎 Wealth: shared maths for the Wealth section (Life Hub) and the "Wealth position" card on Jaimi's Money home.
   Money publishes a snapshot on this device (lh_wealth_snap_v1: balances, loans, debts, investing, kids' payments);
   the Wealth section keeps its own data (wealth_v1: super for Jaimi and Matt, other assets, kids' Kit balances,
   pocket money and goals, monthly history). Matt's Money never shows any of it. Pure logic is tested (module.exports). */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FinWealth=api;})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const round=n=>Math.round((+n||0)*100)/100;
 const KIDS=['Thea','Levi'];
 const kidOf=name=>KIDS.find(k=>new RegExp('\\b'+k+'\\b','i').test(String(name||'')))||null;
 const fyStart=today=>{const y=+today.slice(0,4),m=+today.slice(5,7);return (m>=7?y:y-1)+'-07-01';};
 const latest=list=>(list||[]).filter(x=>x&&x.date&&Number.isFinite(+x.value)).sort((a,b)=>String(a.date).localeCompare(String(b.date))).slice(-1)[0]||null;
 /* Super: latest balance, this year's contributions and costs. entries: [{date,type,amount,note}] */
 function superOf(s,today){
  const e=(s&&s.entries)||[],val=e.filter(x=>x.type==='value').sort((a,b)=>String(a.date).localeCompare(String(b.date))),last=val[val.length-1]||null,fy=fyStart(today);
  const sum=(types,from)=>round(e.filter(x=>types.includes(x.type)&&(!from||x.date>=from)).reduce((t,x)=>t+(+x.amount||0),0));
  const first=val[0]||null,since=first?round(e.filter(x=>x.date>first.date&&['employer','sacrifice','personal'].includes(x.type)).reduce((t,x)=>t+(+x.amount||0),0)):0;
  return {balance:last?round(last.amount):null,asOf:last?last.date:null,inThisYear:sum(['employer','sacrifice','personal'],fy),beforeTaxThisYear:sum(['employer','sacrifice'],fy),costsThisYear:sum(['fee','insurance'],fy),growth:val.length>1?round(last.amount-first.amount-since):null,cap:+((s&&s.cap)||0)};
 }
 /* Where you are at: everything you own minus everything you owe (kids' money is kept separate). */
 function position(snap,w,today){
  snap=snap||{};w=w||{};
  const accts=(snap.accounts||[]).filter(a=>!a.kid);
  const cash=round(accts.filter(a=>a.type!=='loan'&&+a.balance>0).reduce((s,a)=>s+(+a.balance),0));
  const overdrawn=round(accts.filter(a=>a.type!=='loan'&&+a.balance<0).reduce((s,a)=>s-(+a.balance),0));
  const loans=round((snap.loans||[]).reduce((s,l)=>s+(+l.owing||0),0));
  const debts=round((snap.debts||[]).reduce((s,d)=>s+(+d.owing||0),0));
  const inv=snap.invest||{},invest=round((+(snap.holdings&&snap.holdings.worth)||0)+(+(inv.us&&inv.us.worth)||0));
  const sj=superOf(w.super&&w.super.j,today),sm=superOf(w.super&&w.super.m,today),sup=round((sj.balance||0)+(sm.balance||0));
  const other=(w.assets||[]).map(a=>({name:a.name,e:a.e||'🏠',value:(latest(a.entries)||{}).value||0,asOf:(latest(a.entries)||{}).date||null}));
  const otherTotal=round(other.reduce((s,a)=>s+(+a.value||0),0));
  const assets=round(cash+invest+sup+otherTotal),owe=round(loans+debts+overdrawn);
  return {cash,invest,super:{j:sj,m:sm,total:sup},other,otherTotal,assets,loans,debts,overdrawn,owe,net:round(assets-owe),loanList:snap.loans||[],debtList:snap.debts||[]};
 }
 /* A kid: savings accounts from Money, Kit balance typed in, investing, payments in and out, pocket money, goals. */
 function kid(name,snap,w,today){
  snap=snap||{};const k=(w&&w.kids&&w.kids[name])||{},fy=fyStart(today);
  const accts=(snap.accounts||[]).filter(a=>a.kid===name),savings=round(accts.reduce((s,a)=>s+(+a.balance||0),0));
  const kit=latest(k.kit),inv=(snap.invest||{})[name.toLowerCase()]||{};
  const tx=((snap.kidTx||{})[name]||[]).slice().sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  const pocketRe=/pocket|allowance|\bkit\b/i;
  const pocket=tx.filter(t=>t.pocket||(t.from==='parent'&&(pocketRe.test(t.note||'')||(k.pocket&&+k.pocket.amount>0&&Math.abs(Math.abs(+t.amount)-(+k.pocket.amount))<0.01))));
  const pocketFY=round(pocket.filter(t=>t.date>=fy).reduce((s,t)=>s+Math.abs(+t.amount||0),0)),lastPocket=pocket[0]||null;
  const every={weekly:7,fortnightly:14,monthly:31}[(k.pocket&&k.pocket.freq)||'weekly'];
  const late=k.pocket&&+k.pocket.amount>0&&(!lastPocket||(Date.parse(today)-Date.parse(lastPocket.date))/864e5>every+2);
  const inFY=round(tx.filter(t=>t.date>=fy&&t.from!=='parent'&&+t.amount>0).reduce((s,t)=>s+(+t.amount),0)),outFY=round(tx.filter(t=>t.date>=fy&&t.from!=='parent'&&+t.amount<0).reduce((s,t)=>s-(+t.amount),0));
  const worth=+inv.worth||0,total=round(savings+((kit&&+kit.value)||0)+worth);
  const goals=(k.goals||[]).map(g=>{const have=g.type==='investing'?worth:g.type==='kit'?((kit&&+kit.value)||0):g.type==='total'?total:savings;const left=round(Math.max(0,(+g.target||0)-have));const weeks=g.by?Math.max(1,Math.ceil((Date.parse(g.by)-Date.parse(today))/6048e5)):null;return {...g,have:round(have),left,pct:+g.target>0?Math.min(100,Math.round(have/(+g.target)*100)):0,perWeek:weeks&&left>0?round(left/weeks):null,done:left<=0};});
  return {name,accounts:accts,savings,kit:kit?{value:+kit.value,date:kit.date}:null,invest:{worth,putIn:+inv.putIn||0},total,tx,pocket,pocketFY,lastPocket,pocketLate:!!late,pocketSet:k.pocket||null,inFY,outFY,goals};
 }
 /* Money's snapshot: built inside Money from its own data. */
 function snapshot({accts,balance,txns,payoff,debtStatus,holdings,invest,today}){
  const parentIds=new Set((accts||[]).filter(a=>!kidOf(a.name)).map(a=>a.id));
  const accounts=(accts||[]).filter(a=>!a.hidden&&!a.deleted).map(a=>({id:a.id,name:a.name,type:a.type||'spend',emoji:a.emoji||'',balance:round(balance(a.id)),kid:kidOf(a.name)}));
  const loans=accounts.filter(a=>a.type==='loan').map(a=>({name:a.name,owing:round(Math.abs(a.balance))}));
  const debts=(payoff||[]).map(p=>{let s=null;try{s=debtStatus?debtStatus(p):null;}catch(_){}return {name:p.private?'Buy now pay later':p.name,owing:round(s?s.owing:(+p.remaining||0)),private:!!p.private};}).filter(d=>d.owing>0);
  const from=(()=>{const d=new Date(today+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-400);return d.toISOString().slice(0,10);})();
  const kidTx={};(accounts.filter(a=>a.kid)).forEach(a=>{kidTx[a.kid]=kidTx[a.kid]||[];});
  (txns||[]).forEach(t=>{
   if(!t||t.deleted||!t.date||t.date<from)return;
   const a=accounts.find(x=>x.id===t.acct);
   if(a&&a.kid){(kidTx[a.kid]=kidTx[a.kid]||[]).push({date:t.date,amount:round(t.amount),note:String(t.userNote||t.note||'').slice(0,60),acct:a.name,pocket:/pocket|allowance/i.test(t.note||'')});return;}
   const k=kidOf((t.note||'')+' '+(t.userNote||''));
   if(k&&parentIds.has(t.acct)&&+t.amount<0)(kidTx[k]=kidTx[k]||[]).push({date:t.date,amount:round(-t.amount),note:String(t.userNote||t.note||'').slice(0,60),acct:'From '+((accounts.find(x=>x.id===t.acct)||{}).name||''),from:'parent',pocket:/pocket|allowance|\bkit\b/i.test((t.note||'')+' '+(t.userNote||''))});
  });
  return {at:new Date().toISOString(),today,accounts,loans,debts,holdings:holdings||null,invest:invest||{},kidTx};
 }
 return {KIDS,kidOf,superOf,position,kid,snapshot,latest};
});

/* ---------------- Money page: publish, Wealth position card, move super across ---------------- */
(function(){
 if(typeof window==='undefined'||typeof document==='undefined'||typeof FinWealth==='undefined'||!/\/finance\//.test(location.pathname))return;
 const W=window.FinWealth,K_SNAP='lh_wealth_snap_v1',K_W='wealth_v1';
 const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const today=()=>{try{return todayISO();}catch(_){return new Date().toISOString().slice(0,10);}};
 const money0=n=>{try{return AUD0(n);}catch(_){return '$'+Math.round(+n||0);}};
 const wdata=()=>{try{return JSON.parse(localStorage.getItem(K_W)||'null')||{};}catch(_){return {};}};
 const owner=()=>{try{return typeof FIN_PROFILE==='undefined'||FIN_PROFILE==='jaimi';}catch(_){return false;}};
 function build(){
  const t=today();let invest={};
  try{const d=load('fin_invest_trackers_v1',{})||{};['thea','levi','us'].forEach(id=>{const tr=FinInvest.TRACKERS.find(x=>x.id===id),c=(CATS||[]).find(x=>x.fund==null&&String(x.n).toLowerCase()===String(tr.cat).toLowerCase()),fin=c?TXNS.filter(x=>!x.deleted&&x.cat===c.id):[],s=FinInvest.summary(tr,(d[id]||{}).entries,fin,t);invest[id]={worth:s.worth!=null?s.worth:s.putIn,putIn:s.putIn};});}catch(_){}
  let holdings=null;try{const h=invTotals();holdings={worth:+h.val||0,put:+h.inv||0};}catch(_){}
  return W.snapshot({accts:ACCTS,balance:id=>{try{return balance(id);}catch(_){return 0;}},txns:TXNS,payoff:typeof PAYOFF!=='undefined'?PAYOFF:[],debtStatus:typeof FinDebt!=='undefined'?(p=>FinDebt.status(p,TXNS,t)):null,holdings,invest,today:t});
 }
 function publish(){if(!owner())return;try{const s=build(),old=localStorage.getItem(K_SNAP),v=JSON.stringify({...s,at:undefined});if(!old||JSON.stringify({...JSON.parse(old),at:undefined})!==v)localStorage.setItem(K_SNAP,JSON.stringify(s));}catch(_){}}
 /* Super moves to Wealth: anything typed into Money's super trackers goes across once. */
 function moveSuper(){try{if(load('fin_super_moved_v1',false))return;const d=load('fin_invest_trackers_v1',{})||{},w=wdata();w.super=w.super||{};let moved=0;
  [['jsuper','j'],['msuper','m']].forEach(([a,b])=>{const src=d[a];if(src&&(src.entries||[]).length&&!(w.super[b]&&(w.super[b].entries||[]).length)){w.super[b]={entries:src.entries,where:src.where||'',option:src.option||'',cap:src.cap||0};moved++;}});
  if(moved)localStorage.setItem(K_W,JSON.stringify(w));save('fin_super_moved_v1',true);}catch(_){}}
 /* Money home: 💎 Wealth position (Jaimi only). */
 function cardHtml(){
  if(!owner())return '';const p=W.position(build(),wdata(),today());
  return '<section class="fh-wealth" aria-label="Wealth position" style="background:linear-gradient(135deg,#f4efff,#eef7f3);border:1px solid rgba(21,56,77,.12);border-radius:18px;padding:12px 14px;margin:10px 0;cursor:pointer" onclick="openWealth()"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px"><b style="font-size:16px">💎 Wealth position</b><b style="font-family:Fredoka,system-ui,sans-serif;font-size:22px;color:'+(p.net>=0?'#1f7a4f':'#b23a2a')+'">'+money0(p.net)+'</b></div>'
   +'<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:8px;font-size:12px;font-weight:700;text-align:center">'+[['Cash',p.cash],['Invest',p.invest],['Super',p.super.total],['Owe',-p.owe]].map(([l,v])=>'<div style="background:rgba(255,255,255,.7);border-radius:10px;padding:6px 2px"><div style="opacity:.7">'+l+'</div>'+money0(v)+'</div>').join('')+'</div>'
   +(p.super.total?'':'<div style="font-size:12.5px;margin-top:6px;opacity:.8">Add your super in 💎 Wealth to complete the picture ›</div>')+'</section>';
 }
 window.openWealth=function(){try{const p=window.parent;if(p&&typeof p.show==='function'){p.show('wealth');return;}}catch(_){}try{toastMsg('Open 💎 Wealth from the Life Hub menu');}catch(_){}};
 function install(){
  const o=window.render;
  if(typeof o==='function'&&!o._wl){let t=null;const w=function(){const r=o.apply(this,arguments);try{const home=document.querySelector('.fh-afford');if(home&&!document.querySelector('.fh-wealth'))home.insertAdjacentHTML('beforebegin',cardHtml());}catch(_){}clearTimeout(t);t=setTimeout(publish,1200);return r;};w._wl=true;Object.keys(o).forEach(k=>{try{w[k]=o[k];}catch(_){}});window.render=w;}
  setTimeout(()=>{moveSuper();publish();try{render();}catch(_){}},2500);
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install);else install();
 window.wealthPublish=publish;
})();

/* "Changed on two devices": the app picks which copy to keep for each one and says why, and one tap uses every pick.
   Rules, in order: a removed or deleted copy loses; copies that say the same thing are just cleared; the copy with
   your own changes (category you chose, notes, fixed dates or amounts) wins; a posted payment beats a pending one;
   then the newest change wins. When it cannot tell, it keeps the copy on this device and says so.
   Pure logic is tested (module.exports). The screen runs only in Jaimi's Finance page. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FinSyncAdvice=api;})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const META=new Set(['updatedAt','modifiedAt','syncedAt','_v','_t','hash','parentHash','lastSeen','seenAt','importedAt','sourceSeenAt','lastSyncedAt','fetchedAt']);
 const NAMES={cat:'category',categoryOverride:'category you chose',userNote:'your note',dateOverride:'date you fixed',amountOverride:'amount you fixed',acctOverride:'account you fixed',oneOff:'one-off',note:'description',amount:'amount',date:'date',acct:'account',deleted:'deleted',billId:'linked bill',fundId:'linked fund',goalId:'linked goal',name:'name',openBal:'opening balance',sourceBalance:'bank balance',needsReview:'check flag',autoSort:'auto-sort',openDate:'start date',reconciliation:'bank check',openBalWas:'old opening balance',openBalFrom:'opening balance source',openBalSetAt:'when the opening balance was set',pocketSmithAccountId:'bank feed link',pocketSmithBalanceAsAt:'bank balance date',pocketSmithSyncedAt:'last bank sync'};
 const USER=['categoryOverride','userNote','dateOverride','amountOverride','acctOverride','oneOff','billId','fundId','goalId','split','catOnce','reconciled'];
 const same=(a,b)=>JSON.stringify(a===undefined?null:a)===JSON.stringify(b===undefined?null:b);
 function changed(a,b){return [...new Set([...Object.keys(a||{}),...Object.keys(b||{})])].filter(k=>!META.has(k)&&!same(a&&a[k],b&&b[k]));}
 const has=v=>v!=null&&v!==false&&v!=='';
 function mine(r,keys){return USER.filter(k=>keys.includes(k)&&has(r[k])).concat(keys.includes('cat')&&r.categoryOverride&&r.cat!=='other'?['cat']:[]).concat(keys.includes('autoSort')&&r.autoSort&&r.autoSort.checked?['autoSort']:[]);}
 const when=r=>{if(!r)return 0;let m=0;for(const k of ['updatedAt','editedAt','modifiedAt','checkedAt','at'])m=Math.max(m,Date.parse(r[k])||(+r[k]>1e11?+r[k]:0)||0);if(r.autoSort&&r.autoSort.checkedAt)m=Math.max(m,Date.parse(r.autoSort.checkedAt)||+r.autoSort.checkedAt||0);return m;};
 const pending=r=>/pending/i.test((r&&r.sourceStatus)||'');
 const QUIET=new Set(['editedAt','checkedAt','at','autoSort','needsReview','sourceChanged','ruleApplied','createdAt','pocketSmithAccountId','pocketSmithBalanceAsAt','pocketSmithSyncedAt','openBalWas','openBalFrom','openBalSetAt','reconciliation']);
 const list=a=>[...new Set(a.filter(k=>!QUIET.has(k)).map(k=>NAMES[k]||k))].join(', ')||'small details';
 function advise(c,current){
  const alt=c&&c.alternative;
  if(!current)return {pick:'current',sure:true,kind:'gone',why:'This one has been removed since. Nothing to choose.'};
  if(!alt)return {pick:'current',sure:true,kind:'gone',why:'There is no other copy.'};
  if(alt.deleted&&!current.deleted)return {pick:'current',sure:true,kind:'keep',why:'The other copy was deleted. Keep this one.'};
  if(current.deleted&&!alt.deleted)return {pick:'current',sure:true,kind:'keep',why:'You deleted it on one device. It stays deleted.'};
  const keys=changed(current,alt);
  if(!keys.length)return {pick:'current',sure:true,kind:'same',why:'Both copies say the same thing. Safe to clear.',keys};
  const mc=mine(current,keys),ma=mine(alt,keys);
  if(ma.length>mc.length)return {pick:'alternative',sure:true,kind:'yours',why:'The other copy has your changes ('+list(ma)+'). Use it.',keys};
  if(mc.length>ma.length)return {pick:'current',sure:true,kind:'yours',why:'This copy has your changes ('+list(mc)+'). Keep it.',keys};
  if(pending(current)&&!pending(alt))return {pick:'alternative',sure:true,kind:'bank',why:'The other copy is the cleared bank payment. This one was still pending.',keys};
  if(pending(alt)&&!pending(current))return {pick:'current',sure:true,kind:'bank',why:'This copy is the cleared bank payment. The other was still pending.',keys};
  const bd=r=>String((r.sourceBalance&&r.sourceBalance.date)||r.pocketSmithBalanceAsAt||r.pocketSmithSyncedAt||'').slice(0,10);
  if(keys.some(k=>/sourceBalance|pocketSmith|openBal|openDate|reconciliation/.test(k))&&bd(current)!==bd(alt)){
   const newer=bd(alt)>bd(current)?'alternative':'current',d=newer==='current'?bd(current):bd(alt);
   return {pick:newer,sure:true,kind:'bank',why:(newer==='current'?'This copy':'The other copy')+' has the newest bank balance'+(d?' ('+d+')':'')+' and your latest start date. '+(newer==='current'?'Keep it.':'Use it.'),keys};
  }
  const sa=current.sourceBalance&&alt.sourceBalance?[current.sourceBalance.date,alt.sourceBalance.date]:null;
  if(sa&&sa[0]!==sa[1])return sa[1]>sa[0]?{pick:'alternative',sure:true,kind:'bank',why:'The other copy has the newer bank balance.',keys}:{pick:'current',sure:true,kind:'bank',why:'This copy has the newer bank balance.',keys};
  const tc=when(current),ta=when(alt);
  if(ta>tc)return {pick:'alternative',sure:false,kind:'newer',why:'The other copy was changed more recently ('+list(keys)+').',keys};
  if(tc>ta)return {pick:'current',sure:false,kind:'newer',why:'This copy was changed more recently ('+list(keys)+').',keys};
  return {pick:'current',sure:false,kind:'unsure',why:'Both look fine ('+list(keys)+' differ). Keeping the copy on this device.',keys};
 }
 function summary(items){const n={same:0,gone:0,yours:0,bank:0,newer:0,unsure:0,keep:0,alternative:0};for(const x of items){n[x.advice.kind]=(n[x.advice.kind]||0)+1;if(x.advice.pick==='alternative')n.alternative++;}return n;}
 /* Apply picks. picks: Map conflictId -> 'current'|'alternative'. Returns the changed stores plus resolutions. */
 function apply(conflicts,stores,picks,at){
  const out={},resolved=[],left=[];
  for(const c of conflicts||[]){
   const pick=picks.get(c.conflictId);if(!pick){left.push(c);continue;}
   const key=c.key;
   if(pick==='alternative'&&c.alternative&&String(c.alternative.id)===String(c.id)&&Array.isArray(out[key]||stores[key])){
    const rows=out[key]||stores[key];if(!rows.some(r=>String(r.id)===String(c.id))){left.push(c);continue;}
    out[key]=rows.map(r=>String(r.id)===String(c.id)?c.alternative:r);
   }
   resolved.push({id:c.conflictId,resolvedAt:at||Date.now()});
  }
  return {stores:out,resolved,left};
 }
 return {advise,changed,summary,apply,NAMES};
});

/* ---------------- Screen (Finance page only) ---------------- */
(function(){
 if(typeof window==='undefined'||typeof document==='undefined'||typeof FinSyncAdvice==='undefined')return;
 const A=window.FinSyncAdvice,KC='lifehub_finance_sync_conflicts',KR='fin_sync_resolutions_v1';
 const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const $$=id=>document.getElementById(id);
 const money=n=>{try{return AUD(n);}catch(_){return '$'+(+n||0).toFixed(2);}};
 const allowed=k=>String(k||'').startsWith('fin_')&&k!=='fin_private_debt_lock_v1';
 function rowsFor(key){try{if(key===K_TXNS)return TXNS;if(key===K_ACCTS)return ACCTS;}catch(_){}const v=load(key,null);return Array.isArray(v)?v:null;}
 const overrides=new Map();
 function items(){
  return (load(KC,[])||[]).map(c=>{const key=c.key||K_TXNS,rows=rowsFor(key),cur=Array.isArray(rows)?rows.find(r=>String(r.id)===String(c.id))||null:null;const advice=allowed(key)?A.advise({...c,key},cur):{pick:'current',sure:false,kind:'unsure',why:'This one needs your private recovery backup. Leave it for now.',manual:true};return {c:{...c,key},cur,advice,snap:JSON.stringify(cur)};});
 }
 const show=v=>{if(v==null||v==='')return '—';if(typeof v==='number')return String(v);if(typeof v==='object')return v.date?v.date+' '+(v.amount!=null?money(v.amount):''):'…';return String(v).slice(0,40);};
 function catName(id){try{const c=catOf(id);return c?(c.e||'')+' '+c.n:id;}catch(_){return id;}}
 function diffLine(x){
  const ks=(x.advice.keys||[]).filter(k=>!['autoSort','needsReview','sourceChanged','ruleApplied','editedAt','checkedAt','at','createdAt','pocketSmithAccountId','pocketSmithBalanceAsAt','pocketSmithSyncedAt','openBalWas','openBalFrom','openBalSetAt','reconciliation'].includes(k)).slice(0,3);if(!ks.length)return '';
  return ks.map(k=>{const f=k==='cat'?catName:show;return '<small style="display:block">'+e(A.NAMES[k]||k)+': '+e(f(x.cur&&x.cur[k]))+' (this device) · '+e(f(x.c.alternative&&x.c.alternative[k]))+' (other)</small>';}).join('');
 }
 function row(x,i){
  const r=x.cur||x.c.alternative||{},pick=overrides.get(x.c.conflictId)||x.advice.pick;
  return '<div class="fx-row" style="display:block"><b>'+e(r.note||r.name||'Saved record')+'</b>'+(r.amount!=null?' · '+money(+r.amount):'')+(r.date?' · '+e(r.date):'')
   +'<small style="display:block;margin-top:3px">👉 '+e(x.advice.why)+'</small>'+diffLine(x)
   +(x.advice.manual?'':'<div class="fx-chips" style="margin-top:6px" data-sync-row="'+i+'"><button type="button" class="fx-chip'+(pick==='current'?' on':'')+'" data-pick="current" onclick="syncPick('+i+',\'current\',this)">'+(pick==='current'?'✓ ':'')+'Keep this device</button><button type="button" class="fx-chip'+(pick==='alternative'?' on':'')+'" data-pick="alternative" onclick="syncPick('+i+',\'alternative\',this)">'+(pick==='alternative'?'✓ ':'')+'Use other copy</button></div>')+'</div>';
 }
 let last=[];
 function syncAdviceOpen(){
  last=items();const n=A.summary(last.map(x=>x.advice&&x)),look=last.filter(x=>!x.advice.sure&&!x.advice.manual),easy=last.filter(x=>x.advice.sure),manual=last.filter(x=>x.advice.manual);
  let h='<button class="close" onclick="closeSheet()">✕</button>'+(typeof fixOpen==='function'?'<button class="fx-back" onclick="fixOpen()">‹ Fix my numbers</button>':'')+'<h2>🔀 Changed on two devices</h2>';
  if(!last.length){h+='<p class="fx-done">✅ Nothing to choose. Every record matches on your devices.</p>';$$('sheet').innerHTML=h;openSheet();return;}
  h+='<p>Your phone and computer both changed these before they synced. Both copies are kept. <b>I have picked which to keep for each one.</b></p>';
  h+='<div class="dp-good" style="background:var(--t-good,#e3f4ea);border-radius:12px;padding:10px 12px;margin:8px 0;font-size:14px;line-height:1.6">'
   +(n.same?'✅ Same in both, just cleared: <b>'+n.same+'</b><br>':'')
   +(n.yours?'✍️ Keep the copy with your changes: <b>'+n.yours+'</b><br>':'')
   +(n.bank?'🏦 Keep the newest bank details: <b>'+n.bank+'</b><br>':'')
   +((n.gone||0)+(n.keep||0)?'🗑️ Deleted or removed: <b>'+((n.gone||0)+(n.keep||0))+'</b><br>':'')
   +(look.length?'🤔 Judgement calls (I picked the newest): <b>'+look.length+'</b>. Have a quick look below.':'')+'</div>';
  const usable=last.filter(x=>!x.advice.manual).length;
  if(usable)h+='<button class="btn dark" style="display:block;width:100%;padding:14px;font-size:1.05em" onclick="syncApplyAll()">✅ Use all my picks ('+usable+')</button><p class="fx-small" style="text-align:center;margin:6px 0 0">The other copies stay in your recovery backup.</p>';
  if(look.length)h+='<details class="fx-group" open><summary><span class="fx-shop">🤔 Have a quick look ('+look.length+')</span></summary><div class="fx-rows">'+look.map(x=>row(x,last.indexOf(x))).join('')+'</div></details>';
  if(easy.length)h+='<details class="fx-group"><summary><span class="fx-shop">✅ Easy ones ('+easy.length+')</span></summary><div class="fx-rows">'+easy.slice(0,150).map(x=>row(x,last.indexOf(x))).join('')+'</div></details>';
  if(manual.length)h+='<details class="fx-group"><summary><span class="fx-shop">🔐 Leave for now ('+manual.length+')</span></summary><div class="fx-rows">'+manual.map(x=>row(x,last.indexOf(x))).join('')+'</div></details>';
  $$('sheet').innerHTML=h;openSheet();
 }
 function syncPick(i,pick,btn){const x=last[i];if(!x)return;overrides.set(x.c.conflictId,pick);
  const row=btn&&btn.parentNode;if(row)row.querySelectorAll('button[data-pick]').forEach(b=>{const on=b.dataset.pick===pick;b.classList.toggle('on',on);b.textContent=(on?'✓ ':'')+(b.dataset.pick==='current'?'Keep this device':'Use other copy');});
  toastMsg(pick==='current'?'Will keep this device ✓':'Will use the other copy ✓');}
 async function syncApplyAll(){
  const now=items(),before=new Map(last.map(x=>[x.c.conflictId,x.snap])),picks=new Map();
  for(const x of now){if(x.advice.manual)continue;if(!before.has(x.c.conflictId)||before.get(x.c.conflictId)!==x.snap)continue;picks.set(x.c.conflictId,overrides.get(x.c.conflictId)||x.advice.pick);}
  if(!picks.size){toastMsg('These changed while you were looking. Check again.');syncAdviceOpen();return;}
  const conflicts=load(KC,[])||[],stores={};
  for(const c of conflicts){const k=c.key||K_TXNS;if(!(k in stores))stores[k]=rowsFor(k);}
  const r=A.apply(conflicts.map(c=>({...c,key:c.key||K_TXNS})),stores,picks,Date.now());
  const done=(load(KR,[])||[]).concat(r.resolved),write={[KC]:r.left,[KR]:done};
  Object.entries(r.stores).forEach(([k,v])=>{write[k]=v;});
  try{await saveAtomic(write);}catch(_){toastMsg('Could not save. Nothing changed.');return;}
  let reload=false;
  Object.entries(r.stores).forEach(([k,v])=>{try{if(k===K_TXNS){TXNS.length=0;v.forEach(t=>TXNS.push(t));}else if(k===K_ACCTS){ACCTS.length=0;v.forEach(t=>ACCTS.push(t));}else reload=true;}catch(_){reload=true;}});
  overrides.clear();toastMsg('Sorted '+r.resolved.length+' ✓');
  if(reload){location.reload();return;}
  try{render();}catch(_){}syncAdviceOpen();
 }
 /* Sure picks are used straight away (Finance opening, and after every sync), so only real judgement calls wait for you. */
 let auto=false;
 async function syncAutoResolve(){
  if(auto||typeof K_TXNS==='undefined'||typeof saveAtomic!=='function')return 0;auto=true;
  try{
   const all=items(),sure=all.filter(x=>x.advice.sure&&!x.advice.manual);if(!sure.length)return 0;
   const picks=new Map(sure.map(x=>[x.c.conflictId,x.advice.pick])),conflicts=load(KC,[])||[],stores={};
   for(const c of conflicts){const k=c.key||K_TXNS;if(!(k in stores))stores[k]=rowsFor(k);}
   const r=A.apply(conflicts.map(c=>({...c,key:c.key||K_TXNS})),stores,picks,Date.now());if(!r.resolved.length)return 0;
   const write={[KC]:r.left,[KR]:(load(KR,[])||[]).concat(r.resolved)};Object.entries(r.stores).forEach(([k,v])=>{write[k]=v;});
   await saveAtomic(write);
   Object.entries(r.stores).forEach(([k,v])=>{try{if(k===K_TXNS){TXNS.length=0;v.forEach(t=>TXNS.push(t));}else if(k===K_ACCTS){ACCTS.length=0;v.forEach(t=>ACCTS.push(t));}}catch(_){}});
   try{toastMsg('Sorted '+r.resolved.length+' copies from your two devices ✓');}catch(_){}
   try{render();}catch(_){}
   return r.resolved.length;
  }catch(_){return 0;}finally{auto=false;}
 }
 if(/\/finance\//.test(location.pathname)){
  const go=()=>setTimeout(syncAutoResolve,1500);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go();
  window.addEventListener('finance-data-updated',()=>setTimeout(syncAutoResolve,800));
 }
 Object.assign(window,{syncAdviceOpen,syncPick,syncApplyAll,syncAutoResolve});
})();

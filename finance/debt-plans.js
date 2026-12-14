/* Buy now pay later & loans: Zip, Latitude, Pay in 4 and the Kubota loan, each shown like a home loan:
   what is owing, what you bought, what you repay, interest and fees, and when it is paid off. Each has its own category.
   Plans are the existing fin_payoff list (PAYOFF) with a few extra fields: kind, purchases, cat, asOf, autoFile.
   Pure logic is tested (module.exports). The screens run only in Jaimi's Finance page. Private plans stay behind the private lock. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FinDebt=api;})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const round=n=>Math.round((+n||0)*100)/100;
 const PER={wk:52,weekly:52,fortnight:26,fortnightly:26,mo:12,monthly:12};
 const DAYS={wk:7,weekly:7,fortnight:14,fortnightly:14};
 const WORD={wk:'week',weekly:'week',fortnight:'fortnight',fortnightly:'fortnight',mo:'month',monthly:'month'};
 const live=t=>t&&!t.deleted;
 const iso=d=>d.toISOString().slice(0,10);
 function addPeriod(date,freq,n){const d=new Date(String(date).slice(0,10)+'T00:00:00Z');if(isNaN(d))return null;if(DAYS[freq])d.setUTCDate(d.getUTCDate()+DAYS[freq]*n);else d.setUTCMonth(d.getUTCMonth()+n);return iso(d);}
 function daysBetween(a,b){return Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/864e5);}
 function kindOf(p){
  if(p&&p.kind)return p.kind;
  const s=((p&&p.name)||'')+' '+((p&&p.provider)||'');
  if(/pay ?in ?4|afterpay|pay in four/i.test(s))return 'pay4';
  if(/zip|latitude|humm|klarna|openpay|bnpl/i.test(s))return 'bnpl';
  return 'loan';
 }
 function emojiOf(p){if(p&&p.emoji)return p.emoji;const s=((p&&p.name)||'')+' '+((p&&p.provider)||'');if(/kubota|mower|tractor/i.test(s))return '🚜';const k=kindOf(p);return k==='pay4'?'🛍️':k==='bnpl'?'💳':'🏦';}
 const catId=p=>'debt_'+String(p.id).replace(/[^a-zA-Z0-9_]/g,'');
 /* Words that find this plan's payments in the bank feed. */
 function matcher(p){
  if(p&&p.match)try{return new RegExp(p.match,'i');}catch(_){return null;}
  const s=(((p&&p.provider)||'')+' '+((p&&p.name)||'')).toLowerCase();
  if(/pay ?in ?4/.test(s))return /pay ?in ?4|payin4|afterpay/i;
  if(/afterpay/.test(s))return /afterpay/i;
  if(/zip/.test(s))return /\bzip ?(pay|money|co)?\b/i;
  if(/latitude/.test(s))return /latitude/i;
  if(/kubota/.test(s))return /kubota/i;
  const w=s.split(/[^a-z0-9]+/).filter(x=>x.length>=4&&!/^(loan|plan|equipment|repay|repayment|repayments|interest|free|account)$/.test(x));
  return w.length?new RegExp('\\b('+w.map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')\\b','i'):null;
 }
 /* Payoff from a balance: interest each period, fees each period, then the repayment. */
 function payoff(o){
  const bal0=round(o.balance),per=PER[o.freq]||26,repay=+o.repay||0,r=(+o.rate||0)/100/per,feePer=(+o.fee||0)*(PER[o.feeFreq||'monthly']||12)/per;
  if(bal0<=0)return {done:true,periods:0,end:o.from||null,interest:0,fees:0,total:0};
  if(repay<=0)return {never:true,why:'norepay'};
  if(repay<=bal0*r+feePer+0.004)return {never:true,why:'toosmall',needs:round(bal0*r+feePer+0.01)};
  let bal=bal0,n=0,interest=0,fees=0;
  while(bal>0.004&&n<2000){const i=bal*r;interest+=i;fees+=feePer;bal=bal+i+feePer-repay;n++;}
  if(bal>0.004)return {never:true,why:'toolong'};
  return {periods:n,end:addPeriod(o.from,o.freq,n),interest:round(interest),fees:round(fees),total:round(bal0+interest+fees),done:false};
 }
 /* Pay in 4: the first payment is on the day you buy, then every fortnight. */
 function instalments(pu){
  const n=Math.max(1,Math.round(+pu.count||4)),freq=pu.freq||'fortnight',each=round((+pu.amount||0)/n);
  return Array.from({length:n},(_,i)=>({date:addPeriod(pu.date,freq,i),amount:i===n-1?round((+pu.amount||0)-each*(n-1)):each}));
 }
 function pay4Status(pu,today){
  const ins=instalments(pu),left=ins.filter(x=>x.date>today);
  return {left:round(left.reduce((s,x)=>s+x.amount,0)),count:left.length,of:ins.length,next:left[0]||null,end:ins[ins.length-1].date,each:ins[0].amount};
 }
 /* Repayments that left the bank in this plan's category, after a date. */
 function repaid(txns,cat,since){
  const rows=(txns||[]).filter(t=>live(t)&&t.cat===cat&&+t.amount<0&&(!since||String(t.date)>since));
  return {total:round(rows.reduce((s,t)=>s-(+t.amount||0),0)),rows:rows.sort((a,b)=>String(b.date).localeCompare(String(a.date)))};
 }
 /* What you typically repay, from the last 8 weeks of repayments. */
 function usualRepay(txns,cat,today,freq){
  const from=addPeriod(today,'wk',-8),r=repaid(txns,cat,from);if(!r.rows.length)return 0;
  return round(r.total/8*52/(PER[freq]||26));
 }
 function status(p,txns,today){
  const kind=kindOf(p),cat=p.cat||catId(p),freq=p.freq||'fortnight',purchases=(p.purchases||[]).slice().sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  if(kind==='pay4'){
   const rows=purchases.map(pu=>({...pu,...pay4Status(pu,today)})),active=rows.filter(x=>x.left>0);
   const owing=round(active.reduce((s,x)=>s+x.left,0)),nexts=active.map(x=>x.next).filter(Boolean).sort((a,b)=>a.date.localeCompare(b.date));
   const next=nexts.length?{date:nexts[0].date,amount:round(nexts.filter(x=>x.date===nexts[0].date).reduce((s,x)=>s+x.amount,0))}:null;
   const end=active.reduce((m,x)=>x.end>m?x.end:m,'');
   const fortnight=round(active.reduce((s,x)=>s+x.each,0));
   return {kind,cat,owing,purchases:rows,next,end:end||null,repay:fortnight,freq:'fortnight',interest:0,fees:0,never:false,estimate:false};
  }
  const asOf=String(p.asOf||p.updatedAt||p.added||today).slice(0,10);
  const after=x=>String(x.date)>asOf||(String(x.date)===asOf&&!!x.addedAt&&(!p.asOfAt||String(x.addedAt)>String(p.asOfAt)));
  const bought=round(purchases.filter(after).reduce((s,x)=>s+(+x.amount||0),0));
  const r=repaid(txns,cat,asOf);
  const feesSince=round((+p.feeAmount||0)*Math.max(0,Math.floor(daysBetween(asOf,today)/(DAYS[p.feeFreq]||30.44))));
  const owing=Math.max(0,round((+p.remaining||0)+bought+feesSince-r.total));
  const usual=usualRepay(txns,cat,today,freq),repay=+p.perPay||usual;
  const po=payoff({balance:owing,repay,freq,rate:p.interestRate,fee:p.feeAmount,feeFreq:p.feeFreq,from:today});
  // What you bought, oldest paid off first (an estimate: providers usually clear the oldest or the one whose interest-free time ends first).
  const totalBought=purchases.reduce((s,x)=>s+(+x.amount||0),0);let paid=Math.max(0,totalBought-owing),cum=0;
  const per=PER[freq]||26;
  const rows=purchases.map(pu=>{
   const amt=+pu.amount||0,cleared=Math.min(amt,paid);paid-=cleared;const left=round(amt-cleared);cum+=left;
   const at=repay>0&&left>0?addPeriod(today,freq,Math.ceil(cum/repay)):null;
   let warn=null;
   if(left>0&&pu.freeUntil&&pu.freeUntil>today){const periods=Math.max(1,Math.floor(daysBetween(today,pu.freeUntil)/(365/per)));const need=round(left/periods);if(!at||at>pu.freeUntil)warn={need,by:pu.freeUntil};}
   else if(left>0&&pu.freeUntil&&pu.freeUntil<=today)warn={late:true,by:pu.freeUntil};
   return {...pu,left,clearBy:at,warn};
  });
  const unknown=!(+p.remaining)&&!purchases.length&&!r.total;
  return {kind,cat,owing,asOf,unknown,repaidSince:r.total,boughtSince:bought,feesSince,repay,usual,usingUsual:!(+p.perPay)&&usual>0,freq,
   end:po.never||po.done?null:po.end,never:!!po.never,neverWhy:po.why||null,needs:po.needs||null,interest:po.interest||0,fees:po.fees||0,purchases:rows,recent:r.rows.slice(0,6),estimate:true,stale:daysBetween(asOf,today)>35};
 }
 /* One category per plan, in the Loans section. Returns the custom list with any missing ones added. */
 function ensureCats(plans,custom){
  const out=(custom||[]).slice(),ids=new Set(out.map(c=>c.id));let added=0;
  for(const p of plans||[]){const id=p.cat||catId(p);if(ids.has(id))continue;ids.add(id);added++;out.push({id,n:String(p.name||'Plan').slice(0,40),e:emojiOf(p),g:'loans',debt:p.id});}
  return {custom:out,added};
 }
 /* Bank payments that belong to a plan: they name the provider and sit somewhere general. Never touches money in or transfers. */
 const MOVABLE=new Set(['other','bnpl','loan','shopping','personal']);
 function matches(p,txns,opts){
  const re=matcher(p),cat=p.cat||catId(p);if(!re)return [];
  const any=opts&&opts.any;
  return (txns||[]).filter(t=>live(t)&&+t.amount<0&&t.cat!==cat&&re.test(t.note||'')&&!/^(transfer|income|refund)$/.test(t.cat)&&(any||MOVABLE.has(t.cat))&&(any||!t.categoryOverride||t.ruleApplied||t.cat==='bnpl'||t.cat==='loan'));
 }
 /* Files new payments into each plan's own category (for plans set up with autoFile). */
 function autoFile(plans,txns){
  let changed=0;const map=new Map();
  for(const p of plans||[]){if(!p.autoFile)continue;const cat=p.cat||catId(p);for(const t of matches(p,txns))if(!map.has(t.id))map.set(t.id,cat);}
  const out=(txns||[]).map(t=>{const c=map.get(t.id);if(!c)return t;changed++;return {...t,cat:c,categoryOverride:true,ruleApplied:true,debtFiled:true};});
  return {txns:out,changed};
 }
 function totals(list){
  return {owing:round(list.reduce((s,x)=>s+(x.owing||0),0)),
   perFortnight:round(list.reduce((s,x)=>s+(x.repay||0)*(PER[x.freq]||26)/26,0)),
   costYear:round(list.reduce((s,x)=>s+(x.never?0:(x.interest+x.fees)),0))};
 }
 const word=f=>WORD[f]||'fortnight';
 return {PER,addPeriod,kindOf,emojiOf,catId,matcher,payoff,instalments,pay4Status,repaid,usualRepay,status,ensureCats,matches,autoFile,totals,word};
});

/* ---------------- Screens (Finance page only) ---------------- */
(function(){
 if(typeof window==='undefined'||typeof document==='undefined'||typeof FinDebt==='undefined')return;
 const D=window.FinDebt;
 const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const $$=id=>document.getElementById(id);
 const today=()=>{try{return todayISO();}catch(_){return new Date().toISOString().slice(0,10);}};
 const money=n=>{try{return AUD(n);}catch(_){return '$'+(+n||0).toFixed(2);}};
 const money0=n=>{try{return AUD0(n);}catch(_){return '$'+Math.round(+n||0);}};
 const day=d=>{if(!d)return '';const x=new Date(d+'T00:00:00');return x.toLocaleDateString('en-AU',{weekday:'short',day:'numeric',month:'short'});};
 const mon=d=>{if(!d)return '';const x=new Date(d+'T00:00:00');return x.toLocaleDateString('en-AU',{month:'short',year:'numeric'});};
 const plans=()=>{try{return PAYOFF;}catch(_){return [];}};
 const unlocked=()=>{try{return !!privateDebtUnlocked;}catch(_){return false;}};
 const txns=()=>{try{return TXNS;}catch(_){return [];}};
 async function savePlans(extra){await saveAtomic(Object.assign({[K_PAYOFF]:PAYOFF},extra||{}));}
 const css=`.dp-card{background:var(--card,#fff);border:1px solid var(--line,#eadfce);border-radius:16px;padding:14px;margin:10px 0}
 .dp-top{display:flex;align-items:center;gap:10px}.dp-em{font-size:26px}.dp-nm{font-weight:700;flex:1}.dp-big{font-family:'Fredoka',system-ui,sans-serif;font-weight:600;font-size:22px}
 .dp-line{font-size:13px;color:var(--ink-faint,#6b6157);margin-top:6px;line-height:1.45}.dp-warn{background:var(--t-bad,#fde4df);border-radius:10px;padding:8px 10px;margin-top:8px;font-size:13px}
 .dp-good{background:var(--t-good,#e3f4ea);border-radius:10px;padding:8px 10px;margin-top:8px;font-size:13px}
 .dp-stats{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin:12px 0}.dp-stat{background:var(--t-bad2,#fbeee8);border-radius:12px;padding:10px;text-align:center}.dp-stat b{display:block;font-size:17px}.dp-stat span{font-size:11px;color:var(--ink-faint,#6b6157)}
 .dp-pu{display:flex;gap:8px;align-items:flex-start;padding:9px 0;border-top:1px solid var(--line,#eadfce)}.dp-pu div{flex:1}.dp-pu small{display:block;color:var(--ink-faint,#6b6157)}
 .dp-x{border:0;background:transparent;color:var(--ink-faint,#6b6157);font-size:16px;cursor:pointer}
 .dp-form label{display:block;font-size:13px;font-weight:600;margin-top:8px}.dp-form input,.dp-form select{width:100%;padding:10px;border-radius:10px;border:1px solid var(--line,#eadfce);font:inherit;margin-top:4px;box-sizing:border-box}
 .dp-row2{display:grid;grid-template-columns:1fr 1fr;gap:8px}.dp-btns{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}.dp-btns .btn{flex:1}
 .dp-entry{display:block;width:100%;text-align:left;cursor:pointer}`;
 if(!$$('dp-css')){const s=document.createElement('style');s.id='dp-css';s.textContent=css;document.head.appendChild(s);}

 function visible(){return plans().filter(p=>!p.private||unlocked());}
 function cardHtml(p,s){
  const k=s.kind,paidPct=p.total?Math.max(0,Math.min(100,Math.round(((+p.total||0)-s.owing)/(+p.total||1)*100))):null;
  let line='';
  if(k==='pay4')line=s.owing>0?(s.next?'📅 Next '+money(s.next.amount)+' on '+day(s.next.date)+' · all paid by '+day(s.end):''):'✅ Nothing owing';
  else if(s.unknown)line='✏️ Add what is still owing to see the payoff date.';
  else if(s.owing<=0)line='✅ Paid off';
  else if(s.never)line=s.neverWhy==='norepay'?'Add the repayment to see when it is paid off.':'⚠️ At '+money(s.repay)+' a '+D.word(s.freq)+' this never gets paid off.';
  else line='Repaying '+money(s.repay)+' a '+D.word(s.freq)+(s.usingUsual?' (what you paid lately)':'')+' → paid off <b>'+mon(s.end)+'</b>'+((s.interest+s.fees)>0?' · '+money0(s.interest+s.fees)+' in interest & fees to go':' · no interest');
  return '<button class="dp-card dp-entry" onclick="debtPlan(\''+e(p.id)+'\')"><div class="dp-top"><span class="dp-em">'+e(D.emojiOf(p))+'</span><span class="dp-nm">'+e(p.name)+(p.private?' 🔒':'')+'</span><span class="dp-big">'+money(s.owing)+'</span></div>'
   +(paidPct!=null&&k!=='pay4'?'<div class="bar" style="margin-top:10px"><i style="width:'+paidPct+'%;background:var(--mint)"></i></div>':'')
   +'<div class="dp-line">'+line+'</div>'
   +(s.purchases.length?'<div class="dp-line">🛍️ '+s.purchases.filter(x=>x.left>0).length+' purchase'+(s.purchases.filter(x=>x.left>0).length===1?'':'s')+' still being paid</div>':'')
   +(s.estimate&&s.stale&&s.owing>0?'<div class="dp-line">⏰ Balance last checked '+day(s.asOf)+'. Update it from the '+e(p.provider||p.name)+' app.</div>':'')+'</button>';
 }
 function needsSetup(){const c=(typeof CUSTOM_CATS!=='undefined'?CUSTOM_CATS:[]);const want=[/zip/i,/latitude/i,/pay ?in ?4/i,/kubota/i];return want.some(re=>!plans().some(p=>re.test(p.name+' '+(p.provider||''))))||plans().some(p=>!c.some(x=>x.id===(p.cat||D.catId(p))));}
 function debtOpen(){
  const t=today(),vis=visible(),st=vis.map(p=>({p,s:D.status(p,txns(),t)})),tot=D.totals(st.map(x=>x.s)),locked=plans().filter(p=>p.private&&!unlocked());
  let h='<button class="close" onclick="closeSheet()">✕</button><h2>💳 Buy now pay later & loans</h2><p class="dp-line" style="font-size:14px">Each one works like your home loans: what is owing, what you bought, what you repay and when it is paid off. Each has its own category, so its payments are easy to find.</p>';
  if(needsSetup())h+='<button class="btn dark" style="width:100%;margin:6px 0" onclick="debtSetup()">✨ Set up Zip, Latitude, Pay in 4 & Kubota</button>';
  h+='<div class="dp-stats"><div class="dp-stat"><b>'+money0(tot.owing)+'</b><span>Owing'+(locked.length?' (unlocked ones)':'')+'</span></div><div class="dp-stat"><b>'+money0(tot.perFortnight)+'</b><span>Repaying a fortnight</span></div><div class="dp-stat"><b>'+money0(tot.costYear)+'</b><span>Interest & fees to go</span></div></div>';
  h+=st.sort((a,b)=>b.s.owing-a.s.owing).map(x=>cardHtml(x.p,x.s)).join('');
  if(locked.length)h+='<button class="dp-card dp-entry" onclick="debtUnlock()"><div class="dp-top"><span class="dp-em">🔒</span><span class="dp-nm">'+locked.length+' private plan'+(locked.length===1?'':'s')+'</span><span>Unlock ›</span></div><div class="dp-line">Uses your private password. They lock again when the page reloads.</div></button>';
  h+='<button class="btn ghost" style="width:100%;margin-top:8px" onclick="debtEdit(\'\')">＋ Add a plan or loan</button>';
  $$('sheet').innerHTML=h;openSheet();
 }
 function debtUnlock(){window._debtWantUnlock=true;if(typeof openPrivateDebtGate==='function')openPrivateDebtGate();}

 function debtPlan(id){
  const p=plans().find(x=>String(x.id)===String(id));if(!p)return debtOpen();
  if(p.private&&!unlocked())return debtUnlock();
  const t=today(),s=D.status(p,txns(),t),k=s.kind,more=D.matches(p,txns(),{any:true});
  let h='<button class="close" onclick="closeSheet()">✕</button><button class="fx-back" onclick="debtOpen()">‹ Buy now pay later & loans</button><h2>'+e(D.emojiOf(p))+' '+e(p.name)+'</h2>';
  h+='<div class="dp-stats"><div class="dp-stat"><b>'+money(s.owing)+'</b><span>'+(s.estimate?'Owing (estimate)':'Owing')+'</span></div><div class="dp-stat"><b>'+(s.repay?money(s.repay):'—')+'</b><span>A '+D.word(s.freq)+'</span></div><div class="dp-stat"><b>'+(s.unknown?'—':k==='pay4'?(s.end?mon(s.end):'—'):s.end?mon(s.end):s.owing<=0?'Done':'—')+'</b><span>Paid off</span></div></div>';
  if(k!=='pay4'){
   if(s.unknown)h+='<div class="dp-warn">✏️ Type what is still owing below (from the '+e(p.provider||p.name)+' app or statement) to see when it is paid off.</div>';
   else if(s.owing>0&&s.never)h+='<div class="dp-warn">'+(s.neverWhy==='norepay'?'Add the repayment amount (✏️ Edit) to see when it is paid off.':'⚠️ The interest and fees are more than the repayment, so the balance never goes down. Pay at least '+money(s.needs||0)+' a '+D.word(s.freq)+'.')+'</div>';
   else if(s.owing>0)h+='<div class="'+((s.interest+s.fees)>0?'dp-warn':'dp-good')+'">'+((s.interest+s.fees)>0?'📈 About <b>'+money(s.interest)+'</b> interest and <b>'+money(s.fees)+'</b> fees before it is paid off. Total still to pay: '+money(s.owing+s.interest+s.fees)+'.':'🎉 No interest or fees set. Paying '+money(s.repay)+' a '+D.word(s.freq)+'.')+'</div>';
   h+='<p class="dp-line">How the estimate works: '+money(+p.remaining||0)+' owing on '+day(s.asOf)+(s.boughtSince?' + '+money(s.boughtSince)+' bought since':'')+(s.feesSince?' + '+money(s.feesSince)+' fees':'')+' − '+money(s.repaidSince)+' repaid from your bank since.</p>';
   h+='<div class="dp-form"><label>What the '+e(p.provider||p.name)+' app says you owe today<input id="dp_bal" inputmode="decimal" placeholder="'+e(s.owing.toFixed(2))+'"></label><button class="btn ghost" style="width:100%;margin-top:6px" onclick="debtSetBalance(\''+e(p.id)+'\')">Update balance</button></div>';
  }
  // Purchases
  h+='<h3 style="margin-top:16px">🛍️ What I bought</h3>';
  if(!s.purchases.length)h+='<p class="dp-line">Nothing added yet. Add each purchase so you can see what you are still paying off.</p>';
  h+=s.purchases.slice().reverse().map(pu=>'<div class="dp-pu"><div><b>'+e(pu.what||'Purchase')+'</b> · '+money(pu.amount)+'<small>'+day(pu.date)+(k==='pay4'?' · '+(pu.left>0?(pu.of-pu.count)+' of '+pu.of+' paid · '+money(pu.left)+' left · next '+day(pu.next&&pu.next.date):'✅ All paid'):pu.left>0?' · about '+money(pu.left)+' left'+(pu.clearBy?' · cleared ~'+mon(pu.clearBy):''):' · ✅ Paid off')+'</small>'
   +(pu.warn?(pu.warn.late?'<small style="color:var(--bad)">⚠️ Interest-free ended '+day(pu.warn.by)+'</small>':'<small style="color:var(--bad)">⚠️ To clear it before interest starts ('+day(pu.warn.by)+'), pay about '+money(pu.warn.need)+' a '+D.word(s.freq)+' toward it</small>'):'')
   +'</div><button class="dp-x" title="Remove" onclick="debtDelPurchase(\''+e(p.id)+'\',\''+e(pu.id)+'\')">✕</button></div>').join('');
  h+='<details class="fx-group" style="margin-top:8px"><summary><span class="fx-shop">＋ Add a purchase</span></summary><div class="dp-form"><label>What was it?<input id="dp_what" maxlength="60" placeholder="e.g. Kids shoes"></label><div class="dp-row2"><label>Amount<input id="dp_amt" inputmode="decimal" placeholder="0.00"></label><label>Date<input id="dp_date" type="date" value="'+t+'"></label></div>'
   +(k==='pay4'?'<div class="dp-row2"><label>Payments<input id="dp_count" inputmode="numeric" value="4"></label><label>Every<select id="dp_pfreq"><option value="fortnight">Fortnight</option><option value="wk">Week</option><option value="mo">Month</option></select></label></div>':k==='bnpl'?'<label>Interest-free until (optional)<input id="dp_free" type="date"></label>':'')
   +'<button class="btn dark" style="width:100%;margin-top:10px" onclick="debtAddPurchase(\''+e(p.id)+'\')">Add</button></div></details>';
  // Repayments
  const r=D.repaid(txns(),s.cat,null).rows.slice(0,8);
  h+='<h3 style="margin-top:16px">💸 Repayments from your bank</h3><p class="dp-line">Payments in the <b>'+e(p.name)+'</b> category.</p>';
  h+=r.length?r.map(x=>'<div class="dp-pu"><div>'+e(x.note||'')+'<small>'+day(x.date)+'</small></div><b>'+money(-x.amount)+'</b></div>').join(''):'<p class="dp-line">None yet.</p>';
  if(more.length)h+='<div class="dp-good">🔎 Found <b>'+more.length+'</b> more payment'+(more.length===1?'':'s')+' that mention '+e(p.provider||p.name)+'.<button class="btn dark" style="width:100%;margin-top:8px" onclick="debtMove(\''+e(p.id)+'\')">Move them into '+e(p.name)+'</button></div>';
  h+='<div class="dp-btns"><button class="btn ghost" onclick="debtEdit(\''+e(p.id)+'\')">✏️ Edit</button></div>';
  $$('sheet').innerHTML=h;openSheet();
 }
 function debtEdit(id){
  const p=id?plans().find(x=>String(x.id)===String(id)):null,k=p?D.kindOf(p):'bnpl';
  const sel=(v,list)=>list.map(([a,b])=>'<option value="'+a+'"'+(v===a?' selected':'')+'>'+b+'</option>').join('');
  let h='<button class="close" onclick="closeSheet()">✕</button><button class="fx-back" onclick="'+(p?'debtPlan(\''+e(p.id)+'\')':'debtOpen()')+'">‹ Back</button><h2>'+(p?'✏️ Edit '+e(p.name):'＋ Add a plan or loan')+'</h2><div class="dp-form">'
   +'<label>Name<input id="de_name" maxlength="40" value="'+e(p?p.name:'')+'" placeholder="e.g. Zip Pay"></label>'
   +'<div class="dp-row2"><label>Type<select id="de_kind">'+sel(k,[['bnpl','Buy now pay later (Zip, Latitude)'],['pay4','Pay in 4 (Afterpay, PayPal)'],['loan','Loan (Kubota, car…)']])+'</select></label><label>Provider<input id="de_prov" maxlength="40" value="'+e(p?p.provider||'':'')+'" placeholder="e.g. Zip"></label></div>'
   +'<label>Owing today<input id="de_rem" inputmode="decimal" value="'+(p&&p.remaining!=null?e(p.remaining):'')+'" placeholder="Not needed for Pay in 4"></label>'
   +'<div class="dp-row2"><label>Repayment<input id="de_per" inputmode="decimal" value="'+(p&&p.perPay?e(p.perPay):'')+'" placeholder="0.00"></label><label>Every<select id="de_freq">'+sel(p?p.freq||'fortnight':'fortnight',[['wk','Week'],['fortnight','Fortnight'],['mo','Month']])+'</select></label></div>'
   +'<div class="dp-row2"><label>Interest rate (% a year)<input id="de_rate" inputmode="decimal" value="'+(p&&p.interestRate?e(p.interestRate):'')+'" placeholder="0"></label><label>Account fee<input id="de_fee" inputmode="decimal" value="'+(p&&p.feeAmount?e(p.feeAmount):'')+'" placeholder="0.00"></label></div>'
   +'<label>Fee charged every<select id="de_feefreq">'+sel(p?p.feeFreq||'monthly':'monthly',[['weekly','Week'],['fortnightly','Fortnight'],['monthly','Month']])+'</select></label>'
   +'<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="de_priv" style="width:auto"'+(p&&p.private?' checked':'')+'> 🔒 Private (only shows after your private password)</label>'
   +'<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="de_auto" style="width:auto"'+(!p||p.autoFile?' checked':'')+'> Put new bank payments that mention it into its own category</label>'
   +'<button class="btn dark" style="width:100%;margin-top:12px" onclick="debtEditSave(\''+e(p?p.id:'')+'\')">Save</button>'
   +(p?'<button class="btn ghost" style="width:100%;margin-top:8px;color:var(--bad)" onclick="debtDelete(\''+e(p.id)+'\')">Delete this plan</button>':'')+'</div>';
  $$('sheet').innerHTML=h;openSheet();
 }
 const num=id=>{const v=String(($$(id)||{}).value||'').replace(/[^0-9.\-]/g,'');return v===''?null:Math.round(parseFloat(v)*100)/100;};
 async function withCats(list){const r=D.ensureCats(list,CUSTOM_CATS);if(r.added){CUSTOM_CATS.length=0;r.custom.forEach(c=>CUSTOM_CATS.push(c));try{FinCats.sync(CATS,CUSTOM_CATS,typeof FUNDS!=='undefined'?FUNDS:[]);}catch(_){}}return r.added?{[K_CUSTOM_CATS]:CUSTOM_CATS}:{};}
 async function debtEditSave(id){
  const name=String(($$('de_name')||{}).value||'').trim();if(!name){toastMsg('Give it a name first');return;}
  const before=JSON.stringify(PAYOFF);let p=id?PAYOFF.find(x=>String(x.id)===String(id)):null;
  if(!p){p={id:(typeof uid==='function'?uid():Date.now().toString(36)),added:new Date().toISOString(),total:0,remaining:0,purchases:[]};PAYOFF.push(p);}
  const rem=num('de_rem');
  p.name=name;p.kind=$$('de_kind').value;p.provider=String($$('de_prov').value||'').trim();p.perPay=num('de_per')||0;p.freq=$$('de_freq').value;p.interestRate=num('de_rate')||0;p.feeAmount=num('de_fee')||0;p.feeFreq=$$('de_feefreq').value;p.private=$$('de_priv').checked;p.autoFile=$$('de_auto').checked;
  if(rem!=null&&rem!==+p.remaining){p.remaining=rem;p.asOf=today();p.asOfAt=new Date().toISOString();if(!(+p.total)||rem>+p.total)p.total=rem;}
  if(!p.cat)p.cat=D.catId(p);
  try{await savePlans(await withCats([p]));}catch(_){PAYOFF.length=0;JSON.parse(before).forEach(x=>PAYOFF.push(x));toastMsg('Could not save. Nothing changed.');return;}
  await fileNew();toastMsg('Saved ✓');try{render();}catch(_){}if(p.private&&!unlocked())debtOpen();else debtPlan(p.id);
 }
 async function debtDelete(id){
  const p=PAYOFF.find(x=>String(x.id)===String(id));if(!p)return;
  if(!confirm('Delete '+p.name+'? Its payments keep their category.'))return;
  const before=PAYOFF.slice();PAYOFF=PAYOFF.filter(x=>x!==p);
  try{await savePlans();}catch(_){PAYOFF=before;toastMsg('Could not save. Nothing changed.');return;}
  toastMsg('Deleted ✓');try{render();}catch(_){}debtOpen();
 }
 async function debtSetBalance(id){
  const p=PAYOFF.find(x=>String(x.id)===String(id)),v=num('dp_bal');if(!p)return;if(v==null||v<0){toastMsg('Type what the app says you owe');return;}
  const was=[p.remaining,p.asOf,p.total,p.asOfAt];p.remaining=v;p.asOf=today();p.asOfAt=new Date().toISOString();if(!(+p.total)||v>+p.total)p.total=v;
  try{await savePlans();}catch(_){[p.remaining,p.asOf,p.total,p.asOfAt]=was;toastMsg('Could not save. Nothing changed.');return;}
  toastMsg('Balance updated ✓');debtPlan(id);
 }
 async function debtAddPurchase(id){
  const p=PAYOFF.find(x=>String(x.id)===String(id));if(!p)return;
  const what=String($$('dp_what').value||'').trim(),amount=num('dp_amt'),date=$$('dp_date').value||today();
  if(!what||!amount||amount<=0){toastMsg('Add what it was and the amount');return;}
  const pu={id:'pu'+Date.now().toString(36),what:what.slice(0,60),amount,date,addedAt:new Date().toISOString()};
  if($$('dp_count')){pu.count=Math.max(1,Math.min(12,Math.round(+$$('dp_count').value||4)));pu.freq=$$('dp_pfreq').value;}
  if($$('dp_free')&&$$('dp_free').value)pu.freeUntil=$$('dp_free').value;
  p.purchases=(p.purchases||[]).concat(pu);
  try{await savePlans();}catch(_){p.purchases.pop();toastMsg('Could not save. Nothing changed.');return;}
  toastMsg('Added ✓');debtPlan(id);
 }
 async function debtDelPurchase(id,pid){
  const p=PAYOFF.find(x=>String(x.id)===String(id));if(!p)return;const was=p.purchases||[];
  if(!confirm('Remove this purchase?'))return;p.purchases=was.filter(x=>String(x.id)!==String(pid));
  try{await savePlans();}catch(_){p.purchases=was;toastMsg('Could not save. Nothing changed.');return;}
  debtPlan(id);
 }
 async function debtMove(id){
  const p=PAYOFF.find(x=>String(x.id)===String(id));if(!p)return;
  const ids=new Set(D.matches(p,TXNS,{any:true}).map(t=>t.id));if(!ids.size)return;
  const before=TXNS.slice(),cat=p.cat||D.catId(p);
  const next=TXNS.map(t=>ids.has(t.id)?{...t,cat,categoryOverride:true,debtFiled:true}:t);
  TXNS.length=0;next.forEach(t=>TXNS.push(t));
  try{await saveAtomic({[K_TXNS]:TXNS});}catch(_){TXNS.length=0;before.forEach(t=>TXNS.push(t));toastMsg('Could not save. Nothing changed.');return;}
  toastMsg('Moved '+ids.size+' ✓');try{render();}catch(_){}debtPlan(id);
 }
 /* Zip, Latitude, Pay in 4 and Kubota, each with its own category. Keeps every plan you already have. */
 async function debtSetup(){
  const before=JSON.stringify(PAYOFF),find=re=>PAYOFF.find(p=>re.test((p.name||'')+' '+(p.provider||'')));
  const want=[[/zip/i,{name:'Zip Pay',provider:'Zip',kind:'bnpl',private:true}],[/latitude/i,{name:'Latitude',provider:'Latitude',kind:'bnpl',private:true}],[/pay ?in ?4|afterpay/i,{name:'Pay in 4',provider:'PayPal Pay in 4',kind:'pay4',private:true}],[/kubota/i,{name:'Kubota loan',provider:'Kubota',kind:'loan',perPay:79.6,freq:'wk',private:false}]];
  for(const [re,base] of want){
   let p=find(re);
   if(!p){p={id:(typeof uid==='function'?uid():Date.now().toString(36)+Math.random().toString(36).slice(2,6)),added:new Date().toISOString(),total:0,remaining:0,perPay:0,freq:'fortnight',purchases:[],...base};PAYOFF.push(p);}
   p.kind=p.kind||base.kind;if(!p.asOf)p.asOf=String(p.updatedAt||p.added||today()).slice(0,10);if(p.autoFile==null)p.autoFile=true;if(!p.cat)p.cat=D.catId(p);if(!p.purchases)p.purchases=[];
  }
  PAYOFF.forEach(p=>{if(!p.cat)p.cat=D.catId(p);if(!p.kind)p.kind=D.kindOf(p);});
  try{await savePlans(await withCats(PAYOFF));}catch(_){PAYOFF.length=0;JSON.parse(before).forEach(x=>PAYOFF.push(x));toastMsg('Could not save. Nothing changed.');return;}
  const moved=await fileNew();
  toastMsg('Set up ✓'+(moved?' '+moved+' payments moved into their own categories':''));try{render();}catch(_){}debtOpen();
 }
 /* New bank payments that mention a plan go into its category (only plans with autoFile on). */
 let filing=false;
 async function fileNew(){
  if(filing||typeof TXNS==='undefined')return 0;filing=true;
  try{const r=D.autoFile(PAYOFF,TXNS);if(!r.changed)return 0;const before=TXNS.slice();TXNS.length=0;r.txns.forEach(t=>TXNS.push(t));
   try{await saveAtomic({[K_TXNS]:TXNS});}catch(_){TXNS.length=0;before.forEach(t=>TXNS.push(t));return 0;}return r.changed;}finally{filing=false;}
 }
 /* Debts screen card, the private unlock and auto-filing: wrapped once the page's own functions exist. */
 let filedOnce=false;
 function install(){
  const origDebts=window.renderDebts;
  if(typeof origDebts==='function'&&!origDebts._dp){const wd=function(){
   origDebts.apply(this,arguments);const box=$$('debts');if(!box)return;
  const t=today(),vis=visible().map(p=>D.status(p,txns(),t)),tot=D.totals(vis),hidden=plans().filter(p=>p.private&&!unlocked()).length;
  box.insertAdjacentHTML('afterbegin','<button class="dp-card dp-entry" onclick="debtOpen()" style="background:var(--t-bad2)"><div class="dp-top"><span class="dp-em">💳</span><span class="dp-nm">Buy now pay later & loans<br><span class="dp-line">Zip, Latitude, Pay in 4, Kubota: what you bought, repayments, interest and payoff dates</span></span><span>›</span></div>'+(vis.length?'<div class="dp-line">'+money0(tot.owing)+' owing'+(hidden?' (+ '+hidden+' private)':'')+' · '+money0(tot.perFortnight)+' a fortnight</div>':'')+'</button>');
  };wd._dp=true;window.renderDebts=wd;}
  const origPrivate=window.renderPrivateDebtSection;
  if(typeof origPrivate==='function'&&!origPrivate._dp){const wp=function(){if(window._debtWantUnlock){window._debtWantUnlock=false;debtOpen();return;}return origPrivate.apply(this,arguments);};wp._dp=true;window.renderPrivateDebtSection=wp;}
  const origRender=window.render;
  if(typeof origRender==='function'&&!origRender._dp){const w=function(){const r=origRender.apply(this,arguments);if(!filedOnce){filedOnce=true;setTimeout(()=>{fileNew().then(n=>{if(n){try{origRender();}catch(_){}}});},400);}return r;};w._dp=true;Object.keys(origRender).forEach(k=>{w[k]=origRender[k];});window.render=w;}
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install);else install();
 Object.assign(window,{debtOpen,debtPlan,debtEdit,debtEditSave,debtDelete,debtSetBalance,debtAddPurchase,debtDelPurchase,debtMove,debtSetup,debtUnlock});
})();

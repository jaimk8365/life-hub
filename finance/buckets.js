/* Account buckets, "how it's paid" on budget lines, and Budget vs actual for any period.
   - Each budget line can say Direct debit or "I pay it myself", with an amount, how often and the next due date.
   - Buckets: one card per account: bank balance, money set aside for what is due soon, what is free, and every
     expense that comes out of it. Bills you pay yourself get a "Paid ✓" button that moves them to the next due date.
   - Budget vs actual: every category, budget against what was spent, for a week, fortnight, month or financial year.
   Pure logic is tested (module.exports). Screens run only in Jaimi's Finance page. Budget lines keep their own data;
   the new details live on the line as `pay: {how:'dd'|'manual', amt, freq, due, paid:[...]}`. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FinBuckets=api;})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const round=n=>Math.round((+n||0)*100)/100;
 const FREQS=[['weekly','Weekly'],['fortnightly','Fortnightly'],['monthly','Monthly'],['quarterly','Every 3 months'],['yearly','Yearly']];
 const PER_YEAR={weekly:52,fortnightly:26,monthly:12,quarterly:4,yearly:1};
 const iso=d=>d.toISOString().slice(0,10);
 const D=s=>new Date(String(s).slice(0,10)+'T00:00:00Z');
 function add(date,freq,n){const d=D(date);if(isNaN(d))return null;n=n||1;if(freq==='weekly')d.setUTCDate(d.getUTCDate()+7*n);else if(freq==='fortnightly')d.setUTCDate(d.getUTCDate()+14*n);else if(freq==='quarterly')d.setUTCMonth(d.getUTCMonth()+3*n);else if(freq==='yearly')d.setUTCFullYear(d.getUTCFullYear()+n);else d.setUTCMonth(d.getUTCMonth()+n);return iso(d);}
 function days(a,b){return Math.round((D(b)-D(a))/864e5);}
 /* "wk $523.25", "Fortnightly $1,941", "Monthly", "yearly $1200" → {freq, amt} */
 function parseFreq(text,mo){
  const t=String(text||'').toLowerCase();
  const freq=/fortnight/.test(t)?'fortnightly':/\bwk\b|week/.test(t)?'weekly':/quarter|3 ?month/.test(t)?'quarterly':/year|annual|\byr\b/.test(t)?'yearly':/month|\bmo\b/.test(t)?'monthly':null;
  const m=t.match(/\$\s*([\d,]+(?:\.\d+)?)/),amt=m?+m[1].replace(/,/g,''):null;
  const f=freq||'monthly';
  return {freq:f,amt:amt!=null?amt:round((+mo||0)*12/PER_YEAR[f]),guessed:!freq};
 }
 const perMonth=(amt,freq)=>round((+amt||0)*(PER_YEAR[freq]||12)/12);
 /* Next due on or after today, rolling forward from the date you gave. */
 function nextDue(due,freq,today){if(!due)return null;let d=String(due).slice(0,10),i=0;while(d<today&&i<600){d=add(d,freq);i++;}return d;}
 /* Everything about one budget line, ready to show. */
 function lineInfo(item,today){
  const p=item.pay||{},g=parseFreq(item.freq,item.mo);
  const freq=p.freq||g.freq,amt=p.amt!=null&&p.amt!==''?+p.amt:g.amt,how=p.how||null;
  const due=p.due?nextDue(p.due,freq,today):null;
  return {name:item.n,mo:+item.mo||0,amt:round(amt),freq,how,due,known:!!p.due,paidLast:(p.paid||[]).slice(-1)[0]||null,overdue:!!(p.due&&String(p.due).slice(0,10)<today&&how==='manual')};
 }
 /* What to keep in an account for the next `window` days. Lines with a due date count each time they fall due;
    lines without one count a fair share (amount a month × days / 30.4) and are marked as an estimate. */
 function setAside(lines,today,windowDays){
  const until=add(today,'weekly',0);const end=(()=>{const d=D(today);d.setUTCDate(d.getUTCDate()+windowDays);return iso(d);})();
  let total=0,est=0;const due=[];
  for(const l of lines){
   if(l.known){
    const p=l.how==='manual'&&l.overdue?l.raw.pay.due:l.due;let d=String(p).slice(0,10),n=0;
    while(d&&d<=end&&n<60){total+=l.amt;due.push({name:l.name,date:d,amt:l.amt,how:l.how,overdue:d<today});d=add(d,l.freq);n++;}
   }else{const share=round(l.mo*windowDays/30.44);total+=share;est+=share;}
  }
  void until;
  return {total:round(total),estimate:round(est),due:due.sort((a,b)=>a.date.localeCompare(b.date)),end};
 }
 function bucket(acct,items,balance,today,windowDays){
  const lines=items.map(i=>({...lineInfo(i,today),raw:i}));
  const s=setAside(lines,today,windowDays||14);
  const free=round((+balance||0)-s.total);
  return {acct,balance:round(balance),lines,setAside:s.total,estimate:s.estimate,due:s.due,end:s.end,free,short:free<0,perMonth:round(lines.reduce((t,l)=>t+l.mo,0))};
 }
 /* Paid it: remember it and move the due date to the next one. */
 function markPaid(pay,today){
  const p={...(pay||{})};const was=p.due?String(p.due).slice(0,10):today;
  p.paid=(p.paid||[]).concat({date:today,due:was,amt:p.amt!=null?+p.amt:null}).slice(-24);
  p.due=add(was,p.freq||'monthly');
  return p;
 }
 /* Manual bills due within `daysAhead` (and any overdue). */
 function toPay(budget,today,daysAhead){
  const out=[];(budget||[]).forEach((g,gi)=>(g.items||[]).forEach((i,ii)=>{const p=i.pay;if(!p||p.how!=='manual'||!p.due)return;const d=String(p.due).slice(0,10);if(days(today,d)<=daysAhead)out.push({gi,ii,name:i.n,due:d,amt:+p.amt||lineInfo(i,today).amt,overdue:d<today,acct:i.acct||g.acct});}));
  return out.sort((a,b)=>a.due.localeCompare(b.due));
 }
 /* Budget vs actual for a period. budgets: {catId: monthly}. Money in and transfers are left out; refunds reduce spending. */
 const SKIP=new Set(['income','transfer','savings']);
 function periodRange(kind,today,weekStart){
  if(kind==='week')return {from:weekStart,to:add(weekStart,'weekly'),label:'This budget week',months:12/52};
  if(kind==='fortnight'){const from=add(weekStart,'weekly',-1);return {from,to:add(from,'fortnightly'),label:'This fortnight',months:12/26};}
  if(kind==='year'){const y=+today.slice(0,4),m=+today.slice(5,7),fy=m>=7?y:y-1;return {from:fy+'-07-01',to:(fy+1)+'-07-01',label:'This financial year ('+fy+'–'+String(fy+1).slice(2)+')',months:12};}
  const from=today.slice(0,8)+'01';return {from,to:add(from,'monthly'),label:'This month',months:1};
 }
 function vsActual(txns,budgets,cats,range,today){
  const spent={};
  for(const t of txns||[]){if(!t||t.deleted||SKIP.has(t.cat)||t.src==='balance-adjustment')continue;if(t.date<range.from||t.date>=range.to||t.date>today)continue;spent[t.cat]=(spent[t.cat]||0)-(+t.amount||0);}
  const total=Math.max(1,days(range.from,range.to)),gone=Math.min(total,Math.max(0,days(range.from,today)+1)),pace=gone/total;
  const rows=(cats||[]).filter(c=>!SKIP.has(c.id)&&c.id!=='refund').map(c=>{const b=round((+budgets[c.id]||0)*range.months),a=round(spent[c.id]||0);return {id:c.id,n:c.n,e:c.e,budget:b,actual:a,left:round(b-a),pct:b>0?Math.round(a/b*100):null,status:b<=0?(a>0?'nobudget':'none'):a>b?'over':a>b*pace+0.5?'pace':'good'};}).filter(r=>r.budget>0||r.actual>0.004);
  const tb=round(rows.reduce((s,r)=>s+r.budget,0)),ta=round(rows.reduce((s,r)=>s+r.actual,0));
  return {rows:rows.sort((a,b)=>(b.actual-b.budget)-(a.actual-a.budget)),budget:tb,actual:ta,left:round(tb-ta),pace,expected:round(tb*pace)};
 }
 return {FREQS,PER_YEAR,add,parseFreq,perMonth,nextDue,lineInfo,setAside,bucket,markPaid,toPay,periodRange,vsActual};
});

/* ---------------- Screens (Finance page only) ---------------- */
(function(){
 if(typeof window==='undefined'||typeof document==='undefined'||typeof FinBuckets==='undefined')return;
 const B=window.FinBuckets,K_VIEW='fin_bva_period_v1',K_WIN='fin_bucket_window_v1';
 const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const $$=id=>document.getElementById(id);
 const today=()=>{try{return todayISO();}catch(_){return new Date().toISOString().slice(0,10);}};
 const money=n=>{try{return AUD(n);}catch(_){return '$'+(+n||0).toFixed(2);}};
 const money0=n=>{try{return AUD0(n);}catch(_){return '$'+Math.round(+n||0);}};
 const day=d=>{if(!d)return '';try{return FinDates.short(d);}catch(_){return d;}};
 const fname=f=>(B.FREQS.find(x=>x[0]===f)||[f,f])[1];
 const css=`.bk-card{background:var(--card,#fff);border:1px solid var(--line,#eadfce);border-radius:18px;padding:14px;margin:12px 0}
 .bk-top{display:flex;align-items:center;gap:10px}.bk-em{font-size:26px}.bk-nm{flex:1;font-weight:700;font-size:16px}.bk-bal{font-family:'Fredoka',system-ui,sans-serif;font-weight:600;font-size:20px}
 .bk-bar{display:flex;height:16px;border-radius:999px;overflow:hidden;background:#eee;margin:10px 0 6px}.bk-bar i{display:block;height:100%}
 .bk-key{display:flex;gap:12px;flex-wrap:wrap;font-size:12.5px;font-weight:600}.bk-key span::before{content:'';display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px;vertical-align:-1px;background:var(--c)}
 .bk-li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 8px;padding:8px 0;border-top:1px solid var(--line,#eadfce);font-size:13.5px}.bk-li small{grid-column:1/-1;color:var(--ink-faint,#6b6157)}
 .bk-tag{display:inline-block;font-size:11px;font-weight:700;border-radius:999px;padding:1px 7px;margin-left:4px;vertical-align:1px}.bk-dd{background:#e3eefb;color:#2f5e8e}.bk-me{background:#fdebd7;color:#9a4b12}.bk-q{background:#eee;color:#6b6157}
 .bk-paid{border:0;background:#3a73aa;color:#fff;border-radius:10px;padding:5px 10px;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer}
 .bk-warn{background:var(--t-bad,#fde4df);border-radius:10px;padding:8px 10px;margin-top:8px;font-size:13px}.bk-ok{background:var(--t-good,#e3f4ea);border-radius:10px;padding:8px 10px;margin-top:8px;font-size:13px}
 .bk-chips{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}.bk-chips button{border:1px solid var(--line,#eadfce);background:#fff;border-radius:999px;padding:7px 12px;font:inherit;font-size:13px;font-weight:700;cursor:pointer}.bk-chips button.on{background:#3a73aa;color:#fff;border-color:#3a73aa}
 .bv-row{display:grid;grid-template-columns:28px minmax(0,1fr) auto;gap:2px 8px;align-items:center;padding:9px 0;border-top:1px solid var(--line,#eadfce);cursor:pointer}.bv-row small{grid-column:2/-1;color:var(--ink-faint,#6b6157);font-size:12px}
 .bv-bar{grid-column:2/-1;height:8px;border-radius:999px;background:#eee;position:relative;overflow:hidden}.bv-bar i{position:absolute;left:0;top:0;bottom:0;border-radius:999px}.bv-bar b{position:absolute;top:-2px;bottom:-2px;width:2px;background:#15384d;opacity:.5}
 .pay-box{border:1px solid var(--line,#eadfce);border-radius:14px;padding:10px 12px;margin-top:12px}.pay-box .bk-chips button{flex:1}`;
 if(!$$('bk-css')){const s=document.createElement('style');s.id='bk-css';s.textContent=css;document.head.appendChild(s);}

 function groups(){try{return budgetAccountGroups();}catch(_){return [];}}
 function bal(id){try{return balance(id);}catch(_){return 0;}}
 let win=(()=>{try{return +load(K_WIN,14)||14;}catch(_){return 14;}})();
 function bucketsOpen(w){
  if(w){win=w;try{save(K_WIN,w);}catch(_){}}
  const t=today(),list=groups().map(([id,items])=>{const a=(typeof acctById==='function'?acctById(id):null);return a&&a.type!=='loan'?{a,b:B.bucket(id,items.map(x=>x.i),bal(id),t,win),items}:null;}).filter(Boolean);
  const pay=B.toPay(BUDGET,t,7);
  let h='<button class="close" onclick="closeSheet()">✕</button><h2>🪣 Account buckets</h2><p class="fx-small" style="font-size:14px">Each account, what comes out of it, and what to keep in it. <b>Free</b> is what is left after the bills due in the next '+win+' days.</p>';
  h+='<div class="bk-chips">'+[7,14,30].map(n=>'<button class="'+(n===win?'on':'')+'" onclick="bucketsOpen('+n+')">Next '+n+' days</button>').join('')+'</div>';
  if(pay.length)h+='<div class="bk-card" style="background:#fff7ec"><b>🧾 To pay yourself this week</b>'+pay.map(p=>'<div class="bk-li"><span>'+e(p.name)+(p.overdue?' <span class="bk-tag bk-me">overdue</span>':'')+'</span><span>'+money(p.amt)+' <button class="bk-paid" onclick="bucketPaid('+p.gi+','+p.ii+')">Paid ✓</button></span><small>Due '+e(day(p.due))+'</small></div>').join('')+'</div>';
  list.forEach(({a,b})=>{
   const set=Math.max(0,Math.min(b.setAside,Math.max(b.balance,0))),free=Math.max(0,b.free),tot=Math.max(1,set+free+(b.short?-b.free:0));
   h+='<div class="bk-card"><div class="bk-top"><span class="bk-em">'+e(a.emoji||'🏦')+'</span><span class="bk-nm">'+e(a.name)+'</span><span class="bk-bal">'+money(b.balance)+'</span></div>'
    +'<div class="bk-bar"><i style="width:'+(set/tot*100)+'%;background:#f2a65a"></i><i style="width:'+(free/tot*100)+'%;background:#7cc6a4"></i>'+(b.short?'<i style="width:'+(-b.free/tot*100)+'%;background:#e5735f"></i>':'')+'</div>'
    +'<div class="bk-key"><span style="--c:#f2a65a">Set aside '+money0(b.setAside)+'</span><span style="--c:#7cc6a4">Free '+money0(Math.max(0,b.free))+'</span>'+(b.short?'<span style="--c:#e5735f">Short '+money0(-b.free)+'</span>':'')+'</div>'
    +(b.short?'<div class="bk-warn">⚠️ Not enough for what is due by '+e(day(b.end))+'. Move about <b>'+money0(-b.free)+'</b> in on Wednesday.</div>':'')
    +(b.estimate?'<p class="fx-small" style="margin:6px 0 0">Includes '+money0(b.estimate)+' estimated for lines with no due date yet. Add due dates for an exact number.</p>':'')
    +'<details style="margin-top:6px"><summary style="cursor:pointer;font-weight:700;font-size:13.5px">'+b.lines.length+' expense'+(b.lines.length===1?'':'s')+' · '+money0(b.perMonth)+' a month</summary>'
    +b.lines.slice().sort((x,y)=>String(x.due||'9').localeCompare(String(y.due||'9'))).map(l=>{const ref=findRef(l.raw);return '<div class="bk-li" onclick="'+(ref?'openBudgetItem('+ref[0]+','+ref[1]+')':'')+'" style="cursor:pointer"><span>'+e(l.name)+(l.how==='dd'?'<span class="bk-tag bk-dd">Direct debit</span>':l.how==='manual'?'<span class="bk-tag bk-me">I pay it</span>':'<span class="bk-tag bk-q">How paid?</span>')+'</span><span>'+money(l.amt)+'</span><small>'+e(fname(l.freq))+(l.due?' · next '+e(day(l.due)):' · add a due date')+'</small></div>';}).join('')+'</details></div>';
  });
  if(!list.length)h+='<p>No budget lines are linked to an account yet. Open Budget and give each line an account.</p>';
  h+='<button class="btn ghost" style="width:100%" onclick="bvaOpen()">📊 Budget vs actual</button>';
  $$('sheet').innerHTML=h;openSheet();
 }
 function findRef(item){for(let gi=0;gi<BUDGET.length;gi++){const ii=(BUDGET[gi].items||[]).indexOf(item);if(ii>=0)return [gi,ii];}return null;}
 async function bucketPaid(gi,ii){
  const i=BUDGET[gi]&&BUDGET[gi].items[ii];if(!i||!i.pay)return;const was=i.pay;i.pay=B.markPaid(i.pay,today());
  try{await saveAtomic({[K_BUDGET]:BUDGET});}catch(_){i.pay=was;toastMsg('Could not save. Nothing changed.');return;}
  toastMsg('Paid ✓ Next due '+day(i.pay.due));try{render();}catch(_){}bucketsOpen();
 }

 /* Budget line: how is it paid? */
 function payFields(i){
  const p=i.pay||{},g=B.parseFreq(i.freq,i.mo),how=p.how||'',freq=p.freq||g.freq;
  return '<div class="pay-box"><b>How is it paid?</b><div class="bk-chips" id="pay_how">'
   +[['dd','🏦 Direct debit'],['manual','✋ I pay it myself']].map(([k,l])=>'<button type="button" class="'+(how===k?'on':'')+'" data-how="'+k+'" onclick="payHow(\''+k+'\')">'+l+'</button>').join('')+'</div>'
   +'<div class="field"><label>Amount each time</label><div class="amt-in"><span>$</span><input id="pay_amt" type="text" inputmode="decimal" value="'+e(p.amt!=null?p.amt:g.amt||'')+'"></div></div>'
   +'<div class="field"><label>How often</label><select id="pay_freq">'+B.FREQS.map(([k,l])=>'<option value="'+k+'"'+(freq===k?' selected':'')+'>'+l+'</option>').join('')+'</select></div>'
   +'<div class="field"><label>Next due date</label><input id="pay_due" type="date" value="'+e(p.due||'')+'"></div>'
   +'<p class="fx-small" id="pay_note" style="margin:4px 0 0">'+(how==='manual'?'It shows in your buckets and Wednesday check-in with a Paid ✓ button.':'Direct debits come out by themselves. The bucket keeps money aside for them.')+'</p>'
   +'<input type="hidden" id="pay_how_v" value="'+e(how)+'"></div>';
 }
 window.payHow=function(k){const v=$$('pay_how_v');if(v)v.value=k;document.querySelectorAll('#pay_how button').forEach(b=>b.classList.toggle('on',b.dataset.how===k));const n=$$('pay_note');if(n)n.textContent=k==='manual'?'It shows in your buckets and Wednesday check-in with a Paid ✓ button.':'Direct debits come out by themselves. The bucket keeps money aside for them.';};
 function install(){
  const oOpen=window.openBudgetItem,oSave=window.saveBudgetItem;
  if(typeof oOpen==='function'&&!oOpen._bk){const w=function(gi,ii){oOpen.apply(this,arguments);try{const i=BUDGET[gi].items[ii],btns=[...document.querySelectorAll('#sheet .btn.dark')].pop();const row=btns&&btns.parentNode;if(i&&row){let cat='';if(!$$('b_cat')){const cur=i.category||(typeof categoryForBudgetName==='function'?categoryForBudgetName(i.n):'other');cat='<div class="field"><label>Spending category (for Budget vs actual)</label><select id="b_cat">'+CATS.filter(c=>!['income','transfer','cash'].includes(c.id)).map(c=>'<option value="'+e(c.id)+'"'+(c.id===cur?' selected':'')+'>'+e((c.e||'')+' '+c.n)+'</option>').join('')+'</select></div>';}row.insertAdjacentHTML('beforebegin',cat+payFields(i));}}catch(_){}};w._bk=true;window.openBudgetItem=w;}
  if(typeof oSave==='function'&&!oSave._bk){const w=function(){
   try{const i=BUDGET[bEdit.gi].items[bEdit.idx];if(i&&$$('pay_how_v')){const how=$$('pay_how_v').value,amt=parseFloat(String($$('pay_amt').value||'').replace(/[^0-9.]/g,'')),freq=$$('pay_freq').value,due=$$('pay_due').value;
    if(how||due){i.pay=Object.assign({},i.pay||{},{how:how||null,amt:Number.isFinite(amt)?Math.round(amt*100)/100:null,freq,due:due||null});
     if(Number.isFinite(amt)&&amt>0){i.mo=B.perMonth(amt,freq);const fl=fname(freq);i.freq=fl+' $'+amt.toFixed(2);const m=$$('b_mo'),f=$$('b_freq');if(m)m.value=i.mo;if(f)f.value=i.freq;}}}}catch(_){}
   return oSave.apply(this,arguments);};w._bk=true;window.saveBudgetItem=w;}
  // Budget tab: two buttons at the top
  const oRender=window.render;
  if(typeof oRender==='function'&&!oRender._bk){const w=function(){const r=oRender.apply(this,arguments);try{const box=$$('budget');if(box&&!box.querySelector('.bk-entry')){const t=today(),n=B.toPay(BUDGET,t,7).length;box.insertAdjacentHTML('afterbegin','<div class="bk-entry" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0 12px"><button class="btn dark" onclick="bucketsOpen()">🪣 Account buckets'+(n?' · 🧾 '+n:'')+'</button><button class="btn ghost" onclick="bvaOpen()">📊 Budget vs actual</button></div>');}}catch(_){}return r;};w._bk=true;Object.keys(oRender).forEach(k=>{try{w[k]=oRender[k];}catch(_){}});window.render=w;}
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install);else install();

 /* Budget vs actual, any period */
 let period=(()=>{try{return load(K_VIEW,'month')||'month';}catch(_){return 'month';}})();
 function bvaOpen(kind){
  if(kind){period=kind;try{save(K_VIEW,kind);}catch(_){}}
  const t=today();let ws=t;try{ws=FinDates.budgetWeek(t).start;}catch(_){}
  const range=B.periodRange(period,t,ws);let budgets={};try{budgets=CAT_BUDGET||{};}catch(_){}
  const r=B.vsActual(TXNS,budgets,CATS,range,t);
  const col={over:'#e5735f',pace:'#f2b84b',good:'#7cc6a4',nobudget:'#b9b0a6',none:'#ddd'};
  let h='<button class="close" onclick="closeSheet()">✕</button><button class="fx-back" onclick="bucketsOpen()">🪣 Account buckets</button><h2>📊 Budget vs actual</h2>';
  h+='<div class="bk-chips">'+[['week','Week'],['fortnight','Fortnight'],['month','Month'],['year','Year']].map(([k,l])=>'<button class="'+(k===period?'on':'')+'" onclick="bvaOpen(\''+k+'\')">'+l+'</button>').join('')+'</div>';
  h+='<p class="fx-small">'+e(range.label)+' · '+e(day(range.from))+' to '+e(day((()=>{try{return FinDates.shift(range.to,-1);}catch(_){return range.to;}})()))+'. Budgets are shown for this period length.</p>';
  h+='<div class="dp-stats" style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin:10px 0"><div class="dp-stat" style="background:#eef4fb;border-radius:12px;padding:10px;text-align:center"><b style="display:block;font-size:17px">'+money0(r.budget)+'</b><span class="fx-small">Budget</span></div><div class="dp-stat" style="background:#fbeee8;border-radius:12px;padding:10px;text-align:center"><b style="display:block;font-size:17px">'+money0(r.actual)+'</b><span class="fx-small">Spent</span></div><div class="dp-stat" style="background:'+(r.left<0?'#fde4df':'#e3f4ea')+';border-radius:12px;padding:10px;text-align:center"><b style="display:block;font-size:17px">'+money0(Math.abs(r.left))+'</b><span class="fx-small">'+(r.left<0?'Over':'Left')+'</span></div></div>';
  h+=(r.actual>r.expected+1?'<div class="bk-warn">At this point you would expect to have spent about '+money0(r.expected)+'. You are '+money0(r.actual-r.expected)+' ahead of that.</div>':'<div class="bk-ok">On track: about '+money0(r.expected)+' expected by now, '+money0(r.actual)+' spent.</div>');
  h+='<p class="fx-small" style="margin:10px 0 0">Tap a line to see its payments. The dark tick shows where you should be by today.</p>';
  h+=r.rows.map(x=>{const w=x.budget>0?Math.min(100,x.actual/x.budget*100):100;return '<div class="bv-row" onclick="typeof openCatDrill===\'function\'&&openCatDrill(\''+e(x.id)+'\')"><span style="font-size:20px">'+e(x.e||'•')+'</span><span><b>'+e(x.n)+'</b> <button type="button" title="Edit category" onclick="event.stopPropagation();typeof catPopup===\'function\'&&catPopup(\''+e(x.id)+'\')" style="border:0;background:transparent;cursor:pointer;font-size:13px">✏️</button></span><span><b>'+money0(x.actual)+'</b> <span class="fx-small">of '+(x.budget>0?money0(x.budget):'no budget')+'</span></span>'
   +'<div class="bv-bar"><i style="width:'+w+'%;background:'+col[x.status]+'"></i>'+(x.budget>0?'<b style="left:'+Math.min(100,r.pace*100)+'%"></b>':'')+'</div>'
   +'<small>'+(x.status==='over'?'⚠️ '+money0(-x.left)+' over':x.status==='pace'?'Ahead of pace · '+money0(x.left)+' left':x.status==='nobudget'?'Not in your budget':money0(x.left)+' left')+'</small></div>';}).join('');
  if(!r.rows.length)h+='<p>Nothing spent and no budgets for this period yet.</p>';
  $$('sheet').innerHTML=h;openSheet();
 }
 /* 🐕 Luna: everything in the Luna section (food, vet, other), what is budgeted, and money put aside for her. */
 function lunaOpen(){
  const t=today(),ov=(()=>{try{return load('fin_cat_groups_v1',{})||{};}catch(_){return {};}})();
  const lc=(CATS||[]).filter(c=>FinCats.groupOf(c,ov)==='luna'),ids=new Set(lc.map(c=>c.id));
  const y=+t.slice(0,4),m=+t.slice(5,7),fy=(m>=7?y:y-1)+'-07-01',mo=t.slice(0,8)+'01';
  const pays=(TXNS||[]).filter(x=>x&&!x.deleted&&ids.has(x.cat)&&x.date<=t).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  const sum=(from)=>pays.filter(x=>x.date>=from).reduce((s,x)=>s-(+x.amount||0),0);
  const lines=[];(BUDGET||[]).forEach(g=>(g.items||[]).forEach(i=>{if(ids.has(i.category))lines.push(B.lineInfo(i,t));}));
  let funds=[];try{funds=FinCats.fundShow(FUNDS,catFundShow()).filter(f=>f.kind==='luna');}catch(_){}
  if(!funds.length)try{funds=(FUNDS||[]).filter(f=>/luna|dog|pet/i.test(f.name||'')&&!f.archived).map(f=>({name:f.name,saved:+f.saved||0,target:+f.annual||0}));}catch(_){}
  let h='<button class="close" onclick="closeSheet()">✕</button><h2>🐕 Luna</h2><p class="fx-small" style="font-size:14px">Everything Luna costs, from the Luna categories, plus money put aside for her.</p>';
  h+='<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin:10px 0">'+[[money0(sum(mo)),'This month'],[money0(sum(fy)),'This financial year'],[money0(lines.reduce((s,l)=>s+l.mo,0)),'Budget a month']].map(([v,l])=>'<div style="background:#f3ecfb;border-radius:12px;padding:10px;text-align:center"><b style="display:block;font-size:17px">'+v+'</b><span class="fx-small">'+l+'</span></div>').join('')+'</div>';
  if(funds.length)h+='<div class="bk-ok">🐖 Put aside: '+funds.map(f=>e(f.name)+' <b>'+money0(f.saved)+'</b>'+(f.target?' of '+money0(f.target):'')).join(' · ')+'</div>';
  h+='<div class="cs-sec" style="margin-top:12px;font-weight:800">By category</div>'+lc.map(c=>{const a=pays.filter(x=>x.cat===c.id&&x.date>=fy).reduce((s,x)=>s-(+x.amount||0),0);return '<div class="bk-li" onclick="typeof openCatDrill===\'function\'&&openCatDrill(\''+e(c.id)+'\')" style="cursor:pointer"><span>'+e((c.e||'')+' '+c.n)+' <button type="button" title="Edit category" onclick="event.stopPropagation();typeof catPopup===\'function\'&&catPopup(\''+e(c.id)+'\')" style="border:0;background:transparent;cursor:pointer;font-size:13px">✏️</button></span><span>'+money(a)+'</span><small>This financial year</small></div>';}).join('');
  if(lines.length)h+='<div class="cs-sec" style="margin-top:12px;font-weight:800">Budgeted</div>'+lines.map(l=>'<div class="bk-li"><span>'+e(l.name)+(l.how==='dd'?'<span class="bk-tag bk-dd">Direct debit</span>':l.how==='manual'?'<span class="bk-tag bk-me">I pay it</span>':'')+'</span><span>'+money(l.amt)+'</span><small>'+e(fname(l.freq))+(l.due?' · next '+e(day(l.due)):'')+'</small></div>').join('');
  h+='<div class="cs-sec" style="margin-top:12px;font-weight:800">Latest payments</div>'+(pays.length?pays.slice(0,8).map(x=>'<div class="bk-li"><span>'+e(x.userNote||x.note||'')+'</span><span>'+money(-x.amount)+'</span><small>'+e(day(x.date))+' · '+e((CATS.find(c=>c.id===x.cat)||{}).n||'')+'</small></div>').join(''):'<p class="fx-small">No Luna payments yet. Put her payments in the Luna categories (or set it up in Categories).</p>');
  if(!lc.length)h+='<button class="btn dark" style="width:100%;margin-top:10px" onclick="catManagerOpen()">📂 Set up Luna categories</button>';
  $$('sheet').innerHTML=h;openSheet();
 }
 Object.assign(window,{bucketsOpen,bucketPaid,bvaOpen,lunaOpen});
})();

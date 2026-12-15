/* 📈 Investing & super trackers: Thea, Levi, us, Jaimi's super and Matt's super.
   Investing ones count the money you put in from Finance (payments in their 📈 Investing category) plus anything you
   add by hand; super ones are typed in by hand: balance updates, contributions (employer, salary sacrifice, personal),
   fees, insurance and notes. Never type member or account numbers. Pure logic is tested (module.exports). */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FinInvest=api;})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const round=n=>Math.round((+n||0)*100)/100;
 const TRACKERS=[
  {id:'thea',n:'Thea',e:'🌸',kind:'invest',cat:'Investing · Thea'},
  {id:'levi',n:'Levi',e:'🦖',kind:'invest',cat:'Investing · Levi'},
  {id:'us',n:'Us',e:'💑',kind:'invest',cat:'Investing · us'},
  {id:'jsuper',n:'Jaimi\'s super',e:'🦘',kind:'super'},
  {id:'msuper',n:'Matt\'s super',e:'🦘',kind:'super'}
 ];
 const TYPES={value:'Balance / worth now',put:'Money put in',employer:'Employer contribution',sacrifice:'Salary sacrifice',personal:'Personal contribution',fee:'Fees',insurance:'Insurance premium',withdraw:'Money taken out',note:'Note'};
 /* entries: [{date,type,amount,note}] · fromFinance: payments in the tracker's category (money out = money put in). */
 function summary(tr,entries,fromFinance,today){
  const list=(entries||[]).slice().sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  const sum=t=>round(list.filter(x=>x.type===t).reduce((s,x)=>s+(+x.amount||0),0));
  const fin=round((fromFinance||[]).reduce((s,t)=>s-(+t.amount||0),0));
  const values=list.filter(x=>x.type==='value'),last=values[values.length-1]||null;
  const putIn=round(sum('put')+fin+sum('employer')+sum('sacrifice')+sum('personal')-sum('withdraw'));
  const costs=round(sum('fee')+sum('insurance'));
  const fy=(()=>{const y=+today.slice(0,4),m=+today.slice(5,7);return (m>=7?y:y-1)+'-07-01';})();
  const thisFY=round(list.filter(x=>x.date>=fy&&['put','employer','sacrifice','personal'].includes(x.type)).reduce((s,x)=>s+(+x.amount||0),0)+(fromFinance||[]).filter(t=>t.date>=fy).reduce((s,t)=>s-(+t.amount||0),0));
  const worth=last?round(+last.amount):null;
  const first=values[0]||null;
  const inSince=d=>round(list.filter(x=>x.date>d&&['put','employer','sacrifice','personal'].includes(x.type)).reduce((t,x)=>t+(+x.amount||0),0)-list.filter(x=>x.date>d&&x.type==='withdraw').reduce((t,x)=>t+(+x.amount||0),0)+(fromFinance||[]).filter(t=>t.date>d).reduce((t,x)=>t-(+x.amount||0),0));
  // super: growth since your first balance (what came in after it does not count as growth); investing: worth minus everything put in
  const growth=worth==null?null:tr.kind==='super'?(values.length>1?round(worth-(+first.amount)-inSince(first.date)):null):round(worth-putIn);
  const yr=first&&last&&last!==first?Math.max(0.25,(Date.parse(last.date)-Date.parse(first.date))/31557600000):null;
  return {worth,asOf:last?last.date:null,putIn,fromFinance:fin,costs,thisFY,growth,list:list.slice().reverse(),values:values.map(v=>({date:v.date,amount:+v.amount})),perYear:yr?round((last.amount-first.amount)/yr):null};
 }
 /* Super: the concessional (before-tax) cap check for this financial year. Cap passed in (it changes). */
 function capCheck(entries,today,cap){
  const y=+today.slice(0,4),m=+today.slice(5,7),fy=(m>=7?y:y-1)+'-07-01';
  const used=round((entries||[]).filter(x=>x.date>=fy&&(x.type==='employer'||x.type==='sacrifice')).reduce((s,x)=>s+(+x.amount||0),0));
  return {used,cap:+cap||0,left:round((+cap||0)-used),over:(+cap||0)>0&&used>+cap};
 }
 return {TRACKERS,TYPES,summary,capCheck};
});

/* ---------------- Finance page ---------------- */
(function(){
 if(typeof window==='undefined'||typeof document==='undefined'||typeof FinInvest==='undefined'||!/\/finance\//.test(location.pathname))return;
 const I=window.FinInvest,K='fin_invest_trackers_v1';
 const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const $$=id=>document.getElementById(id);
 const today=()=>{try{return todayISO();}catch(_){return new Date().toISOString().slice(0,10);}};
 const money=n=>{try{return AUD(n);}catch(_){return '$'+(+n||0).toFixed(2);}};
 const money0=n=>{try{return AUD0(n);}catch(_){return '$'+Math.round(+n||0);}};
 const data=()=>{try{return load(K,{})||{};}catch(_){return {};}};
 const catFor=tr=>{try{return (CATS||[]).find(c=>c.fund==null&&String(c.n).toLowerCase()===String(tr.cat||'').toLowerCase());}catch(_){return null;}};
 const fromFin=tr=>{const c=catFor(tr);return c?(TXNS||[]).filter(t=>t&&!t.deleted&&t.cat===c.id):[];};
 function wsuper(tr){try{const w=JSON.parse(localStorage.getItem('wealth_v1')||'null')||{};return ((w.super||{})[tr.id==='jsuper'?'j':'m'])||{};}catch(_){return {};}}
 function card(tr){const d=tr.kind==='super'?wsuper(tr):(data()[tr.id]||{}),s=I.summary(tr,d.entries,tr.kind==='super'?[]:fromFin(tr),today());if(tr.kind==='super')return '<button type="button" class="dp-card dp-entry" onclick="openWealth()" style="display:block;width:100%;text-align:left;background:#fff;border:1px solid var(--line,#eadfce);border-radius:16px;padding:12px 14px;margin:8px 0;font:inherit;cursor:pointer"><div style="display:flex;align-items:center;gap:10px"><span style="font-size:24px">'+tr.e+'</span><b style="flex:1">'+e(tr.n)+'</b><b style="font-family:Fredoka,system-ui,sans-serif;font-size:19px">'+(s.worth!=null?money0(s.worth):'—')+'</b></div><div class="tiny" style="text-transform:none;font-weight:600;margin-top:4px;color:var(--ink-faint)">Kept in 💎 Wealth · tap to open</div></button>';
  return '<button type="button" class="dp-card dp-entry" onclick="investOpen(\''+tr.id+'\')" style="display:block;width:100%;text-align:left;background:#fff;border:1px solid var(--line,#eadfce);border-radius:16px;padding:12px 14px;margin:8px 0;font:inherit;cursor:pointer"><div style="display:flex;align-items:center;gap:10px"><span style="font-size:24px">'+tr.e+'</span><b style="flex:1">'+e(tr.n)+'</b><b style="font-family:Fredoka,system-ui,sans-serif;font-size:19px">'+(s.worth!=null?money0(s.worth):'—')+'</b></div><div class="tiny" style="text-transform:none;font-weight:600;margin-top:4px;color:var(--ink-faint)">'+(s.worth!=null?'As at '+e(s.asOf)+' · ':'Add the balance · ')+'put in '+money0(s.putIn)+(s.growth!=null?' · '+(s.growth>=0?'up ':'down ')+money0(Math.abs(s.growth)):'')+'</div></button>';}
 function investHome(){return '<div class="card" style="background:#eef6f1;border-color:#cfe6d8"><h2 style="margin:0 0 4px">📈 Investing & super</h2><p class="tiny" style="text-transform:none;font-weight:600;margin:0 0 6px">Thea, Levi and us count money from Finance (the 📈 Investing categories) plus what you add. Super lives in 💎 Wealth (Life Hub menu).</p>'+I.TRACKERS.map(card).join('')+'</div>';}
 function investOpen(id){
  const tr=I.TRACKERS.find(t=>t.id===id);if(!tr)return;if(tr.kind==='super'&&typeof openWealth==='function'){openWealth();return;}const d=data()[id]||{},fin=fromFin(tr),s=I.summary(tr,d.entries,fin,today()),sup=tr.kind==='super';
  const types=sup?['value','employer','sacrifice','personal','fee','insurance','withdraw','note']:['value','put','withdraw','note'];
  let h='<button class="close" onclick="closeSheet()">✕</button><h2>'+tr.e+' '+e(tr.n)+'</h2>';
  h+='<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin:8px 0">'+[[s.worth!=null?money0(s.worth):'—','Worth now'],[money0(s.putIn),sup?'Contributions':'Put in'],[s.growth!=null?(s.growth>=0?'+':'−')+money0(Math.abs(s.growth)):'—','Growth']].map(([v,l])=>'<div style="background:#eef6f1;border-radius:12px;padding:10px;text-align:center"><b style="display:block;font-size:17px">'+v+'</b><span class="fx-small">'+l+'</span></div>').join('')+'</div>';
  h+='<p class="fx-small">'+(s.asOf?'Balance as at '+e(s.asOf)+'. ':'')+'This financial year: '+money0(s.thisFY)+' put in.'+(s.perYear!=null?' About '+money0(s.perYear)+' a year change since your first balance.':'')+(sup&&s.costs?' Fees and insurance so far: '+money0(s.costs)+'.':'')+'</p>';
  if(sup){const cap=+d.cap||0,c=I.capCheck(d.entries,today(),cap);h+='<div style="background:'+(c.over?'#fde4df':'#fff7ec')+';border-radius:12px;padding:8px 10px;margin:6px 0;font-size:13px">Before-tax contributions this financial year (employer + salary sacrifice): <b>'+money0(c.used)+'</b>'+(cap?' of your '+money0(cap)+' cap · '+(c.over?'⚠️ over by '+money0(-c.left):money0(c.left)+' left'):'. Add your cap below to keep an eye on it.')+'</div>';}
  if(!sup)h+='<p class="fx-small">'+(catFor(tr)?'From Finance: '+fin.length+' payment'+(fin.length===1?'':'s')+' in '+e(tr.cat)+' ('+money0(s.fromFinance)+').':'Put payments in the '+e(tr.cat)+' category (Categories → ✨ Set it up) and they count here by themselves.')+'</p>';
  h+='<div style="border:1px solid var(--line,#eadfce);border-radius:14px;padding:10px;margin:10px 0"><b>＋ Add</b><div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px"><select id="iv_type" style="padding:9px;border-radius:10px">'+types.map(t=>'<option value="'+t+'">'+e(I.TYPES[t])+'</option>').join('')+'</select><input id="iv_date" type="date" value="'+today()+'" style="padding:9px;border-radius:10px;border:1px solid var(--line,#eadfce)"><input id="iv_amt" inputmode="decimal" placeholder="$0.00" style="padding:9px;border-radius:10px;border:1px solid var(--line,#eadfce)"><input id="iv_note" placeholder="Note (no member numbers)" style="padding:9px;border-radius:10px;border:1px solid var(--line,#eadfce)"></div><button class="btn dark" style="width:100%;margin-top:8px" onclick="investAdd(\''+id+'\')">Add</button></div>';
  h+='<details style="margin:6px 0"><summary style="font-weight:700;cursor:pointer">⚙️ Details</summary><div style="margin-top:6px"><label class="fx-small">'+(sup?'Fund name':'Where it is invested')+'<input id="iv_where" value="'+e(d.where||'')+'" style="width:100%;padding:9px;border-radius:10px;border:1px solid var(--line,#eadfce)"></label>'+(sup?'<label class="fx-small">Investment option<input id="iv_option" value="'+e(d.option||'')+'" style="width:100%;padding:9px;border-radius:10px;border:1px solid var(--line,#eadfce)"></label><label class="fx-small">Before-tax cap this year ($)<input id="iv_cap" inputmode="decimal" value="'+e(d.cap||'')+'" style="width:100%;padding:9px;border-radius:10px;border:1px solid var(--line,#eadfce)"></label>':'<label class="fx-small">Goal ($)<input id="iv_goal" inputmode="decimal" value="'+e(d.goal||'')+'" style="width:100%;padding:9px;border-radius:10px;border:1px solid var(--line,#eadfce)"></label>')+'<button class="btn ghost" style="width:100%;margin-top:6px" onclick="investDetails(\''+id+'\')">Save details</button></div></details>';
  h+='<h3 style="margin:12px 0 4px">History</h3>'+(s.list.length?s.list.map((x,i)=>'<div style="display:flex;justify-content:space-between;gap:8px;padding:8px 0;border-top:1px solid var(--line,#eadfce)"><span>'+e(I.TYPES[x.type]||x.type)+'<br><small style="color:var(--ink-faint)">'+e(x.date)+(x.note?' · '+e(x.note):'')+'</small></span><span>'+(x.type==='note'?'':money(x.amount))+' <button class="fh-link" onclick="investDel(\''+id+'\',\''+e(x.id)+'\')">✕</button></span></div>').join(''):'<p class="fx-small">Nothing yet. Start with the balance from your latest statement.</p>');
  $$('sheet').innerHTML=h;openSheet();
 }
 async function put(id,fn){const all=data(),d=all[id]||{entries:[]};fn(d);all[id]=d;try{await saveAtomic({[K]:all});}catch(_){toastMsg('Could not save. Nothing changed.');return false;}return true;}
 async function investAdd(id){const type=$$('iv_type').value,date=$$('iv_date').value||today(),amt=parseFloat(String($$('iv_amt').value).replace(/[^0-9.\-]/g,'')),note=String($$('iv_note').value||'').trim().slice(0,120);
  if(type!=='note'&&!Number.isFinite(amt)){toastMsg('Add the amount');return;}if(/\d{6,}/.test(note)){toastMsg('Leave out member or account numbers');return;}
  if(await put(id,d=>{d.entries=(d.entries||[]).concat({id:'iv'+Date.now().toString(36),type,date,amount:type==='note'?null:Math.round(amt*100)/100,note});}))investOpen(id);}
 async function investDel(id,eid){if(!confirm('Remove this entry?'))return;if(await put(id,d=>{d.entries=(d.entries||[]).filter(x=>x.id!==eid);}))investOpen(id);}
 async function investDetails(id){const v=k=>($$(k)||{}).value;if(await put(id,d=>{d.where=String(v('iv_where')||'').slice(0,60);if($$('iv_option'))d.option=String(v('iv_option')||'').slice(0,60);if($$('iv_cap'))d.cap=parseFloat(v('iv_cap'))||0;if($$('iv_goal'))d.goal=parseFloat(v('iv_goal'))||0;})){toastMsg('Saved ✓');investOpen(id);}}
 function investList(){$$('sheet').innerHTML='<button class="close" onclick="closeSheet()">✕</button>'+investHome();openSheet();}
 function install(){const o=window.renderInvest;if(typeof o==='function'&&!o._iv){const w=function(){const r=o.apply(this,arguments);try{const box=$$('invest');if(box&&!box.querySelector('.iv-home'))box.insertAdjacentHTML('afterbegin','<div class="iv-home">'+investHome()+'</div>');}catch(_){}return r;};w._iv=true;window.renderInvest=w;}}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install);else install();
 Object.assign(window,{investOpen,investAdd,investDel,investDetails,investList});
})();

/* 🔎 Find a payment, like in the bank app, and 📎 receipts or invoices on any payment.
   Search: words (shop, note, category, account), an amount ("45.20", "50-100", ">200"), dates, account, money in/out.
   Attach: a photo or PDF is kept like the Receipts inbox (sealed with your passcode, on this device) and linked to the payment.
   Also save to: tick it and choose where (Christmas, Easter, a birthday, a trip, Luna, a Life Admin item, Tax). Those places
   show the payment and its file names, with a button to open it here. Pure logic is tested (module.exports). */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FinFind=api;})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const num=s=>{const v=parseFloat(String(s).replace(/[$,\s]/g,''));return Number.isFinite(v)?v:null;};
 /* "kmart 45.20" → words [kmart], amount 45.2. "50-100" → min/max. ">200" or "<20" too. */
 function parse(q){
  const out={words:[],amount:null,min:null,max:null};
  String(q||'').trim().toLowerCase().split(/\s+/).filter(Boolean).forEach(w=>{
   let m;
   if((m=w.match(/^\$?(\d+(?:\.\d+)?)\s*-\s*\$?(\d+(?:\.\d+)?)$/))){out.min=+m[1];out.max=+m[2];return;}
   if((m=w.match(/^([<>])\$?(\d+(?:\.\d+)?)$/))){if(m[1]==='>')out.min=+m[2];else out.max=+m[2];return;}
   if(/^\$?\d+(\.\d{1,2})?$/.test(w)){out.amount=num(w);return;}
   out.words.push(w);
  });
  return out;
 }
 function matches(t,q,ctx){
  if(!t||t.deleted)return false;const a=Math.abs(+t.amount||0);
  if(q.amount!=null&&Math.abs(a-q.amount)>0.005&&!(Number.isInteger(q.amount)&&Math.floor(a)===q.amount))return false;
  if(q.min!=null&&a<q.min-0.005)return false;if(q.max!=null&&a>q.max+0.005)return false;
  if(ctx&&ctx.from&&t.date<ctx.from)return false;if(ctx&&ctx.to&&t.date>ctx.to)return false;
  if(ctx&&ctx.acct&&t.acct!==ctx.acct)return false;
  if(ctx&&ctx.dir==='in'&&!(+t.amount>0))return false;if(ctx&&ctx.dir==='out'&&!(+t.amount<0))return false;
  if(ctx&&ctx.files&&!(t.files&&t.files.length))return false;
  if(!q.words.length)return true;
  const hay=[t.note,t.userNote,ctx&&ctx.catName?ctx.catName(t.cat):t.cat,ctx&&ctx.acctName?ctx.acctName(t.acct):t.acct,(t.files||[]).map(f=>f.name).join(' ')].join(' ').toLowerCase();
  return q.words.every(w=>hay.includes(w));
 }
 function search(txns,text,ctx){const q=parse(text);return (txns||[]).filter(t=>matches(t,q,ctx)).sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.id).localeCompare(String(a.id)));}
 /* What other sections may show: payments you chose to save there (no file contents, just names). */
 function published(txns,catName,acctName){
  const out=[];(txns||[]).forEach(t=>{if(!t||t.deleted||!(t.saveTo||[]).length)return;(t.saveTo||[]).forEach(d=>out.push({txnId:String(t.id),date:t.date,amount:Math.round(+t.amount*100)/100,note:String(t.userNote||t.note||'').slice(0,80),cat:catName?catName(t.cat):t.cat,acct:acctName?acctName(t.acct):t.acct,files:(t.files||[]).map(f=>({id:f.id,name:f.name})),to:d}));});
  return out.sort((a,b)=>b.date.localeCompare(a.date));
 }
 return {parse,matches,search,published};
});

/* ---------------- Finance page ---------------- */
(function(){
 if(typeof window==='undefined'||typeof document==='undefined'||typeof FinFind==='undefined'||!/\/finance\//.test(location.pathname))return;
 const Q=window.FinFind,K_PUB='lh_fin_attach_v1';
 const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const $$=id=>document.getElementById(id);
 const money=n=>{try{return AUD(n);}catch(_){return '$'+(+n||0).toFixed(2);}};
 const day=d=>{try{return FinDates.short(d);}catch(_){return d;}};
 const catName=id=>{try{const c=CATS.find(x=>x.id===id);return c?((c.e?c.e+' ':'')+c.n):id;}catch(_){return id;}};
 const acctName=id=>{try{return (acctById(id)||{}).name||id;}catch(_){return id;}};
 let S={text:'',acct:'',dir:'',from:'',to:'',files:false};
 function results(){return Q.search(TXNS,S.text,{acct:S.acct,dir:S.dir,from:S.from,to:S.to,files:S.files,catName,acctName});}
 function rowsHtml(){
  const r=results(),list=r.slice(0,150);
  return '<p class="fx-small" style="margin:6px 0">'+(r.length?r.length+' payment'+(r.length===1?'':'s')+(r.length>150?' (newest 150 shown)':''):'Nothing found. Try fewer words, or an amount like 45.20.')+(r.length?' · total '+money(r.reduce((s,t)=>s+(+t.amount||0),0)):'')+'</p>'
   +list.map(t=>'<button type="button" class="fs-row" onclick="txnPayOpen(\''+e(t.id)+'\')"><span><b>'+e(t.userNote||t.note||'Payment')+'</b><small>'+e(day(t.date))+' · '+e(acctName(t.acct))+' · '+e(catName(t.cat))+((t.files||[]).length?' · 📎 '+t.files.length:'')+((t.saveTo||[]).length?' · 🔗':'')+'</small></span><b class="'+(+t.amount<0?'':'pos')+'">'+money(t.amount)+'</b></button>').join('');
 }
 const css='<style>.fs-row{display:flex;justify-content:space-between;gap:10px;width:100%;text-align:left;border:0;border-top:1px solid var(--line,#eadfce);background:transparent;padding:10px 2px;font:inherit;color:inherit;cursor:pointer}.fs-row small{display:block;color:var(--ink-faint,#6b6157);font-size:12px;margin-top:2px}.fs-row b.pos{color:var(--good,#2c8a5a)}.fs-f{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px}.fs-f select,.fs-f input,.fs-q{width:100%;box-sizing:border-box;padding:10px;border-radius:12px;border:1px solid var(--line,#eadfce);font:inherit}.fs-chips{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}.fs-chips button{border:1px solid var(--line,#eadfce);background:#fff;border-radius:999px;padding:6px 12px;font:inherit;font-size:13px;font-weight:700;cursor:pointer}.fs-chips button.on{background:#3a73aa;color:#fff;border-color:#3a73aa}.fs-file{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 0;border-top:1px solid var(--line,#eadfce)}</style>';
 function txnSearchOpen(text){
  if(typeof text==='string')S.text=text;
  const chip=(k,v,l)=>'<button type="button" class="'+(S[k]===v?'on':'')+'" onclick="txnSearchSet(\''+k+'\','+(typeof v==='boolean'?v:'\''+v+'\'')+')">'+l+'</button>';
  $$('sheet').innerHTML=css+'<button class="close" onclick="closeSheet()">✕</button><h2>🔎 Find a payment</h2>'
   +'<input id="fs_q" class="fs-q" type="search" placeholder="Shop, note or amount (e.g. kmart 45.20)" value="'+e(S.text)+'" oninput="txnSearchType(this.value)" autocomplete="off">'
   +'<div class="fs-f"><select onchange="txnSearchSet(\'acct\',this.value)"><option value="">All accounts</option>'+(ACCTS||[]).map(a=>'<option value="'+e(a.id)+'"'+(S.acct===a.id?' selected':'')+'>'+e(a.name)+'</option>').join('')+'</select><span></span><input type="date" value="'+e(S.from)+'" onchange="txnSearchSet(\'from\',this.value)" aria-label="From"><input type="date" value="'+e(S.to)+'" onchange="txnSearchSet(\'to\',this.value)" aria-label="To"></div>'
   +'<div class="fs-chips">'+chip('dir','','All')+chip('dir','out','Money out')+chip('dir','in','Money in')+chip('files',!S.files,S.files?'📎 With receipts ✓':'📎 With receipts')+'</div>'
   +'<div id="fs_res">'+rowsHtml()+'</div>';
  openSheet();const q=$$('fs_q');if(q&&!text)setTimeout(()=>{try{q.focus();}catch(_){}},50);
 }
 let tmr=null;
 function txnSearchType(v){S.text=v;clearTimeout(tmr);tmr=setTimeout(()=>{const r=$$('fs_res');if(r)r.innerHTML=rowsHtml();},180);}
 function txnSearchSet(k,v){S[k]=v;txnSearchOpen(S.text);}
 /* Where a payment can also be saved */
 function places(){
  const out=[['christmas','🎄 Christmas'],['easter','🐣 Easter'],['birthday:Thea','🎂 Thea\'s birthday'],['birthday:Levi','🎂 Levi\'s birthday'],['birthday:*','🎁 Other birthdays'],['luna','🐕 Luna'],['tax','🧾 Tax receipts']];
  try{const v=JSON.parse(localStorage.getItem('trip_v1')||'null');(v&&v.trips||[]).forEach(t=>out.push(['trip:'+t.id,(t.emoji||'✈️')+' '+t.name]));}catch(_){}
  try{const la=JSON.parse(localStorage.getItem('la_items')||'[]');(Array.isArray(la)?la:[]).filter(i=>i&&!i.done).slice(0,60).forEach(i=>out.push(['admin:'+i.id,'📋 Life Admin: '+i.name]));}catch(_){}
  return out;
 }
 const toDest=v=>v.startsWith('trip:')?{kind:'trip',id:v.slice(5)}:v.startsWith('birthday:')?{kind:'birthday',person:v.slice(9)}:v.startsWith('admin:')?{kind:'admin',id:v.slice(6)}:{kind:v};
 const destKey=d=>d.kind==='trip'||d.kind==='admin'?d.kind+':'+d.id:d.kind==='birthday'?'birthday:'+d.person:d.kind;
 const destName=d=>(places().find(p=>p[0]===destKey(d))||[0,destKey(d)])[1];
 function txnPayOpen(id){
  const t=TXNS.find(x=>String(x.id)===String(id));if(!t)return;
  const files=t.files||[],to=t.saveTo||[];
  let h=css+'<button class="close" onclick="closeSheet()">✕</button><button class="fx-back" onclick="txnSearchOpen()">‹ Find a payment</button><h2>'+e(t.userNote||t.note||'Payment')+'</h2>'
   +'<p class="fx-small" style="font-size:14px">'+e(day(t.date))+' · '+e(acctName(t.acct))+' · '+e(catName(t.cat))+' · <b>'+money(t.amount)+'</b></p>'
   +'<button class="btn ghost" style="width:100%" onclick="openEditTxn(\''+e(t.id)+'\')">✏️ Edit the payment (category, note, date)</button>'
   +'<h3 style="margin:16px 0 4px">📎 Receipts & invoices</h3>'
   +(files.length?files.map(f=>'<div class="fs-file"><span>'+(f.type==='application/pdf'?'📄':'🖼️')+' '+e(f.name)+'</span><span><button class="fh-link" onclick="finFileView(\''+e(f.id)+'\')">Open</button> · <button class="fh-link" onclick="txnFileRemove(\''+e(t.id)+'\',\''+e(f.id)+'\')">Remove</button></span></div>').join(''):'<p class="fx-small">None yet.</p>')
   +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px"><label class="btn dark" style="text-align:center;cursor:pointer">📷 Photo<input type="file" accept="image/*" capture="environment" hidden onchange="txnAttach(\''+e(t.id)+'\',this.files)"></label><label class="btn ghost" style="text-align:center;cursor:pointer">📄 Choose file<input type="file" accept="image/*,application/pdf" multiple hidden onchange="txnAttach(\''+e(t.id)+'\',this.files)"></label></div>'
   +'<p class="fx-small">Photos and PDFs stay on this device, sealed with your passcode. Up to 2 MB each.</p>'
   +'<h3 style="margin:16px 0 4px">🔗 Also save to</h3>'
   +(to.length?to.map((d,i)=>'<div class="fs-file"><span>'+e(destName(d))+'</span><button class="fh-link" onclick="txnDestRemove(\''+e(t.id)+'\','+i+')">Remove</button></div>').join(''):'')
   +'<label style="display:flex;gap:8px;align-items:center;margin-top:8px;font-weight:700"><input type="checkbox" id="fs_to_on" style="width:22px;height:22px" onchange="document.getElementById(\'fs_to_box\').style.display=this.checked?\'block\':\'none\'"> Save this payment somewhere else too</label>'
   +'<div id="fs_to_box" style="display:none;margin-top:6px"><select id="fs_to" class="fs-q">'+places().map(p=>'<option value="'+e(p[0])+'">'+e(p[1])+'</option>').join('')+'</select><button class="btn dark" style="width:100%;margin-top:8px" onclick="txnDestSave(\''+e(t.id)+'\')">Save there</button></div>';
  $$('sheet').innerHTML=h;openSheet();
 }
 async function saveTxns(){await saveAtomic({[K_TXNS]:TXNS});publish();}
 async function txnAttach(id,list){
  const t=TXNS.find(x=>String(x.id)===String(id));if(!t)return;
  for(const file of [...list||[]]){
   try{
    const isPdf=file.type==='application/pdf'||/\.pdf$/i.test(file.name),isImg=String(file.type).startsWith('image/');
    if(!isPdf&&!isImg)throw Error(file.name+' is not a photo or PDF.');
    const data=isImg?await finShrinkImage(file):await finReadAsDataUrl(file);
    if(data.length*0.75>(typeof FILE_MAX!=='undefined'?FILE_MAX:2097152))throw Error(file.name+' is over 2 MB. Try a smaller copy.');
    const used=Object.values(load(K_FILES_DATA,{})).reduce((n,x)=>n+((x.plain||x.ct||'').length),0);
    if(used+data.length>4200000)throw Error('Receipt storage is full (about 4 MB). Remove some old ones first.');
    const fid=typeof uid==='function'?uid():'f'+Date.now();await finFileStore(fid,data);
    const all=finFiles();all.unshift({id:fid,name:file.name||'Photo',type:isPdf?'application/pdf':'image/jpeg',added:new Date().toISOString(),status:'filed',filedTo:'Payment: '+(t.note||'').slice(0,40),txnId:String(t.id),fields:{shop:'',amount:Math.abs(+t.amount||0),date:t.date,dueDate:'',kind:'receipt'},text:'',owner:'jaimi'});save(K_FILES,all);
    t.files=(t.files||[]).concat({id:fid,name:file.name||'Photo',type:isPdf?'application/pdf':'image/jpeg'});
   }catch(err){toastMsg(err.message||'Could not add that file.');}
  }
  try{await saveTxns();}catch(_){toastMsg('Could not save. Try again.');return;}
  toastMsg('📎 Attached ✓');txnPayOpen(id);
 }
 async function txnFileRemove(id,fid){
  const t=TXNS.find(x=>String(x.id)===String(id));if(!t||!confirm('Remove this file from the payment?'))return;
  t.files=(t.files||[]).filter(f=>f.id!==fid);const all=finFiles().filter(f=>f.id!==fid);save(K_FILES,all);const d=load(K_FILES_DATA,{});delete d[fid];save(K_FILES_DATA,d);
  await saveTxns();txnPayOpen(id);
 }
 async function txnDestSave(id){
  const t=TXNS.find(x=>String(x.id)===String(id)),v=($$('fs_to')||{}).value;if(!t||!v)return;const d=toDest(v);
  if((t.saveTo||[]).some(x=>destKey(x)===destKey(d))){toastMsg('Already saved there');return;}
  t.saveTo=(t.saveTo||[]).concat(d);
  if(d.kind==='tax'){try{const rec={id:uid(),name:t.note||'Payment',amount:Math.abs(+t.amount||0),date:t.date,fileName:(t.files&&t.files[0]&&t.files[0].name)||'',fromTxn:String(t.id)};TAX.profiles.jaimi.receipts.push(rec);saveTax();const f0=t.files&&t.files[0];if(f0){const data=await finFileData(f0.id);if(data){const files=load(K_TAX_FILES,{});files[rec.id]={name:f0.name,type:f0.type,data};save(K_TAX_FILES,files);}}}catch(_){}}
  await saveTxns();toastMsg('Saved to '+destName(d)+' ✓');txnPayOpen(id);
 }
 async function txnDestRemove(id,i){const t=TXNS.find(x=>String(x.id)===String(id));if(!t)return;t.saveTo=(t.saveTo||[]).filter((_,j)=>j!==i);await saveTxns();txnPayOpen(id);}
 /* Christmas, Easter, birthdays, trips and Life Admin read this (names and amounts only). */
 function publish(){try{const list=Q.published(TXNS,catName,acctName),val=JSON.stringify(list),old=localStorage.getItem(K_PUB);if(old!==val&&(list.length||old!=null))localStorage.setItem(K_PUB,val);}catch(_){}}
 function install(){
  const o=window.openEditTxn;
  if(typeof o==='function'&&!o._fs){const w=function(id){const r=o.apply(this,arguments);try{const s=$$('sheet'),t=TXNS.find(x=>String(x.id)===String(id));if(s&&t&&!s.querySelector('.fs-attach'))s.insertAdjacentHTML('beforeend','<button type="button" class="btn ghost fs-attach" style="width:100%;margin-top:10px" onclick="txnPayOpen(\''+e(t.id)+'\')">📎 Receipts'+((t.files||[]).length?' ('+t.files.length+')':'')+' · 🔗 save to a tracker or Life Admin</button>');}catch(_){}return r;};w._fs=true;window.openEditTxn=w;}
  setTimeout(publish,2500);window.addEventListener('finance-data-updated',()=>setTimeout(publish,800));
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install);else install();
 Object.assign(window,{txnSearchOpen,txnSearchType,txnSearchSet,txnPayOpen,txnAttach,txnFileRemove,txnDestSave,txnDestRemove,txnPublishAttach:publish});
})();

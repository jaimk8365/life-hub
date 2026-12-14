/* ✂️ Split a payment into as many parts as you like (Bunnings: some for Luna, some for the house).
   The bank line stays one payment: it keeps the first part, and each other part is its own line on the same day and
   account (src:'split', splitOf), so balances, budgets and categories all add up. Bank checks join the parts back
   together (splitTotal). The bank feed keeps the first part (amountOverride). Undo puts it back to one payment.
   Pure logic is tested (module.exports). The screen runs only in Jaimi's Finance page. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FinSplit=api;})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const c=n=>Math.round((+n||0)*100);
 const total=t=>t.splitTotal!=null?+t.splitTotal:+t.amount;
 /* parts: [{cat, amount (positive), note}] — amounts are sizes; the sign follows the payment. */
 function check(t,parts){
  const T=Math.abs(c(total(t))),sum=(parts||[]).reduce((s,p)=>s+c(Math.abs(+p.amount||0)),0);
  if(!parts||parts.length<2)return 'Add at least two parts.';
  if(parts.some(p=>!p.cat))return 'Choose a category for every part.';
  if(parts.some(p=>!(c(p.amount)>0)))return 'Every part needs an amount.';
  if(sum!==T)return 'The parts add up to $'+(sum/100).toFixed(2)+'. They need to add up to $'+(T/100).toFixed(2)+'.';
  return null;
 }
 function apply(txns,id,parts,at){
  const t=(txns||[]).find(x=>String(x.id)===String(id));if(!t)throw Error('Payment not found.');
  const err=check(t,parts);if(err)throw Error(err);
  const sign=total(t)<0?-1:1,T=total(t),feed=t.src==='pocketsmith';
  const first={...t,splitTotal:Math.round(T*100)/100,amount:sign*Math.abs(+parts[0].amount),cat:parts[0].cat,categoryOverride:true,splitAt:at||null};
  if(parts[0].note)first.userNote=String(parts[0].note).slice(0,200);
  if(feed){if(first.amountOverride==null||t.splitTotal!=null)first.amountOverride=first.amount;first.splitOverride=true;}
  const keep=new Map();parts.slice(1).forEach((p,i)=>{const cid=String(t.id)+'~s'+(i+2);keep.set(cid,{id:cid,acct:t.acct,date:t.date,amount:sign*Math.abs(+p.amount),cat:p.cat,note:t.note||'',userNote:p.note?String(p.note).slice(0,200):undefined,src:'split',splitOf:String(t.id),categoryOverride:true,needsReview:false,createdAt:at||null});});
  const out=[];
  for(const x of txns){
   if(x===t){out.push(first);continue;}
   if(x.splitOf===String(t.id)){const n=keep.get(String(x.id));if(n){out.push({...x,...n,deleted:false});keep.delete(String(x.id));}else out.push({...x,deleted:true});continue;}
   out.push(x);
  }
  keep.forEach(n=>out.push(n));
  return out;
 }
 function undo(txns,id){
  const t=(txns||[]).find(x=>String(x.id)===String(id));if(!t||t.splitTotal==null)return txns;
  return txns.map(x=>{
   if(x===t){const n={...x,amount:+x.splitTotal};delete n.splitTotal;delete n.splitAt;if(n.splitOverride){delete n.amountOverride;delete n.splitOverride;}return n;}
   if(x.splitOf===String(id))return {...x,deleted:true};
   return x;
  });
 }
 function parts(txns,id){
  const t=(txns||[]).find(x=>String(x.id)===String(id));if(!t)return [];
  const kids=(txns||[]).filter(x=>x.splitOf===String(id)&&!x.deleted).sort((a,b)=>String(a.id).localeCompare(String(b.id),undefined,{numeric:true}));
  return [t,...kids].map(x=>({cat:x.cat,amount:Math.abs(+x.amount),note:x===t?(t.splitTotal!=null?t.userNote||'':''):x.userNote||''}));
 }
 return {check,apply,undo,parts,total};
});

/* ---------------- Screen ---------------- */
(function(){
 if(typeof window==='undefined'||typeof document==='undefined'||typeof FinSplit==='undefined'||!/\/finance\//.test(location.pathname))return;
 const P=window.FinSplit;
 const e=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
 const $$=id=>document.getElementById(id);
 const money=n=>{try{return AUD(n);}catch(_){return '$'+(+n||0).toFixed(2);}};
 let cur=null;
 function opts(sel){try{return FinCats.optionsHtml(CATS.filter(x=>!['income','transfer'].includes(x.id)),{overrides:load('fin_cat_groups_v1',{}),selected:sel});}catch(_){return CATS.map(x=>'<option value="'+e(x.id)+'"'+(x.id===sel?' selected':'')+'>'+e((x.e||'')+' '+x.n)+'</option>').join('');}}
 function splitOpen(id){
  const t=TXNS.find(x=>String(x.id)===String(id));if(!t)return;
  if(t.splitOf){splitOpen(t.splitOf);return;}
  const T=Math.abs(P.total(t));
  cur={id:String(t.id),parts:t.splitTotal!=null?P.parts(TXNS,t.id):[{cat:t.cat==='other'?'':t.cat,amount:'',note:''},{cat:'',amount:'',note:''}],T};
  draw();
 }
 function draw(){
  const t=TXNS.find(x=>String(x.id)===cur.id);if(!t)return;
  const used=cur.parts.reduce((s,p)=>s+(Math.round((+p.amount||0)*100)),0),left=(Math.round(cur.T*100)-used)/100;
  let h='<button class="close" onclick="closeSheet()">✕</button><h2>✂️ Split this payment</h2><p class="fx-small" style="font-size:14px"><b>'+e(t.note||'Payment')+'</b><br>'+e(t.date)+' · '+money(cur.T)+'</p>'
   +'<p class="fx-small">Give each part a category and an amount. Split it as many times as you like. The bank still sees one payment.</p>';
  cur.parts.forEach((p,i)=>{h+='<div style="border:1px solid var(--line,#eadfce);border-radius:14px;padding:10px;margin:8px 0"><div style="display:flex;justify-content:space-between;align-items:center"><b>Part '+(i+1)+'</b>'+(cur.parts.length>2?'<button type="button" class="fh-link" onclick="splitRemove('+i+')">Remove</button>':'')+'</div>'
   +'<select style="width:100%;margin-top:6px;padding:9px;border-radius:10px" onchange="splitSet('+i+',\'cat\',this.value)"><option value="">Choose a category…</option>'+opts(p.cat)+'</select>'
   +'<div style="display:grid;grid-template-columns:1fr 2fr;gap:6px;margin-top:6px"><input inputmode="decimal" placeholder="$0.00" value="'+e(p.amount)+'" oninput="splitSet('+i+',\'amount\',this.value)" style="padding:9px;border-radius:10px;border:1px solid var(--line,#eadfce)"><input placeholder="What was it? (optional)" value="'+e(p.note)+'" oninput="splitSet('+i+',\'note\',this.value,true)" style="padding:9px;border-radius:10px;border:1px solid var(--line,#eadfce)"></div>'
   +(Math.abs(left)>0.004?'<button type="button" class="fh-link" style="margin-top:4px" onclick="splitFill('+i+')">Use the rest here ('+money(Math.max(0,left+(+p.amount||0)))+')</button>':'')+'</div>';});
  h+='<p id="sp_left" style="font-weight:800;margin:6px 0;color:'+(Math.abs(left)<0.005?'var(--good,#2c8a5a)':'var(--bad,#c0392b)')+'">'+(Math.abs(left)<0.005?'✅ All '+money(cur.T)+' is split':left>0?money(left)+' still to give a category':money(-left)+' too much')+'</p>'
   +'<button class="btn ghost" style="width:100%" onclick="splitAdd()">＋ Add another part</button>'
   +'<button class="btn dark" style="width:100%;margin-top:8px" onclick="splitSave()">Save split</button>'
   +(t.splitTotal!=null?'<button class="btn ghost" style="width:100%;margin-top:8px" onclick="splitUndo()">↩︎ Undo the split (back to one payment)</button>':'');
  $$('sheet').innerHTML=h;openSheet();
 }
 function splitSet(i,k,v,quiet){cur.parts[i][k]=k==='amount'?String(v).replace(/[^0-9.]/g,''):v;if(k==='amount'){const used=cur.parts.reduce((s,p)=>s+Math.round((+p.amount||0)*100),0),left=(Math.round(cur.T*100)-used)/100,el=$$('sp_left');if(el){el.textContent=Math.abs(left)<0.005?'✅ All '+money(cur.T)+' is split':left>0?money(left)+' still to give a category':money(-left)+' too much';el.style.color=Math.abs(left)<0.005?'var(--good,#2c8a5a)':'var(--bad,#c0392b)';}}else if(!quiet&&k==='cat'){}}
 function splitFill(i){const others=cur.parts.reduce((s,p,j)=>j===i?s:s+Math.round((+p.amount||0)*100),0);cur.parts[i].amount=((Math.round(cur.T*100)-others)/100).toFixed(2);draw();}
 function splitAdd(){cur.parts.push({cat:'',amount:'',note:''});draw();}
 function splitRemove(i){cur.parts.splice(i,1);draw();}
 async function splitSave(){
  let next;try{next=P.apply(TXNS,cur.id,cur.parts.map(p=>({cat:p.cat,amount:+p.amount,note:p.note})),new Date().toISOString());}catch(err){toastMsg(err.message);return;}
  const before=TXNS.slice();TXNS.length=0;next.forEach(t=>TXNS.push(t));
  try{await saveAtomic({[K_TXNS]:TXNS});}catch(_){TXNS.length=0;before.forEach(t=>TXNS.push(t));toastMsg('Could not save. Nothing changed.');return;}
  toastMsg('✂️ Split into '+cur.parts.length+' ✓');try{render();}catch(_){}closeSheet();
 }
 async function splitUndo(){
  if(!confirm('Put this back as one payment?'))return;const next=P.undo(TXNS,cur.id),before=TXNS.slice();TXNS.length=0;next.forEach(t=>TXNS.push(t));
  try{await saveAtomic({[K_TXNS]:TXNS});}catch(_){TXNS.length=0;before.forEach(t=>TXNS.push(t));toastMsg('Could not save. Nothing changed.');return;}
  toastMsg('Back to one payment ✓');try{render();}catch(_){}closeSheet();
 }
 function install(){
  const o=window.openEditTxn;
  if(typeof o==='function'&&!o._sp){const w=function(id){const r=o.apply(this,arguments);try{const s=$$('sheet'),t=TXNS.find(x=>String(x.id)===String(id));if(s&&t&&!s.querySelector('.sp-btn'))s.insertAdjacentHTML('beforeend','<button type="button" class="btn ghost sp-btn" style="width:100%;margin-top:8px" onclick="splitOpen(\''+e(t.id)+'\')">✂️ '+(t.splitTotal!=null||t.splitOf?'Change the split':'Split this payment')+'</button>');}catch(_){}return r;};w._sp=true;Object.keys(o).forEach(k=>{try{w[k]=o[k];}catch(_){}});window.openEditTxn=w;}
  const p=window.txnPayOpen;
  if(typeof p==='function'&&!p._sp){const w=function(id){const r=p.apply(this,arguments);try{const s=$$('sheet'),t=TXNS.find(x=>String(x.id)===String(id));if(s&&t){const b=s.querySelector('.btn.ghost');if(b)b.insertAdjacentHTML('afterend','<button type="button" class="btn ghost" style="width:100%;margin-top:6px" onclick="splitOpen(\''+e(t.id)+'\')">✂️ '+(t.splitTotal!=null||t.splitOf?'Change the split':'Split this payment')+'</button>');}}catch(_){}return r;};w._sp=true;window.txnPayOpen=w;}
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(install,50));else setTimeout(install,50);
 Object.assign(window,{splitOpen,splitSet,splitFill,splitAdd,splitRemove,splitSave,splitUndo});
})();

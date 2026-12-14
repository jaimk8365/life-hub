/* Categories in sections (Everyday essentials, Fixed expenses, Lifestyle, Allocated money, Internal transfers & income,
   Other), the same complete list in every picker, your own categories in any section with an emoji, and merging
   funds that ended up twice. Finance page only. Sorting rules live in finance/categories.js (FinCats). */
(function(){
 if(typeof window==='undefined'||typeof document==='undefined'||typeof FinCats==='undefined')return;
 const K_GROUPS='fin_cat_groups_v1',K_MERGED='fin_funds_merged_v1';
 const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const overrides=()=>{try{return load(K_GROUPS,{})||{};}catch(_){return {};}};
 const cats=()=>{try{return CATS;}catch(_){return [];}};
 const isCat=new Set();const refreshIds=()=>{isCat.clear();cats().forEach(c=>isCat.add(String(c.id)));};
 const SPECIAL=new Set(['','__new','__oneoff','other']);

 /* ---- Every <select> that lists categories: grouped into sections, and none missing ---- */
 function regroupSelect(sel){
  if(!sel||sel.dataset.cg==='1'||sel.querySelector('optgroup'))return;
  refreshIds();
  const opts=[...sel.options],catOpts=opts.filter(o=>isCat.has(o.value)&&o.value!=='other');
  if(catOpts.length<8)return; // not a category picker
  const selected=sel.value,firstCat=opts.indexOf(catOpts[0]);
  const before=opts.slice(0,firstCat).filter(o=>!isCat.has(o.value)||o.value==='other'),after=opts.slice(firstCat).filter(o=>!isCat.has(o.value)||o.value==='other');
  const label=new Map(catOpts.map(o=>[o.value,o.textContent]));
  // Pickers used to leave some out (Transfer, Income, Cash…); show the whole list. The current one is kept.
  const list=cats().filter(c=>c.id!=='other');
  sel.dataset.cg='1';
  sel.innerHTML='';before.forEach(o=>sel.appendChild(o));
  sel.insertAdjacentHTML('beforeend',FinCats.grouped(list,overrides()).map(g=>'<optgroup label="'+e(g.e+' '+g.n)+'">'+g.cats.map(c=>'<option value="'+e(c.id)+'">'+e(label.get(String(c.id))||((c.e||'')+' '+c.n))+'</option>').join('')+'</optgroup>').join(''));
  after.forEach(o=>sel.appendChild(o));
  sel.value=selected;
 }
 /* ---- Chip grids (Add / Edit a payment): a small heading for each section ---- */
 function regroupGrid(grid){
  if(!grid||grid.querySelector('.cg-h'))return;
  const btns=[...grid.children].filter(b=>b.tagName==='BUTTON');if(btns.length<8)return;
  const idOf=b=>{const m=String(b.getAttribute('onclick')||'').match(/cat='([^']+)'/);return m?m[1]:null;};
  const byId=new Map();btns.forEach(b=>{const id=idOf(b);if(id)byId.set(id,b);});if(byId.size<8)return;
  const extra=btns.filter(b=>!idOf(b)),frag=document.createDocumentFragment();
  FinCats.grouped(cats().filter(c=>byId.has(c.id)),overrides()).forEach(g=>{const h=document.createElement('div');h.className='cg-h';h.textContent=g.e+' '+g.n;frag.appendChild(h);g.cats.forEach(c=>frag.appendChild(byId.get(c.id)));});
  extra.forEach(b=>frag.appendChild(b));
  grid.appendChild(frag);
 }
 function sweep(root){
  try{(root.querySelectorAll?root:document).querySelectorAll('select').forEach(regroupSelect);}catch(_){}
  try{(root.querySelectorAll?root:document).querySelectorAll('.catgrid').forEach(regroupGrid);}catch(_){}
 }
 let queued=false;
 const obs=new MutationObserver(()=>{if(queued)return;queued=true;setTimeout(()=>{queued=false;sweep(document);},20);}); // a timer, not a frame callback: those pause while Finance is hidden
 /* ---- The category picker: the phone/computer's own drop-down greys out section names and cannot make them bold,
    so grouped category pickers open this list instead. Same select underneath: choosing sets its value and fires
    "change", so every screen works as before. ---- */
 let pickFor=null;
 function closePicker(){const d=document.getElementById('cg-pick');if(d)d.remove();pickFor=null;}
 function openPicker(sel){
  if(!sel||sel.disabled)return;closePicker();pickFor=sel;
  const row=o=>'<button type="button" class="cgp-o'+(o.value===sel.value&&o.value!==''?' on':'')+'" data-v="'+e(o.value)+'">'+e(o.textContent)+(o.value===sel.value&&o.value!==''?'<span>✓</span>':'')+'</button>';
  let list='';
  [...sel.children].forEach(n=>{
   if(n.tagName==='OPTGROUP')list+='<div class="cgp-g"><div class="cgp-h">'+e(n.label)+'</div>'+[...n.children].map(row).join('')+'</div>';
   else if(n.tagName==='OPTION'&&n.value!==''&&!n.disabled)list+='<div class="cgp-g">'+row(n)+'</div>';
  });
  const d=document.createElement('div');d.id='cg-pick';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');
  d.innerHTML='<div class="cgp-box"><div class="cgp-top"><b>'+e(sel.getAttribute('aria-label')||'Choose a category')+'</b><button type="button" class="cgp-x" aria-label="Close">✕</button></div>'
   +'<input class="cgp-q" type="search" placeholder="🔍 Find a category" autocomplete="off"><div class="cgp-list">'+list+'</div></div>';
  document.body.appendChild(d);
  const q=d.querySelector('.cgp-q');
  q.addEventListener('input',()=>{const s=q.value.trim().toLowerCase();d.querySelectorAll('.cgp-g').forEach(g=>{let any=false;g.querySelectorAll('.cgp-o').forEach(b=>{const show=!s||b.textContent.toLowerCase().includes(s);b.hidden=!show;any=any||show;});const h=g.querySelector('.cgp-h');if(h&&s&&h.textContent.toLowerCase().includes(s)){g.querySelectorAll('.cgp-o').forEach(b=>b.hidden=false);any=true;}g.hidden=!any;});});
  d.addEventListener('click',ev=>{
   const b=ev.target.closest('.cgp-o');
   if(b){const s=pickFor;closePicker();if(s){s.value=b.dataset.v;s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new Event('change',{bubbles:true}));}return;}
   if(ev.target.closest('.cgp-x')||ev.target===d)closePicker();
  });
  d.addEventListener('keydown',ev=>{if(ev.key==='Escape'){ev.stopPropagation();closePicker();sel.focus();}});
  const on=d.querySelector('.cgp-o.on');if(on)on.scrollIntoView({block:'center'});
  if(window.matchMedia&&matchMedia('(hover:hover)').matches)q.focus();
 }
 window.catPickerOpen=openPicker;
 const grouped=t=>t&&t.closest?t.closest('select[data-cg="1"]'):null;
 let touch=null;
 document.addEventListener('mousedown',ev=>{const s=grouped(ev.target);if(!s||ev.button!==0)return;ev.preventDefault();s.focus();openPicker(s);},true);
 document.addEventListener('touchstart',ev=>{const s=grouped(ev.target);if(!s)return;ev.preventDefault();const p=ev.touches[0];touch={s,x:p.clientX,y:p.clientY};},{capture:true,passive:false});
 document.addEventListener('touchend',ev=>{if(!touch)return;const p=ev.changedTouches[0],t=touch;touch=null;if(Math.abs(p.clientX-t.x)<12&&Math.abs(p.clientY-t.y)<12)openPicker(t.s);},true);
 document.addEventListener('keydown',ev=>{const s=grouped(ev.target);if(!s)return;if(ev.key==='Enter'||ev.key===' '||(ev.altKey&&ev.key==='ArrowDown')){ev.preventDefault();openPicker(s);}},true);
 function start(){
  const s=document.createElement('style');s.textContent='.catgrid .cg-h{grid-column:1/-1;font:800 15px Nunito,system-ui,sans-serif;letter-spacing:.02em;color:var(--ink);margin:14px 2px 4px;padding-bottom:4px;border-bottom:2px solid var(--line)}'
   +'.cs-sec{margin:18px 0 6px;font:800 16px Nunito,sans-serif;letter-spacing:.02em;color:var(--ink);padding-bottom:4px;border-bottom:2px solid var(--line)}.cs-row{display:flex;align-items:center;gap:10px;padding:8px 2px;border-bottom:1px solid var(--line)}.cs-row span{flex:1;font-weight:700}.cs-row select{max-width:46%;font:inherit;font-size:13px;border:1px solid var(--line);border-radius:10px;padding:6px;background:var(--card);color:var(--ink)}'
   +'.cs-dupe{border:2px dashed var(--line);border-radius:16px;padding:12px;margin:8px 0}.cs-dupe p{margin:0 0 8px;font-size:14px}.cs-add{border:2px solid var(--line);border-radius:18px;padding:14px;margin-top:16px}.cs-add input,.cs-add select{width:100%;font:inherit;border:1px solid var(--line);border-radius:12px;padding:10px;margin:4px 0 10px;background:var(--card);color:var(--ink)}';
  s.textContent+='.cs-name{flex:1;text-align:left;border:0;background:none;font:inherit;font-weight:700;color:var(--ink);padding:4px 0;cursor:pointer}.cs-name small{display:block;font-weight:700;font-size:12px;color:#1A7FBD}';
  s.textContent+='#cg-pick{position:fixed;inset:0;z-index:2147482000;background:rgba(20,30,40,.45);display:flex;align-items:center;justify-content:center;padding:14px}#cg-pick .cgp-box{background:var(--card,#fff);color:var(--ink,#1F3442);border-radius:20px;width:100%;max-width:440px;max-height:86vh;display:flex;flex-direction:column;box-shadow:0 20px 50px rgba(0,0,0,.25);overflow:hidden}#cg-pick .cgp-top{display:flex;align-items:center;justify-content:space-between;padding:14px 16px 6px;font-size:18px}#cg-pick .cgp-x{border:0;background:var(--line,#eee);border-radius:50%;width:34px;height:34px;font-size:16px;cursor:pointer;color:inherit}#cg-pick .cgp-q{margin:4px 16px 8px;padding:11px 12px;border-radius:12px;border:1px solid var(--line,#ddd);font:inherit;font-size:16px;background:var(--bg,#fff);color:inherit}#cg-pick .cgp-list{overflow:auto;padding:0 10px 14px;-webkit-overflow-scrolling:touch}#cg-pick .cgp-h{position:sticky;top:0;z-index:1;background:#F1E6D1;color:var(--ink,#1F3442);font:800 16px Nunito,system-ui,sans-serif;padding:9px 12px;margin:10px 0 4px;border-radius:10px}#cg-pick .cgp-o{display:flex;justify-content:space-between;align-items:center;width:100%;text-align:left;border:0;background:none;padding:11px 14px;font:inherit;font-size:16px;color:inherit;border-radius:10px;cursor:pointer}#cg-pick .cgp-o:hover,#cg-pick .cgp-o:focus{background:rgba(47,111,163,.1);outline:none}#cg-pick .cgp-o.on{background:rgba(127,183,155,.22);font-weight:800}#cg-pick .cgp-o[hidden],#cg-pick .cgp-g[hidden]{display:none}';
  document.head.appendChild(s);
  sweep(document);obs.observe(document.body,{childList:true,subtree:true});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();

 /* ---- Categories & sections screen ---- */
 function groupSelect(id,cur){return '<select aria-label="Section" onchange="catSetGroup(\''+e(id)+'\',this.value)">'+FinCats.GROUPS.map(g=>'<option value="'+g.id+'"'+(g.id===cur?' selected':'')+'>'+e(g.e+' '+g.n)+'</option>').join('')+'</select>';}
 let addEmoji='🧾';
 function open(){
  const ov=overrides(),dupes=FinCats.fundDupes(typeof FUNDS!=='undefined'?FUNDS:[]);
  let h='<button class="close" onclick="closeSheet()">✕</button><h2>📂 Categories</h2><p>Every category sits in a section, so the lists are shorter. Move one by changing its section.</p>';
  if(dupes.length)h+='<div class="cs-sec">Doubled up</div>'+dupes.map(list=>{const keep=list[0];return list.slice(1).map(d=>'<div class="cs-dupe"><p><b>'+e((keep.emoji||'🪙')+' '+keep.name)+'</b> is here twice ('+(typeof AUD0==='function'?AUD0(+keep.saved||0)+' and '+AUD0(+d.saved||0):'')+' saved). Merge them? Payments, saved money and budget lines all move to one.</p><button class="btn dark" onclick="catMergeFunds(\''+e(keep.id)+'\',\''+e(d.id)+'\')">Merge into one</button></div>').join('');}).join('');
  const L=links(),noLinks=!Object.values(L).some(l=>l&&l.kind==='christmas')||!Object.values(L).some(l=>l&&l.kind==='trip');
  if(noLinks)h+='<div class="cs-dupe" style="border-style:solid"><p><b>🔗 Link Christmas and your trips</b><br>Payments in a linked category show up in 🎄 Christmas or ✈️ Travel, ready for you to say what each one was for.</p><button class="btn" onclick="catQuickLinks()">✨ Set up Christmas & Bali</button></div>';
  h+='<p class="fx-small" style="margin:6px 2px 0">Tap a category to rename it, change its emoji, link it, or delete it.</p>';
  FinCats.grouped(cats().filter(c=>c.id!=='other'),ov).forEach(g=>{h+='<div class="cs-sec">'+e(g.e+' '+g.n)+'</div>'+g.cats.map(c=>'<div class="cs-row"><button type="button" class="cs-name" onclick="catEditOpen(\''+e(c.id)+'\')">'+e((c.e||'')+' '+c.n)+(L[c.id]?'<small class="cs-link">🔗 '+e(linkName(L[c.id]))+'</small>':'')+'</button>'+groupSelect(c.id,FinCats.groupOf(c,ov))+'</div>').join('');});
  addEmoji='🧾';
  h+='<div class="cs-add"><h3>＋ Add a category</h3><label>Name<input id="cs_name" maxlength="40" placeholder="e.g. Kids pocket money"></label><label>Section<select id="cs_group">'+FinCats.GROUPS.map(g=>'<option value="'+g.id+'">'+e(g.e+' '+g.n)+'</option>').join('')+'</select></label><label>Emoji</label>'+(typeof catEmojiPicker==='function'?catEmojiPicker(addEmoji):'')+'<button class="btn dark" style="margin-top:10px" onclick="catAddSave()">Add category</button></div>';
  $('sheet').innerHTML=h;openSheet();
 }
 async function setGroup(id,g){
  const ov=overrides();ov[id]=g;const custom=(typeof CUSTOM_CATS!=='undefined'?CUSTOM_CATS:[]).find(c=>c.id===id);
  try{await saveAtomic(Object.assign({[K_GROUPS]:ov},custom?(custom.g=g,{[K_CUSTOM_CATS]:CUSTOM_CATS}):{}));}catch(_){toastMsg('Could not save. Nothing changed.');return;}
  toastMsg('Moved ✓');open();
 }
 async function addSave(){
  const name=($('cs_name')||{}).value,g=($('cs_group')||{}).value||'other',em=(typeof _catNewEmoji!=='undefined'&&_catNewEmoji)||addEmoji;
  const made=FinCats.makeCustom(name,em,CATS);
  if(!made){toastMsg('Type a name first');return;}
  if(made.exists){toastMsg('You already have '+made.exists.n+'. Change its section below.');return;}
  made.g=g;CUSTOM_CATS.push(made);
  try{await saveAtomic({[K_CUSTOM_CATS]:CUSTOM_CATS});}catch(_){CUSTOM_CATS.pop();toastMsg('Could not save. Nothing changed.');return;}
  FinCats.sync(CATS,CUSTOM_CATS,typeof FUNDS!=='undefined'?FUNDS:[]);toastMsg('Added '+made.e+' '+made.n+' ✓');open();
 }
 async function mergeFunds(keepId,dropId){
  const keep=FUNDS.find(f=>String(f.id)===String(keepId)),drop=FUNDS.find(f=>String(f.id)===String(dropId));if(!keep||!drop)return;
  if(!confirm('Merge the two "'+keep.name+'" funds into one? Their payments and saved money are added together.'))return;
  const r=FinCats.mergeFunds({funds:FUNDS,txns:TXNS,budget:BUDGET,catBudget:CAT_BUDGET,rules:typeof fixRules==='function'?fixRules():null},keep.id,drop.id);if(!r)return;
  const merged=load(K_MERGED,[]);merged.push({...r.removed,at:new Date().toISOString()});
  const recs={[K_FUNDS]:r.funds,[K_TXNS]:r.txns,[K_BUDGET]:r.budget,[K_CATBUDGET]:r.catBudget,[K_MERGED]:merged};if(r.rules!=null&&typeof K_CAT_RULES!=='undefined')recs[K_CAT_RULES]=r.rules;
  try{await saveAtomic(recs);}catch(_){toastMsg('Could not save. Nothing changed.');return;}
  FUNDS.length=0;r.funds.forEach(f=>FUNDS.push(f));TXNS.length=0;r.txns.forEach(t=>TXNS.push(t));BUDGET.length=0;r.budget.forEach(s=>BUDGET.push(s));
  Object.keys(CAT_BUDGET).forEach(k=>delete CAT_BUDGET[k]);Object.assign(CAT_BUDGET,r.catBudget);
  FinCats.sync(CATS,CUSTOM_CATS,FUNDS);toastMsg('Merged ✓ '+r.moved+' payment'+(r.moved===1?'':'s')+' moved');try{render();}catch(_){}open();
 }
 /* New categories made anywhere else (Sort Miscellaneous, Edit a payment) can also pick a section. */
 const _show=window.catNewShow,_save=window.catNewSave;
 if(typeof _show==='function'&&typeof _save==='function'){
  window.catNewShow=function(where){_show(where);const host=$('cn_'+where),btns=host&&host.querySelector('.cn-btns');if(btns)btns.insertAdjacentHTML('beforebegin','<label>Section<select id="cn_group">'+FinCats.GROUPS.map(g=>'<option value="'+g.id+'">'+e(g.e+' '+g.n)+'</option>').join('')+'</select></label>');};
  window.catNewSave=function(where){const g=($('cn_group')||{}).value,before=CUSTOM_CATS.length;_save(where);if(g&&CUSTOM_CATS.length>before){const c=CUSTOM_CATS[CUSTOM_CATS.length-1];c.g=g;try{save(K_CUSTOM_CATS,CUSTOM_CATS);}catch(_){}}};
 }
 /* ---- Rename, emoji, link, delete ---- */
 const K_NAMES='fin_cat_names_v1',K_LINKS='fin_cat_links_v1';
 const names=()=>{try{return load(K_NAMES,{})||{};}catch(_){return {};}},links=()=>{try{return load(K_LINKS,{})||{};}catch(_){return {};}};
 const trips=()=>{try{const v=JSON.parse(localStorage.getItem('trip_v1')||'null');return v&&Array.isArray(v.trips)?v.trips.map(t=>({id:String(t.id),name:t.name,emoji:t.emoji||'✈️'})):[];}catch(_){return [];}};
 function linkName(l){if(!l)return '';if(l.kind==='christmas')return '🎄 Christmas';if(l.kind==='easter')return '🐣 Easter';if(l.kind==='trip'){const t=trips().find(x=>x.id===String(l.id));return (t?t.emoji+' '+t.name:'✈️ '+(l.name||'a trip'));}return '';}
 // your own names apply to every list, built-in categories too
 if(!FinCats._named){const orig=FinCats.sync;FinCats.sync=function(c,cu,f){const r=orig.apply(this,arguments);try{FinCats.applyNames(c,names());}catch(_){}return r;};FinCats._named=true;try{FinCats.sync(CATS,CUSTOM_CATS,typeof FUNDS!=='undefined'?FUNDS:[]);}catch(_){}}
 function editOpen(id){
  const c=cats().find(x=>x.id===id);if(!c)return;const L=links()[id]||null,own=String(id).startsWith('custom_'),fund=c.fund!=null,uses=TXNS.filter(t=>!t.deleted&&t.cat===id).length;
  const opt=(v,t,on)=>'<option value="'+e(v)+'"'+(on?' selected':'')+'>'+e(t)+'</option>';
  const linkSel='<select id="ce_link">'+opt('','No link',!L)+opt('christmas','🎄 Christmas',L&&L.kind==='christmas')+opt('easter','🐣 Easter',L&&L.kind==='easter')+trips().map(t=>opt('trip:'+t.id,t.emoji+' '+t.name,L&&L.kind==='trip'&&String(L.id)===t.id)).join('')+'</select>';
  let h='<button class="close" onclick="closeSheet()">✕</button><button class="fx-back" onclick="catManagerOpen()">‹ Categories</button><h2>'+e((c.e||'')+' '+c.n)+'</h2><p class="fx-small">'+uses+' payment'+(uses===1?'':'s')+' in this category.</p>'
   +'<div class="cs-add" style="margin-top:8px"><label>Name<input id="ce_name" maxlength="40" value="'+e(fund?String(c.n).replace(/ \(fund\)$/,''):c.n)+'"'+(fund?' disabled':'')+'></label><label>Emoji<input id="ce_emoji" maxlength="4" value="'+e(c.e||'')+'"></label>'
   +'<label>Section<select id="ce_group">'+FinCats.GROUPS.map(g=>opt(g.id,g.e+' '+g.n,g.id===FinCats.groupOf(c,overrides()))).join('')+'</select></label>'
   +'<label>🔗 Send its payments to'+linkSel+'</label><p class="fx-small">Linked: each payment shows up in that section, so you can say what it was for (a gift, a budget line). Nothing moves money.</p>'
   +(fund?'<p class="fx-small">This is a sinking fund. Rename it in Sinking funds.</p>':'')
   +'<button class="btn" style="margin-top:10px" onclick="catEditSave(\''+e(id)+'\')">Save</button></div>';
  if(own)h+='<div class="cs-dupe"><p><b>🗑 Delete this category</b><br>Its payments, budget lines and shop rules move to:</p><select id="ce_to" style="width:100%;margin:0 0 8px">'+FinCats.optionsHtml(cats().filter(x=>x.id!==id),{overrides:overrides(),selected:'other'})+'<option value="other">• Miscellaneous / one-offs</option></select><button class="btn ghost" onclick="catDelete(\''+e(id)+'\')">🗑 Move them and delete</button></div>';
  else if(!fund)h+='<p class="fx-small">Built-in categories can be renamed but not deleted. Your own ones can.</p>';
  $('sheet').innerHTML=h;openSheet();
 }
 async function editSave(id){
  const c=cats().find(x=>x.id===id);if(!c)return;const fund=c.fund!=null;
  const n=($('ce_name')||{}).value||'',em=(($('ce_emoji')||{}).value||'').trim(),g=($('ce_group')||{}).value,lk=($('ce_link')||{}).value||'';
  if(!fund&&!n.trim()){toastMsg('Give it a name');return;}
  if(!fund&&cats().some(x=>x.id!==id&&String(x.n).toLowerCase()===n.trim().toLowerCase())){toastMsg('You already have a category called '+n.trim());return;}
  const N=names(),L=links(),ov=overrides(),custom=(typeof CUSTOM_CATS!=='undefined'?CUSTOM_CATS:[]).find(x=>x.id===id);
  if(custom){if(!fund)custom.n=n.trim();if(em)custom.e=em;custom.g=g;delete N[id];}else N[id]={n:fund?'':n.trim(),e:em};
  ov[id]=g;
  if(!lk)delete L[id];else if(lk.startsWith('trip:')){const t=trips().find(x=>x.id===lk.slice(5));L[id]={kind:'trip',id:lk.slice(5),name:t?t.name:''};}else L[id]={kind:lk};
  try{await saveAtomic(Object.assign({[K_NAMES]:N,[K_LINKS]:L,[K_GROUPS]:ov},custom?{[K_CUSTOM_CATS]:CUSTOM_CATS}:{}));}catch(_){toastMsg('Could not save. Nothing changed.');return;}
  FinCats.sync(CATS,CUSTOM_CATS,typeof FUNDS!=='undefined'?FUNDS:[]);publishLinked(true);toastMsg('Saved ✓'+(lk?' · linked to '+linkName(L[id]):''));try{render();}catch(_){}open();
 }
 async function del(id){
  const c=cats().find(x=>x.id===id),to=($('ce_to')||{}).value||'other';if(!c||!String(id).startsWith('custom_'))return;
  const target=cats().find(x=>x.id===to),n=TXNS.filter(t=>!t.deleted&&t.cat===id).length;
  if(!confirm('Delete '+(c.e||'')+' '+c.n+'?\n\n'+n+' payment'+(n===1?'':'s')+' and its budget lines move to '+(target?(target.e||'')+' '+target.n:'Miscellaneous')+'.'))return;
  const r=FinCats.reassign({txns:TXNS,budget:BUDGET,rules:typeof fixRules==='function'?fixRules():null},id,to);if(!r)return;
  const nextCustom=CUSTOM_CATS.filter(x=>x.id!==id),N=names(),L=links();delete N[id];delete L[id];
  const recs={[K_TXNS]:r.txns,[K_BUDGET]:r.budget,[K_CUSTOM_CATS]:nextCustom,[K_NAMES]:N,[K_LINKS]:L};if(r.rules!=null&&typeof K_CAT_RULES!=='undefined')recs[K_CAT_RULES]=r.rules;
  try{await saveAtomic(recs);}catch(_){toastMsg('Could not save. Nothing changed.');return;}
  TXNS.length=0;r.txns.forEach(t=>TXNS.push(t));BUDGET.length=0;r.budget.forEach(x=>BUDGET.push(x));CUSTOM_CATS.length=0;nextCustom.forEach(x=>CUSTOM_CATS.push(x));
  FinCats.sync(CATS,CUSTOM_CATS,typeof FUNDS!=='undefined'?FUNDS:[]);toastMsg('Deleted ✓ '+r.moved+' payment'+(r.moved===1?'':'s')+' moved');try{render();}catch(_){}open();
 }
 /* One tap: link (or make) a Christmas category and a Bali one. */
 async function quickLinks(){
  const L=links(),made=[],linked=[],list=cats(),bali=trips().find(t=>/bali/i.test(t.name||''));
  const find=re=>list.filter(c=>re.test(c.n)&&c.id!=='other');
  const want=[{re:/christmas|xmas/i,link:{kind:'christmas'},make:['Christmas','🎄']}];
  if(bali)want.push({re:/bali/i,link:{kind:'trip',id:bali.id,name:bali.name},make:['Bali trip','🌴']});
  for(const w of want){let hits=find(w.re);if(!hits.length){const m=FinCats.makeCustom(w.make[0],w.make[1],CATS);if(m&&!m.exists){m.g='lifestyle';CUSTOM_CATS.push(m);hits=[m];made.push(m.e+' '+m.n);}}hits.forEach(c=>{L[c.id]=w.link;linked.push((c.e||'')+' '+c.n);});}
  if(!confirm('Link these categories?\n\n'+linked.map(x=>'🔗 '+x).join('\n')+(made.length?'\n\nNew: '+made.join(', '):'')+(bali?'':'\n\n(No Bali trip found: open ✈️ Travel once, then come back.)')))return;
  try{await saveAtomic({[K_LINKS]:L,[K_CUSTOM_CATS]:CUSTOM_CATS});}catch(_){toastMsg('Could not save. Nothing changed.');return;}
  FinCats.sync(CATS,CUSTOM_CATS,typeof FUNDS!=='undefined'?FUNDS:[]);publishLinked(true);toastMsg('Linked ✓');try{render();}catch(_){}open();
 }
 /* What Christmas, Easter and Travel read: the payments in linked categories (date, amount, note, account). */
 let pubT=null;
 function publishLinked(now){
  const run=()=>{try{
   const L=links(),has=Object.keys(L).length,r=FinCats.linkedPayments(TXNS,CATS,L,typeof ACCTS!=='undefined'?ACCTS:[],(typeof load==='function'&&load('fin_books_start_v1',null))||null);
   for(const [k,list] of [['occ_fin_v1',r.occ],['trip_fin_v1',r.trip]]){const old=localStorage.getItem(k);if(!has&&old==null)continue;const val=JSON.stringify({items:list});if(old!==val)localStorage.setItem(k,val);}
  }catch(_){}};
  if(now){clearTimeout(pubT);pubT=null;run();}else if(!pubT)pubT=setTimeout(()=>{pubT=null;run();},900); // throttle: frequent renders must not keep pushing it back
 }
 const installPub=()=>{try{const orig=window.render;if(typeof orig==='function'&&!orig._cl){const w=function(){const out=orig.apply(this,arguments);publishLinked();return out;};w._cl=true;Object.keys(orig).forEach(k=>{try{w[k]=orig[k];}catch(_){}});window.render=w;}}catch(_){}publishLinked();};
 // render() is defined further down the page, so wait for the page before wrapping it.
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',installPub);else setTimeout(installPub,0);
 Object.assign(window,{catEditOpen:editOpen,catEditSave:editSave,catDelete:del,catQuickLinks:quickLinks,catPublishLinked:publishLinked});
 Object.assign(window,{catManagerOpen:open,catSetGroup:setGroup,catAddSave:addSave,catMergeFunds:mergeFunds,catRegroupSelect:regroupSelect});
})();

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
  // a small ✏️ next to every category picker: edit the chosen category, or add one, in its own window
  if(!sel.nextElementSibling||!sel.nextElementSibling.classList||!sel.nextElementSibling.classList.contains('cat-pen'))sel.insertAdjacentHTML('afterend','<button type="button" class="cat-pen" title="Edit or add a category (opens a new window)" aria-label="Edit or add a category" onclick="catPopup(this.previousElementSibling&&this.previousElementSibling.value)" style="border:1px solid rgba(21,56,77,.18);background:#fff;border-radius:10px;padding:4px 10px;margin:6px 0 0;font-size:13px;cursor:pointer;width:auto!important;display:inline-block">✏️ Edit / add</button>');
 }
 /* Opens the category editor in a new window (laptop, iPad) or a new tab (phone). */
 function catPopup(id){
  const act=id&&!/^(|__new|__oneoff|other)$/.test(String(id))?'cat:'+id:'cats';
  let url;try{url=new URL('../index.html?tab=finance&win=1&act='+encodeURIComponent(act),location.href).href;}catch(_){url='../index.html?tab=finance&win=1&act='+encodeURIComponent(act);}
  const w=window.open(url,'lifehub-cat','popup,width=520,height=860');if(!w){if(act.startsWith('cat:'))editOpen(act.slice(4));else open();}
 }
 window.catPopup=catPopup;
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
  const L=links(),lp=lifeChanges();
  if(lp.length)h+='<div class="cs-dupe" style="border-style:solid"><p><b>✨ Celebrations, holidays & Luna</b><br>Neat sections for 🎉 Christmas, Easter and birthdays (Thea and Levi each get their own), ✈️ holidays and trips, and 🐕 Luna. Each is linked to its tracker. Money you put aside stays in Allocated money.</p><button class="btn" onclick="catLifeSetup()">✨ Set it up ('+lp.length+' change'+(lp.length===1?'':'s')+')</button></div>';
  const fc=fundCatChanges();
  if(fc.length)h+='<div class="cs-dupe" style="border-style:solid"><p><b>🧾 Spending categories for your funds</b><br>'+fc.length+' sinking fund'+(fc.length===1?' has':'s have')+' no spending category to pay its bills from.</p><button class="btn" onclick="catFundCats()">✨ Make them</button></div>';
  const cd=FinCats.catDupes(cats()).filter(l=>l.some(c=>String(c.id).startsWith('custom_')));
  if(cd.length)h+='<div class="cs-sec">Same name twice</div>'+cd.map(l=>{const keep=l.find(c=>!String(c.id).startsWith('custom_'))||l[0];return l.filter(c=>c!==keep&&String(c.id).startsWith('custom_')).map(d=>'<div class="cs-dupe"><p><b>'+e((d.e||'')+' '+d.n)+'</b> and <b>'+e((keep.e||'')+' '+keep.n)+'</b> look the same. Merge them? Its payments and budget lines move to '+e(keep.n)+'.</p><button class="btn dark" onclick="catMergeSame(\''+e(keep.id)+'\',\''+e(d.id)+'\')">Merge into one</button></div>').join('');}).join('');
  h+='<p class="fx-small" style="margin:6px 2px 0">Tap a category to rename it, change its emoji, link it, or delete it.</p>';
  FinCats.grouped(cats().filter(c=>c.id!=='other'),ov).forEach(g=>{h+='<div class="cs-sec">'+e(g.e+' '+g.n)+'</div>'+g.cats.map(c=>'<div class="cs-row"><button type="button" class="cs-name" onclick="catEditOpen(\''+e(c.id)+'\')">'+e((c.e||'')+' '+c.n)+(L[c.id]?'<small class="cs-link">🔗 '+e(linkName(L[c.id]))+'</small>':fshow()[c.id]?'<small class="cs-link">🐖 shown in '+e(linkName(fshow()[c.id]))+'</small>':'')+'</button>'+groupSelect(c.id,FinCats.groupOf(c,ov))+'</div>').join('');});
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
 const K_FSHOW='fin_fund_trackers_v1',fshow=()=>{try{return load(K_FSHOW,{})||{};}catch(_){return {};}};
 const toLink=v=>{if(v.startsWith('trip:')){const t=trips().find(x=>x.id===v.slice(5));return {kind:'trip',id:v.slice(5),name:t?t.name:''};}if(v.startsWith('birthday:'))return {kind:'birthday',person:v.slice(9)||'*'};return {kind:v};};
 const sameLink=(a,b)=>JSON.stringify(a||null)===JSON.stringify(b||null);
 /* What "Set it up" would still change (empty when everything is already neat). */
 function lifeChanges(){
  try{const r=FinCats.lifePlan({cats:cats(),links:links(),trips:trips()}),L=links(),ov=overrides(),N=names(),out=[];
   r.plan.forEach(x=>{if(x.make)out.push(x);else{const c=cats().find(y=>y.id===x.use);if(!c)return;if(FinCats.groupOf(c,ov)!==x.g||(x.link&&!sameLink(L[x.use],x.link))||(x.rename&&!(N[x.use]&&N[x.use].n)))out.push(x);}});
   r.funds.forEach(f=>out.push(f));return out;}catch(_){return [];}
 }
 async function lifeSetup(silent){
  const r=FinCats.lifePlan({cats:cats(),links:links(),trips:trips()}),L=links(),ov=overrides(),N=names(),F=fshow(),made=[],moved=[];
  const before=CUSTOM_CATS.slice();
  r.plan.forEach(x=>{
   let id=x.use;
   if(x.make){const m=FinCats.makeCustom(x.make.n,x.make.e,CATS);if(!m)return;if(m.exists)id=m.exists.id;else{m.g=x.make.g;CUSTOM_CATS.push(m);id=m.id;made.push(m.e+' '+m.n);}}
   const c=CUSTOM_CATS.find(y=>y.id===id);if(c)c.g=x.make?x.make.g:x.g;ov[id]=x.make?x.make.g:x.g;
   if(x.link)L[id]=x.link;if(x.rename&&!(N[id]&&N[id].n))N[id]={n:x.rename,e:'🐾'};
   if(x.use)moved.push(x.n);
  });
  r.funds.forEach(f=>{delete L[f.fund];F[f.fund]=f.show;});
  if(silent!==true&&!confirm('Set up Celebrations, Holidays & trips and Luna?\n\n'+(made.length?'New: '+made.join(', ')+'\n':'')+(moved.length?'Moved and linked: '+moved.join(', ')+'\n':'')+(r.funds.length?'\nMoney put aside ('+r.funds.length+' fund'+(r.funds.length===1?'':'s')+') shows in its tracker instead of counting as spending.':'')+'\n\nNothing is deleted. You can change any of it later.')){CUSTOM_CATS.length=0;before.forEach(c=>CUSTOM_CATS.push(c));return;}
  try{await saveAtomic({[K_CUSTOM_CATS]:CUSTOM_CATS,[K_GROUPS]:ov,[K_LINKS]:L,[K_NAMES]:N,[K_FSHOW]:F});}catch(_){CUSTOM_CATS.length=0;before.forEach(c=>CUSTOM_CATS.push(c));toastMsg('Could not save. Nothing changed.');return;}
  FinCats.sync(CATS,CUSTOM_CATS,typeof FUNDS!=='undefined'?FUNDS:[]);publishLinked(true);if(silent===true){try{save('fin_life_setup_auto_v1',true);toastMsg('🎉 Christmas, Easter and birthday categories are ready (More → Categories)');render();}catch(_){}return;}toastMsg('All set up ✓');try{render();}catch(_){}open();
 }
 /* Two categories with the same name: payments, budget lines and rules move to the one you keep; your own copy goes. */
 async function mergeSame(keepId,dropId){
  const keep=cats().find(c=>c.id===keepId),drop=cats().find(c=>c.id===dropId);if(!keep||!drop||!String(dropId).startsWith('custom_'))return;
  if(!confirm('Merge '+drop.n+' into '+keep.n+'?'))return;
  const r=FinCats.reassign({txns:TXNS,budget:BUDGET,rules:typeof fixRules==='function'?fixRules():null},dropId,keepId);if(!r)return;
  const nextCustom=CUSTOM_CATS.filter(x=>x.id!==dropId),N=names(),L=links();if(L[dropId]&&!L[keepId])L[keepId]=L[dropId];delete N[dropId];delete L[dropId];
  const recs={[K_TXNS]:r.txns,[K_BUDGET]:r.budget,[K_CUSTOM_CATS]:nextCustom,[K_NAMES]:N,[K_LINKS]:L};if(r.rules!=null&&typeof K_CAT_RULES!=='undefined')recs[K_CAT_RULES]=r.rules;
  try{await saveAtomic(recs);}catch(_){toastMsg('Could not save. Nothing changed.');return;}
  TXNS.length=0;r.txns.forEach(t=>TXNS.push(t));BUDGET.length=0;r.budget.forEach(x=>BUDGET.push(x));CUSTOM_CATS.length=0;nextCustom.forEach(x=>CUSTOM_CATS.push(x));
  FinCats.sync(CATS,CUSTOM_CATS,typeof FUNDS!=='undefined'?FUNDS:[]);publishLinked(true);toastMsg('Merged ✓ '+r.moved+' payment'+(r.moved===1?'':'s')+' moved');try{render();}catch(_){}open();
 }
 function linkName(l){if(!l)return '';if(l.kind==='christmas')return '🎄 Christmas';if(l.kind==='easter')return '🐣 Easter';if(l.kind==='birthday')return l.person&&l.person!=='*'?'🎂 '+l.person+'\'s birthday':'🎁 Birthdays';if(l.kind==='luna')return '🐕 Luna';if(l.kind==='trip'){const t=trips().find(x=>x.id===String(l.id));return (t?t.emoji+' '+t.name:'✈️ '+(l.name||'a trip'));}return '';}
 // your own names apply to every list, built-in categories too
 if(!FinCats._named){const orig=FinCats.sync;FinCats.sync=function(c,cu,f){const r=orig.apply(this,arguments);try{FinCats.applyNames(c,names());}catch(_){}return r;};FinCats._named=true;try{FinCats.sync(CATS,CUSTOM_CATS,typeof FUNDS!=='undefined'?FUNDS:[]);}catch(_){}}
 function editOpen(id){
  const c=cats().find(x=>x.id===id);if(!c)return;const L=links()[id]||null,own=String(id).startsWith('custom_'),fund=c.fund!=null,uses=TXNS.filter(t=>!t.deleted&&t.cat===id).length;
  const opt=(v,t,on)=>'<option value="'+e(v)+'"'+(on?' selected':'')+'>'+e(t)+'</option>';
  const FS=fshow()[id]||null,lv=L?(L.kind==='birthday'?'birthday:'+(L.person||'*'):L.kind==='trip'?'trip:'+L.id:L.kind):'';
  const trackerOpts=cur=>opt('','No link',!cur)+opt('christmas','🎄 Christmas',cur==='christmas')+opt('easter','🐣 Easter',cur==='easter')+opt('birthday:Thea','🎂 Thea\'s birthday',cur==='birthday:Thea')+opt('birthday:Levi','🎂 Levi\'s birthday',cur==='birthday:Levi')+opt('birthday:*','🎁 Other birthdays',cur==='birthday:*')+opt('luna','🐕 Luna',cur==='luna')+trips().map(t=>opt('trip:'+t.id,t.emoji+' '+t.name,cur==='trip:'+t.id)).join('');
  const fsv=FS?(FS.kind==='birthday'?'birthday:'+(FS.person||'*'):FS.kind==='trip'?'trip:'+FS.id:FS.kind):'';
  const linkSel='<select id="ce_link">'+trackerOpts(lv)+'</select>',fundSel='<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="ce_fs_on" style="width:auto"'+(FS?' checked':'')+'> Show the money I put aside in a tracker</label><select id="ce_fs">'+trackerOpts(fsv)+'</select>';
  let h='<button class="close" onclick="closeSheet()">✕</button><button class="fx-back" onclick="catManagerOpen()">‹ Categories</button><h2>'+e((c.e||'')+' '+c.n)+'</h2><p class="fx-small">'+uses+' payment'+(uses===1?'':'s')+' in this category.</p>'
   +'<div class="cs-add" style="margin-top:8px"><label>Name<input id="ce_name" maxlength="40" value="'+e(fund?String(c.n).replace(/ \(fund\)$/,''):c.n)+'"'+(fund?' disabled':'')+'></label><label>Emoji<input id="ce_emoji" maxlength="4" value="'+e(c.e||'')+'"></label>'
   +'<label>Section<select id="ce_group">'+FinCats.GROUPS.map(g=>opt(g.id,g.e+' '+g.n,g.id===FinCats.groupOf(c,overrides()))).join('')+'</select></label>'
   +(fund?'<div class="cs-sec" style="margin-top:10px">🐖 Money put aside</div>'+fundSel+'<p class="fx-small">The tracker shows how much is saved here, next to what you are spending. Payments into this fund are not counted as spending.</p><p class="fx-small">This is a sinking fund. Rename it in Sinking funds.</p>'
    :'<label>🔗 Send its payments to'+linkSel+'</label><p class="fx-small">Linked: each payment shows up in that tracker, so you can see what it was for. Nothing moves money.</p>')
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
  const F=fshow();
  if(fund){delete L[id];const on=($('ce_fs_on')||{}).checked,v=($('ce_fs')||{}).value||'';if(on&&v)F[id]=toLink(v);else delete F[id];}
  else{if(!lk)delete L[id];else L[id]=toLink(lk);}
  try{await saveAtomic(Object.assign({[K_NAMES]:N,[K_LINKS]:L,[K_GROUPS]:ov,[K_FSHOW]:F},custom?{[K_CUSTOM_CATS]:CUSTOM_CATS}:{}));}catch(_){toastMsg('Could not save. Nothing changed.');return;}
  FinCats.sync(CATS,CUSTOM_CATS,typeof FUNDS!=='undefined'?FUNDS:[]);publishLinked(true);toastMsg('Saved ✓'+(L[id]?' · linked to '+linkName(L[id]):F[id]?' · shown in '+linkName(F[id]):''));try{render();}catch(_){}open();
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
   const fs=FinCats.fundShow(typeof FUNDS!=='undefined'?FUNDS:[],fshow(),typeof FinFunds!=='undefined'?FinFunds.alertOf:null,typeof todayISO==='function'?todayISO():null),anyF=fs.length>0;
   for(const [k,list,funds] of [['occ_fin_v1',r.occ,fs.filter(f=>f.kind!=='trip'&&f.kind!=='luna')],['trip_fin_v1',r.trip,fs.filter(f=>f.kind==='trip')]]){const old=localStorage.getItem(k);if(!has&&!anyF&&old==null)continue;const val=JSON.stringify({items:list,funds});if(old!==val)localStorage.setItem(k,val);}
  }catch(_){}};
  if(now){clearTimeout(pubT);pubT=null;run();}else if(!pubT)pubT=setTimeout(()=>{pubT=null;run();},900); // throttle: frequent renders must not keep pushing it back
 }
 const installPub=()=>{try{const orig=window.render;if(typeof orig==='function'&&!orig._cl){const w=function(){const out=orig.apply(this,arguments);publishLinked();return out;};w._cl=true;Object.keys(orig).forEach(k=>{try{w[k]=orig[k];}catch(_){}});window.render=w;}}catch(_){}publishLinked();};
 // render() is defined further down the page, so wait for the page before wrapping it.
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',installPub);else setTimeout(installPub,0);
 /* A spending category for every sinking fund, remembered as a pair (fin_fund_spend_v1: fundId → category). */
 const K_FPAIR='fin_fund_spend_v1',fpairs=()=>{try{return load(K_FPAIR,{})||{};}catch(_){return {};}};
 function fundCatChanges(){try{return FinCats.fundSpendPlan(typeof FUNDS!=='undefined'?FUNDS:[],cats(),fpairs());}catch(_){return [];}}
 async function fundCatsSetup(silent){
  const plan=fundCatChanges();if(!plan.length){if(silent!==true)toastMsg('Every fund already has a spending category');return;}
  const before=CUSTOM_CATS.slice(),P=fpairs(),ov=overrides(),made=[],used=[];
  plan.forEach(x=>{let id=x.use;if(x.make){const m=FinCats.makeCustom(x.make.n,x.make.e,CATS);if(!m)return;if(m.exists)id=m.exists.id;else{m.g=x.make.g;CUSTOM_CATS.push(m);ov[m.id]=x.make.g;id=m.id;made.push(m.e+' '+m.n);}}else used.push(x.n);P[x.fund]=id;});
  if(silent!==true&&!confirm('Give every sinking fund a spending category?\n\n'+(made.length?'New: '+made.join(', ')+'\n':'')+(used.length?'Already have: '+used.join(', '):'')))return;
  try{await saveAtomic({[K_CUSTOM_CATS]:CUSTOM_CATS,[K_GROUPS]:ov,[K_FPAIR]:P});}catch(_){CUSTOM_CATS.length=0;before.forEach(c=>CUSTOM_CATS.push(c));toastMsg('Could not save. Nothing changed.');return;}
  FinCats.sync(CATS,CUSTOM_CATS,typeof FUNDS!=='undefined'?FUNDS:[]);try{save('fin_fund_cats_auto_v1',true);}catch(_){}
  toastMsg('🧾 '+(made.length?made.length+' spending categor'+(made.length===1?'y':'ies')+' made for your funds':'Funds paired with their spending categories')+' ✓');try{render();}catch(_){}if(silent!==true)open();
 }
 // every time Money opens: any fund without its own spending category gets one (new funds too)
 setTimeout(()=>{try{if(!/\/finance\//.test(location.pathname))return;if(fundCatChanges().length)fundCatsSetup(true);}catch(_){}},4500);
 window.addEventListener('finance-data-updated',()=>setTimeout(()=>{try{if(fundCatChanges().length)fundCatsSetup(true);}catch(_){}},2500));
 /* Once, by itself: the Celebrations, Holidays & trips and Luna categories (Jaimi asked for them; nothing is deleted). */
 setTimeout(()=>{try{if(!/\/finance\//.test(location.pathname)||load('fin_life_setup_auto_v1',false))return;if(lifeChanges().length)lifeSetup(true);else save('fin_life_setup_auto_v1',true);}catch(_){}},3000);
 Object.assign(window,{catFundCats:fundCatsSetup,catFundPairs:fpairs,catLifeSetup:lifeSetup,catMergeSame:mergeSame,catFundShow:fshow,catEditOpen:editOpen,catEditSave:editSave,catDelete:del,catQuickLinks:quickLinks,catPublishLinked:publishLinked});
 Object.assign(window,{catManagerOpen:open,catSetGroup:setGroup,catAddSave:addSave,catMergeFunds:mergeFunds,catRegroupSelect:regroupSelect});
})();

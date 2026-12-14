/* Categories: extra built-in ones, one per sinking fund, your own ones, and payment notes.
   Plain rules only. Nothing here deletes a category or a payment. */
(function(root){
 const EXTRA=[
  {id:'internet',n:'Internet',e:'🌐'},{id:'phone',n:'Phone bill',e:'📞'},
  {id:'car',n:'Car expenses',e:'🔧'},{id:'bnpl',n:'Pay in 4 / interest free',e:'💳'},
  {id:'travel',n:'Travel',e:'✈️'},{id:'work',n:'Work expenses',e:'💼'}
 ];
 const EMOJI=[
  {g:'Home',e:['🏠','🏡','🔨','🧹','🧺','🛋️','🛏️','🪴','🌱','💡','🔌','🚿','🧯','🔑','📦','🧾']},
  {g:'Car & travel',e:['🚗','🚙','🛻','🏍️','⛽','🛞','🔧','🅿️','🛣️','🚌','🚆','✈️','🧳','🏖️','🏕️','⛵']},
  {g:'Food',e:['🛒','🍎','🥦','🍞','🥩','🍔','🍕','🍣','🌮','☕','🧋','🍷','🍺','🎂','🍽️','🥡']},
  {g:'Family & kids',e:['👶','🧒','👧','👦','🎒','✏️','📚','🧸','⚽','🏊','🩰','🎨','👕','👟','🎁','🎄']},
  {g:'Health & you',e:['💊','🩺','🦷','👓','🧘','🏋️','💄','💅','💇','🧴','💛','🌸','😴','🧠','❤️','🌿']},
  {g:'Pets',e:['🐕','🐈','🐾','🦴','🐟','🐴','🐔','🐇']},
  {g:'Bills & money',e:['📱','📞','🌐','📺','🎬','🎵','🛡️','🏛️','🏦','💳','💰','🐖','🎯','📈','🪙','💼']},
  {g:'Fun',e:['🎉','🎮','🎟️','🎤','📷','🎣','⛳','🎳','🧶','🪁','🌊','⭐','✨','🌈','🎈','🥳']}
 ];
 const OTHER='other';
 const fundId=f=>'fund_'+f.id;
 /* Every loan account gets its own three: repayment, interest charged, fees. Names follow the account name. */
 const LOAN_KINDS=[['repay','repayment','💸'],['interest','interest charged','📈'],['fees','fees','🧾']];
 const loanId=(acct,k)=>'loan_'+acct+'_'+k;
 function loanCats(accts){return (accts||[]).filter(a=>a&&a.id!=null&&a.type==='loan'&&!a.deleted).flatMap(a=>LOAN_KINDS.map(([k,n,e])=>({id:loanId(a.id,k),n:(a.name||a.id)+' · '+n,e:k==='repay'?(a.emoji||e):e,loan:a.id,loanKind:k})));}
 /* Sort lines in a loan account by what the bank calls them. Only ones still in Miscellaneous / transfer / income
    that you have not chosen yourself. A redraw is money moving out to another account, so it is a transfer. */
 function loanKind(t){
  const s=' '+String((t&&t.note)||'')+' '+String((t&&t.sourceType)||'')+' ',amt=+((t&&t.amount)||0);
  if(!amt)return null;
  if(/redraw/i.test(s))return amt<0?'transfer':null;
  if(/interest (charged|debit)|\bdebit interest\b|^ *interest *$/i.test(s)&&amt<0)return 'interest';
  if(/\bfees?\b|package fee|account fee|service fee|establishment|dishonour|late payment/i.test(s)&&amt<0)return 'fees';
  if(amt>0&&/loan (instalment|installment|repayment|payment)|repayment|instalment|linked acc|transfer|\btrns?\b|osko|payid|bpay|from a\/c/i.test(s))return 'repay';
  return null;
 }
 function loanSort(txns,accts,at){
  const loans=new Set((accts||[]).filter(a=>a&&a.type==='loan').map(a=>String(a.id)));let changed=0;
  const out=(txns||[]).map(t=>{
   if(!t||t.deleted||!loans.has(String(t.acct))||t.categoryOverride||t.catOnce||!['other','transfer','income',''].includes(String(t.cat||'')))return t;
   const k=loanKind(t);if(!k)return t;const cat=k==='transfer'?'transfer':loanId(t.acct,k);if(cat===t.cat)return t;
   changed++;return {...t,cat,autoSort:{level:'sure',cat,why:k==='transfer'?'Loan redraw: money moved to another account':'Loan account: '+(k==='repay'?'repayment':k==='interest'?'interest charged':'fees'),at:at||null,checked:true}};
  });
  return {txns:out,changed};
 }
 function fundCats(funds){return (funds||[]).filter(f=>f&&f.id!=null&&f.name&&!f.archived).map(f=>({id:fundId(f),n:f.name+' (fund)',e:f.emoji||'🎯',fund:f.id}));}
 /* Rebuild the list in place: built-ins, then new built-ins, then funds, then your own, then Miscellaneous last. */
 function sync(cats,custom,funds){
  const base=cats.filter(c=>c.id!==OTHER&&!c.fund&&!c.loan&&!String(c.id).startsWith('custom_')&&!EXTRA.some(x=>x.id===c.id));
  let accts=[];try{accts=typeof ACCTS!=='undefined'?ACCTS:[];}catch(_){} // ACCTS may not exist yet on first load
  const other=cats.find(c=>c.id===OTHER)||{id:OTHER,n:'Miscellaneous / one-offs',e:'•'};
  const ids=new Set(base.map(c=>c.id)),out=base.slice();
  EXTRA.concat(loanCats(accts),fundCats(funds),custom||[]).forEach(c=>{if(!ids.has(c.id)){ids.add(c.id);out.push(c);}});
  out.push(other);
  cats.length=0;out.forEach(c=>cats.push(c));return cats;
 }
 function makeCustom(name,emoji,cats){
  name=String(name||'').trim().slice(0,40);if(!name)return null;
  const taken=(cats||[]).find(c=>String(c.n).toLowerCase()===name.toLowerCase());if(taken)return {exists:taken};
  let id='custom_'+name.toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'');
  if(id==='custom_'||(cats||[]).some(c=>c.id===id))id='custom_'+Date.now().toString(36);
  return {id,n:name,e:emoji||'🧾'};
 }
 function setNote(txns,id,text){
  const v=String(text||'').trim().slice(0,200);
  return txns.map(t=>{if(String(t.id)!==String(id))return t;const n={...t};if(v)n.userNote=v;else delete n.userNote;return n;});
 }
 /* ---- Sections: every category sits in one, so pickers are short groups instead of one long list ---- */
 const GROUPS=[
  {id:'essentials',n:'Everyday essentials',e:'🛒'},
  {id:'fixed',n:'Fixed expenses',e:'📄'},
  {id:'loans',n:'Loans (repayments, interest & fees)',e:'🏦'},
  {id:'lifestyle',n:'Lifestyle',e:'✨'},
  {id:'allocated',n:'Allocated money (funds & savings)',e:'🐖'},
  {id:'transfers',n:'Internal transfers & income',e:'🔄'},
  {id:'other',n:'Other',e:'🧾'}
 ];
 const DEFAULT_GROUP={groceries:'essentials',fuel:'essentials',medical:'essentials',pets:'essentials',kids:'essentials',home:'essentials',car:'essentials',
  insurance:'fixed',subs:'fixed',rego:'fixed',rates:'fixed',loan:'loans',union:'fixed',internet:'fixed',phone:'fixed',bnpl:'fixed',
  eating:'lifestyle',personal:'lifestyle',fitness:'lifestyle',shopping:'lifestyle',clothing:'lifestyle',travel:'lifestyle',
  savings:'allocated',income:'transfers',transfer:'transfers',refund:'transfers',cash:'transfers',work:'other',other:'other'};
 const GROUP_IDS=new Set(GROUPS.map(g=>g.id));
 function groupOf(c,overrides){
  if(!c)return 'other';const o=overrides&&overrides[c.id];if(o&&GROUP_IDS.has(o))return o;
  if(c.g&&GROUP_IDS.has(c.g))return c.g;if(c.fund!=null||String(c.id).startsWith('fund_'))return 'allocated';if(c.loan!=null||String(c.id).startsWith('loan_'))return 'loans';
  return DEFAULT_GROUP[c.id]||'other';
 }
 function grouped(cats,overrides){return GROUPS.map(g=>({...g,cats:(cats||[]).filter(c=>groupOf(c,overrides)===g.id)})).filter(g=>g.cats.length);}
 const escH=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
 /* <optgroup>s for a <select>. exclude: ids to leave out. */
 function optionsHtml(cats,o){o=o||{};const ex=new Set(o.exclude||[]);
  return grouped((cats||[]).filter(c=>!ex.has(c.id)),o.overrides).map(g=>'<optgroup label="'+escH(g.e+' '+g.n)+'">'+g.cats.map(c=>'<option value="'+escH(c.id)+'"'+(c.id===o.selected?' selected':'')+'>'+escH((c.e||'')+' '+c.n)+'</option>').join('')+'</optgroup>').join('');}
 /* Funds with the same name (each made its own category, so the list showed doubles). */
 function fundDupes(funds){const by=new Map();(funds||[]).filter(f=>f&&f.id!=null&&f.name&&!f.archived).forEach(f=>{const k=String(f.name).trim().toLowerCase();if(!by.has(k))by.set(k,[]);by.get(k).push(f);});return [...by.values()].filter(l=>l.length>1);}
 /* Merge fund dropId into keepId: its payments, saved money, budget lines, category budget and shop rules move across,
    and the duplicate leaves the list (the caller keeps a copy of it, so it can be traced). Pure: returns new data. */
 function mergeFunds({funds,txns,budget,catBudget,rules},keepId,dropId){
  const keep=(funds||[]).find(f=>f.id===keepId),drop=(funds||[]).find(f=>f.id===dropId);
  if(!keep||!drop||keep===drop)return null;
  const from='fund_'+dropId,to='fund_'+keepId;let moved=0;
  const nextTx=(txns||[]).map(t=>{if(t.cat!==from)return t;moved++;return {...t,cat:to};});
  const nextFunds=funds.filter(f=>f.id!==dropId).map(f=>f.id===keepId?{...f,saved:Math.round(((+f.saved||0)+(+drop.saved||0))*100)/100,annual:Math.max(+f.annual||0,+drop.annual||0),emoji:f.emoji||drop.emoji,note:f.note||drop.note}:f);
  const nextBudget=(budget||[]).map(s=>({...s,items:(s.items||[]).map(i=>i.category===from?{...i,category:to}:i)}));
  const nextCatBudget={...(catBudget||{})};if(from in nextCatBudget){nextCatBudget[to]=Math.max(+nextCatBudget[to]||0,+nextCatBudget[from]||0);delete nextCatBudget[from];}
  const nextRules=rules==null?rules:JSON.parse(JSON.stringify(rules).split('"'+from+'"').join('"'+to+'"'));
  return {funds:nextFunds,txns:nextTx,budget:nextBudget,catBudget:nextCatBudget,rules:nextRules,moved,removed:{...drop,mergedInto:keepId}};
 }
 /* Your own name or emoji for any category (built-in ones too). names: {id: {n, e}}. Changes the list in place. */
 function applyNames(cats,names){(cats||[]).forEach(c=>{const x=names&&names[c.id];if(!x)return;if(x.n&&String(x.n).trim())c.n=String(x.n).trim().slice(0,40);if(x.e)c.e=String(x.e).slice(0,4);});return cats;}
 /* Delete a category: its payments, budget lines and shop rules move to another one first. Pure: returns new data. */
 function reassign({txns,budget,rules},from,to){
  if(!from||!to||from===to)return null;let moved=0;
  const nextTx=(txns||[]).map(t=>{if(t.cat!==from)return t;moved++;return {...t,cat:to,categoryOverride:t.pocketsmithId?true:t.categoryOverride};});
  const nextBudget=(budget||[]).map(s=>({...s,items:(s.items||[]).map(i=>i.category===from?{...i,category:to}:i)}));
  const nextRules=rules==null?rules:JSON.parse(JSON.stringify(rules).split('"'+from+'"').join('"'+to+'"'));
  return {txns:nextTx,budget:nextBudget,rules:nextRules,moved};
 }
 /* Categories linked to Christmas, Easter or a trip: their payments go to that section to be allocated there.
    links: {catId: {kind:'christmas'|'easter'|'trip', id?, name?}}. Returns what each section reads (only these fields). */
 function linkedPayments(txns,cats,links,accts,since){
  const out={occ:[],trip:[]},name=id=>{const c=(cats||[]).find(x=>x.id===id);return c?((c.e?c.e+' ':'')+c.n):id;},acct=id=>{const a=(accts||[]).find(x=>x.id===id);return a?a.name:id;};
  (txns||[]).forEach(t=>{
   const l=t&&!t.deleted&&links&&links[t.cat];if(!l||!/^\d{4}-\d{2}-\d{2}$/.test(t.date||'')||!Number.isFinite(+t.amount)||!+t.amount||(since&&t.date<since))return;
   const it={id:String(t.id),date:t.date,amount:Math.round(+t.amount*100)/100,note:String(t.userNote||t.note||'').slice(0,80),cat:t.cat,catName:name(t.cat),acct:acct(t.acct)};
   if(l.kind==='trip'&&l.id)out.trip.push({...it,tripId:String(l.id)});else if(l.kind==='christmas'||l.kind==='easter')out.occ.push({...it,kind:l.kind});
  });
  const by=(a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id);out.occ.sort(by);out.trip.sort(by);return out;
 }
 const api={EXTRA,EMOJI,fundCats,loanCats,loanKind,loanSort,sync,makeCustom,setNote,GROUPS,DEFAULT_GROUP,groupOf,grouped,optionsHtml,fundDupes,mergeFunds,applyNames,reassign,linkedPayments};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.FinCats=api;
})(typeof window!=='undefined'?window:globalThis);

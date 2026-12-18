/* Fix my numbers: sort Miscellaneous and match each account to the bank.
   Logic is pure and tested (module.exports); the screens below run only in Jaimi's Finance page.
   Nothing is hard-deleted: removed double-ups and "start fresh" lines are soft (deleted:true) and can be undone. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FinFix=api;})(typeof globalThis==='object'?globalThis:this,function(){
 const cents=n=>Math.round((+n||0)*100);
 const round=n=>Math.round((+n||0)*100)/100;
 const live=t=>t&&!t.deleted;
 /* Shop name without card numbers, dates and reference codes, so "WOOLWORTHS 1234 BRISBANE" and "Woolworths 5678" group together. */
 const GENERIC=new Set(['osko','payment','payments','bpay','transfer','to','from','direct','debit','credit','eftpos','visa','mastercard','sq','square','paypal','pay','the','dd','internet','online','fast','tfr','sp']);
 function shopKey(note){
  const words=String(note||'').toLowerCase().replace(/\b(card|value date|ref|reference|receipt|pos|aus|au|pty|ltd)\b/g,' ').replace(/x{2,}\d+|\d+|\d{1,2}\/\d{1,2}(\/\d{2,4})?/g,' ').replace(/[^a-z& ]+/g,' ').split(/\s+/).filter(Boolean);
  const out=[];let i=0;
  while(i<words.length&&GENERIC.has(words[i])&&out.length<3)out.push(words[i++]);
  if(i<words.length){out.push(words[i]);if(words[i].length<=2&&words[i+1])out.push(words[i+1]);}
  return out.join(' ');
 }
 function shopName(note){const s=String(note||'').replace(/\b\d{4,}\b/g,'').replace(/\s+/g,' ').trim();return s.length>40?s.slice(0,40)+'…':s||'No description';}
 /* Spending still sitting in Miscellaneous between two dates, grouped by shop, biggest first. */
 function miscGroups(txns,from,to){
  const rows=(txns||[]).filter(t=>live(t)&&t.cat==='other'&&t.src!=='balance-adjustment'&&!t.oneOff&&+t.amount<0&&(!from||t.date>=from)&&(!to||t.date<=to));
  const map=new Map();
  for(const t of rows){const k=shopKey(t.note)||'(no description)';if(!map.has(k))map.set(k,{key:k,name:shopName(t.note),count:0,total:0,txns:[]});const g=map.get(k);g.count++;g.total=round(g.total-t.amount);g.txns.push(t);}
  const groups=[...map.values()].map(g=>({...g,txns:g.txns.sort((a,b)=>b.date.localeCompare(a.date))})).sort((a,b)=>b.total-a.total||a.key.localeCompare(b.key));
  return {groups,total:round(groups.reduce((s,g)=>s+g.total,0)),count:rows.length};
 }
 /* Put the chosen rows in a category. Marked as a manual choice so the next bank sync keeps it. */
 function recategorise(txns,ids,cat,at){
  const pick=new Set((ids||[]).map(String));
  return (txns||[]).map(t=>pick.has(String(t.id))?{...t,cat,categoryOverride:true,sortedAt:at||null}:t);
 }
 function markOneOff(txns,ids,at){const pick=new Set((ids||[]).map(String));return (txns||[]).map(t=>pick.has(String(t.id))?{...t,oneOff:true,sortedAt:at||null}:t);}
 /* Remember "this shop always goes here". Newest choice for a shop wins. */
 function addRule(rules,key,cat,name,at){if(!key)return rules||[];return [...(rules||[]).filter(r=>r.key!==key),{key,cat,name:name||key,at:at||null}];}
 function removeRule(rules,key){return (rules||[]).filter(r=>r.key!==key);}
 /* Apply remembered shops to rows still in Miscellaneous. Never touches a row someone already chose by hand. */
 function applyRules(txns,rules){
  const map=new Map((rules||[]).map(r=>[r.key,r.cat]));let changed=0;
  const out=(txns||[]).map(t=>{if(!live(t)||t.cat!=='other'||t.categoryOverride||t.oneOff||t.src==='balance-adjustment')return t;const cat=map.get(shopKey(t.note));if(!cat||cat==='other')return t;changed++;return {...t,cat,categoryOverride:true,ruleApplied:true};});
  return {txns:out,changed};
 }
 /* Bank balance minus what the app adds up to on the same day. Positive: the app is missing money coming in (or has extra spending). */
 /* A split payment is one bank line: its parts are joined back for bank checks. */
 const bankView=ts=>(ts||[]).filter(t=>!t||t.src!=='split').map(t=>t&&t.splitTotal!=null&&!t.deleted?{...t,amount:t.splitTotal}:t);
 function gap(acct,txns){txns=bankView(txns);
  const sb=acct&&acct.sourceBalance;if(!sb||!Number.isFinite(+sb.amount)||!sb.date)return null;
  const app=round((+acct.openBal||0)+(txns||[]).filter(t=>live(t)&&t.acct===acct.id&&t.date<=sb.date).reduce((s,t)=>s+(+t.amount||0),0));
  return {bank:round(sb.amount),app,date:sb.date,difference:round(sb.amount-app)};
 }
 /* Same account, same day, same amount, where one copy came from the bank feed and the other was added another way. */
 function doubleUps(txns,acctId){txns=bankView(txns);
  const rows=(txns||[]).filter(t=>live(t)&&t.acct===acctId&&t.src!=='balance-adjustment'&&cents(t.amount)!==0);
  const by=new Map();for(const t of rows){const k=t.date+'|'+cents(t.amount);if(!by.has(k))by.set(k,[]);by.get(k).push(t);}
  const pairs=[];
  for(const list of by.values()){
   if(list.length<2)continue;
   const bank=list.filter(t=>t.pocketsmithId!=null),other=list.filter(t=>t.pocketsmithId==null);
   other.forEach((o,i)=>{if(bank[i])pairs.push({keep:bank[i],extra:o});});
  }
  return pairs.sort((a,b)=>b.keep.date.localeCompare(a.keep.date));
 }
 /* Transfers in or out of this account with no matching record in another account. */
 function oneSided(txns,acctId,pairedIds){txns=bankView(txns);
  const paired=new Set((pairedIds||[]).map(String));
  return (txns||[]).filter(t=>live(t)&&t.acct===acctId&&t.src!=='balance-adjustment'&&(t.cat==='transfer'||/^loan_.+_repay$/.test(String(t.cat||''))||/transfer/i.test(t.note||''))&&!paired.has(String(t.id))).sort((a,b)=>b.date.localeCompare(a.date));
 }
 /* One clearly labelled line that makes the app match the bank on the bank's date. Counts as a transfer, so it is never spending or income. */
 function startFreshRow(acct,g,id,at){
  if(!g||Math.abs(cents(g.difference))<1)return null;
  return {id,acct:acct.id,date:g.date,amount:g.difference,cat:'transfer',note:'Start fresh: matched to bank balance',src:'balance-adjustment',startFresh:true,needsReview:false,categoryOverride:true,createdAt:at||null};
 }
 function money(n){const v=Math.abs(+n||0);return (n<0?'−':'')+'$'+v.toLocaleString('en-AU',{minimumFractionDigits:2,maximumFractionDigits:2});}

 /* ---------- Can I trust my numbers? ----------
    Every check compares the app with something outside it (the bank's own balance, a bank statement, the other side
    of a transfer) or looks for records that cannot be right (copies, bad dates, unsorted payments).
    Tones: good (passed), warn (worth a look, numbers mostly right), bad (a number on screen is wrong until fixed),
    note (information only, never changes the verdict). */
 const dayMs=864e5,ageDays=(from,to)=>Math.round((Date.parse(to+'T12:00:00Z')-Date.parse(from+'T12:00:00Z'))/dayMs);
 const validISO=d=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(d||''))return false;const t=Date.parse(d+'T12:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===d;};
 const WORST={good:0,note:0,warn:1,bad:2};
 function balanceOn(acct,txns,date){
  return round((+acct.openBal||0)+(txns||[]).filter(t=>live(t)&&t.acct===acct.id&&t.date<=date).reduce((s,t)=>s+(+t.amount||0),0));
 }
 /* A bank statement's closing balance against the app's own balance on the same date. Nothing is changed. */
 function statementCheck(acct,txns,date,closing,at){
  if(!acct)throw Error('Choose an account.');
  if(!validISO(date))throw Error('Enter the statement date.');
  const c=Number(String(closing??'').replace(/[$,\s]/g,''));if(String(closing??'').trim()===''||!Number.isFinite(c))throw Error('Enter the closing balance from the statement.');
  const app=balanceOn(acct,txns,date),difference=round(c-app);
  return{acct:acct.id,date,closing:round(c),app,difference,ok:Math.abs(cents(difference))<1,at:at||null};
 }
 function accountChecks(acct,txns,o){
  const today=o.today,out=[],sb=acct.sourceBalance;
  // the last check against a bank file (CSV): every payment matched, and its balance matched, up to its last day
  const cl=(o.csvLast||{})[acct.id],csvOk=!!(cl&&cl.clean&&cl.balanceOk&&validISO(cl.to)),csvAge=csvOk?ageDays(cl.to,today):null;
  const csvNewer=csvOk&&(!sb||!validISO(sb.date)||cl.to>=sb.date);
  // 1) a recent balance straight from the bank (the feed, or a bank file you checked)
  if(csvNewer&&csvAge<=14)out.push({key:'fresh',tone:'good',text:'Checked against your bank file up to '+cl.to+'.'});
  else if(!sb||!validISO(sb.date)||!Number.isFinite(+sb.amount))out.push({key:'fresh',tone:'bad',text:'No balance from the bank yet, so nothing can be compared.',fix:'feed'});
  else{const age=ageDays(sb.date,today);out.push(age<=3?{key:'fresh',tone:'good',text:'Bank balance from '+(age===0?'today':age===1?'yesterday':age+' days ago')+'.'}:age<=14?{key:'fresh',tone:'warn',text:'Bank balance is '+age+' days old. Sync to bring it up to date.',fix:'sync'}:{key:'fresh',tone:'bad',text:'Bank balance is '+age+' days old, so this account cannot be checked properly.',fix:'sync'});}
  // 2) the app's balance equals the bank's balance on the bank's date
  const g=gap(acct,txns);
  if(csvNewer)out.push({key:'match',tone:'good',text:'Matches your bank file exactly ('+money(cl.bank)+' on '+cl.to+').'});
  else if(g)out.push(Math.abs(cents(g.difference))<1?{key:'match',tone:'good',text:'Matches the bank exactly ('+money(g.bank)+').'}:{key:'match',tone:'bad',text:'The app says '+money(g.app)+', the bank says '+money(g.bank)+'. '+money(Math.abs(g.difference))+' is missing or extra.',fix:'match',amount:g.difference});
  // 3) the same payment recorded twice
  // a pair inside dates a clean bank-file check covered is two real payments: the bank has both
  const d=doubleUps(txns,acct.id).filter(p=>!(cl&&cl.clean&&validISO(cl.from)&&validISO(cl.to)&&p.keep.date>=cl.from&&p.keep.date<=cl.to)).length;
  if(d)out.push({key:'dups',tone:'warn',text:d+(d===1?' payment looks':' payments look')+' recorded twice.',fix:'match',count:d});
  // 4) transfers with only one side (last 60 days): money that left one account but never arrived in another
  const since=new Date(Date.parse(today+'T12:00:00Z')-60*dayMs).toISOString().slice(0,10);
  const lonely=oneSided(txns,acct.id,o.pairedIds).filter(t=>t.date>=since&&!(cl&&cl.clean&&validISO(cl.from)&&validISO(cl.to)&&t.date>=cl.from&&t.date<=cl.to)).length;
  if(lonely)out.push({key:'lonely',tone:'warn',text:lonely+(lonely===1?' transfer has':' transfers have')+' no matching side in your other accounts.',fix:'match',count:lonely});
  // 5) records that cannot be right
  const broken=(txns||[]).filter(t=>live(t)&&t.acct===acct.id&&(!validISO(t.date)||!Number.isFinite(+t.amount)||String(t.amount).trim()==='')).length;
  if(broken)out.push({key:'broken',tone:'bad',text:broken+(broken===1?' record has':' records have')+' an unreadable date or amount.',fix:'match',count:broken});
  // 6) the independent check: a bank statement's closing balance
  const s=(o.statements||{})[acct.id];
  if(!s)out.push({key:'statement',tone:'note',text:'Not checked against a bank statement yet.',fix:'statement'});
  else if(!s.ok)out.push({key:'statement',tone:'bad',text:'Your '+s.date+' statement says '+money(s.closing)+'; the app said '+money(s.app)+' for that day.',fix:'statement'});
  else{const age=ageDays(s.date,today);out.push({key:'statement',tone:age>45?'note':'good',text:(age>45?'Last matched a statement ':'Matched your statement ')+'of '+s.date+(age>45?'. Worth checking this month\'s.':'.'),fix:age>45?'statement':null});}
  const tone=out.reduce((w,c)=>WORST[c.tone]>WORST[w]?c.tone:w,'good');
  return{id:acct.id,name:acct.name||acct.id,tone,checks:out};
 }
 /* o: {today, accounts, txns, pairedIds, unchecked, misc, conflicts, lastSync (ISO time or null), statements {acctId: statementCheck result}} */
 /* Why an account is off from the bank, worked out from the payments (no bank file needed).
    difference = bank − app. Looks at the last 60 days: a payment recorded twice, one still pending at the bank, or one
    payment of exactly the gap. Returns {kind,text,ids} or null. */
 function explainGap(txns,acctId,difference,today){
  const d=cents(difference);if(Math.abs(d)<1)return null;
  const since=new Date(Date.parse(today+'T12:00:00Z')-60*dayMs).toISOString().slice(0,10);
  const rows=bankView(txns).filter(t=>live(t)&&t.acct===acctId&&t.date>=since&&t.src!=='balance-adjustment');
  const want=-d; // the app has this much more than the bank (negative = app has less)
  // the same payment twice: removing one copy closes the gap
  const by=new Map();rows.forEach(t=>{const k=t.date+'|'+cents(t.amount)+'|'+shopKey(t.note);if(!by.has(k))by.set(k,[]);by.get(k).push(t);});
  for(const list of by.values())if(list.length>1&&cents(list[0].amount)===want)return {kind:'double',text:'"'+shopName(list[0].note)+'" '+money(Math.abs(list[0].amount))+' on '+list[0].date+' is in the app twice.',ids:list.slice(1).map(t=>String(t.id)),keep:String(list[0].id)};
  const pend=rows.find(t=>/pending/i.test(t.sourceStatus||'')&&cents(t.amount)===want);
  if(pend)return {kind:'pending',text:'"'+shopName(pend.note)+'" '+money(Math.abs(pend.amount))+' is still pending at the bank. It sorts itself out when it clears.',ids:[String(pend.id)]};
  const one=rows.filter(t=>cents(t.amount)===want);
  if(one.length===1)return {kind:'single',text:'Probably "'+shopName(one[0].note)+'" '+money(Math.abs(one[0].amount))+' on '+one[0].date+': the bank does not have it (or has it on another account).',ids:[String(one[0].id)]};
  return {kind:'unknown',text:(d>0?'The app is missing '+money(d/100)+' (money in, or spending counted twice).':'The app has '+money(-d/100)+' more spending or less money in than the bank.')+' Nothing in the last 60 days matches it exactly.'};
 }
 function trustReport(o){
  // every visible account; a loan only once the bank feed reports its balance (most loans are tracked by hand)
  // "balance only" accounts just follow the bank balance, so they are never compared line by line
  const only=new Set((o.balanceOnly||[]).map(String));
  const today=o.today,accounts=(o.accounts||[]).filter(a=>a&&!a.hidden&&(a.type!=='loan'||a.sourceBalance)&&!only.has(String(a.id)));
  const rows=accounts.map(a=>accountChecks(a,o.txns||[],o));
  rows.forEach(r=>r.checks.forEach(c=>{if(c.key==='match'&&c.tone==='bad'&&c.amount!=null){try{c.explain=explainGap(o.txns||[],r.id,c.amount,today);}catch(_){}}}));
  const all=[];
  const n=+o.unchecked||0,m=+o.misc||0,k=+o.conflicts||0;
  all.push(n===0?{key:'unchecked',tone:'good',text:'Every payment the app sorted for you has been checked.'}:{key:'unchecked',tone:n>=20?'bad':'warn',text:n+(n===1?' payment was':' payments were')+' sorted by the app and not checked by you yet. Spending totals may be in the wrong place.',fix:'sortcheck',count:n});
  all.push(m===0?{key:'misc',tone:'good',text:'Nothing is sitting in Miscellaneous.'}:{key:'misc',tone:m>=10?'bad':'warn',text:m+(m===1?' payment is':' payments are')+' in Miscellaneous, so budgets and leaks cannot see them.',fix:'misc',count:m});
  all.push(k===0?{key:'conflicts',tone:'good',text:'No records were changed on two devices at once.'}:{key:'conflicts',tone:'warn',text:k+(k===1?' record was':' records were')+' changed on two devices. I have picked which copy to keep for each: tap to check and use them.',fix:'conflicts',count:k});
  // lastSync undefined = the bank feed is not set up on this device: per-account bank-balance ages cover freshness instead
  if(o.lastSync===undefined){}
  else if(!o.lastSync)all.push({key:'feed',tone:'warn',text:'The bank feed has not synced on this device yet.',fix:'sync'});
  else{const h=Math.round((Date.now()-Date.parse(o.lastSync))/36e5);all.push(h<=24?{key:'feed',tone:'good',text:'Bank feed synced '+(h<1?'within the hour':h+' hours ago')+'.'}:h<=72?{key:'feed',tone:'warn',text:'Bank feed last synced '+Math.round(h/24)+' days ago.',fix:'sync'}:{key:'feed',tone:'bad',text:'Bank feed last synced '+Math.round(h/24)+' days ago. Recent spending is missing.',fix:'sync'});}
  if(o.calm)all.forEach(c=>{if((c.key==='unchecked'||c.key==='misc'||c.key==='conflicts')&&c.tone!=='good')c.tone='note';});
  const items=all.concat(rows.flatMap(r=>r.checks.map(c=>({...c,acct:r.id,acctName:r.name}))));
  const bad=items.filter(c=>c.tone==='bad').length,warn=items.filter(c=>c.tone==='warn').length;
  const tone=bad?'bad':warn?'warn':'good';
  const headline=tone==='good'?'You can trust these numbers':tone==='warn'?'Mostly right: '+warn+(warn===1?' thing':' things')+' worth a look':'Not reliable yet: '+bad+(bad===1?' thing needs':' things need')+' fixing';
  const plain=tone==='good'?'Every account matches the bank, nothing is unsorted and nothing is recorded twice.':tone==='warn'?'Balances are right. A few details could put spending in the wrong place.':'Some balances or totals on screen are wrong until these are fixed. Start at the top.';
  return{tone,headline,plain,bad,warn,all,accounts:rows,matched:rows.filter(r=>r.checks.some(c=>c.key==='match'&&c.tone==='good')).length,accountCount:rows.length};
 }
 function gapWords(g){
  if(!g)return 'No bank balance yet. Tap 🏦 Bank feed to bring one in.';
  if(Math.abs(cents(g.difference))<1)return 'Matches the bank.';
  return g.difference>0?'The app is '+money(g.difference)+' lower than the bank. It is missing money coming in, or has spending counted twice.':'The app is '+money(-g.difference)+' higher than the bank. It is missing some spending, or has money in counted twice.';
 }
 /* ---------- The guide: one step at a time ----------
    From the checks (trustReport) and the last bank-file check per account (csvLast: {acct: {clean, at}}), the
    steps that are left, in the order that works: fresh bank balances → check accounts against bank files →
    sort → settle any old difference. Each step names one button. Pure. */
 function guideSteps(r,o){
  o=o||{};const steps=[],csv=o.csvLast||{},acc=r.accounts||[];
  const check=(a,k)=>a.checks.find(c=>c.key===k)||{};
  const feed=(r.all||[]).find(c=>c.key==='feed'),stale=acc.filter(a=>['warn','bad'].includes(check(a,'fresh').tone)&&check(a,'fresh').fix==='sync');
  if(feed&&['warn','bad'].includes(feed.tone)||stale.length)steps.push({id:'sync',icon:'🔄',title:'Bring in today\'s bank balances',why:'So the app compares itself with your real balances from today.',btn:'🔄 Sync now',act:"trustFix('sync')"});
  const off=acc.filter(a=>check(a,'match').tone==='bad').map(a=>({id:a.id,name:a.name,amount:+check(a,'match').amount||0,clean:!!(csv[a.id]&&csv[a.id].clean)}));
  const dups=acc.filter(a=>['warn','bad'].includes(check(a,'dups').tone)).map(a=>a.id);
  const toCheck=off.filter(a=>!a.clean).concat(acc.filter(a=>dups.includes(a.id)&&!off.some(x=>x.id===a.id)&&!(csv[a.id]&&csv[a.id].clean)).map(a=>({id:a.id,name:a.name,amount:0,clean:false})));
  if(toCheck.length)steps.push({id:'check',icon:'📚',title:'Check your accounts against your bank files',why:'Every payment is matched with the bank. Double-ups, missing payments and ones in the wrong account are fixed for you. You only decide the unsure ones.',btn:'📚 Check my accounts',act:"csvMultiOpen('fix')",accounts:toCheck});
  if(+o.check)steps.push({id:'sortcheck',icon:'✨',title:'Check what the app sorted for you',why:o.check+(o.check===1?' payment it was':' payments it was')+' not sure about.',btn:'✨ Check them',act:'sortCheckOpen()'});
  if(+o.misc)steps.push({id:'misc',icon:'🗂️',title:'Sort out Miscellaneous',why:o.misc+(o.misc===1?' payment has':' payments have')+' no category yet, so budgets cannot see them.',btn:'🗂️ Sort them',act:'fixMiscOpen()'});
  const settle=off.filter(a=>a.clean);
  // never a balancing line: the difference is real payments older than the files, found with older bank files
  if(settle.length)steps.push({id:'settle',icon:'🔎',title:'Find the older payments',why:'Every payment in your bank files matches. What is left is from before your files start. Download bank CSVs that go back to when each account starts in the app, and add them. The check then finds the exact payments.',btn:'📚 Add older bank files',act:"csvMultiOpen('fix')",accounts:settle});
  // balancing lines added before are not real payments: they hide the true difference, so they go first
  const fresh=(o.fresh||[]).filter(a=>a.count),first=[];
  // starting the books on 1 Jul 2025 goes first: it clears the old history (and old balancing lines) in one go
  if(+o.booksDue)first.push({id:'books',icon:'📅',title:'Start the books on 1 Jul 2025',why:o.booksDue+' payments are older than the financial year. Delete them for good; every account keeps its balance.',btn:'📅 Start the books',act:'fixBooksOpen()'});
  if(fresh.length)first.push({id:'fresh',icon:'🧾',title:'Remove the balancing lines',why:'These were added just to make the app agree with the bank. They are not real payments, so they hide what is really different. Remove them, then the real payments show the true difference.',accounts:fresh});
  if(!first.length)return steps;
  return steps[0]&&steps[0].id==='sync'?[steps[0]].concat(first,steps.slice(1)):first.concat(steps);
 }
 /* ---------- Start the books on a date ----------
    Every payment before `start` goes. Each account's opening balance becomes its own balance at the end of the day
    before, worked out from the real payments being removed (never a balancing line), so no balance today changes.
    The bank check from `start` then proves that opening balance, or finds the payments that are wrong. Pure. */
 function booksStartPlan(accts,txns,start){
  if(!validISO(start))throw Error('Pick the date the books start.');
  const isFresh=t=>t.src==='balance-adjustment'||!!t.startFresh,old=t=>validISO(t&&t.date)&&t.date<start;
  const remove=(txns||[]).filter(old),keep=(txns||[]).filter(t=>!old(t));
  const accounts=(accts||[]).map(a=>{
   const mine=remove.filter(t=>t.acct===a.id),real=mine.filter(t=>live(t)&&!isFresh(t)&&Number.isFinite(+t.amount));
   return {id:a.id,name:a.name,was:round(+a.openBal||0),open:round((+a.openBal||0)+real.reduce((s,t)=>s+(+t.amount||0),0)),removed:mine.length,fresh:mine.filter(t=>live(t)&&isFresh(t)).length};
  });
  const d=new Date(Date.parse(start+'T12:00:00Z')-dayMs).toISOString().slice(0,10);
  return {start,openDate:d,accounts,remove,keep};
 }
 /* A hint for a payment the app could not place: money to one of your own accounts, or spending money. */
 function moneyHint(note,accts,own){
  const s=' '+String(note||'').toLowerCase().replace(/[^a-z0-9]+/g,' ')+' ';
  for(const a of accts||[]){if(!a||a.deleted||a.id===own)continue;const n=String(a.name||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();if(n.length>=4&&s.includes(' '+n+' '))return {cat:'transfer',level:'sure',why:'It names your '+a.name+' account, so it is money moving between your own accounts'};}
  if(/ (transfer|tfr|xfer) (to|from) /.test(s))return {cat:'transfer',level:'probably',why:'It says transfer'};
  const m=s.match(/ ([a-z]) spendings? /);
  if(m||/ spendings? | pocket money | allowance /.test(s))return {cat:'personal',level:'probably',why:'It looks like spending money paid to a personal account'+(m?' ('+m[1].toUpperCase()+' Spendings)':'')};
  return null;
 }
 return {explainGap,moneyHint,booksStartPlan,guideSteps,shopKey,shopName,miscGroups,recategorise,markOneOff,addRule,removeRule,applyRules,gap,doubleUps,oneSided,startFreshRow,gapWords,money,balanceOn,statementCheck,trustReport};
});

/* ---------- Screens (Jaimi's Finance page only) ---------- */
if(typeof document!=='undefined'&&typeof window!=='undefined'){
var K_CAT_RULES='fin_cat_rules_v1';
var _fixRange='week';
function fixNow(){return new Date().toISOString();}
function fixRules(){return typeof load==='function'?load(K_CAT_RULES,[]):[];}
function fixDay(iso){const d=new Date(iso+'T12:00:00Z');return d.toLocaleDateString('en-AU',{weekday:'short',day:'2-digit',month:'2-digit',timeZone:'UTC'});}
function fixRangeDates(){
 const today=todayISO(),wk=FinDates.budgetWeek(today);
 if(_fixRange==='week')return {from:FinDates.shift(wk.start,-7),to:FinDates.shift(wk.start,-1),label:'Last budget week ('+FinDates.short(FinDates.shift(wk.start,-7))+' – '+FinDates.short(FinDates.shift(wk.start,-1))+')'};
 if(_fixRange==='month')return {from:FinDates.shift(today,-27),to:today,label:'Last 4 weeks'};
 return {from:FinDates.shift(today,-90),to:today,label:'Last 3 months'};
}
function fixCatOptions(){return CATS.filter(c=>c.id!=='other'&&c.id!=='income').map(c=>'<option value="'+esc(c.id)+'">'+esc((c.e||'')+' '+c.n)+'</option>').join('');}
async function fixSaveTxns(extra){await saveAtomic(Object.assign({[K_TXNS]:TXNS},extra||{}));}
/* Applied after every bank sync and when Finance opens. */
async function finApplyCatRules(){
 if(typeof TXNS==='undefined')return 0;const r=FinFix.applyRules(TXNS,fixRules());
 if(r.changed){TXNS.length=0;r.txns.forEach(t=>TXNS.push(t));}
 /* Then sort the rest by itself (auto-sort.js): sure ones quietly, probably ones go to "Check what I sorted". */
 let s={changed:0};if(typeof FinSort!=='undefined'){s=FinSort.run(TXNS,fixRules(),CATS.map(c=>c.id),fixNow());if(s.changed){TXNS.length=0;s.txns.forEach(t=>TXNS.push(t));}}
 /* Loan accounts: repayments, interest and fees go to that loan's own categories (finance/categories.js). */
 let l={changed:0};if(typeof FinCats!=='undefined'&&FinCats.loanSort&&typeof ACCTS!=='undefined'){l=FinCats.loanSort(TXNS,ACCTS,fixNow());if(l.changed){TXNS.length=0;l.txns.forEach(t=>TXNS.push(t));}}
 if(r.changed||s.changed||l.changed){try{await fixSaveTxns();}catch(e){}}
 return r.changed+s.changed+l.changed;
}
window.finApplyCatRules=finApplyCatRules;

/* Home card: only when there is something to sort. */
function fixHome(){
 try{
  const wk=FinDates.budgetWeek(todayISO()),m=FinFix.miscGroups(TXNS,FinDates.shift(wk.start,-28),todayISO());
  const off=ACCTS.filter(a=>!a.hidden&&a.sourceBalance).map(a=>FinFix.gap(a,TXNS)).filter(g=>g&&Math.abs(g.difference)>=.01).length;
  const check=typeof FinSort!=='undefined'?FinSort.toCheck(TXNS).length:0;
  if(!m.count&&!off&&!check)return null;
  return {misc:m.count,miscTotal:m.total,off,check};
 }catch(e){return null;}
}
window.fixHome=fixHome;

/* ---------- Can I trust my numbers? (top of Fix my numbers, and the Home line) ---------- */
var K_STATEMENTS='fin_statement_checks_v1';
function trustStatements(){const s=typeof load==='function'?load(K_STATEMENTS,{latest:{},history:[]}):{latest:{}};return (s&&s.latest)||{};}
function trustData(){
 const moves=typeof FinMoves!=='undefined'?FinMoves.detectMoves(TXNS,ACCTS):[],h=fixHome()||{misc:0,off:0,check:0};
 let token=false,last=null;try{token=!!localStorage.getItem('finance_pocketsmith_app_token');last=localStorage.getItem('finance_pocketsmith_last_sync');}catch(e){}
 return FinFix.trustReport({today:todayISO(),accounts:ACCTS,txns:TXNS,pairedIds:moves.flatMap(m=>[m.outId,m.inId]),unchecked:h.check,misc:h.misc,
  balanceOnly:finBalanceOnly(),calm:true,
  conflicts:(typeof load==='function'?load('lifehub_finance_sync_conflicts',[]):[]).length,lastSync:token?(last||null):undefined,statements:trustStatements(),csvLast:Object.assign({},(typeof load==='function'?load('fin_csv_last_v1',{}):{})||{},window._csvLast||{})});
}
window.trustData=trustData;
/* Accounts that just follow the bank balance (no line-by-line check): loans, J Ubank and J Spendings unless you change it. */
var K_BAL_ONLY='fin_balance_only_v1';
function finBalanceOnly(){const v=typeof load==='function'?load(K_BAL_ONLY,null):null;if(Array.isArray(v))return v;return (typeof ACCTS!=='undefined'?ACCTS:[]).filter(a=>a&&(a.type==='loan'||/ubank|j spending/i.test(a.name||''))).map(a=>a.id);}
window.finBalanceOnly=finBalanceOnly;
/* The one line Home shows: green when everything passed, otherwise how many things to look at. */
/* What the Home card shows: the same checks as Fix my numbers (so the numbers always agree), worst first, each one tappable. */
function trustHome(){try{const r=trustData();let next=null;try{next=window.fixGuideNext?window.fixGuideNext():null;}catch(e){}
  const rank={bad:0,warn:1},items=[].concat(r.all||[],(r.accounts||[]).flatMap(x=>x.checks.map(c=>({...c,acct:x.id,acctName:x.name})))).filter(c=>c.tone==='bad'||c.tone==='warn').sort((a,b)=>rank[a.tone]-rank[b.tone]);
  return{tone:r.tone,headline:r.headline,matched:r.matched,accounts:r.accountCount,next,items:items.map(c=>({tone:c.tone,text:c.text,acct:c.acct||'',acctName:c.acctName||'',fix:c.fix||''}))};}catch(e){return null;}}
window.trustHome=trustHome;
const TRUST_ICON={good:'✅',warn:'⚠️',bad:'❌',note:'ℹ️'};
const TRUST_FIX={sync:'Sync now',feed:'Bank feed settings',match:'Open',sortcheck:'Check them',misc:'Sort them',conflicts:'Review',statement:'Check a statement'};
function trustFix(kind,acct){
 if(kind==='sync'){closeSheet();if(typeof finSyncNow==='function')finSyncNow().then(()=>{try{render();}catch(e){}});return;}
 // Inside Life Hub the bank feed settings open as a panel here. Only Finance opened on its own falls back to My Finance.
 if(kind==='feed'){try{if(window.parent!==window&&typeof window.parent.openBankFeed==='function'){closeSheet();window.parent.openBankFeed();return;}}catch(e){}try{(window.top||window).location.assign(new URL('app.html#bankfeed',location.href).href);}catch(e){location.assign('app.html#bankfeed');}return;}
 if(kind==='match'){if(acct)fixAcctOpen(acct);else fixMatchOpen();return;}
 if(kind==='sortcheck'){if(typeof sortCheckOpen==='function')sortCheckOpen();return;}
 if(kind==='misc'){fixMiscOpen();return;}
 if(kind==='conflicts'){if(typeof syncAdviceOpen==='function')syncAdviceOpen();else if(typeof openDataReview==='function')openDataReview();return;}
 if(kind==='statement'){trustStatementOpen(acct);return;}
}
function trustRow(c){
 return '<div class="tr-row tr-'+esc(c.tone)+'"><span class="tr-i" aria-hidden="true">'+TRUST_ICON[c.tone]+'</span><span class="tr-t">'+(c.acctName?'<b>'+esc(c.acctName)+'</b> ':'')+esc(c.text)+'</span>'
  +(c.fix?'<button class="tr-b" onclick="trustFix(\''+esc(c.fix)+'\',\''+esc(c.acct||'')+'\')">'+esc(TRUST_FIX[c.fix]||'Open')+'</button>':'')+'</div>';
}
function trustBlock(){
 let r;try{r=trustData();}catch(e){return '';}
 const order={bad:0,warn:1},items=r.all.concat(r.accounts.flatMap(a=>a.checks.map(c=>({...c,acct:a.id,acctName:a.name})))),todo=items.filter(c=>c.tone in order).sort((a,b)=>order[a.tone]-order[b.tone]);
 const next=todo[0];
 return '<div class="tr-card tr-'+esc(r.tone)+'" role="status"><div class="tr-h">'+TRUST_ICON[r.tone]+' '+esc(r.headline)+'</div><p>'+esc(r.plain)+'</p>'
  +'<p class="fx-small">'+r.matched+' of '+r.accountCount+' accounts match the bank today.</p>'
  +(next?'<div class="tr-next"><div class="fh-mean-h">Fix this first</div>'+trustRow(next)+'</div>':'')+'</div>'
  +'<details class="ck-ev tr-all"><summary>See every check ('+items.length+')</summary>'
  +'<div class="fh-mean-h" style="margin-top:8px">Across the app</div>'+r.all.map(trustRow).join('')
  +r.accounts.map(a=>'<div class="fh-mean-h" style="margin-top:10px">'+TRUST_ICON[a.tone]+' '+esc(a.name)+'</div>'+a.checks.map(c=>trustRow({...c,acct:a.id})).join('')).join('')
  +'</details>'
  +'<details class="ck-ev"><summary>How these checks work</summary><p class="fx-small">Each account\'s balance in the app is worked out from every payment recorded in it. It is compared with the balance your bank reports through the bank feed. If the two are the same, every payment is there exactly once. A bank statement is the strongest check because it comes straight from the bank, not through the feed: once a month, type in the closing balance and the app compares it with its own figure for that day. Nothing here changes your records.</p></details>';
}
/* Statement check: type the closing balance from a bank statement; the app compares its own balance for that day. */
/* Check against a statement = the bank's CSV for the dates you pick (finance/csv-check.js). Typing a closing balance is still there as a fallback. */
function trustStatementOpen(acct){if(typeof window.csvCheckOpen==='function'){window.csvCheckOpen(acct||null,'fix');return;}trustStatementTypedOpen(acct);}
function trustStatementTypedOpen(acct){
 const accts=ACCTS.filter(a=>!a.hidden),pick=acct||(accts[0]&&accts[0].id),last=trustStatements(),eom=(()=>{const d=new Date();d.setDate(0);return d.toISOString().slice(0,10);})();
 $('sheet').innerHTML='<button class="close" onclick="closeSheet()">✕</button><button class="fh-link" onclick="fixOpen()">‹ Fix my numbers</button><h2>🧾 Check against a statement</h2>'
  +'<p>Open your bank statement (in the bank app or the PDF). Find the <b>closing balance</b> and the date it is for. Type them here. The app works out its own balance for that same day and tells you if they match.</p>'
  +'<label class="ck-row"><span>Account</span><select id="ts_acct">'+accts.map(a=>'<option value="'+esc(a.id)+'"'+(a.id===pick?' selected':'')+'>'+esc(a.name)+'</option>').join('')+'</select></label>'
  +'<label class="ck-row"><span>Statement date</span><input type="date" id="ts_date" value="'+eom+'"></label>'
  +'<label class="ck-row"><span>Closing balance</span><input id="ts_amt" inputmode="decimal" placeholder="e.g. 1,234.56 or -45.00"></label>'
  +'<button class="btn dark" style="margin-top:10px" onclick="trustStatementSave()">Compare</button><div id="ts_out" aria-live="polite"></div>'
  +'<button class="btn ghost" style="margin-top:10px" onclick="trustCsvOpen()">📄 Or check with a bank CSV</button><p class="fx-small" style="margin-top:4px">Download the CSV for this account from your bank app. Every payment is matched one by one, so you can see exactly which ones are missing or doubled. Nothing is changed.</p>'
  +(Object.keys(last).length?'<details class="ck-ev"><summary>Last checks</summary>'+Object.values(last).map(s=>'<p class="fx-small">'+(s.ok?'✅ ':'❌ ')+esc((acctById(s.acct)||{}).name||s.acct)+' · '+esc(s.date)+' · statement '+FinFix.money(s.closing)+(s.ok?'':' · app '+FinFix.money(s.app))+'</p>').join('')+'</details>':'');
 openSheet();
}
async function trustStatementSave(){
 const a=acctById($('ts_acct').value),out=$('ts_out');let r;
 if(out){out.innerHTML='<p class="fx-small">Checking…</p>';try{out.scrollIntoView({block:'nearest',behavior:'smooth'});}catch(e){}}
 try{r=FinFix.statementCheck(a,TXNS,$('ts_date').value,$('ts_amt').value,new Date().toISOString());}catch(e){$('ts_out').innerHTML='<p class="fx-small" style="color:var(--bad)">'+esc(e.message)+'</p>';return;}
 const s=load(K_STATEMENTS,{latest:{},history:[]})||{latest:{},history:[]};s.latest=s.latest||{};s.history=(s.history||[]);
 s.latest[a.id]=r;s.history.unshift(r);s.history=s.history.slice(0,60);
 try{await saveAtomic({[K_STATEMENTS]:s});}catch(e){$('ts_out').innerHTML='<p class="fx-small">Worked out, but could not be saved: '+esc(e.message||'')+'</p>';}
 $('ts_out').innerHTML=r.ok
  ?'<div class="tr-card tr-good"><div class="tr-h">✅ Matches your statement</div><p>'+esc(a.name)+' was '+FinFix.money(r.closing)+' on '+esc(r.date)+' in both the bank and the app. Every payment up to that day is right.</p></div>'
  :'<div class="tr-card tr-bad"><div class="tr-h">❌ '+FinFix.money(Math.abs(r.difference))+' different</div><p><button class="btn dark" onclick="trustCsvOpen(\''+esc(a.id)+'\')">📄 Find the difference with a bank CSV</button></p><p>The statement says '+FinFix.money(r.closing)+'; the app says '+FinFix.money(r.app)+' for '+esc(r.date)+'. '+(r.difference>0?'The app is missing money coming in, or has a payment counted twice.':'The app is missing some spending, or has money coming in counted twice.')+'</p><button class="btn ghost" onclick="fixAcctOpen(\''+esc(a.id)+'\')">Look at '+esc(a.name)+'</button></div>';
 try{const box=$('ts_out');if(box&&box.firstElementChild)box.firstElementChild.scrollIntoView({block:'center',behavior:'smooth'});}catch(e){}
 try{render();}catch(e){}
}
/* The bank CSV check (one payment at a time). It lives in the Finance page itself; the account chosen here is carried over. */
function trustCsvOpen(id){
 const acct=id||(($('ts_acct')||{}).value)||((ACCTS.find(a=>!a.hidden)||{}).id);
 if(typeof window.csvCheckOpen==='function'){window.csvCheckOpen(acct,'fix');return;}
 if(typeof window.openStatementCheck==='function'){window.openStatementCheck(acct);return;}
 toastMsg('Open the account in Accounts and tap "Check bank CSV".');
}
/* Async functions inside this block are not global on their own, so every one a button calls is handed to the page here. */
window.trustStatementSave=trustStatementSave;window.trustCsvOpen=trustCsvOpen;window.trustStatementOpen=trustStatementOpen;window.trustStatementTypedOpen=trustStatementTypedOpen;window.fixSaveTxns=fixSaveTxns;window.fixSoftDelete=fixSoftDelete;

/* Screen 1: the guide. One step at a time, one button; each step brings you back here and the next one shows. */
const K_CSV_LAST='fin_csv_last_v1';
function guideNow(){
 const r=trustData(),h=fixHome()||{misc:0,check:0};
 const fresh=(typeof ACCTS!=='undefined'?ACCTS:[]).map(a=>{const l=TXNS.filter(t=>!t.deleted&&t.acct===a.id&&(t.startFresh||t.src==='balance-adjustment'));return {id:a.id,name:a.name,count:l.length,amount:l.reduce((s,t)=>s+(+t.amount||0),0)};}).filter(a=>a.count);
 const booksDue=TXNS.filter(t=>/^\d{4}-\d{2}-\d{2}$/.test(t.date||'')&&t.date<'2025-07-01').length;
 const fresh2=booksDue?fresh.map(a=>({...a,count:TXNS.filter(t=>!t.deleted&&t.acct===a.id&&(t.startFresh||t.src==='balance-adjustment')&&t.date>='2025-07-01').length})):fresh;
 return {r,steps:FinFix.guideSteps(r,{csvLast:load(K_CSV_LAST,{}),misc:h.misc,check:h.check,fresh:fresh2,booksDue})};
}
window.fixGuideNext=function(){try{const g=guideNow();return g.steps[0]?g.steps[0].title:null;}catch(e){return null;}};
function fixOpen(){
 /* Nothing here can be saved while another tab holds the lock, so say so before any sorting is done, not after. */
 try{const l=typeof finStorageLock==='function'?finStorageLock():null;if(l){
  if(l.tab&&typeof finLoadLatest==='function'){$('sheet').innerHTML='<button class="close" onclick="closeSheet()">✕</button><h2>🔄 Load the latest first</h2><p>Finance was changed in another window on this device, so saving is paused here to keep the newer numbers safe.</p><p>Tap below, then open Fix my numbers again.</p><button class="btn dark" onclick="closeSheet();finLoadLatest()">Load latest</button>';openSheet();return;}
  toastMsg(l.title+'. Saving is paused until it is sorted.');try{render();}catch(e){}return;}}catch(e){}
 let g;try{g=guideNow();}catch(e){g={r:null,steps:[]};}
 const h=fixHome()||{misc:0,miscTotal:0,off:0,check:0},steps=g.steps,cur=steps[0],r=g.r;
 if(!document.getElementById('fg-css')){const st=document.createElement('style');st.id='fg-css';st.textContent='.fg-step{background:#fff;color:#15384D;border-radius:20px;padding:16px;margin:12px 0;border:2px solid #2F6FA3}.fg-step .fg-n{font-weight:800;color:#2F6FA3;font-size:.9em;letter-spacing:.04em}.fg-step h3{margin:4px 0 6px;font-size:1.25em}.fg-step p{margin:0 0 12px}.fg-big{display:block;width:100%;padding:15px;font-size:1.08em}.fg-acc{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-top:1px solid rgba(0,0,0,.07);font-weight:700}.fg-acc small{font-weight:600;opacity:.75}.fg-then{opacity:.75;margin:6px 0}.fg-then div{padding:4px 0}.fg-done{background:#E6F2EA;color:#15384D;border-radius:20px;padding:18px;margin:12px 0;text-align:center}.fg-bar{display:flex;gap:6px;margin:10px 0 2px}.fg-bar i{flex:1;height:8px;border-radius:99px;background:#E7DFD0}.fg-bar i.on{background:#2F6FA3}';document.head.appendChild(st);}
 let html='<button class="close" onclick="closeSheet()">✕</button><h2>🧰 Fix my numbers</h2>';
 if(r)html+='<p class="fx-small">'+TRUST_ICON[r.tone]+' '+esc(r.headline)+' · '+r.matched+' of '+r.accountCount+' accounts match the bank</p>';
 if(!cur){
  html+='<div class="fg-done"><div style="font-size:2em">✅</div><h3 style="margin:6px 0">All done</h3><p>Nothing left to fix. Check your accounts against fresh bank files once a month to keep it that way.</p><button class="btn ghost" onclick="csvMultiOpen(\'fix\')">📚 Check my accounts again</button></div>';
 }else{
  const total=steps.length;
  html+='<div class="fg-bar" aria-hidden="true">'+steps.map((x,k)=>'<i class="'+(k===0?'on':'')+'"></i>').join('')+'</div>';
  html+='<div class="fg-step"><div class="fg-n">NEXT STEP'+(total>1?' · 1 OF '+total:'')+'</div><h3>'+cur.icon+' '+esc(cur.title)+'</h3><p>'+esc(cur.why)+'</p>';
  if(cur.id==='check')html+=cur.accounts.map(a=>'<div class="fg-acc"><span>'+esc(a.name)+'</span><small>'+(a.amount?'off by '+FinFix.money(Math.abs(a.amount)):'possible double-ups')+'</small></div>').join('')+'<div style="height:10px"></div>';
  if(cur.id==='settle')html+=cur.accounts.map(a=>'<div class="fg-acc"><span>'+esc(a.name)+'</span><small>off by '+FinFix.money(Math.abs(a.amount))+'</small></div>').join('')+'<div style="height:10px"></div>';
  if(cur.id==='fresh')html+=cur.accounts.map(a=>'<div class="fg-acc"><span>'+esc(a.name)+'<small style="display:block">'+a.count+' line'+(a.count===1?'':'s')+' · '+FinFix.money(a.amount)+'</small></span><button class="btn dark" style="width:auto;padding:10px 14px" onclick="fixRemoveFresh(\''+esc(a.id)+'\')">🗑 Remove</button></div>').join('');
  if(cur.btn)html+='<button class="btn dark fg-big" onclick="'+cur.act+'">'+esc(cur.btn)+'</button>';
  html+='</div>';
  if(total>1)html+='<div class="fg-then"><b>Then</b>'+steps.slice(1).map(x=>'<div>'+x.icon+' '+esc(x.title)+'</div>').join('')+'</div>';
 }
 html+='<details class="ck-ev" style="margin-top:16px"><summary>More tools and every check</summary>'
  +(h.check?'<button class="fx-job" onclick="sortCheckOpen()"><b>✨ Check what I sorted</b><span>'+h.check+(h.check===1?' payment I was not sure about':' payments I was not sure about')+'</span></button>':'')
  +'<button class="fx-job" onclick="fixMiscOpen()"><b>Sort out Miscellaneous</b><span>'+(h.misc?h.misc+' transactions, '+FinFix.money(h.miscTotal)+' in the last 4 weeks':'Nothing waiting')+'</span></button>'
  +'<button class="fx-job" onclick="fixBooksOpen()"><b>📅 Start the books on 1 Jul 2025</b><span>'+(load('fin_books_start_v1',null)?'Done · books start 1 Jul 2025':'Delete older payments for good; balances stay the same')+'</span></button>'
  +'<button class="fx-job" onclick="fixMatchOpen()"><b>Match to my bank (one account at a time)</b><span>'+(h.off?h.off+(h.off===1?' account does':' accounts do')+' not match the bank yet':'All accounts match')+'</span></button>'
  +'<button class="fx-job" onclick="trustStatementOpen()"><b>Check one account with a bank CSV</b><span>Pick the dates and match every payment</span></button>'
  +trustBlock()+'</details><p class="fx-small">Nothing moves money. Every change can be undone, except starting the books.</p>';
 $('sheet').innerHTML=html;openSheet();
}
/* Settle: the same "Start fresh" line, from the guide, then straight back to the guide. */
async function fixGuideFresh(id){
 const a=acctById(id),g=FinFix.gap(a,TXNS),row=FinFix.startFreshRow(a,g,uid(),fixNow());if(!row){fixOpen();return;}
 if(!confirm('Make '+a.name+' match the bank?\n\nThe app adds one labelled line of '+FinFix.money(row.amount)+' on '+fixDay(g.date)+'. It is not spending or income, and you can undo it from the account.'))return;
 TXNS.push(row);
 try{await fixSaveTxns();}catch(e){TXNS.pop();toastMsg('Could not save. Nothing changed.');return;}
 toastMsg(a.name+' now matches the bank ✓');try{render();}catch(e){}fixOpen();
}
window.fixGuideFresh=fixGuideFresh;
/* Remove every balancing line in an account (they can be brought back from the account), then back to the guide. */
async function fixRemoveFresh(id){
 const a=acctById(id),l=TXNS.filter(t=>!t.deleted&&t.acct===id&&(t.startFresh||t.src==='balance-adjustment'));if(!a||!l.length){fixOpen();return;}
 if(!confirm('Remove '+l.length+' balancing line'+(l.length===1?'':'s')+' from '+a.name+'?\n\nThey are not real payments. The app will then show the true difference from the bank. They can be brought back from the account.'))return;
 const now=fixNow(),before=l.map(t=>({...t}));
 l.forEach(t=>Object.assign(t,{deleted:true,deletedAt:now,deletedReason:'Balancing line removed (not a real payment)'}));
 try{await fixSaveTxns();}catch(e){l.forEach((t,i)=>{Object.keys(t).forEach(k=>delete t[k]);Object.assign(t,before[i]);});toastMsg('Could not save. Nothing changed.');return;}
 toastMsg('Balancing lines removed from '+a.name+' ✓');try{render();}catch(e){}fixOpen();
}
window.fixRemoveFresh=fixRemoveFresh;
/* Start the books on 1 Jul 2025 (start of the financial year): payments before it are deleted for good, after a
   backup file is saved; each account carries its own balance forward as its opening balance, so no balance changes. */
const K_BOOKS_START='fin_books_start_v1',BOOKS_START='2025-07-01';
function fixBooksOpen(){
 const cur=load(K_BOOKS_START,null),p=FinFix.booksStartPlan(ACCTS,TXNS,BOOKS_START),rows=p.accounts.filter(a=>a.removed);
 let html='<button class="close" onclick="closeSheet()">✕</button><button class="fh-link" onclick="fixOpen()">‹ Fix my numbers</button><h2>📅 Start the books on 1 Jul 2025</h2>';
 if(cur&&!p.remove.length){html+='<div class="fg-done" style="text-align:left"><b>✅ Your books start on 1 Jul 2025.</b><p>Nothing older is left. Bank feed history before then is skipped. Next: check each account from that date.</p><button class="btn dark" onclick="csvMultiOpen(\'fix\')">📚 Check my accounts</button></div>';$('sheet').innerHTML=html;openSheet();return;}
 html+='<p>The start of the financial year. Everything before it is deleted <b>for good</b>. Each account starts with its own balance at the end of 30 Jun 2025, so <b>no balance changes</b> today.</p>'
  +'<div class="fg-step" style="border-color:#E2D6C0"><b>What happens</b>'+rows.map(a=>'<div class="fg-acc"><span>'+esc(a.name)+'<small style="display:block">'+a.removed+' payment'+(a.removed===1?'':'s')+' deleted'+(a.fresh?' (incl. '+a.fresh+' balancing line'+(a.fresh===1?'':'s')+')':'')+'</small></span><small>opening '+FinFix.money(a.open)+'</small></div>').join('')
  +(p.remove.length-rows.reduce((n,a)=>n+a.removed,0)>0?'<div class="fg-acc"><span>Not in any account</span><small>'+(p.remove.length-rows.reduce((n,a)=>n+a.removed,0))+' deleted</small></div>':'')+'</div>'
  +'<p class="fx-small">A backup file of what is deleted downloads first, just in case. Then check each account with a bank CSV from <b>1 Jul 2025</b>: the check proves each opening balance against the bank, or finds the payments that are wrong.</p>'
  +(p.remove.length?'<button class="btn dark fg-big" onclick="fixBooksApply()">🗑 Delete '+p.remove.length+' payments before 1 Jul 2025</button>':'<p>Nothing before 1 Jul 2025.</p>');
 $('sheet').innerHTML=html;openSheet();
}
async function fixBooksApply(){
 const p=FinFix.booksStartPlan(ACCTS,TXNS,BOOKS_START);if(!p.remove.length){fixBooksOpen();return;}
 if(!confirm('Delete '+p.remove.length+' payments before 1 Jul 2025 for good?\n\nThis cannot be undone in the app. A backup file downloads first. Each account keeps its balance: its opening balance becomes its own balance at the end of 30 Jun 2025.'))return;
 try{const blob=new Blob([JSON.stringify({deletedAt:fixNow(),booksStart:p.start,accountsBefore:ACCTS.map(a=>({id:a.id,name:a.name,openBal:a.openBal,openDate:a.openDate})),payments:p.remove})],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='finance-before-2025-07-01.json';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1500);}
 catch(e){toastMsg('Could not save the backup file, so nothing was deleted.');return;}
 const oldT=TXNS.slice(),oldA=ACCTS.map(a=>({...a}));
 p.accounts.forEach(x=>{if(!x.removed)return;const a=acctById(x.id);if(a){a.openBalWas=+a.openBal||0;a.openBal=x.open;a.openDate=p.openDate;a.openBalFrom='books-start';}});
 TXNS.length=0;p.keep.forEach(t=>TXNS.push(t));
 try{await saveAtomic({[K_TXNS]:TXNS,[K_ACCTS]:ACCTS,[K_BOOKS_START]:p.start});}
 catch(e){TXNS.length=0;oldT.forEach(t=>TXNS.push(t));ACCTS.length=0;oldA.forEach(a=>ACCTS.push(a));toastMsg('Could not save. Nothing changed.');return;}
 toastMsg('Books now start on 1 Jul 2025 ✓');try{render();}catch(e){}fixBooksOpen();
}
window.fixBooksOpen=fixBooksOpen;window.fixBooksApply=fixBooksApply;
window.fixOpen=fixOpen;

/* Screen 2: Miscellaneous, grouped by shop. */
function fixMiscOpen(range){
 if(range)_fixRange=range;
 const r=fixRangeDates(),m=FinFix.miscGroups(TXNS,r.from,r.to),opts=fixCatOptions(),chip=(k,l)=>'<button class="fx-chip'+(_fixRange===k?' on':'')+'" onclick="fixMiscOpen(\''+k+'\')">'+l+'</button>';
 const group=(g,i)=>'<details class="fx-group"'+(i<3?' open':'')+'><summary><span class="fx-shop">'+esc(g.name)+'</span><span class="fx-amt">'+FinFix.money(g.total)+'</span><span class="fx-count">'+g.count+(g.count===1?' payment':' payments')+'</span></summary>'
  +'<div class="fx-rows">'+g.txns.map(t=>'<label class="fx-row"><input type="checkbox" checked data-fx-group="'+i+'" value="'+esc(t.id)+'"><span>'+esc(fixDay(t.date))+' · '+esc(acctById(t.acct)?.name||t.acct)+'<small>'+esc(t.note||'')+'</small>'+(t.userNote?'<small class="fx-unote">📝 '+esc(t.userNote)+'</small>':'')+'</span><b>'+FinFix.money(-t.amount)+'</b><button type="button" class="fx-notebtn" title="Split this payment" onclick="event.preventDefault();typeof splitOpen===\'function\'&&splitOpen(\''+esc(t.id)+'\')">✂️</button><button type="button" class="fx-notebtn" aria-label="'+(t.userNote?'Edit note':'Add a note')+'" onclick="event.preventDefault();fixNoteOpen(\''+esc(t.id)+'\')">📝</button></label>').join('')+'</div>'
  +(window._fixSugLine?window._fixSugLine(i):'')+'<div class="fx-pick"><label>Where does this belong?<select id="fx_cat_'+i+'" onchange="if(this.value===\'__new\')catNewShow(\'fx'+i+'\')"><option value="">Choose…</option>'+opts+'<option value="__new">＋ New category…</option><option value="__oneoff">Leave as a one-off</option></select></label><div class="cn-host" id="cn_fx'+i+'"></div>'
  +'<label class="fx-remember"><input type="checkbox" id="fx_rule_'+i+'" checked> Always put '+esc(g.name)+' here</label>'
  +'<button class="btn dark" onclick="fixMiscSave('+i+')">Save</button></div></details>';
 window._fixSugLine=i=>{const x=sug[i];if(!x)return '<p class="fx-small" style="margin:4px 0 0">💡 Not sure what this is. Tap 📝 to note what it was, then choose.</p>';return '<p class="fx-sugg" style="margin:6px 0 0;background:var(--t-good,#e3f4ea);border-radius:10px;padding:8px 10px;font-size:13px">💡 Looks like <b>'+esc((catOf(x.cat)||{}).e||'')+' '+esc((catOf(x.cat)||{}).n||x.cat)+'</b>. '+esc(x.why)+'.</p>';};
 window._fixGroups=m.groups;const sug=fixMiscSuggest(m.groups);window._fixSug=sug;const nSug=sug.filter(Boolean).length;
 $('sheet').innerHTML='<button class="close" onclick="closeSheet()">✕</button><button class="fx-back" onclick="fixOpen()">‹ Fix my numbers</button><h2>Sort out Miscellaneous</h2>'+(typeof catManagerOpen==='function'?'<button class="fx-back" onclick="catManagerOpen()">📂 Categories & sections · add or move one</button>':'')
  +'<p>The bank feed puts anything it does not recognise here. Tap a shop, tick the payments, and choose where they belong.</p>'
  +'<div class="fx-chips">'+chip('week','Last week')+chip('month','4 weeks')+chip('quarter','3 months')+'</div>'
  +'<p class="fx-sum"><b>'+FinFix.money(m.total)+'</b> in '+m.count+(m.count===1?' payment':' payments')+' · '+esc(r.label)+'</p>'
  +(nSug>1?'<button class="btn dark" style="display:block;width:100%;margin:8px 0" onclick="fixMiscAcceptAll()">✨ Use all '+nSug+' suggestions</button>':'')
  +(m.groups.length?m.groups.map(group).join(''):'<p class="fx-done">✅ Nothing left in Miscellaneous for this time.</p>')
  +fixRulesBlock();
 openSheet();
 sug.forEach((x,i)=>{const el=$('fx_cat_'+i);if(x&&el){el.value=x.cat;if(el.value!==x.cat)sug[i]=null;}});
}
window.fixMiscOpen=fixMiscOpen;
/* Best guess for each shop in Miscellaneous: your rules and past choices, known shops, then own-account and spending-money hints. */
function fixMiscSuggest(groups){
 const ids=new Set((typeof CATS!=='undefined'?CATS:[]).map(c=>c.id));
 const ctx={rules:new Map(fixRules().map(r=>[r.key,r.cat])),learned:(typeof FinSort!=='undefined'?FinSort.learn(TXNS):new Map()),cats:ids};
 return (groups||[]).map(g=>{
  const t=g.txns[0];if(!t)return null;
  let x=typeof FinSort!=='undefined'?FinSort.guess(t,ctx):null;
  if(!x||x.level==='unsure')x=FinFix.moneyHint(t.note,typeof ACCTS!=='undefined'?ACCTS:[],t.acct);
  return x&&x.cat&&x.cat!=='other'&&ids.has(x.cat)?{cat:x.cat,level:x.level,why:x.why}:null;
 });
}
window.fixMiscSuggest=fixMiscSuggest;
async function fixMiscAcceptAll(){
 const groups=window._fixGroups||[],sug=window._fixSug||[];let rules=fixRules(),next=TXNS.slice(),n=0;const at=fixNow(),before=TXNS.slice();
 groups.forEach((g,i)=>{const x=sug[i];if(!x)return;const ids=[...document.querySelectorAll('input[data-fx-group="'+i+'"]:checked')].map(el=>el.value);if(!ids.length)return;next=FinFix.recategorise(next,ids,x.cat,at);rules=FinFix.addRule(rules,g.key,x.cat,g.name,at);n+=ids.length;});
 if(!n){toastMsg('Nothing to sort');return;}
 TXNS.length=0;next.forEach(t=>TXNS.push(t));
 try{await fixSaveTxns({[K_CAT_RULES]:rules});}catch(e){TXNS.length=0;before.forEach(t=>TXNS.push(t));toastMsg('Could not save. Nothing changed.');return;}
 const extra=await finApplyCatRules();toastMsg('Sorted '+n+' ✓'+(extra?' (+'+extra+' older ones)':''));
 if(typeof render==='function')render();fixMiscOpen();
}
window.fixMiscAcceptAll=fixMiscAcceptAll;
function fixRulesBlock(){
 const rules=fixRules();if(!rules.length)return '';
 return '<details class="fx-group"><summary><span class="fx-shop">Shops I have taught it ('+rules.length+')</span></summary><div class="fx-rows">'+rules.map(r=>'<div class="fx-row"><span>'+esc(r.name)+'<small>Goes to '+esc(catOf(r.cat)?.n||r.cat)+'</small></span><button class="fh-link" onclick="fixRuleForget(\''+esc(r.key).replace(/'/g,'&#39;')+'\')">Forget</button></div>').join('')+'</div></details>';
}
async function fixMiscSave(i){
 const g=(window._fixGroups||[])[i],cat=$('fx_cat_'+i).value;if(!g)return;
 if(!cat){toastMsg('Choose where these belong first');return;}
 const ids=[...document.querySelectorAll('input[data-fx-group="'+i+'"]:checked')].map(x=>x.value);
 if(!ids.length){toastMsg('Tick at least one payment');return;}
 const before=TXNS.slice(),at=fixNow(),next=cat==='__oneoff'?FinFix.markOneOff(TXNS,ids,at):FinFix.recategorise(TXNS,ids,cat,at);
 let rules=fixRules();const remember=$('fx_rule_'+i).checked&&cat!=='__oneoff';
 if(remember)rules=FinFix.addRule(rules,g.key,cat,g.name,at);
 TXNS.length=0;next.forEach(t=>TXNS.push(t));
 try{await fixSaveTxns(remember?{[K_CAT_RULES]:rules}:null);}catch(e){TXNS.length=0;before.forEach(t=>TXNS.push(t));toastMsg('Could not save. Nothing changed.');return;}
 let extra=0;if(remember)extra=await finApplyCatRules();
 toastMsg(cat==='__oneoff'?'Kept as a one-off ✓':'Moved to '+(catOf(cat)?.n||cat)+' ✓'+(extra?' (+'+extra+' older ones)':''));
 if(typeof render==='function')render();fixMiscOpen();
}
window.fixMiscSave=fixMiscSave;
/* Notes on a payment: "what was this?" Saved on the payment as userNote (the same note reviews use). */
function fixNoteOpen(id){
 const t=TXNS.find(x=>String(x.id)===String(id));if(!t)return;
 $('sheet').innerHTML='<button class="close" onclick="closeSheet()">✕</button><button class="fx-back" onclick="fixMiscOpen()">‹ Sort out Miscellaneous</button><h2>📝 What was this?</h2>'
  +'<p class="fx-sum"><b>'+FinFix.money(-t.amount)+'</b> · '+esc(fixDay(t.date))+' · '+esc(t.note||'No description')+'</p>'
  +'<div class="ck-note"><textarea id="fx_note" maxlength="200" rows="3" placeholder="e.g. school shoes + phone case">'+esc(t.userNote||'')+'</textarea></div>'
  +'<button class="btn dark" onclick="fixNoteSave(\''+esc(t.id)+'\')">Save note</button>';
 openSheet();setTimeout(()=>{const x=$('fx_note');if(x)x.focus();},50);
}
async function fixNoteSave(id){
 const before=TXNS.slice(),v=String($('fx_note').value||'').trim(),next=FinCats.setNote(TXNS,id,v);
 TXNS.length=0;next.forEach(t=>TXNS.push(t));
 try{await fixSaveTxns();}catch(e){TXNS.length=0;before.forEach(t=>TXNS.push(t));toastMsg('Could not save. Nothing changed.');return;}
 toastMsg(v?'Note saved ✓':'Note removed');fixMiscOpen();
}
window.fixNoteOpen=fixNoteOpen;window.fixNoteSave=fixNoteSave;
/* Make your own category, with an emoji library. Used in Fix my numbers, Edit transaction and Budget. */
let _catNewEmoji='🧾';
function catEmojiPicker(sel){return '<div class="cn-emoji">'+FinCats.EMOJI.map(g=>'<div class="cn-g"><small>'+esc(g.g)+'</small><div class="icon-library">'+g.e.map(x=>'<button type="button" class="icon-choice'+(x===sel?' on':'')+'" data-e="'+x+'" onclick="catPickEmoji(this)">'+x+'</button>').join('')+'</div></div>').join('')+'</div>';}
function catPickEmoji(b){_catNewEmoji=b.dataset.e;b.closest('.cn-emoji').querySelectorAll('.icon-choice').forEach(x=>x.classList.toggle('on',x===b));try{selectedCategoryIcon=_catNewEmoji;}catch(e){}}
function catNewShow(where){
 document.querySelectorAll('.cn-host').forEach(h=>{h.innerHTML='';});_catNewEmoji='🧾';
 const host=$('cn_'+where);if(!host)return;
 host.innerHTML='<div class="cn-panel"><h3>＋ New category</h3><label>Name<input id="cn_name" maxlength="40" placeholder="e.g. Kids pocket money"></label><label>Pick an emoji</label>'+catEmojiPicker(_catNewEmoji)
  +'<label>Monthly budget · optional<div class="amt-in"><span>$</span><input id="cn_budget" inputmode="decimal" placeholder="0"></div></label>'
  +'<div class="cn-btns"><button type="button" class="btn dark" onclick="catNewSave(\''+where+'\')">Add category</button><button type="button" class="btn ghost" onclick="catNewCancel(\''+where+'\')">Cancel</button></div></div>';
 const n=$('cn_name');if(n)n.focus();
}
function catNewCancel(where){const h=$('cn_'+where);if(h)h.innerHTML='';const s=where.startsWith('fx')&&$('fx_cat_'+where.slice(2));if(s&&s.value==='__new')s.value='';}
function catNewSave(where){
 const made=FinCats.makeCustom($('cn_name').value,_catNewEmoji,CATS);
 if(!made){toastMsg('Type a name first');return;}
 let cat=made.exists;
 if(!cat){
  const amt=Math.round((parseFloat(String($('cn_budget').value||'').replace(/[^0-9.]/g,''))||0)*100)/100;
  cat=made;CUSTOM_CATS.push(cat);save(K_CUSTOM_CATS,CUSTOM_CATS);
  if(amt>0){let sec=BUDGET.find(g=>g.sec==='J · Miscellaneous / one-offs');if(!sec){sec={sec:'J · Miscellaneous / one-offs',acct:'bills',items:[]};BUDGET.push(sec);}sec.items.push({n:cat.n,mo:amt,freq:'monthly',acct:'everyday',category:cat.id});saveBudget();}
  FinCats.sync(CATS,CUSTOM_CATS,typeof FUNDS!=='undefined'?FUNDS:[]);toastMsg('Added '+cat.e+' '+cat.n+' ✓');
 }else toastMsg('You already have '+cat.n+'. Picked it for you.');
 const h=$('cn_'+where);if(h)h.innerHTML='';
 if(where==='edit'){edit.cat=cat.id;renderEditCats();return;}
 const s=$('fx_cat_'+where.slice(2));if(!s)return;
 if(![...s.options].some(o=>o.value===cat.id))s.querySelector('option[value="__new"]').insertAdjacentHTML('beforebegin','<option value="'+esc(cat.id)+'">'+esc(cat.e+' '+cat.n)+'</option>');
 s.value=cat.id;
}
Object.assign(window,{catEmojiPicker,catPickEmoji,catNewShow,catNewCancel,catNewSave});
async function fixRuleForget(key){const rules=FinFix.removeRule(fixRules(),key);try{await saveAtomic({[K_CAT_RULES]:rules});}catch(e){toastMsg('Could not save.');return;}toastMsg('Forgotten. Past payments keep their category.');fixMiscOpen();}
window.fixRuleForget=fixRuleForget;

/* Screen 3: every account against the bank. */
function fixMatchOpen(){
 const rows=ACCTS.filter(a=>!a.hidden).map(a=>{const g=FinFix.gap(a,TXNS),ok=g&&Math.abs(g.difference)<.01;return '<button class="fx-acct'+(ok?' ok':'')+'" onclick="fixAcctOpen(\''+esc(a.id)+'\')"><span><b>'+esc(a.name)+'</b><small>'+(g?'Bank '+FinFix.money(g.bank)+' · App '+FinFix.money(g.app)+' · '+esc(fixDay(g.date)):'No bank balance yet')+'</small>'+(!ok&&typeof window.csvWhereShort==='function'&&window.csvWhereShort(a.id)?'<small class="fx-where">📅 '+esc(window.csvWhereShort(a.id))+'</small>':'')+'</span><em>'+(ok?'✅ Matches':g?'⚠️ Off by '+FinFix.money(Math.abs(g.difference)):'—')+'</em></button>';}).join('');
 const ev=typeof financeEvidence==='function'?financeEvidence():{accounts:[]},waiting=ev.accounts.filter(a=>!a.trusted);
 $('sheet').innerHTML='<button class="close" onclick="closeSheet()">✕</button><button class="fx-back" onclick="fixOpen()">‹ Fix my numbers</button><h2>Match to my bank</h2>'
  +'<p>Your bank balance is right. This checks whether the app adds up to the same number. Tap an account that is off to see why and fix it.</p>'
  +'<p class="fx-small">Tip: tap 🏦 Bank feed first so the bank balances are from today.</p>'+(typeof window.csvMultiOpen==='function'?'<button class="btn dark" style="margin:6px 0 6px;display:block;width:100%" onclick="csvMultiOpen(\'match\')">📚 Check all my accounts with bank CSVs</button>':'')+(typeof window.csvCheckOpen==='function'?'<button class="btn ghost" style="margin:0 0 10px;display:block;width:100%" onclick="csvCheckOpen(null,\'match\')">📄 Check one account</button>':'')+rows
  +(waiting.length?'<div class="fx-note"><b>Spending money is held back until these are sorted:</b>'+waiting.map(a=>'<div>'+esc(a.name)+': '+esc(fixReason(a))+'</div>').join('')+'</div>':'<div class="fx-note ok">✅ Everyday, Bills and Loan Repay all check out. Spending money is shown.</div>');
 openSheet();
}
window.fixMatchOpen=fixMatchOpen;
window.openDataReview=fixMatchOpen;
function fixReason(e){
 if(!e.current)return 'needs a bank balance from the last 7 days (tap 🏦 Bank feed).';
 if(!e.balanced)return 'does not match the bank yet.';
 if(e.malformed)return 'has a transaction with a missing date or amount.';
 if(e.unreviewed)return e.unreviewed+' transaction'+(e.unreviewed===1?' needs':'s need')+' checking (Money guide → Records to check).';
 if(e.conflicts)return 'has a sync conflict to check.';
 return 'needs checking.';
}
function fixAcctOpen(id){
 const a=acctById(id);if(!a)return;const g=FinFix.gap(a,TXNS);
 const moves=typeof FinMoves!=='undefined'?FinMoves.detectMoves(TXNS,ACCTS):[],paired=moves.flatMap(m=>[m.outId,m.inId]);
 const dups=FinFix.doubleUps(TXNS,id),lonely=FinFix.oneSided(TXNS,id,paired),fresh=TXNS.filter(t=>!t.deleted&&t.acct===id&&t.startFresh);
 const first=TXNS.filter(t=>!t.deleted&&t.acct===id).map(t=>t.date).sort()[0];
 const line=t=>'<div class="fx-row"><span>'+esc(fixDay(t.date))+'<small>'+esc(t.note||'')+(t.pocketsmithId!=null?' · from bank feed':' · added by hand or statement')+'</small></span><b>'+FinFix.money(t.amount)+'</b></div>';
 let html='<button class="close" onclick="closeSheet()">✕</button><button class="fx-back" onclick="fixMatchOpen()">‹ All accounts</button><h2>'+esc(a.name)+'</h2>'+(typeof window.csvCheckOpen==='function'?'<button class="btn ghost" style="margin:4px 0 10px" onclick="csvCheckOpen(\''+esc(id)+'\',\'match\')">📄 Check '+esc(a.name)+' with a bank CSV</button>':'');
 if(g)html+='<div class="fx-compare"><div><small>Bank says</small><b>'+FinFix.money(g.bank)+'</b></div><div><small>App adds up to</small><b>'+FinFix.money(g.app)+'</b></div></div><p>'+esc(FinFix.gapWords(g))+'</p>';
 else html+='<p>'+esc(FinFix.gapWords(null))+'</p>';
 if(g&&Math.abs(g.difference)>=.01&&typeof window.csvWhereHtml==='function')html+=window.csvWhereHtml(id);
 if(dups.length)html+='<h3>Possible double-ups ('+dups.length+')</h3><p class="fx-small">Same day and same amount, once from the bank feed and once added another way. Removing the extra copy can be undone.</p>'+dups.slice(0,30).map(p=>'<div class="fx-pair">'+line(p.keep)+line(p.extra)+'<button class="btn ghost" onclick="fixRemoveExtra(\''+esc(id)+'\',\''+esc(p.extra.id)+'\')">Remove the extra copy</button></div>').join('');
 if(lonely.length)html+='<details class="fx-group"><summary><span class="fx-shop">Transfers with no other side ('+lonely.length+')</span></summary><p class="fx-small">Money moved in or out here, but none of your other accounts has the matching record. Often the other account is not in the app, or its history starts later.</p><div class="fx-rows">'+lonely.slice(0,40).map(line).join('')+'</div></details>';
 html+='<details class="fx-group"><summary><span class="fx-shop">Where the history starts</span></summary><p>'+(first?'The first transaction in the app is '+esc(fixDay(first))+'. ':'')+((+a.openBal||0)!==0?'The starting balance was set to '+FinFix.money(a.openBal)+(a.openDate?' on '+esc(fixDay(a.openDate)):'')+'.':'No starting balance was ever set, so the app counts from $0.')+'</p></details>';
 // no "Start fresh" balancing line any more: the difference is found as real payments with older bank files
 if(fresh.length)html+='<div class="fx-note">'+fresh.map(t=>'🧾 Balancing line on '+esc(fixDay(t.date))+' of '+FinFix.money(t.amount)+' (not a real payment). <button class="fh-link" onclick="fixUndoFresh(\''+esc(id)+'\',\''+esc(t.id)+'\')">Remove it</button>').join('<br>')+'</div>';
 $('sheet').innerHTML=html;openSheet();
}
window.fixAcctOpen=fixAcctOpen;
async function fixSoftDelete(id,txId,reason,msg){
 const t=TXNS.find(x=>String(x.id)===String(txId));if(!t)return;const before={...t};
 Object.assign(t,{deleted:true,deletedAt:fixNow(),deletedReason:reason});
 try{await fixSaveTxns();}catch(e){Object.keys(t).forEach(k=>delete t[k]);Object.assign(t,before);toastMsg('Could not save. Nothing changed.');return;}
 toastMsg(msg);if(typeof render==='function')render();fixAcctOpen(id);
}
function fixRemoveExtra(id,txId){fixSoftDelete(id,txId,'double-up','Extra copy removed ✓');}
function fixUndoFresh(id,txId){fixSoftDelete(id,txId,'Balancing line removed (not a real payment)','Balancing line removed ✓');}
window.fixRemoveExtra=fixRemoveExtra;window.fixUndoFresh=fixUndoFresh;
async function fixStartFresh(id){
 const a=acctById(id),g=FinFix.gap(a,TXNS),row=FinFix.startFreshRow(a,g,uid(),fixNow());if(!row)return;
 if(!confirm('Add a "Start fresh" line of '+FinFix.money(row.amount)+' to '+a.name+' so it matches the bank? You can undo this.'))return;
 TXNS.push(row);
 try{await fixSaveTxns();}catch(e){TXNS.pop();toastMsg('Could not save. Nothing changed.');return;}
 toastMsg(a.name+' now matches the bank ✓');if(typeof render==='function')render();fixAcctOpen(id);
}
window.fixStartFresh=fixStartFresh;
window.addEventListener('load',()=>{window.openDataReview=fixMatchOpen;setTimeout(()=>{try{finApplyCatRules().then(n=>{if(n&&typeof render==='function')render();});}catch(e){}},1500);});
}

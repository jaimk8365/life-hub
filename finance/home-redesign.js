/* Finance redesign: navigation shell, "?" help and the new Home. Pure render functions (strings in, strings out).
   The page supplies the data and the click handlers; nothing here touches storage or the network. */
(function(root,factory){const api=factory(root.FinDates||(typeof require==='function'?require('./fin-dates.js'):null));if(typeof module==='object'&&module.exports)module.exports=api;else root.FinHome=api;})(typeof globalThis==='object'?globalThis:this,function(D){
 'use strict';
 const esc=v=>String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
 const aud=n=>(n<0?'-':'')+'$'+Math.round(Math.abs(+n||0)).toLocaleString('en-AU');
 const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));

 /* ---------- plain-English help (the "?" on each card) ---------- */
 const HELP={
  week:['This week\'s run','Your budget week runs Wednesday to Tuesday. Wednesday is the start line and Tuesday is the finish flag. Green dots are days already done and the big gold dot is today. On Wednesday your allowances reset.'],
  safe:['Safe to spend','What is left in Everyday after your buffer, bills due this week, your usual spending and anything already set aside. The bar shows how much of your spare money is still free. A guide only, not a bank guarantee.'],
  alert:['Needs a look','The most important thing for you to look at right now, picked from your own numbers (low balances, bills, goals that are behind). Tap it to see the whole list. Pip never moves money. You do the transfers.'],
  accounts:['Account jars','Each jar is an account. The more filled it is, the more of its monthly budget is sitting in it. Tap a jar to open the account, its transactions and its direct debits.'],
  goals:['Goals','Things you are saving toward, yours and shared with your partner. The ring or bar shows how far along each one is. Tap Goals to add or change one.'],
  saving:['Saving for','Your goals first, then your sinking funds, which are money set aside for bills that only come around once in a while. Each bar shows how far along it is.'],
  funds:['Sinking funds','Money put aside for bills that come around once in a while, such as rates or car costs, so they never surprise you. Every dollar in them has a job.'],
  files:['Files inbox','Soon you will be able to drop receipts and bills in here and Pip will read them for you. It is not switched on yet.'],
  cycle:['Budget week','Your allowances reset every Wednesday. A fortnightly wage is split equally between the two weeks. Open "View this week\'s budgets" to see each category.'],
  shop:['Your shop','Your shop, kept separate from personal money. Only you can see it. Your partner never does.'],
  pip:['Ask Pip','Pip is your built-in money helper. It runs on this device only, with no paid service. Chat is coming in a later step. For now the shortcuts here use the same numbers Pip will use.']
 };
 function helpBtn(key){return '<button type="button" class="fh-q" aria-label="What is this card?" onclick="event.stopPropagation();FinHome.help(\''+esc(key)+'\')"></button>';}
 function genericHelp(title){return['About this card','This card shows "'+title+'". Tap any number inside it to see where it comes from, or open 📖 Guide at the top for the full Money guide.'];}

 /* ---------- navigation ---------- */
 const SECTIONS=[
  {id:'today',label:'Today',colour:'sea',items:[{t:'Overview',e:'🏠',v:'today',m:1},{t:'Money check-in',e:'🧭',a:'checkin'},{t:'Fix my numbers',e:'🧰',a:'fixnumbers'},{t:'This week\'s plan',e:'📋',a:'plan'},{t:'Your actions',e:'✅',a:'actions'},{t:'Past reviews',e:'🗂️',a:'reviews'},{t:'Do a review now',e:'⏱️',a:'reviewnow'},{t:'Money reminders',e:'🔔',a:'reminders'},{t:'Needs a look',e:'🔔',v:'insights'},{t:'Receipts and bills',e:'📥',a:'files'},{t:'Money health',e:'❤️',a:'coach'},{t:'Daily wins',e:'🏆',a:'quests'}]},
  {id:'spending',label:'Spending',colour:'coral',items:[{t:'Accounts',e:'🏦',v:'accounts'},{t:'Where money goes',e:'🗺️',v:'money-map'},{t:'Budget',e:'⛽',v:'budget'},{t:'Expenses',e:'🧾',v:'expenses'},{t:'Categories: add, edit, delete, link',e:'📂',a:'categories'},{t:'Find a payment · receipts',e:'🔎',a:'findpay'},{t:'Luna',e:'🐕',a:'luna'},{t:'Account buckets',e:'🪣',a:'buckets'},{t:'Budget vs actual',e:'📊',a:'bva'}]},
  {id:'planning',label:'Planning ahead',colour:'sun',items:[{t:'Can I afford this?',e:'🛒',a:'afford'},{t:'Money plan · every dollar a job',e:'🧭',a:'moneyplan'},{t:'Income',e:'💵',v:'income'},{t:'Bills',e:'📄',v:'bills'},{t:'Wishlist',e:'🎁',v:'save',s:'wishlist'},{t:'Auto-sort transfers',e:'🤖',a:'autopilot'},{t:'Transfers between my accounts',e:'🔄',a:'moves'},{t:'Fit in a new cost',e:'🔀',a:'swap'},{t:'Coming up (priorities)',e:'⭐',a:'comingup'}]},
  {id:'growing',label:'Growing',colour:'mint',items:[{t:'Shared goals',e:'🎯',v:'save',s:'sharedgoals',m:1},{t:'Kids\' goals',e:'🧒',v:'save',s:'goals'},{t:'Sinking funds',e:'🪙',v:'save',s:'funds',m:1},{t:'Pinned goals',e:'📌',a:'pins'},{t:'Investing & super',e:'📈',v:'save',s:'invest'},{t:'Debts',e:'💳',v:'debts'}]},
  {id:'admin',label:'Admin',colour:'sky',items:[{t:'Tax',e:'🧮',v:'tax'},{t:'Money guide',e:'📖',a:'guide',m:1},{t:'Search accounts',e:'🔍',a:'search'},{t:'Update by hand',e:'📸',a:'manual'},{t:'My shop',e:'🛍️',a:'shop'}]}
 ];
 const TABS=[
  {k:'home',t:'Home',svg:'<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'},
  {k:'goals',t:'Goals',svg:'<path d="M5 21V4M5 4h12l-2 4 2 4H5"/>'},
  {k:'pip',t:'Ask Pip',svg:'<path d="M4 5h16v11H9l-5 4z"/>',raised:true},
  {k:'funds',t:'Funds',svg:'<path d="M7 3h10M8 3v3c0 1-2 2-2 5v8a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-8c0-3-2-4-2-5V3"/>'},
  {k:'more',t:'More',svg:'<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>'}
 ];
 function itemBtn(i){return '<button type="button" class="fn-item" onclick="'+(i.a?'FinHome.act(\''+i.a+'\')':'FinHome.open(\''+i.v+'\','+(i.s?'\''+i.s+'\'':'null')+')')+'"><span class="fn-e" aria-hidden="true">'+i.e+'</span>'+esc(i.t)+'</button>';}
 const EXPLAIN={today:'Your week at a glance: what is safe to spend, what needs a look, and how your saving is going.',overview:'Your week at a glance: what is safe to spend, what needs a look, and how your saving is going.',accounts:'Your bank accounts and how much is in each one.','money-map':'A picture of where your pay goes each week, and which account each bill comes out of.',budget:'How much you plan to spend in each area, and how much is left this month.',income:'Your pay and overtime, and where it gets split to.',expenses:'What you have spent this month, by area.',save:'Your goals, sinking funds (money set aside for bills that come once in a while), wishlist and investing.',bills:'Bills that are coming up, and which account pays each one.',debts:'What you owe, and how fast it is coming down.',tax:'Tax deductions and receipts for this year.',insights:'Things that need a look, and trends in your spending.',mine:'Your own spending and wishlist. Only you see this.'};
 function explainHtml(view){const t=EXPLAIN[view];return t?'<p class="fh-explain" data-explain="'+esc(view)+'">'+esc(t)+'</p>':'';}
 let override=null;
 function setSections(a){override=a;}
 function sectionsFor(profile){if(override)return override;return profile==='matt'?SECTIONS.map(s=>({...s,items:s.items.filter(i=>i.m)})).filter(s=>s.items.length):SECTIONS;}
 function navHtml(profile){
  const bar=TABS.map(t=>'<button type="button" class="fn-tab'+(t.raised?' fn-raised':'')+'" data-fn="'+t.k+'" onclick="FinHome.tab(\''+t.k+'\')"><svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+t.svg+'</svg><span>'+t.t+'</span></button>').join('');
  return '<nav class="fn" id="finNav" aria-label="Main"><div class="fn-brand">💰 Money</div><div class="fn-bar">'+bar+'</div></nav>';
 }
 function everythingHtml(profile){
  return '<div class="fn-all">'+sectionsFor(profile).map(s=>'<section class="fn-sec fn-'+s.colour+'"><div class="fn-sech">'+esc(s.label)+'</div><div class="fn-grid">'+s.items.map(itemBtn).join('')+'</div></section>').join('')+'</div>';
 }
 /* Which bottom tab is lit for the current page */
 function activeTab(route){
  if(!route||route.acct)return 'more';
  if(route.view==='today')return 'home';
  if(route.view==='save')return route.saveTab==='funds'?'funds':(route.saveTab==='sharedgoals'||route.saveTab==='goals')?'goals':'more';
  return 'more';
 }

 /* ---------- Home ---------- */
 const NODES=[[26,132],[72,88],[120,118],[170,76],[218,110],[266,70],[304,44]];
 function weekPath(week){
  const pts=NODES.map(p=>p.join(',')).join(' '),donePts=NODES.slice(0,Math.max(1,week.dayNum)).map(p=>p.join(',')).join(' ');
  const nodes=week.days.map((d,i)=>{
   const [x,y]=NODES[i],r=d.isToday?15:11,fill=d.isToday?'var(--sunshine)':d.done?'var(--mint)':'var(--track)';
   const mark=d.done?'<path d="M'+(x-5)+' '+y+'l4 4 7-8" fill="none" stroke="var(--card)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>':d.isToday?'<text x="'+x+'" y="'+(y+5)+'" text-anchor="middle" class="fh-n">'+esc(d.letter)+'</text>':'';
   return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'"'+(d.isToday?' stroke="var(--ink)" stroke-width="3"':'')+'/>'+mark+'<text x="'+x+'" y="'+(y+r+14)+'" text-anchor="middle" class="fh-l'+(d.isToday?' on':'')+'">'+esc(d.letter)+'</text>';
  }).join('');
  return '<svg viewBox="0 0 322 166" class="fh-path" role="img" aria-label="Day '+week.dayNum+' of 7 this budget week"><polyline points="'+pts+'" fill="none" stroke="var(--track)" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/><polyline points="'+donePts+'" fill="none" stroke="var(--mint)" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><line x1="304" y1="40" x2="304" y2="6" stroke="var(--ink)" stroke-width="3" stroke-linecap="round"/><polygon points="304,6 322,12 304,18" fill="var(--sunshine)"/>'+nodes+'</svg>';
 }
 function daysText(n){return n===0?'Finish flag day!':n===1?'1 day to the finish flag':n+' days to the finish flag';}
 function energy(safe,free){
  const ratio=free>0?clamp(safe/free,0,1):0,lit=safe<=0?0:Math.max(1,Math.round(ratio*10)),col=safe<0?'var(--bad)':safe<100?'var(--warn)':'var(--good)';
  let h='';for(let i=0;i<10;i++)h+='<i style="background:'+(i<lit?col:'var(--track)')+'"></i>';
  return '<div class="fh-energy" role="img" aria-label="'+lit+' of 10 segments of spare money left">'+h+'</div>';
 }
 function safeBlock(d,week){
  if(d.safe&&d.safe.hidden)return '<div class="fh-lab">SAFE TO SPEND</div><div class="fh-big fh-muted">On '+esc((d.names&&d.names.owner)||'the owner')+'\'s profile</div><p class="fh-note">Ask '+esc((d.names&&d.names.owner)||'them')+' to check this one with you.</p>';
  if(!d.safe||!d.safe.trusted)return '<div class="fh-lab">SAFE TO SPEND</div><div class="fh-big fh-muted">Not ready yet</div><p class="fh-note">'+esc((d.safe&&d.safe.note)||'It shows once your balances are confirmed up to date. See the bank feed line above.')+'</p>'+(d.safe&&d.safe.canUpdate===false?'':'<button type="button" class="fh-link" onclick="FinHome.act(\'manual\')">Other ways to update by hand ›</button>');
  const s=d.safe.safe,left=week.daysLeft+1,perDay=s>0?Math.floor(s/left):0,M=globalThis.FinMeaning,mean=M?M.safeMeaning({trusted:true,safe:s,daysLeft:week.daysLeft}):null;
  return '<div class="fh-lab">SAFE TO SPEND</div><div class="fh-big'+(s<0?' fh-bad':'')+'">'+aud(s)+' <span>'+(s>0?'· '+aud(perDay)+' a day':s<0?'· hold off on extras':'')+'</span></div>'+energy(s,d.safe.free)+(mean?'<p class="fh-mean-line fh-t-'+mean.tone+'">'+esc(mean.text)+'</p>':'');
 }
 function card(key,title,body,cls){return '<section class="fh-card '+(cls||'')+'" aria-label="'+esc(title)+'"><div class="fh-h"><h2>'+esc(title)+'</h2>'+helpBtn(key)+'</div>'+body+'</section>';}
 function jars(list){
  if(!list.length)return '<p class="fh-note">No accounts yet.</p>';
  // Each jar also says whether its money covers what is booked for the next 2 weeks (finance/account-plan.js).
  let plan=null;try{plan=typeof acctPlanData==='function'?acctPlanData():null;}catch(e){}
  const tag=id=>{const p=plan&&plan.plans.find(x=>x.id===id);if(!p)return '';return '<span class="fh-jp ap-chip '+(p.status==='short'?'ap-short">⚠️ '+aud(p.short)+(p.type==='save'&&p.unassigned<0?' missing':' short'):p.status==='tight'?'ap-tight">🙂 '+aud(p.free)+' free':'ap-ok">✅ '+aud(p.free)+' free')+'</span>';};
  return '<div class="fh-jars">'+list.map(j=>{const f=Math.round(clamp(j.fill,0,1)*100);return '<button type="button" class="fh-jar" onclick="if(typeof acctPlanOpen===\'function\')acctPlanOpen(\''+esc(j.id)+'\');else openAcct(\''+esc(j.id)+'\')"><span class="fh-glass" style="--c:'+esc(j.color||'var(--sea)')+'"><span class="fh-fill" style="height:'+f+'%"></span></span><span class="fh-jn">'+esc(j.emoji||'')+' '+esc(j.name)+'</span><span class="fh-jb">'+aud(j.balance)+'</span>'+tag(j.id)+'</button>';}).join('')+'</div>';
 }
 function bars(list,empty,go,label){
  if(!list.length)return '<p class="fh-note">'+empty+'</p>';
  return list.map(g=>{const p=g.target>0?clamp(Math.round(g.saved/g.target*100),0,100):0;return '<div class="fh-row"><span class="fh-rn">'+esc(g.emoji||'')+' '+esc(g.name)+'</span><span class="fh-rv">'+(g.paidOff?aud(g.saved)+' paid of '+aud(g.target):g.target>0?aud(g.saved)+' of '+aud(g.target):aud(g.saved)+' saved')+'</span><span class="fh-bar"><i style="width:'+p+'%"></i></span></div>';}).join('')+'<button type="button" class="fh-link" onclick="'+go+'">'+(label?'Open '+label:'See all')+' ›</button>';
 }
function shopCard(e){
  if(!e||(!e.connected&&!e.locked))return '';
  const body=e.locked?'<p class="fh-note">🔒 Unlock with your passcode.</p>':e.connected?'<p class="fh-note">This month: '+aud(e.month.in)+' in · '+aud(e.month.out)+' out</p>':'<p class="fh-note">Not started yet. It shows up here once your shop is added.</p>';
  return card('shop',e.name||'Your shop',body+'<button type="button" class="fh-btn" onclick="FinHome.act(\'shop\')">Open shop</button>','fh-shop');
 }
function winsHtml(w){
  if(!w||!w.parts||!w.parts.length)return '';
  const icon={good:'🌟',watch:'🙂',act:'🌱',note:'🙂'}[w.tone]||'🙂';
  return '<section class="fh-wins fh-wins-'+esc(w.tone||'note')+'" aria-label="This week\'s wins"><span class="fh-wins-i" aria-hidden="true">'+icon+'</span><div><div class="fh-wins-h">This week so far</div><div class="fh-wins-t">'+esc(w.text)+'</div></div></section>';
 }
function lockHtml(l){
  if(!l)return '';
  return '<section class="fh-feed fh-feed-err fh-lock" aria-label="Saving is paused" role="alert"><div class="fh-feed-t"><span class="fh-feed-i" aria-hidden="true">🔒</span><div><div class="fh-feed-h">'+esc(l.title)+'</div><div class="fh-feed-s">'+esc(l.sub)+'</div></div></div>'
   +'<div class="fh-feed-lock"><button type="button" class="fh-btn fh-feed-b" onclick="if(typeof exportFinanceRecovery===\'function\')exportFinanceRecovery()">Download recovery</button><button type="button" class="fh-btn fh-feed-b" onclick="if(typeof finLoadLatest===\'function\')finLoadLatest();else location.reload()">'+(l.tab?'Load latest':'Reload')+'</button></div></section>';
 }
function feedHtml(f){
  if(!f)return '';
  const icon={ok:'✅',old:'⚠️',off:'🔌',err:'⚠️',busy:'⏳'}[f.state]||'⚠️';
  return '<section class="fh-feed fh-feed-'+esc(f.state||'old')+'" aria-label="Bank feed status" role="status"><div class="fh-feed-t"><span class="fh-feed-i" aria-hidden="true">'+icon+'</span><div><div class="fh-feed-h">'+esc(f.title)+'</div>'+(f.sub?'<div class="fh-feed-s">'+esc(f.sub)+'</div>':'')+'</div></div>'
   +(f.canSync?'<button type="button" class="fh-btn fh-feed-b" onclick="FinHome.act(\'sync\')"'+(f.busy?' disabled':'')+'>'+(f.busy?'Syncing…':'Sync now')+'</button>':'')+'</section>';
 }
 function planCard(p){
  if(!p)return '';
  const items=p.next.length?p.next.map(x=>'<label class="fh-pl-i'+(x.late?' late':'')+'"><input type="checkbox" onchange="coachPlanTick(\''+esc(x.id)+'\',this.checked)"><span>'+esc(x.text)+'<small>'+esc(x.day)+(x.late?' · overdue':'')+'</small></span>'+(x.amount!=null?'<b>$'+Math.round(x.amount).toLocaleString('en-AU')+'</b>':'')+'</label>').join(''):'<p class="fh-note">✅ Nothing due in the next few days.</p>';
  return '<section class="fh-plan" aria-label="This week\'s plan"><div class="fh-pl-top"><div class="fh-coach-h">📋 This week\'s plan</div><span class="fh-pl-n">'+p.done+' of '+p.total+' done</span></div>'
   +(p.daily!=null?'<div class="fh-coach-s">Spending money: about $'+Math.round(p.daily).toLocaleString('en-AU')+' a day</div>':'')
   +'<div class="fh-pl-bar"><i style="width:'+(p.total?Math.round(p.done/p.total*100):0)+'%"></i></div>'+items
   +'<button type="button" class="fh-link" onclick="FinHome.act(\'plan\')">See the whole plan ›</button></section>';
 }
 function actionsCard(a){
  if(!a||!a.items||!a.items.length)return '';
  return '<section class="fh-plan fh-acts" aria-label="Your actions"><div class="fh-pl-top"><div class="fh-coach-h">✅ Your actions</div><span class="fh-pl-n">'+a.count+' open</span></div>'
   +'<p class="fh-act-what" style="margin:2px 0 6px;font-size:13px;opacity:.75">Small money habits from your check-ins. Tick them off, or try again from today.</p>'
   +a.items.map(x=>{const ids=x.ids||[x.id],line=(x.rv&&x.rv.line)||x.sinceText||(x.since?'Since '+x.since:'');
     return '<div class="fh-act fh-act-v2"><div class="fh-act-t">'+esc(x.text)+(x.verdict==='kept'?' ✅':x.verdict==='missed'?' ⚠️':'')+(line?'<small>'+esc(line)+'</small>':'')
     +(x.fix==='misc'?'<button type="button" class="fh-link" onclick="fixMiscOpen&&fixMiscOpen()">Sort Miscellaneous ›</button>':x.review?'<button type="button" class="fh-link" onclick="coachReviewView(\''+esc(x.review)+'\')">Why? See the review ›</button>':'')+'</div>'
     +(typeof coachActButtons==='function'?coachActButtons(ids,'home','fh-act'):'')+(typeof coachRateLine==='function'&&x.rv?coachRateLine(x.id,'home',x.rv):'')+'</div>';}).join('')
   +'<button type="button" class="fh-link" onclick="FinHome.act(\'actions\')">'+(a.count>a.items.length?'See all '+a.count+' actions ›':'Past reviews and finished actions ›')+'</button></section>';
 }
 function fixCard(f,t){
  // all checks passed: a quiet green line, so you can see the numbers have been checked
  if(t&&t.tone==='good')return '<section class="fh-trust" aria-label="Can I trust my numbers"><div><b>✅ You can trust these numbers</b><small>'+t.matched+' of '+t.accounts+' accounts match the bank. Nothing unsorted, nothing counted twice.</small></div><button type="button" class="fh-link" onclick="FinHome.act(\'fixnumbers\')">See the checks ›</button></section>';
  if(!f&&!t)return '';
  const bits=[];if(f&&f.misc)bits.push(f.misc+' payments in Miscellaneous');if(f&&f.check)bits.push(f.check+' sorted for you to check');
  const head=t?(t.tone==='bad'?'❌ ':'⚠️ ')+t.headline:'🧰 Fix my numbers';
  // each thing to fix on its own line, with the account and the amount, from the same checks as Fix my numbers; tap one to fix it
  const items=(t&&t.items)||[],shown=items.slice(0,5),ico={bad:'❌',warn:'⚠️'};
  const list=shown.length?'<div class="fh-fx-list">'+shown.map(c=>'<button type="button" class="fh-fx-i" onclick="'+(c.fix?'trustFix(\''+esc(c.fix)+'\',\''+esc(c.acct)+'\')':'FinHome.act(\'fixnumbers\')')+'"><span aria-hidden="true">'+ico[c.tone]+'</span><span>'+(c.acctName?'<b>'+esc(c.acctName)+':</b> ':'')+esc(c.text)+'</span><span aria-hidden="true">›</span></button>').join('')+(items.length>shown.length?'<button type="button" class="fh-link" onclick="FinHome.act(\'fixnumbers\')">'+(items.length-shown.length)+' more ›</button>':'')+'</div>':'';
  return '<section class="fh-coach fh-fix" aria-label="Fix my numbers" style="flex-wrap:wrap"><style>.fh-fx-list{display:grid;gap:6px;margin:8px 0 2px}.fh-fx-i{display:grid;grid-template-columns:22px minmax(0,1fr) auto;gap:8px;align-items:start;width:100%;text-align:left;border:1px solid rgba(21,56,77,.12);background:rgba(255,255,255,.7);border-radius:12px;padding:8px 10px;font:inherit;font-size:13.5px;line-height:1.35;color:inherit;cursor:pointer}.fh-fx-i span:last-child{font-weight:800;opacity:.6}</style><div style="min-width:0;flex:1"><div class="fh-coach-h">'+esc(head)+'</div><div class="fh-coach-s">'+(t&&t.next?'<b>Next step: '+esc(t.next)+'</b><br>':'')+(t?t.matched+' of '+t.accounts+' accounts match the bank.':(bits.length?esc(bits.join(' · '))+'.':''))+'</div></div><button type="button" class="fh-btn" onclick="FinHome.act(\'fixnumbers\')">Fix</button>'+(list?'<div style="flex-basis:100%;min-width:0">'+list+'</div>':'')+'</section>';
 }
 function coachCard(c){
  if(!c)return '';
  if(c.state==='done')return '<section class="fh-coach fh-coach-done" aria-label="Money check-in"><span>✅ Today\'s money check-in is done.</span><button type="button" class="fh-link" onclick="FinHome.act(\'checkin\')">See summary ›</button></section>';
  const k=c.kind==='payday'||c.kind==='month'?c.kind:'daily',name={daily:'today\'s money check-in',payday:'your Payday Reset',month:'your Month-End Review'}[k];
  const label=c.state==='resume'?'Carry on with '+name+' (step '+c.step+' of '+c.total+')':k==='payday'?(c.late?'Your Payday Reset is still waiting':'It is Wednesday: time for your Payday Reset'):k==='month'?'Your Month-End Review is ready':'Start today\'s money check-in';
  const sub={daily:'About 2 minutes. One question at a time.',payday:'10 to 15 minutes. Pay, bills, spending money and savings for the week.',month:'15 to 20 minutes. How last month went and what to change.'}[k];
  return '<section class="fh-coach" aria-label="Money check-in"><div><div class="fh-coach-h">'+(k==='payday'?'💸':k==='month'?'📅':'🧭')+' '+esc(label)+'</div><div class="fh-coach-s">'+sub+'</div></div><button type="button" class="fh-btn" onclick="FinHome.act(\'checkin\')">'+(c.state==='resume'?'Carry on':'Start')+'</button></section>';
 }
 /* Can I afford this? Right on Home: type the amount, then the full check opens with it filled in. */
 function affordHtml(d){
  if(d&&d.partner)return '';
  return '<section class="fh-find" aria-label="Find a payment" style="background:#fff;border:1px solid rgba(21,56,77,.12);border-radius:18px;padding:10px 12px;margin:10px 0;display:flex;gap:8px;align-items:center"><span style="font-size:18px">🔎</span><input id="fh_find_q" type="search" placeholder="Find a payment: shop or amount" onkeydown="if(event.key===\'Enter\'&&typeof txnSearchOpen===\'function\')txnSearchOpen(this.value)" style="flex:1;padding:9px 10px;border-radius:10px;border:1px solid rgba(21,56,77,.2);font:inherit"><button type="button" class="btn ghost" style="width:auto;padding:9px 12px" onclick="typeof txnSearchOpen===\'function\'&&txnSearchOpen((document.getElementById(\'fh_find_q\')||{}).value||\'\')">Search</button></section>'+'<section class="fh-afford" aria-label="Can I afford this" style="background:#fff7ec;border:1px solid rgba(21,56,77,.12);border-radius:18px;padding:12px 14px;margin:10px 0;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><div style="flex:1;min-width:150px;font-weight:800;font-size:16px">🛒 Can I afford this?</div><div style="display:flex;gap:6px;align-items:center"><span style="font-weight:800">$</span><input id="fh_aff_amt" type="text" inputmode="decimal" placeholder="0" style="width:90px;padding:9px 10px;border-radius:10px;border:1px solid rgba(21,56,77,.2);font:inherit"><button type="button" class="btn dark" style="width:auto;padding:9px 14px" onclick="if(typeof openAffordabilityCheck===\'function\'){const v=(document.getElementById(\'fh_aff_amt\')||{}).value;openAffordabilityCheck();const a=document.getElementById(\'aff_amount\');if(a&&v)a.value=v;const w=document.getElementById(\'aff_what\');if(w)w.focus();}">Check</button></div></section>';
 }
 /* Calm home: three things on top (safe to spend, coming up, one thing to do), then Accounts, Saving for, and
    search / wealth / can I afford this. Everything else sits behind 🔍 Deep dive. d.calm comes from finance/calm-home.js. */
 const money2=n=>(n<0?'-':'')+'$'+Math.abs(+n||0).toLocaleString('en-AU',{minimumFractionDigits:2,maximumFractionDigits:2});
 function calmSafe(c){const s=c.safe||{};const tone=s.amount>=100?'#1f7a4f':s.amount>=0?'#9a6a12':'#b23a2a';
  return '<section class="fh-card fh-calm-safe" aria-label="Safe to spend"><div class="fh-h"><h2>💵 Safe to spend</h2>'+helpBtn('safe')+'</div><div style="font-family:Fredoka,system-ui,sans-serif;font-weight:600;font-size:38px;color:'+tone+'">'+aud(s.amount)+'</div>'
   +'<p class="fh-note">'+esc((s.accounts||[]).map(a=>a.name+' '+aud(a.bal)).join(' + '))+(s.due?' − '+aud(s.due)+' bills due this week':'')+(s.essentials?' − '+aud(s.essentials)+' for this week\'s essentials':'')+'.</p>'
   +(s.amount<0?'<p class="fh-note" style="color:#b23a2a;font-weight:700">⚠️ Hold off on extras until payday or a transfer.</p>':'')+'</section>';}
 function calmComing(c){const l=c.coming||[];
  return '<section class="fh-card fh-calm-coming" aria-label="Coming up"><div class="fh-h"><h2>🧾 Coming up · next 7 days</h2></div>'+(l.length?l.slice(0,6).map(x=>'<div class="fh-crow" style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 8px;padding:8px 0;border-top:1px solid rgba(21,56,77,.1)"><span><b>'+esc(x.name)+'</b>'+(x.how==='manual'?' <span style="font-size:11px;font-weight:800;background:#fdebd7;color:#9a4b12;border-radius:999px;padding:1px 7px">I pay it</span>':'')+'<small style="display:block;opacity:.75">'+esc(x.when)+(x.acct?' · '+esc(x.acct):'')+'</small></span><span style="text-align:right"><b>'+money2(x.amt)+'</b>'+(x.paid?'<br><button type="button" class="fh-link" onclick="'+esc(x.paid)+'">Paid ✓</button>':'')+'</span></div>').join('')+(l.length>6?'<p class="fh-note">+'+(l.length-6)+' more in Account buckets</p>':''):'<p class="fh-note">Nothing due in the next 7 days. 🎉</p>')+'</section>';}
 function calmOne(c){const o=c.one||{icon:'✅',text:'Nothing to do today. Enjoy it.'};
  return '<section class="fh-card fh-calm-one" aria-label="One thing to do" style="border:2px solid '+(o.btn?'#3a73aa':'#9fd4b6')+'"><div class="fh-h"><h2>'+(o.btn?'✅ One thing to do':'✅ All done')+'</h2></div><p style="font-size:16px;font-weight:700;margin:4px 0 8px">'+esc((o.icon||'')+' '+o.text)+'</p>'+(o.sub?'<p class="fh-note">'+esc(o.sub)+'</p>':'')
   +(o.btn?'<div style="display:flex;gap:8px;flex-wrap:wrap">'+'<button type="button" class="fh-btn" onclick="'+esc(o.act)+'">'+esc(o.btn)+'</button>'+(o.btn2?'<button type="button" class="fh-btn" style="background:#fff;color:#15384d;border:1px solid rgba(21,56,77,.2)" onclick="'+esc(o.act2)+'">'+esc(o.btn2)+'</button>':'')+'</div>':'')+'</section>';}
 /* 🎯 Stay on track: one bar with a "where you would be by today" marker, the days you looked in on, and three ticks that
    follow what is really true (tap an empty one to do it). Calm colours only: no red for a missed day. */
 function calmTrack(c){const t=c.track;if(!t)return '';const p=t.pace||{},h=t.head||{},col={good:'#9fd4b6',nearly:'#3a73aa',gentle:'#e8b87a'}[h.tone]||'#3a73aa';
  const bar=p.state==='none'?'<p class="fh-note">No weekly budget yet. <button type="button" class="fh-link" onclick="typeof bvaOpen===\'function\'&&bvaOpen(\'week\')">Set one in Budget vs actual ›</button></p>'
   :'<div style="position:relative;margin:12px 0 6px"><span class="fh-bar" style="display:block"><i style="width:'+p.spentPct+'%;background:'+(p.state==='over'?'#e5735f':p.state==='ahead'?'#e8b87a':'#7cc6a4')+'"></i></span><span aria-hidden="true" style="position:absolute;top:-4px;bottom:-4px;left:calc('+p.expectedPct+'% - 1.5px);width:3px;border-radius:2px;background:#15384d"></span></div>'
    +'<div style="display:flex;justify-content:space-between;font-size:13px"><span>Spent <b>'+aud(p.spent)+'</b></span><span>▮ By today <b>'+aud(p.expected)+'</b></span></div>'
    +'<p style="margin:6px 0 0;font-size:14px">'+esc(p.text)+(p.perDay>0?' About <b>'+aud(p.perDay)+' a day</b> left.':'')+'</p>';
  const dots='<div style="display:flex;gap:4px;margin:14px 0 2px" aria-label="Days you looked in this week">'+(t.dots||[]).map(d=>'<span style="flex:1;text-align:center"><span style="display:block;margin:0 auto 2px;width:26px;height:26px;border-radius:50%;line-height:22px;font-size:14px;font-weight:800;box-sizing:border-box;'+(d.done?'background:#7cc6a4;color:#0f3a28;border:2px solid #7cc6a4':d.future?'border:2px dashed rgba(21,56,77,.22)':'border:2px solid rgba(21,56,77,.28)')+(d.today?';box-shadow:0 0 0 3px rgba(58,115,170,.35)':'')+'">'+(d.done?'✓':'')+'</span><small style="font-size:11px;opacity:.7">'+esc(d.letter)+'</small></span>').join('')+'</div>'
   +'<p class="fh-note" style="margin:2px 0 8px">'+(t.count>=7?'Every day this week. Wow.':t.count>1?'You looked in on '+t.count+' of 7 days this week.':'Today is your first look this week. That counts.')+'</p>';
  const ticks=(t.habits||[]).map(x=>{const inner='<span style="font-size:22px;flex:none">'+(x.done?'✅':'⬜')+'</span><span style="flex:1;min-width:0"><b>'+esc(x.emoji+' '+x.text)+'</b>'+(x.sub&&!x.done?'<small style="display:block;opacity:.75">'+esc(x.sub)+'</small>':'')+'</span><small style="flex:none;opacity:.7">'+(x.done?'Done':esc(x.mins+' min'))+'</small>',
    sty='display:flex;align-items:center;gap:10px;width:100%;box-sizing:border-box;min-height:48px;margin:6px 0;padding:8px 12px;border-radius:14px;font:inherit;color:inherit;text-align:left;border:1.5px solid '+(x.done?'#9fd4b6':'rgba(21,56,77,.2)')+';background:'+(x.done?'#eaf7ef':'#fff');
   return x.done||!x.act?'<div style="'+sty+'">'+inner+'</div>':'<button type="button" style="'+sty+';cursor:pointer" onclick="'+esc(x.act)+'">'+inner+'</button>';}).join('');
  return '<section class="fh-card fh-calm-track" aria-label="Stay on track" style="border:2px solid '+col+'"><div class="fh-h"><h2>🎯 Stay on track</h2></div><p style="font-size:16px;font-weight:700;margin:4px 0 0">'+esc((h.icon||'')+' '+(h.text||''))+'</p>'+bar+dots+'<div class="fh-sub" style="margin-top:4px">Three quick ticks</div>'+ticks
   +'<p class="fh-note" style="margin:6px 0 0"><button type="button" class="fh-link" onclick="typeof coachPrefsOpen===\'function\'&&coachPrefsOpen()">🔔 Nudge me</button> · <button type="button" class="fh-link" onclick="typeof bvaOpen===\'function\'&&bvaOpen(\'week\')">Budget vs actual ›</button></p></section>';}
 /* This budget week: spent against the week's budget, and the three biggest categories. */
 function calmWeek(c){const w=c.week;if(!w)return '';const pct=w.budget>0?clamp(Math.round(w.spent/w.budget*100),0,100):0,over=w.spent>w.budget,tp=!!(c.track&&c.track.pace&&c.track.pace.state!=='none');
  return '<section class="fh-card fh-calm-week" aria-label="This week"><div class="fh-h"><h2>📅 This week so far</h2></div><div style="display:flex;justify-content:space-between;align-items:baseline"><b style="font-family:Fredoka,system-ui,sans-serif;font-size:24px">'+aud(w.spent)+'</b><span class="fh-note" style="margin:0">of '+aud(w.budget)+' budget</span></div>'+(tp?'':'<span class="fh-bar" style="display:block;margin:6px 0"><i style="width:'+pct+'%;background:'+(over?'#e5735f':'#7cc6a4')+'"></i></span>')
   +(w.top||[]).map(x=>'<div style="display:flex;justify-content:space-between;font-size:13.5px;padding:3px 0"><span>'+esc((x.e||'')+' '+x.n)+'</span><b>'+aud(x.actual)+'</b></div>').join('')+'<button type="button" class="fh-link" onclick="typeof bvaOpen===\'function\'&&bvaOpen(\'week\')">Budget vs actual ›</button></section>';}
 function calmHtml(d){
  const c=d.calm,saving=card('saving','Saving for',(((d.goals||[]).length||(d.funds||[]).length)?'<p class="fh-note">Each bar shows how much you have saved toward its target.</p>':'')+bars(d.goals||[],'No goals yet.','FinHome.tab(\'goals\')','Goals')+((d.funds||[]).length?'<div class="fh-sub">Sinking funds (set aside for bills)</div>'+bars(d.funds||[],'','FinHome.tab(\'funds\')','Funds'):''));
  return '<div class="fh-home fh-calm"><div class="fh-top"><div class="fh-date">'+esc(D.longDate(d.today))+'</div>'+(d.feed?'':'<div class="fh-sync"><i></i>'+esc(d.syncText||'')+'</div>')+'</div>'
   +'<div class="fh-findtop" style="display:flex;gap:6px;align-items:center;margin:4px 0 8px"><input id="fh_find_q" type="search" placeholder="🔎 Find a payment: shop or amount" onkeydown="if(event.key===\'Enter\'&&typeof txnSearchOpen===\'function\')txnSearchOpen(this.value)" style="flex:1;min-width:0;padding:8px 12px;border-radius:999px;border:1px solid rgba(21,56,77,.18);font:inherit;font-size:14px;background:#fff"><button type="button" class="fh-link" onclick="typeof txnSearchOpen===\'function\'&&txnSearchOpen((document.getElementById(\'fh_find_q\')||{}).value||\'\')">Search</button></div>'
   +lockHtml(d.lock)+feedHtml(d.feed)+calmSafe(c)+calmComing(c)+calmOne(c)+calmTrack(c)
   +card('accounts','Accounts',jars(d.jars||[])+'<p class="fh-note">Tap a jar to see what its money is for and the next 2 weeks.</p>'+(typeof acctPlanOpen==='function'?'<button type="button" class="fh-btn" onclick="acctPlanOpen()">🧭 Money plan · every dollar a job</button>':''))
   +saving+calmWeek(c)+affordHtml(d).replace(/<section class="fh-find"[\s\S]*?<\/section>/,'')
   +'<button type="button" class="fh-btn fh-deep" style="width:100%;margin:6px 0 18px;background:#fff;color:#15384d;border:1px solid rgba(21,56,77,.2)" onclick="typeof calmDeepDive===\'function\'&&calmDeepDive()">🔍 Deep dive: check-in, fix my numbers, buckets, budget, wealth and more</button></div>';
 }
 function homeHtml(d){
  if(d&&d.calm)return calmHtml(d);
  const week=D.budgetWeek(d.today),alert=d.alert||{count:0};
  const hero=card('week',(d.account||'Everyday').toUpperCase()+' · '+week.range,'<div class="fh-days">'+daysText(week.daysLeft)+'</div>'+weekPath(week)+safeBlock(d,week),'fh-hero');
  const al=alert.count>0
   ? '<section class="fh-alert" aria-label="Needs a look"><div class="fh-pip" aria-hidden="true">🍊</div><div class="fh-at"><div class="fh-tag">'+alert.count+(alert.count===1?' THING NEEDS A LOOK':' THINGS NEED A LOOK')+'</div><div>'+alert.text+'</div></div><button type="button" class="fh-open" onclick="go(\'insights\',null)" aria-label="See everything that needs a look">›</button>'+helpBtn('alert')+'</section>'
   : '';
  const fw=d.files&&d.files.waiting>0,files=fw?card('files','Receipts and bills','<p class="fh-note">📥 '+d.files.waiting+(d.files.waiting===1?' file is':' files are')+' waiting for you.</p><button type="button" class="fh-btn" onclick="FinHome.act(\'files\')">Open</button>','fh-files'):'';
  const saving=card('saving','Saving for',(((d.goals||[]).length||(d.funds||[]).length)?'<p class="fh-note">Each bar shows how much you have saved toward its target.</p>':'')+bars(d.goals||[],'No goals yet.','FinHome.tab(\'goals\')','Goals')+(typeof goalPinsHint==='function'?goalPinsHint():'')+((d.funds||[]).length?'<div class="fh-sub">Sinking funds (set aside for bills)</div>'+bars(d.funds||[],'','FinHome.tab(\'funds\')','Funds'):''));
  return '<div class="fh-home"><div class="fh-top"><div class="fh-date">'+esc(D.longDate(d.today))+'</div>'+(d.feed?'':'<div class="fh-sync"><i></i>'+esc(d.syncText||'')+'</div>')+(d.game?'<button type="button" class="fh-lv" onclick="FinHome.act(\'quests\')" aria-label="Level '+d.game.level+', '+d.game.streak+' day streak. Open daily wins"><b>Lv '+d.game.level+'</b><span class="fh-lvbar"><i style="width:'+d.game.pct+'%"></i></span><span>🔥 '+d.game.streak+'</span></button>':'')+'</div>'
   +lockHtml(d.lock)+winsHtml(d.wins)+feedHtml(d.feed)+affordHtml(d)+fixCard(d.fix,d.trust)+planCard(d.plan)+actionsCard(d.actions)+coachCard(d.coach)+hero+al+(typeof goalPinsHomeHtml==='function'?goalPinsHomeHtml():'')+(typeof incomeHomeHtml==='function'?incomeHomeHtml():'')
   +card('accounts','Accounts',jars(d.jars||[])+'<p class="fh-note">Tap a jar to see what its money is for and the next 2 weeks.</p>'+(typeof acctPlanOpen==='function'?'<button type="button" class="fh-btn" onclick="acctPlanOpen()">🧭 Money plan · every dollar a job</button>':''))
   +saving+files+shopCard(d.shop)+'</div>';
 }

 /* ---------- actions (wired to the page by the build patch) ---------- */
 const hooks={};
 function help(key){const h=HELP[key]||genericHelp(key);if(hooks.help)hooks.help(h[0],h[1]);}
 function tab(k){if(hooks.tab)hooks.tab(k);}
 function open(v,s){if(hooks.open)hooks.open(v,s);}
 function act(a){if(hooks.act)hooks.act(a);}
 return{EXPLAIN,explainHtml,feedHtml,HELP,SECTIONS,setSections,sectionsFor,TABS,esc,aud,helpBtn,genericHelp,navHtml,everythingHtml,activeTab,weekPath,energy,homeHtml,calmHtml,hooks,help,tab,open,act};
});
/* Inside Life Hub (the hub page has its own left menu), Finance drops its sidebar so there is only one left menu. */
(function(){try{if(typeof window==='undefined'||typeof document==='undefined'||window.parent===window)return;var p=window.parent.document;if(p&&p.getElementById('b-finance')&&p.getElementById('f-finance'))document.documentElement.classList.add('fin-in-hub');}catch(e){}})();

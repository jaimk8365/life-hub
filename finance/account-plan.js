/* Account plan: give every dollar a job, and see the next two weeks before they happen.
   Pure maths in build() (tested in tests/account-plan.test.mjs); the page glue below it reads Finance's own data.
   Nothing here moves money, saves anything or talks to the network.

   For each account:
   - Comes in: pay that lands there and planned transfers in. Goes out: dated bills, one-offs, planned transfers out,
     and the rest of its budget spread over the days ("spent as you go").
   - Day by day for 14 days; the lowest point decides what is free. Free = lowest balance ahead − the cushion.
     That is the most you can spend today without the account dipping below its cushion before more comes in.
   - Planned transfers happen on pay day: the next pay into the account they leave from (else any pay, else Wednesday). */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AccountPlan=api;})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const DAY=86400000;
 const iso=t=>new Date(t).toISOString().slice(0,10);
 const at=d=>Date.parse(d+'T12:00:00Z');
 const addDays=(d,n)=>iso(at(d)+n*DAY);
 const diffDays=(a,b)=>Math.round((at(b)-at(a))/DAY);
 const r2=n=>Math.round((+n||0)*100)/100;
 const WEEKLY={weekly:1,fortnightly:.5,monthly:12/52,quarterly:4/52,yearly:1/52,annual:1/52,once:0};
 const CADENCE={weekly:7,fortnightly:14,monthly:30};
 const STOP=new Set(['the','and','for','bill','bills','payment','payments','account','transfer','monthly','weekly','yearly','fortnightly','top','from','with']);
 const tokens=s=>new Set(String(s||'').toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]+/g,' ').split(/\s+/).filter(w=>w.length>=3&&!STOP.has(w)));
 const overlap=(a,b)=>{let n=0;for(const w of a)if(b.has(w))n++;return n;};

 /* When planned transfers out of an account happen: the next pay into that account, else the next household pay,
    else the next Wednesday (Finance's budget week starts on Wednesday). */
 function payAnchor(acct,pays,today){
  const next=p=>{if(!p.lastDate||!CADENCE[p.cadence])return null;let d=p.lastDate,g=0;while(d<=today&&g++<400)d=addDays(d,CADENCE[p.cadence]);return d;};
  const own=pays.filter(p=>p.acct===acct).map(next).filter(Boolean).sort()[0];if(own)return own;
  const any=pays.map(next).filter(Boolean).sort()[0];if(any)return any;
  let d=addDays(today,1);while(new Date(at(d)).getUTCDay()!==3)d=addDays(d,1);return d;
 }
 function transferDates(t,anchor,today,end){
  const out=[];
  if(t.frequency==='weekly'||t.frequency==='fortnightly'){const step=t.frequency==='weekly'?7:14;for(let d=anchor;d<=end;d=addDays(d,step))if(d>=today)out.push(d);}
  else if(t.frequency==='monthly'){const seen=new Set();for(let d=anchor;d<=end;d=addDays(d,7)){const ym=d.slice(0,7);if(!seen.has(ym)&&+d.slice(8,10)<=7){seen.add(ym);if(d>=today)out.push(d);}}}
  return out;
 }
 function payDates(p,today,end){
  const out=[];if(!p.lastDate||!CADENCE[p.cadence])return out;
  let d=p.lastDate,g=0;while(d<=today&&g++<400)d=addDays(d,CADENCE[p.cadence]);
  for(;d<=end;d=addDays(d,CADENCE[p.cadence]))out.push(d);
  return out;
 }

 function build(input){
  const today=input.today,H=Math.max(7,Math.min(42,+input.horizon||14)),end=addDays(today,H);
  const accounts=(input.accounts||[]).filter(a=>a&&a.id&&a.type!=='loan');
  const own=new Map(accounts.map(a=>[a.id,a]));
  const allAccts=new Map((input.allAccounts||input.accounts||[]).map(a=>[a.id,a]));
  const pays=(input.pays||[]).filter(p=>p&&p.acct);
  const transfers=(input.transfers||[]).filter(t=>t&&t.active!==false&&t.fromAcct!==t.toAcct&&+t.amount>0);
  const bills=(input.bills||[]).filter(b=>b&&b.active!==false&&+b.amount>0);
  const budget=input.budget||[];
  const weekStart=input.weekStart||today,weekEnd=addDays(weekStart,6);
  const spentThisWeek=input.spentThisWeek||{};
  const plans=accounts.map(a=>{
   const id=a.id,buffer=Math.max(0,+a.buffer||0),events=[];
   const items=[];budget.forEach(sec=>(sec.items||[]).forEach(it=>{if((it.acct||sec.acct)===id&&+it.mo>0)items.push({name:it.n||it.name||'Budget line',mo:+it.mo,weekly:+it.mo*12/52,freq:it.freq||'',section:sec.sec||''});}));
   const myBills=bills.filter(b=>(b.acct||'everyday')===id);
   const outT=transfers.filter(t=>t.fromAcct===id),inT=transfers.filter(t=>t.toAcct===id);
   // Transfers to a loan (or anywhere outside your own spending/saving accounts) are payments; to your own accounts they fill them.
   const toLoan=t=>(allAccts.get(t.toAcct)||{}).type==='loan'||!own.has(t.toAcct);
   const loanT=outT.filter(toLoan);
   // Each budget line gets its date from the bill or loan payment with the most words in common (each used once),
   // so nothing is counted twice: a line with a bill or a payment goes out on its day, the rest is spent as you go.
   const pairs=[];items.forEach((it,i)=>{const t=tokens(it.name);myBills.forEach(b=>{const s=overlap(t,tokens(b.name));if(s)pairs.push({s,i,c:b,kind:'bill'});});loanT.forEach(tr=>{const s=Math.max(overlap(t,tokens(tr.name)),overlap(t,tokens((allAccts.get(tr.toAcct)||{}).name)));if(s)pairs.push({s,i,c:tr,kind:'loan'});});});
   pairs.sort((x,y)=>y.s-x.s);const usedC=new Set();pairs.forEach(m=>{const it=items[m.i];if(it.match||usedC.has(m.c))return;usedC.add(m.c);it.match=m;});
   const used=new Set(myBills.filter(b=>usedC.has(b)).map(b=>b.id));
   const budgetWeekly=items.reduce((s,i)=>s+i.weekly,0),billsWeekly=myBills.reduce((s,b)=>s+(+b.amount||0)*(WEEKLY[b.frequency]??0),0);
   const fundingOutWeekly=outT.filter(t=>!toLoan(t)).reduce((s,t)=>s+(+t.amount)*(WEEKLY[t.frequency]??0),0);
   // "Spent as you go": budget lines with no bill or payment date (groceries, fuel…). Only for spending accounts.
   const flexWeekly=a.type==='spend'?items.filter(it=>!it.match).reduce((s,it)=>s+it.weekly,0):0;
   // Dated events
   myBills.forEach(b=>(b.dates||[]).forEach(d=>{if(d>=today&&d<=end)events.push({date:d,amount:-(+b.amount),label:(b.emoji?b.emoji+' ':'')+b.name,kind:'bill'});}));
   (input.oneoffs||[]).filter(x=>x&&x.active!==false&&x.acct===id&&+x.amount>0&&x.due&&x.due<=end).forEach(x=>events.push({date:x.due<today?today:x.due,amount:-(+x.amount),label:x.name+(x.due<today?' (overdue)':''),kind:'oneoff'}));
   outT.forEach(t=>{const anchor=payAnchor(t.fromAcct,pays,today);transferDates(t,anchor,today,end).forEach(d=>events.push({date:d,amount:-(+t.amount),label:'→ '+((allAccts.get(t.toAcct)||{}).name||t.toAcct)+(t.name?' · '+t.name:''),kind:'transfer-out'}));});
   inT.forEach(t=>{const anchor=payAnchor(t.fromAcct,pays,today);transferDates(t,anchor,today,end).forEach(d=>events.push({date:d,amount:+t.amount,label:'← '+((allAccts.get(t.fromAcct)||{}).name||t.fromAcct)+(t.name?' · '+t.name:''),kind:'transfer-in'}));});
   pays.filter(p=>p.acct===id).forEach(p=>payDates(p,today,end).forEach(d=>events.push({date:d,amount:+p.amount,label:'💰 Pay · '+p.name,kind:'pay'})));
   // Flexible spending: what is left of this week's budget, spread over the days left; then a full week at a time.
   const leftThisWeek=Math.max(0,flexWeekly-Math.max(0,+spentThisWeek[id]||0));
   const flexFor=d=>{if(!flexWeekly)return 0;if(d<=weekEnd){const daysLeft=Math.max(1,diffDays(today,weekEnd)+1);return leftThisWeek/daysLeft;}return flexWeekly/7;};
   events.sort((x,y)=>x.date.localeCompare(y.date)||(y.amount-x.amount));
   const days=[];let bal=+a.balance||0,flexTotal=0;
   for(let i=0;i<=H;i++){const d=addDays(today,i),todays=events.filter(e=>e.date===d),f=flexFor(d);bal+=todays.reduce((s,e)=>s+e.amount,0)-f;flexTotal+=f;days.push({date:d,balance:r2(bal),flex:f,events:todays});}
   let low=days[0];days.forEach(x=>{if(x.balance<low.balance)low=x;});
   const nextIn=events.find(e=>e.amount>0&&e.date>today)||null;
   const untilIn=nextIn?nextIn.date:end;
   const beforeIn=events.filter(e=>e.amount<0&&e.date<untilIn);
   const flexBeforeIn=days.filter(x=>x.date<untilIn).reduce((s,x)=>s+x.flex,0);
   const neededNow=r2(beforeIn.reduce((s,e)=>s-e.amount,0)+flexBeforeIn);
   let free=r2(low.balance-buffer);
   const firstBelow=days.find(x=>x.balance<buffer)||null,firstNegative=days.find(x=>x.balance<0)||null;
   const inWeekly=inT.reduce((s,t)=>s+(+t.amount)*(WEEKLY[t.frequency]??0),0)+pays.filter(p=>p.acct===id).reduce((s,p)=>s+(+p.amount)*({weekly:1,fortnightly:.5,monthly:12/52}[p.cadence]||0),0);
   const outWeekly=Math.max(budgetWeekly,billsWeekly)+fundingOutWeekly;
   // Money that already has a job here: sinking funds, goals and wishlist savings that say they live in this account.
   const saved=(input.saved||[]).filter(s=>s&&s.acct===id&&+s.saved>0).map(s=>({name:s.name,emoji:s.emoji||'',saved:r2(s.saved),target:r2(s.target||0),kind:s.kind||'fund'}));
   const assigned=r2(saved.reduce((s,x)=>s+x.saved,0));
   // In a savings account only money with no job is spare. Less than the jobs add up to = money was taken out: short.
   if(a.type==='save')free=r2(Math.min(free,(+a.balance||0)-assigned-buffer));
   const firstDate=(kind,label)=>(events.find(x=>x.kind===kind&&x.label===label)||{}).date||null;
   const tLabel=t=>'→ '+((allAccts.get(t.toAcct)||{}).name||t.toAcct)+(t.name?' · '+t.name:'');
   const looksWeekly=it=>/\bwk\b|week/i.test(it.freq)||/everyday|living|spend/i.test(it.section);
   const jobs=[
    ...items.map(it=>{const m=it.match;if(m&&m.kind==='bill')return {name:it.name,weekly:r2(it.weekly),monthly:r2(it.mo),next:(m.c.dates||[])[0]||m.c.next||null,billAmount:r2(m.c.amount),kind:'bill'};
     if(m&&m.kind==='loan')return {name:it.name,weekly:r2(it.weekly),monthly:r2(it.mo),next:firstDate('transfer-out',tLabel(m.c)),billAmount:r2(m.c.amount),kind:'loan'};
     return {name:it.name,weekly:r2(it.weekly),monthly:r2(it.mo),next:null,kind:a.type==='save'?'saving':looksWeekly(it)?'spend':'nodate'};}),
    ...myBills.filter(b=>!used.has(b.id)).map(b=>({name:(b.emoji?b.emoji+' ':'')+b.name,weekly:r2((+b.amount)*(WEEKLY[b.frequency]??0)),monthly:r2((+b.amount)*(WEEKLY[b.frequency]??0)*52/12),next:(b.dates||[])[0]||b.next||null,billAmount:r2(b.amount),kind:'bill',notInBudget:true})),
    ...outT.filter(t=>!usedC.has(t)).map(t=>({name:tLabel(t),weekly:r2((+t.amount)*(WEEKLY[t.frequency]??0)),monthly:r2((+t.amount)*(WEEKLY[t.frequency]??0)*52/12),next:firstDate('transfer-out',tLabel(t)),kind:toLoan(t)?'loan':'funding',notInBudget:toLoan(t)}))
   ];
   const status=free>=0?(free<Math.max(50,buffer*.25)?'tight':'ok'):'short';
   return {id,name:a.name,emoji:a.emoji||'',type:a.type,balance:r2(a.balance),buffer,events,days,low,nextIn,neededNow,free,short:free<0?r2(-free):0,status,
    firstBelow:firstBelow&&{date:firstBelow.date,balance:firstBelow.balance},firstNegative:firstNegative&&{date:firstNegative.date,balance:firstNegative.balance},
    flexWeekly:r2(flexWeekly),flexBeforeIn:r2(flexBeforeIn),spendingMoney:r2(Math.max(0,flexBeforeIn+Math.max(0,free))),daysToIn:Math.max(1,diffDays(today,untilIn)),
    inWeekly:r2(inWeekly),outWeekly:r2(outWeekly),gapWeekly:r2(inWeekly-outWeekly),budgetWeekly:r2(budgetWeekly),jobs,saved,assigned,unassigned:r2((+a.balance||0)-assigned)};
  });
  return {today,horizon:H,end,plans,moves:suggestMoves(plans),total:{free:r2(plans.filter(p=>p.type==='spend').reduce((s,p)=>s+Math.max(0,p.free),0)),short:r2(plans.reduce((s,p)=>s+p.short,0))}};
 }

 /* Cover each short account from accounts with money to spare, before the day it would dip. Spending accounts first;
    savings only when nothing else is spare, and said plainly. Never suggests more than is spare. */
 function suggestMoves(plans){
  const spare=plans.filter(p=>p.free>0).map(p=>({p,left:p.free})).sort((a,b)=>(a.p.type==='save')-(b.p.type==='save')||b.left-a.left);
  const moves=[];
  plans.filter(p=>p.short>0).sort((a,b)=>(a.firstBelow?.date||'9').localeCompare(b.firstBelow?.date||'9')).forEach(p=>{
   let need=Math.ceil(p.short/10)*10;
   for(const s of spare){if(need<=0)break;if(s.p.id===p.id||s.left<=0)continue;const amt=Math.min(need,Math.floor(s.left/10)*10);if(amt<=0)continue;s.left-=amt;need-=amt;moves.push({from:s.p.id,fromName:s.p.name,to:p.id,toName:p.name,amount:amt,by:p.firstBelow?p.firstBelow.date:p.low.date,fromSavings:s.p.type==='save'});}
   if(need>0)moves.push({to:p.id,toName:p.name,amount:need,by:p.firstBelow?p.firstBelow.date:p.low.date,uncovered:true});
  });
  return moves;
 }
 /* ---------- What really came in and went out (the last `days` days, and the same length before it) ----------
    txns: every transaction. groupOf(cat) → essentials | fixed | loans | lifestyle | allocated | transfers | other. */
 const OUT_GROUPS=[['fixed','Bills','#E8927C'],['essentials','Essentials','#E0A43A'],['lifestyle','Lifestyle','#C9A7D8'],['loans','Loans','#7FA7D9'],['allocated','Savings','#5FB389'],['transfers','To your accounts','#9AA6B2'],['other','Other','#CFC6B8']];
 const IN_GROUPS=[['pay','Pay','#3E9A6A'],['transfers','From your accounts','#8FCDA8'],['refund','Refunds','#B9E3C8'],['other','Other money in','#DDEFD8']];
 function flows(o){
  const today=o.today,days=o.days||28,from=addDays(today,-(days-1)),pFrom=addDays(from,-days),pTo=addDays(from,-1),g=o.groupOf||(()=>'other');
  const live=t=>t&&!t.deleted&&t.acct===o.acct&&Number.isFinite(+t.amount)&&/^\d{4}-\d{2}-\d{2}$/.test(t.date||'')&&t.src!=='balance-adjustment'&&!t.startFresh;
  const inKey=t=>t.cat==='income'?'pay':t.cat==='transfer'||g(t.cat)==='transfers'?(t.cat==='refund'?'refund':'transfers'):t.cat==='refund'?'refund':'other';
  const outKey=t=>t.cat==='transfer'?'transfers':/^loan_/.test(String(t.cat||''))?'loans':g(t.cat)||'other';
  const sum=(a,b)=>{const inn={},out={};let ti=0,to=0;(o.txns||[]).forEach(t=>{if(!live(t)||t.date<a||t.date>b)return;const v=+t.amount;if(v>0){const k=inKey(t);inn[k]=(inn[k]||0)+v;ti+=v;}else if(v<0){const k=outKey(t);out[k]=(out[k]||0)-v;to-=v;}});return{inn,out,ti:r2(ti),to:r2(to)};};
  const now=sum(from,today),prev=sum(pFrom,pTo);
  return{from,to:today,days,in:IN_GROUPS.map(([k,l,c])=>({key:k,label:l,color:c,amount:r2(now.inn[k]||0)})).filter(x=>x.amount>0),
   out:OUT_GROUPS.map(([k,l,c])=>({key:k,label:l,color:c,amount:r2(now.out[k]||0)})).filter(x=>x.amount>0),
   totalIn:now.ti,totalOut:now.to,net:r2(now.ti-now.to),prevIn:prev.ti,prevOut:prev.to};
 }
 /* Spending by category for the last `days` days and the same length before, across the accounts given. */
 function catSpend(o){
  const today=o.today,days=o.days||28,from=addDays(today,-(days-1)),pFrom=addDays(from,-days),accts=new Set(o.accts||[]),by={};
  (o.txns||[]).forEach(t=>{if(!t||t.deleted||!(+t.amount<0)||!accts.has(t.acct)||t.cat==='transfer'||/^loan_|^fund_/.test(String(t.cat||''))||t.src==='balance-adjustment')return;
   const x=by[t.cat||'other']=by[t.cat||'other']||{cat:t.cat||'other',spent:0,prev:0,byAcct:{}};
   if(t.date>=from&&t.date<=today){x.spent-=+t.amount;x.byAcct[t.acct]=(x.byAcct[t.acct]||0)-(+t.amount);}else if(t.date>=pFrom&&t.date<from)x.prev-=+t.amount;});
  return Object.values(by).map(x=>({...x,spent:r2(x.spent),prev:r2(x.prev)}));
 }
 /* Ideas to spend less or do better, biggest weekly difference first. Each says why, in numbers, and what to do.
    o: {plan (one account's plan), cats:[{cat,name,group,spent,prev,budget}] (4 weeks), regulars:[…], days} */
 function ideas(o){
  const out=[],wk=n=>r2(n/((o.days||28)/7)),p=o.plan||{};
  if(p.gapWeekly<-1)out.push({key:'gap',title:p.name||'this account',icon:'⚠️',weekly:r2(-p.gapWeekly),text:'About '+money0(-p.gapWeekly)+' a week more goes out of '+(p.name||'this account')+' than comes in.',todo:'Raise the transfer in, or trim one of its lines below.'});
  (o.cats||[]).forEach(c=>{
   const over=c.budget>0?c.spent-c.budget:0,up=c.spent-c.prev;
   if(c.group==='lifestyle'&&over>=20)out.push({key:'over:'+c.cat,title:c.name,cat:c.cat,icon:'✂️',weekly:wk(over),text:c.name+': '+money0(c.spent)+' in 4 weeks, '+money0(over)+' over its budget.',todo:'Keep it to its budget.'});
   else if(c.group==='lifestyle'&&!(c.budget>0)&&c.prev>0&&up>=40&&c.spent>c.prev*1.25)out.push({key:'up:'+c.cat,title:c.name,cat:c.cat,prev:c.prev,icon:'📈',weekly:wk(up),text:c.name+' is up '+money0(up)+' on the 4 weeks before ('+money0(c.prev)+' → '+money0(c.spent)+').',todo:'Give it a weekly limit so it shows up early.'});
   else if(c.group==='essentials'&&over>=40)out.push({key:'ess:'+c.cat,title:c.name,cat:c.cat,icon:'🛒',weekly:wk(over),text:c.name+': '+money0(over)+' over its budget in 4 weeks.',todo:'Plan the week (meals, trips), or raise the budget if it is too low to be real.'});
  });
  (o.regulars||[]).forEach(r=>{
   if(r.rose)out.push({key:'rose:'+r.key,title:r.name,billed:!!r.billed,icon:'⬆️',weekly:r2((r.lastAmount-r.wasAmount)*({weekly:1,fortnightly:.5,monthly:12/52}[r.every]||12/52)),text:r.name+' went up from '+money2(r.wasAmount)+' to '+money2(r.lastAmount)+'.',todo:r.billed?'Update the bill to the new price, then check the plan or ring them for a better deal.':'Check the plan or ring them for a better deal.'});
   if(r.isNew&&!r.confirmed)out.push({key:'new:'+r.key,title:r.name,regular:r,icon:'🆕',weekly:r2(r.perMonth*12/52),text:'New regular payment: '+r.name+', '+money2(r.amount)+' '+r.every+' (about '+money0(r.perMonth)+' a month) since '+r.first+'.',todo:'Keep it? Make it a bill so it is planned, or cancel it.'});
  });
  const subs=(o.regulars||[]).filter(r=>/subs|stream|entertain/i.test(String(r.cat||''))||/netflix|spotify|stan\b|disney|binge|kayo|youtube|apple\.com|google one|prime|audible|paramount/i.test(r.name));
  if(subs.length>=2){const m=subs.reduce((s,r)=>s+r.perMonth,0);out.push({key:'subs',title:'Subscriptions',icon:'📺',weekly:r2(m*12/52),text:subs.length+' subscriptions add up to '+money0(m)+' a month ('+subs.map(r=>r.name.split(' ').slice(0,2).join(' ')).join(', ')+').',todo:'Pause the ones you have not used this month.'});}
  if(p.type==='save'&&p.unassigned>=50)out.push({key:'nojob',title:p.name||'Savings',icon:'🎯',weekly:0,text:money0(p.unassigned)+' in '+(p.name||'this account')+' has no job yet.',todo:'Give it one (a goal or a sinking fund), so it does not get spent.'});
  if(p.type==='save'&&p.unassigned<0)out.push({key:'putback',title:p.name||'Savings',icon:'↩️',weekly:0,text:money0(-p.unassigned)+' was taken from savings that had a job.',todo:'Put it back on pay day before anything else.'});
  return out.sort((a,b)=>b.weekly-a.weekly);
 }
 const money0=n=>(n<0?'−':'')+'$'+Math.abs(Math.round(+n||0)).toLocaleString('en-AU');
 const money2=n=>'$'+(Math.round(Math.abs(+n||0)*100)/100).toFixed(2);
 /* ---------- Nudges: the glance number, the dot, one-tap actions and wins ---------- */
 /* What the Life Hub top bar shows: Everyday's spending money until the next pay. */
 function glance(r,trusted){
  const ev=(r&&r.plans||[]).find(p=>p.id==='everyday')||(r&&r.plans||[]).find(p=>p.type==='spend');if(!ev)return null;
  const until=ev.nextIn?ev.nextIn.date:r.end;
  return {safe:Math.round(ev.spendingMoney),daily:Math.round(ev.spendingMoney/Math.max(1,ev.daysToIn)),until,status:ev.status,account:ev.name,trusted:trusted!==false};
 }
 /* Things worth a dot: a new regular payment, a price rise, an account about to dip below its cushion. Each has a key,
    so once seen (the Money plan was opened) it stays quiet until something new comes up. */
 function alerts(r,byAcct){
  const out=[];
  (r&&r.plans||[]).forEach(p=>{if(p.short>0){const d=(p.firstBelow||p.low).date,back=p.type==='save'&&p.unassigned<0;out.push({key:'short:'+p.id+':'+d,text:back?p.name+' has money to put back':p.name+' dips below its cushion on '+d,acct:p.id});}});
  Object.entries(byAcct||{}).forEach(([id,regs])=>(regs||[]).forEach(x=>{
   if(x.isNew&&!x.confirmed)out.push({key:'new:'+x.key,text:'New regular payment: '+x.name,acct:id});
   if(x.rose)out.push({key:'rose:'+x.key+':'+x.last,text:x.name+' went up',acct:id});}));
  const seen=new Set();return out.filter(x=>!seen.has(x.key)&&seen.add(x.key));
 }
 const unseen=(list,seen)=>{const s=new Set(seen||[]);return (list||[]).filter(x=>!s.has(x.key));};
 /* Wednesdays in a row: payday check-ins done, counted back from this week (or last week, if this one is not done yet). */
 function streak(done,today){
  const dn=((new Date(at(today)).getUTCDay()-3+7)%7),start=addDays(today,-dn);let wk=done&&done[start]?start:addDays(start,-7),n=0;
  while(done&&done[wk]&&n<520){n++;wk=addDays(wk,-7);}return n;
 }
 function winsSummary(wins,since){
  const list=(wins||[]).filter(w=>w&&(!since||String(w.at).slice(0,10)>=since));
  return {count:list.length,limits:list.filter(w=>w.kind==='limit').length,reminders:list.filter(w=>w.kind==='remind').length,planned:list.filter(w=>w.kind==='bill').length,
   weekly:r2(list.filter(w=>w.kind==='limit').reduce((s,w)=>s+(+w.weekly||0),0)),first:list.length?list.map(w=>String(w.at).slice(0,10)).sort()[0]:null};
 }
 /* One-tap actions an idea offers. */
 function actions(idea){
  const k=String(idea&&idea.key||''),a=[];
  if(/^up:/.test(k))a.push({kind:'limit',label:'🎯 Set a weekly limit'});
  if(/^(over|ess):/.test(k))a.push({kind:'remind',label:'🔔 Remind me Wednesday'});
  if(/^rose:/.test(k)){a.push({kind:'remind',label:'🔔 Remind me to check it'});if(idea.billed)a.push({kind:'bills',label:'📄 Update the bill'});}
  if(k==='subs')a.push({kind:'remind',label:'🔔 Remind me to review them'});
  if(/^new:/.test(k))a.push({kind:'bill',label:'📄 Plan it as a bill'},{kind:'remind',label:'🔔 Remind me to cancel it'});
  if(k==='gap')a.push({kind:'open',label:'🧭 See this account'});
  if(k==='nojob'||k==='putback')a.push({kind:'goals',label:'🎯 Give it a job'});
  return a;
 }
 /* A Life Admin item ("💰 Money", one-off) for a reminder: due on the next Wednesday check-in, or in 3 days. */
 function remindItem(idea,today,id){
  const dn=((new Date(at(today)).getUTCDay()-3+7)%7),wed=addDays(today,7-dn===7?7:7-dn),due=/^(over|ess):/.test(String(idea.key))?wed:addDays(today,3);
  return {id,added:new Date(at(today)).toISOString(),done:false,name:remindName(idea),cat:'money',freq:'oneoff',nextDue:due,lastDone:null,amount:null,note:String(idea.text||''),check:false,source:'money-plan:'+idea.key};
 }
 /* A weekly limit from what was spent in the 4 weeks before it went up, rounded to $5. Monthly, as the budget stores it. */
 function remindName(i){const k=String(i.key||''),t=String(i.title||'').replace(/^\p{Extended_Pictographic}\s*/u,'').slice(0,40);
  return /^(over|ess):/.test(k)?'Keep '+t+' to its budget this week':/^rose:/.test(k)?'Check the '+t+' price rise':k==='subs'?'Review the subscriptions':/^new:/.test(k)?'Keep or cancel '+t:'Money: '+String(i.todo||'').slice(0,50);}
 function limitFor(prev,days){const wk=Math.max(5,Math.round((+prev||0)/((days||28)/7)/5)*5);return {weekly:wk,mo:r2(wk*52/12),freq:'wk $'+wk};}
 return {build,suggestMoves,payAnchor,transferDates,payDates,addDays,diffDays,tokens,flows,catSpend,ideas,glance,alerts,unseen,streak,winsSummary,actions,remindItem,limitFor};
});

/* ---------------- Page glue: reads Finance's data, draws the sheets. Only runs inside the Finance page. ---------------- */
(function(){
 if(typeof window==='undefined'||typeof document==='undefined'||typeof AccountPlan==='undefined')return;
 const money=n=>(n<0?'−':'')+'$'+Math.abs(Math.round(+n||0)).toLocaleString('en-AU');
 const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const day=d=>{try{if(d===todayISO())return 'today';if(d===AccountPlan.addDays(todayISO(),1))return 'tomorrow';return new Date(d+'T12:00:00').toLocaleDateString('en-AU',{weekday:'short',day:'numeric',month:'short'});}catch(_){return d;}};
 const shortDay=d=>{try{return new Date(d+'T12:00:00').toLocaleDateString('en-AU',{weekday:'short'});}catch(_){return d;}};
 function css(){
  if(document.getElementById('ap-css'))return;
  const s=document.createElement('style');s.id='ap-css';
  s.textContent='.ap-big{font:600 34px Fredoka,system-ui,sans-serif;line-height:1.1;margin:2px 0}.ap-k{font:800 11px Nunito,system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:var(--ink-soft)}'
   +'.ap-hero{border-radius:22px;padding:16px;margin:10px 0;background:var(--t-good,#E3F4EA)}.ap-hero.short{background:var(--t-bad,#FBE3DE)}.ap-hero.tight{background:var(--t-warn,#FFF3D6)}.ap-hero p{margin:6px 0 0;font-size:14px;line-height:1.45}'
   +'.ap-acct{display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:center;width:100%;text-align:left;border:2px solid var(--line);border-radius:18px;background:var(--card);padding:12px;margin:8px 0;font:inherit;color:var(--ink);cursor:pointer}'
   +'.ap-acct .ap-e{font-size:24px}.ap-acct b{display:block;font-size:15px}.ap-acct small{display:block;font-size:12.5px;color:var(--ink-soft);margin-top:2px}.ap-chip{font:800 13px Nunito,sans-serif;border-radius:999px;padding:6px 10px;white-space:nowrap}'
   +'.ap-ok{background:var(--t-good,#E3F4EA);color:var(--good,#2F7D57)}.ap-tight{background:var(--t-warn,#FFF3D6);color:#8a6200}.ap-short{background:var(--t-bad,#FBE3DE);color:var(--bad,#B4432F)}'
   +'.ap-bar{display:flex;height:22px;border-radius:11px;overflow:hidden;background:var(--line);margin:10px 0 6px}.ap-bar i{display:block;height:100%}.ap-legend{display:flex;flex-wrap:wrap;gap:6px 12px;font-size:12.5px;color:var(--ink-soft)}.ap-legend span:before{content:"";display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px;background:var(--c)}'
   +'.ap-h{font:800 12px Nunito,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:var(--ink-soft);margin:18px 0 6px}.ap-row{display:flex;justify-content:space-between;gap:10px;padding:9px 2px;border-bottom:1px solid var(--line);font-size:14px}.ap-row small{display:block;color:var(--ink-soft);font-size:12px}.ap-row b{white-space:nowrap}.ap-in{color:var(--good,#2F7D57)}'
   +'.ap-move{border:2px dashed var(--line);border-radius:16px;padding:12px;margin:8px 0;font-size:14px;line-height:1.45}.ap-note{font-size:12.5px;color:var(--ink-soft);line-height:1.5;margin:10px 0}.ap-svg{width:100%;height:auto;display:block;margin:6px 0}'
   +'.ap-flow{display:grid;grid-template-columns:62px 1fr auto;gap:8px;align-items:center;margin:8px 0;font-size:13px}.ap-flow .ap-bar{margin:0;height:18px}.ap-flow b{white-space:nowrap}'
   +'.ap-idea{border:2px solid var(--line);border-radius:16px;padding:10px 12px;margin:8px 0;font-size:14px;line-height:1.45;background:var(--card)}.ap-idea small{display:block;color:var(--ink-soft);font-size:12.5px;margin-top:3px}.ap-idea .ap-act{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.ap-idea .ap-act button{border:2px solid var(--line);border-radius:999px;background:var(--card);padding:6px 10px;font:800 12.5px Nunito,sans-serif;color:var(--ink);cursor:pointer}'
   +'.ap-tabs{display:flex;gap:6px;overflow-x:auto;padding:2px 0 8px}.ap-tabs button{flex:none;border:2px solid var(--line);border-radius:999px;background:var(--card);padding:8px 12px;font:800 13px Nunito,sans-serif;color:var(--ink);cursor:pointer}.ap-tabs button.on{background:var(--ink);color:var(--card);border-color:var(--ink)}';
  document.head.appendChild(s);
 }
 function input(){
  const today=todayISO(),end=AccountPlan.addDays(today,14);
  let weekStart=today;try{if(typeof PayCycle!=='undefined'&&PayCycle.cycle)weekStart=PayCycle.cycle(today).start;}catch(_){}
  const accts=ACCTS.filter(a=>!a.hidden&&!a.archived&&(a.type==='spend'||a.type==='save'));
  const accounts=accts.map(a=>({id:a.id,name:a.name,emoji:a.emoji,type:a.type,balance:balance(a.id),buffer:+(BUFFERS[a.id]||0)}));
  const bills=BILLS.filter(b=>b.active!==false).map(b=>{let dates=[],next=null;try{dates=billOccurrencesBetween(b,today,end);next=billNextDue(b,today);}catch(_){}
   // a bill already paid today (same account, same amount) is not counted again
   if(dates[0]===today&&TXNS.some(t=>!t.deleted&&t.acct===(b.acct||'everyday')&&t.date===today&&Math.abs(Math.abs(+t.amount)-(+b.amount))<1))dates=dates.slice(1);
   return {...b,dates,next};});
  // Pay found in the records: its real day and account. A pay not found yet is assumed to land in Everyday on the
  // budget week's Wednesday (said on screen), so the plan never forgets pay is coming.
  const pays=[];try{detectedBasePays().forEach(p=>{if(p.txn)pays.push({name:p.name,amount:+p.base||Math.abs(+p.txn.amount)||0,cadence:p.cadence,lastDate:p.txn.date,acct:p.txn.acct});
   else if(+p.base>0&&(p.cadence==='weekly'||p.cadence==='fortnightly'))pays.push({name:p.name+' (expected)',amount:+p.base,cadence:p.cadence,lastDate:weekStart,acct:'everyday',assumed:true});});}catch(_){}
  const spentThisWeek={};TXNS.forEach(t=>{if(!t.deleted&&t.amount<0&&t.cat!=='transfer'&&t.date>=weekStart&&t.date<=today)spentThisWeek[t.acct]=(spentThisWeek[t.acct]||0)+Math.abs(+t.amount);});
  const saved=[];
  try{FUNDS.forEach(f=>saved.push({name:f.name,emoji:f.emoji||'🪙',saved:+f.saved||0,target:+f.annual||0,acct:f.acct||'savings',kind:'fund'}));}catch(_){}
  try{GOALS.filter(g=>g.status!=='archived'&&g.acct).forEach(g=>saved.push({name:g.name,emoji:g.emoji||'🎯',saved:goalSaved(g),target:+g.target||0,acct:g.acct,kind:'goal'}));}catch(_){}
  try{WISH.forEach(w=>{if(+w.saved>0)saved.push({name:w.name||w.n||'Wishlist',emoji:w.emoji||'🛍️',saved:+w.saved,target:+w.price||+w.amount||0,acct:w.acct||'jspend',kind:'wish'});});}catch(_){}
  let oneoffs=[];try{oneoffs=ONEOFFS;}catch(_){}
  return {today,horizon:14,weekStart,accounts,allAccounts:ACCTS,budget:BUDGET,bills,transfers:TRANSFERS,pays,oneoffs,spentThisWeek,saved};
 }
 let last=null;
 function plan(){css();const i=input();last=AccountPlan.build(i);last.assumed=i.pays.filter(p=>p.assumed).map(p=>p.name.replace(' (expected)',''));last.noPay=!i.pays.length;return last;}
 function trusted(){try{return typeof financeEvidence==='function'?financeEvidence().trusted:true;}catch(_){return true;}}
 function chip(p){return p.status==='short'?'<span class="ap-chip ap-short">⚠️ '+money(p.short)+(p.type==='save'&&p.unassigned<0?' to put back':' short')+'</span>':p.status==='tight'?'<span class="ap-chip ap-tight">🙂 '+money(p.free)+' free</span>':'<span class="ap-chip ap-ok">✅ '+money(p.free)+' free</span>';}
 function caution(){return trusted()?'':'<p class="ap-note">⚠️ Some balances do not match the bank yet, so these numbers may be off. <a href="#" onclick="closeSheet();if(typeof fixOpen===\'function\')fixOpen();return false">Fix my numbers</a> makes them right.</p>';}
 function moveHtml(m){
  if(m.uncovered)return '<div class="ap-move">🚧 <b>'+e(m.toName)+'</b> is still <b>'+money(m.amount)+'</b> short by '+e(day(m.by))+' and nothing else has spare. Hold off on extras until pay day, or push a bill back.</div>';
  return '<div class="ap-move">➡️ Move <b>'+money(m.amount)+'</b> from <b>'+e(m.fromName)+'</b> to <b>'+e(m.toName)+'</b> '+(m.by<=todayISO()?'<b>today</b>':'before <b>'+e(day(m.by))+'</b>')+(m.fromSavings?'<br><small>This comes from savings, because nothing else has spare. Put it back on pay day.</small>':'')+'</div>';
 }
 /* The 14 days as bars: green above the cushion, amber below it, red under $0. */
 function chart(p){
  const W=320,Hh=110,pad=4,vals=p.days.map(d=>d.balance),max=Math.max(1,...vals,p.buffer),min=Math.min(0,...vals),span=max-min||1,bw=(W-pad*2)/p.days.length;
  const y=v=>pad+(max-v)/span*(Hh-pad*2-14),zero=y(0),cushion=y(p.buffer);
  const bars=p.days.map((d,i)=>{const top=Math.min(y(d.balance),zero),h=Math.max(2,Math.abs(y(d.balance)-zero)),c=d.balance<0?'var(--bad,#B4432F)':d.balance<p.buffer?'#E0A43A':'var(--good,#3E9A6A)';return '<rect x="'+(pad+i*bw+1).toFixed(1)+'" y="'+top.toFixed(1)+'" width="'+(bw-2).toFixed(1)+'" height="'+h.toFixed(1)+'" rx="2" fill="'+c+'"'+(d===p.low?' stroke="var(--ink)" stroke-width="1.5"':'')+'><title>'+e(day(d.date))+': '+money(d.balance)+'</title></rect>';}).join('');
  const labels=p.days.map((d,i)=>i%2===0?'<text x="'+(pad+i*bw+bw/2).toFixed(1)+'" y="'+(Hh-2)+'" font-size="8" text-anchor="middle" fill="currentColor" opacity=".6">'+e(shortDay(d.date).slice(0,2))+'</text>':'').join('');
  return '<svg class="ap-svg" viewBox="0 0 '+W+' '+Hh+'" role="img" aria-label="Balance for the next 14 days. Lowest '+e(money(p.low.balance))+' on '+e(day(p.low.date))+'"><line x1="0" x2="'+W+'" y1="'+zero.toFixed(1)+'" y2="'+zero.toFixed(1)+'" stroke="currentColor" opacity=".35"/>'+(p.buffer?'<line x1="0" x2="'+W+'" y1="'+cushion.toFixed(1)+'" y2="'+cushion.toFixed(1)+'" stroke="#E0A43A" stroke-dasharray="4 3"/>':'')+bars+labels+'</svg>';
 }
 /* ---------- Last 4 weeks, what came in and went out; new regular payments; ideas ---------- */
 const groupFn=()=>{let ov={};try{ov=load('fin_cat_groups_v1',{})||{};}catch(_){}
  return id=>{try{if(typeof FinCats==='undefined')return 'other';if(/^fund_/.test(String(id||'')))return 'allocated';return FinCats.groupOf(catOf(id),ov);}catch(_){return 'other';}};};
 const catName=id=>{try{const c=catOf(id);return (c.e?c.e+' ':'')+c.n;}catch(_){return id;}};
 function acctFlows(id){return AccountPlan.flows({txns:TXNS,acct:id,today:todayISO(),days:28,groupOf:groupFn()});}
 function acctRegulars(id){
  if(typeof FinMindful==='undefined')return [];
  let mem={};try{mem=load('fin_regulars_v1',{})||{};}catch(_){}
  let bills=[];try{bills=BILLS.filter(b=>b.active!==false).map(b=>b.name||b.n);}catch(_){}
  try{
   const list=FinMindful.regulars(TXNS,{today:todayISO(),remembered:mem,bills,accts:[id]}),keys=new Set(list.map(r=>r.key));
   // price rises are worth knowing for planned bills too (Netflix going up), so look again without leaving bills out
   FinMindful.regulars(TXNS,{today:todayISO(),remembered:{},accts:[id]}).forEach(r=>{if(r.rose&&!keys.has(r.key))list.push({...r,isNew:false,billed:true});});
   return list;
  }catch(_){return [];}
 }
 function acctIdeas(p){
  const g=groupFn(),budget=(()=>{try{return CAT_BUDGET||{};}catch(_){return {};}})();
  const cats=AccountPlan.catSpend({txns:TXNS,accts:[p.id],today:todayISO(),days:28}).map(c=>{
   // a category's budget is shared by all spending accounts: only this account's part of the spending is judged here when it spends most of it
   const all=AccountPlan.catSpend({txns:TXNS,accts:ACCTS.filter(a=>a.type==='spend').map(a=>a.id),today:todayISO(),days:28}).find(x=>x.cat===c.cat)||c;
   const share=all.spent>0?c.spent/all.spent:1;
   return {cat:c.cat,name:catName(c.cat),group:g(c.cat),spent:c.spent,prev:c.prev,budget:share>=.6?Math.round((+budget[c.cat]||0)*28*12/365):0};});
  const acted=actedMap(),cut=AccountPlan.addDays(todayISO(),-28);
  return AccountPlan.ideas({plan:p,cats,regulars:acctRegulars(p.id),days:28}).filter(x=>!(acted[x.key]&&acted[x.key]>=cut)).map(x=>({...x,acct:p.id}));
 }
 const K_GLANCE='fin_glance_v1',K_SEEN='fin_glance_seen_v1',K_PREF='fin_glance_pref_v1',K_WINS='fin_wins_v1',K_ACTED='fin_ideas_acted_v1';
 const rd=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k));return v==null?d:v;}catch(_){return d;}};
 const wr=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch(_){}};
 const actedMap=()=>rd(K_ACTED,{})||{};
 const glanceOn=()=>(rd(K_PREF,{})||{}).show!==false;
 /* Ideas on screen are kept by number, so a button can say which one it means. */
 let IDEAS=[];const ref=x=>{IDEAS.push(x);return IDEAS.length-1;};
 function flowHtml(f){
  const max=Math.max(1,f.totalIn,f.totalOut);
  const bar=list=>'<div class="ap-bar" style="width:'+(Math.max(list.reduce((s,x)=>s+x.amount,0),0)/max*100).toFixed(1)+'%">'+list.map(x=>'<i title="'+e(x.label+' '+money(x.amount))+'" style="width:'+(x.amount/Math.max(1,list.reduce((s,y)=>s+y.amount,0))*100).toFixed(1)+'%;background:'+x.color+'"></i>').join('')+'</div>';
  const trend=(now,prev)=>prev>0&&Math.abs(now-prev)>=Math.max(20,prev*.1)?' <small style="color:var(--ink-soft)">'+(now>prev?'▲':'▼')+' '+money(Math.abs(now-prev))+'</small>':'';
  return '<div class="ap-flow"><span>💚 In</span><span>'+bar(f.in)+'</span><b class="ap-in">'+money(f.totalIn)+trend(f.totalIn,f.prevIn)+'</b></div>'
   +'<div class="ap-flow"><span>💸 Out</span><span>'+bar(f.out)+'</span><b>'+money(f.totalOut)+trend(f.totalOut,f.prevOut)+'</b></div>'
   +'<div class="ap-legend">'+f.in.map(x=>'<span style="--c:'+x.color+'">'+e(x.label)+' '+money(x.amount)+'</span>').join('')+'</div>'
   +'<div class="ap-legend" style="margin-top:4px">'+f.out.map(x=>'<span style="--c:'+x.color+'">'+e(x.label)+' '+money(x.amount)+'</span>').join('')+'</div>'
   +'<p class="ap-note">'+(f.totalIn+f.totalOut===0?'No payments in the last 4 weeks.':f.net>=0?'✅ <b>'+money(f.net)+'</b> more came in than went out in the last 4 weeks.':'⚠️ <b>'+money(-f.net)+'</b> more went out than came in over the last 4 weeks.')+(f.prevIn+f.prevOut?' ▲▼ = compared with the 4 weeks before.':'')+'</p>';
 }
 function regularHtml(r,id){
  const attr=v=>JSON.stringify(v).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;'),k=attr(r.key),prefill=attr({name:r.name,amount:r.amount,frequency:r.every,anchor:r.next,acct:r.acct,method:'debit',source:'regular',lastSeen:r.last});
  return '<div class="ap-idea">🆕 <b>'+e(r.name)+'</b> · '+money(r.amount)+' '+e(r.every)+'<small>Seen '+r.count+' times since '+e(day(r.first))+' · about '+money(r.perMonth)+' a month · next about '+e(day(r.next))+'</small>'
   +'<div class="ap-act"><button type="button" onclick="acctPlanAct('+ref({key:'new:'+r.key,title:r.name,regular:r,text:'New regular payment: '+r.name,acct:id})+',\'bill\')">📄 Plan it as a bill</button><button type="button" onclick="acctPlanAct('+ref({key:'new:'+r.key,title:r.name,regular:r,todo:'Keep or cancel',text:'New regular payment: '+r.name+', '+money(r.amount)+' '+r.every,acct:id})+',\'remind\')">🔔 Remind me to cancel it</button><button type="button" onclick="acctPlanRegular('+k+',true,\''+e(id)+'\')">✓ Keep, it\'s regular</button><button type="button" onclick="acctPlanRegular('+k+',false,\''+e(id)+'\')">✕ Not regular</button></div></div>';
 }
 function ideaHtml(x,name){const i=ref(x),acts=AccountPlan.actions(x);
  return '<div class="ap-idea">'+x.icon+' '+e(x.text)+(name?' <small style="display:inline">· '+e(name)+'</small>':'')+'<small>👉 '+e(x.todo)+'</small>'+(x.weekly>=1?'<small><b>'+(x.key==='gap'?'💸 '+money(x.weekly)+' a week short':'💰 Up to '+money(x.weekly)+' a week back')+'</b></small>':'')
   +(acts.length?'<div class="ap-act">'+acts.map(a=>'<button type="button" onclick="acctPlanAct('+i+',\''+a.kind+'\')">'+e(a.label)+'</button>').join('')+'</div>':'')+'</div>';}
 window.acctPlanIdeaHtml=ideaHtml;
 /* For the Wednesday check-in: the one idea most worth doing (new regular payments are already in "Protect"). */
 window.acctPlanTopIdeaHtml=function(){try{const r=plan();IDEAS=[];const all=[];r.plans.forEach(p=>acctIdeas(p).forEach(x=>all.push({x,name:p.name})));
  const top=all.filter(a=>!a.x.key.startsWith('new:')).sort((a,b)=>b.x.weekly-a.x.weekly)[0];return top?ideaHtml(top.x,top.name):'';}catch(_){return '';}};
 window.acctPlanNewRegularButtons=function(r){try{css();if(!r||!r.isNew||r.confirmed||actedMap()['new:'+r.key])return '';
  return '<div class="ap-act" style="display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px"><span class="tiny">🆕 New since '+e(day(r.first))+'</span><button type="button" class="fh-link" onclick="acctPlanAct('+ref({key:'new:'+r.key,title:r.name,regular:r,text:'New regular payment: '+r.name,acct:r.acct})+',\'bill\')">📄 Plan it as a bill</button></div>';}catch(_){return '';}};
 /* Wins: what you did about the ideas, and Wednesdays in a row. */
 function winsHtml(){
  const w=AccountPlan.winsSummary(rd(K_WINS,[]));let st=0;try{const c=typeof coachState==='function'?coachState():load('fin_coach_v1',{});st=AccountPlan.streak((c&&c.done&&c.done.payday)||{},todayISO());}catch(_){}
  if(!w.count&&!st)return '';
  const bits=[];if(st)bits.push('🔥 <b>'+st+' Wednesday'+(st>1?'s':'')+' in a row</b>');
  if(w.count)bits.push('🏆 <b>'+w.count+' idea'+(w.count>1?'s':'')+'</b> acted on'+(w.weekly>=1?' · limits worth up to <b>'+money(w.weekly)+' a week</b>':''));
  return '<div class="ap-idea" style="background:var(--t-good,#E3F4EA);border-color:transparent">'+bits.join('<br>')+'</div>';
 }
 /* The small note the Life Hub top bar reads. Only the spending number and the alert keys, worked out here. */
 function publish(){
  try{
   const r=plan(),by={};r.plans.forEach(p=>{by[p.id]=acctRegulars(p.id);});
   const g=AccountPlan.glance(r,trusted()),al=AccountPlan.alerts(r,by),un=AccountPlan.unseen(al,rd(K_SEEN,[]));
   wr(K_GLANCE,{at:new Date().toISOString(),show:glanceOn(),glance:g,alerts:al.map(a=>a.key),unseen:un.map(a=>({key:a.key,text:a.text.replace(/\d{4}-\d{2}-\d{2}/,d=>day(d))}))});
   if((rd('fin_widget_v1',{})||{}).on)loadWidget().then(()=>{try{window.finWidgetAuto(window.FinWidget.note({glance:g,unseen:un,streak:streakNow()}));}catch(_){}}).catch(()=>{});
   return {glance:g,alerts:al,unseen:un};
  }catch(_){return null;}
 }
 function streakNow(){try{const c=typeof coachState==='function'?coachState():load('fin_coach_v1',{});return AccountPlan.streak((c&&c.done&&c.done.payday)||{},todayISO());}catch(_){return 0;}}
 /* The iPhone widget's code loads only when it is used. */
 let widgetP=null;
 function loadWidget(){
  if(window.finWidgetOpen)return Promise.resolve();
  const add=src=>new Promise((ok,no)=>{const sc=document.createElement('script');sc.src=src;sc.onload=ok;sc.onerror=()=>no(new Error('Could not load '+src));document.head.appendChild(sc);});
  return widgetP=widgetP||add('./widget-crypto.js?v=20261213').then(()=>add('./widget.js?v=20261213'));
 }
 window.acctPlanWidget=function(){loadWidget().then(()=>window.finWidgetOpen()).catch(err=>{widgetP=null;try{toastMsg(err.message);}catch(_){}});};
 let pubT=null;const schedule=()=>{clearTimeout(pubT);pubT=setTimeout(publish,700);};
 function markSeen(){try{const p=publish();if(p)wr(K_SEEN,p.alerts.map(a=>a.key));publish();}catch(_){}}
 setTimeout(()=>{try{const orig=window.render;if(typeof orig==='function'&&!orig._ap){const w=function(){const out=orig.apply(this,arguments);schedule();return out;};w._ap=true;window.render=w;}}catch(_){}schedule();},0);
 window.acctPlanPublish=publish;
 window.acctPlanGlanceToggle=function(){wr(K_PREF,{show:!glanceOn()});publish();window.acctPlanOpen();};
 /* One-tap actions. Each one is remembered as a win and the idea rests for 4 weeks. */
 function remember(x,kind){const w=rd(K_WINS,[]);w.push({at:new Date().toISOString(),key:x.key,kind,weekly:kind==='limit'?+x.weekly||0:0,text:x.text});wr(K_WINS,w.slice(-200));const a=actedMap();a[x.key]=todayISO();wr(K_ACTED,a);}
 const plainName=t=>String(t||'').replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u,'');
 window.acctPlanAct=function(i,kind){
  const x=IDEAS[i];if(!x)return;
  try{
   if(kind==='limit'){
    const lim=AccountPlan.limitFor(x.prev,28);
    let sec=BUDGET.find(g=>g.acct===x.acct&&/life|personal|fun|want|spend/i.test(g.sec||''))||BUDGET.find(g=>g.acct===x.acct)||BUDGET.find(g=>(g.items||[]).length);
    if(!sec){toastMsg('Add a budget section first.');return;}
    const have=BUDGET.flatMap(g=>g.items).find(it=>it.category===x.cat);
    if(have){have.mo=lim.mo;have.freq=lim.freq;}else sec.items.push({n:plainName(x.title),mo:lim.mo,freq:lim.freq,category:x.cat});
    saveBudget();remember(x,'limit');toastMsg('🎯 '+plainName(x.title)+' limit: '+money(lim.weekly)+' a week. Change it in Budget.');try{render();}catch(_){}
   }else if(kind==='remind'){
    const items=rd('la_items',[]),src='money-plan:'+x.key;
    if(!items.some(it=>it.source===src&&!it.done)){items.push(AccountPlan.remindItem(x,todayISO(),uid()));wr('la_items',items);}
    try{const f=parent.document.getElementById('f-admin');if(f&&f.getAttribute('src')&&f.offsetParent===null)f.contentWindow.location.reload();}catch(_){}   // Life Admin re-reads its list, so it never saves over the new item
    remember(x,'remind');toastMsg('🔔 Added to Life Admin.');
   }else if(kind==='bill'){
    const r=x.regular;if(!r)return;pendingBill=x;closeSheet();openBill(null,{name:r.name,amount:r.amount,frequency:r.every,anchor:r.next,acct:r.acct,method:'debit',source:'regular',lastSeen:r.last});return;
   }else if(kind==='bills'){
    const words=AccountPlan.tokens(x.title),b=BILLS.find(b=>b.active!==false&&[...AccountPlan.tokens(b.name)].some(w=>words.has(w)));
    closeSheet();if(b){openBill(b.id);const n=String(x.text).match(/to \$([\d.]+)/);setTimeout(()=>{try{if(n)$('bl_amt').value=n[1];}catch(_){}},50);remember(x,'bill');}else go('bills');return;
   }else if(kind==='open'){window.acctPlanOpen(x.acct);return;}
   else if(kind==='goals'){closeSheet();go('save');return;}
  }catch(err){try{toastMsg('That did not work: '+err.message);}catch(_){}return;}
  publish();
  if(document.querySelector('.ck-dots')&&typeof coachRender==='function'){try{coachRender();}catch(_){}}else window.acctPlanOpen(x.acct&&document.querySelector('#sheet .ap-tabs')?x.acct:undefined);
 };
 let pendingBill=null;
 setTimeout(()=>{try{const orig=window.saveBill;if(typeof orig==='function'&&!orig._ap){const w=function(){const n=BILLS.length,out=orig.apply(this,arguments);if(pendingBill&&BILLS.length>n)remember(pendingBill,'bill');pendingBill=null;schedule();return out;};w._ap=true;window.saveBill=w;}}catch(_){}},0);
 function overview(){
  const r=plan(),ev=r.plans.find(p=>p.id==='everyday')||r.plans.find(p=>p.type==='spend');
  let h='<button class="close" onclick="closeSheet()">✕</button><h2>🧭 Money plan</h2><p class="ap-note" style="margin-top:2px">Every dollar has a job. Tap an account to see its jobs and the next 2 weeks.</p>'+caution();
  h+=winsHtml();IDEAS=[];
  if(ev){
   h+='<div class="ap-hero '+ev.status+'"><div class="ap-k">'+e(ev.emoji)+' '+e(ev.name)+' · can spend until '+e(day(ev.nextIn?ev.nextIn.date:r.end))+'</div><div class="ap-big">'+money(ev.spendingMoney)+'</div>'
    +'<p>'+(ev.flexWeekly?'That is your spending money (groceries, fuel and the rest) plus anything spare: about <b>'+money(ev.spendingMoney/ev.daysToIn)+' a day</b>.':'Anything spare after what is booked.')+(ev.status==='short'?'<br>⚠️ It goes <b>'+money(ev.short)+'</b> past its cushion on '+e(day((ev.firstBelow||ev.low).date))+'.':'')+'</p></div>';
  }
  if(typeof openAffordabilityCheck==='function')h+='<button type="button" class="btn ghost" style="margin:0 0 6px" onclick="closeSheet();openAffordabilityCheck()">🛒 Can I afford this?</button>';
  if(r.moves.length)h+='<div class="ap-h">Do this to stay out of the red</div>'+r.moves.map(moveHtml).join('');
  try{const fl=r.plans.map(p=>acctFlows(p.id)),sum={in:0,out:0},ins=[],outs=[];
   // across all accounts, money moved between your own accounts is left out, so only real money in and out shows
   const merge=(list,arr)=>list.forEach(x=>{if(x.key==='transfers')return;const y=arr.find(z=>z.key===x.key);if(y)y.amount+=x.amount;else arr.push({...x});});
   fl.forEach(f=>{merge(f.in,ins);merge(f.out,outs);});
   const tIn=ins.reduce((s,x)=>s+x.amount,0),tOut=outs.reduce((s,x)=>s+x.amount,0);
   if(tIn+tOut>0)h+='<div class="ap-h">Last 4 weeks · all accounts</div>'+flowHtml({in:ins,out:outs,totalIn:tIn,totalOut:tOut,net:tIn-tOut,prevIn:0,prevOut:0}).replace(/<p class="ap-note">[\s\S]*<\/p>$/,'<p class="ap-note">'+(tIn>=tOut?'✅ <b>'+money(tIn-tOut)+'</b> more came in than went out.':'⚠️ <b>'+money(tOut-tIn)+'</b> more went out than came in.')+' Moves between your own accounts are left out.</p>');
   const all=[];r.plans.forEach(p=>acctIdeas(p).forEach(x=>all.push({x,name:p.name})));
   const news=all.filter(a=>a.x.key.startsWith('new:'));
   if(news.length)h+='<p class="ap-note">🆕 <b>'+news.length+' new regular payment'+(news.length>1?'s':'')+'</b> noticed. Tap the account to plan or dismiss '+(news.length>1?'them':'it')+'.</p>';
   const top=all.filter(a=>!a.x.key.startsWith('new:')).sort((a,b)=>b.x.weekly-a.x.weekly).slice(0,4);
   if(top.length)h+='<div class="ap-h">💡 Ideas to do better</div>'+top.map(a=>ideaHtml(a.x,a.name)).join('');
  }catch(_){}
  h+='<div class="ap-h">Your accounts</div>'+r.plans.map(p=>'<button type="button" class="ap-acct" onclick="acctPlanOpen(\''+e(p.id)+'\')"><span class="ap-e">'+e(p.emoji)+'</span><span><b>'+e(p.name)+' · '+money(p.balance)+'</b><small>'+(p.type==='save'&&p.saved.length?money(p.assigned)+' has a job · '+(p.unassigned>=0?money(p.unassigned)+' not given a job yet':'⚠️ '+money(-p.unassigned)+' missing'):'Needs '+money(p.neededNow)+' before '+e(p.nextIn?day(p.nextIn.date):'2 weeks'))+'</small></span>'+chip(p)+'</button>').join('');
  if(r.assumed.length)h+='<p class="ap-note">💰 '+e(r.assumed.join(' and '))+'’s pay is not in your records yet, so it is counted as landing in Everyday each Wednesday.</p>';
  if(r.noPay)h+='<p class="ap-note">💰 No pay is set up, so Everyday looks shorter than it is. Add your pay in Income.</p>';
  h+='<button type="button" class="btn ghost" style="margin:10px 0 4px" onclick="acctPlanWidget()">📱 iPhone home screen widget</button>';
  h+='<p class="ap-note">💰 Spending money on the Life Hub top bar: <b>'+(glanceOn()?'on':'off')+'</b> · <a href="#" onclick="acctPlanGlanceToggle();return false">'+(glanceOn()?'Hide it':'Show it')+'</a></p>';
  h+='<p class="ap-note">Free = the lowest the account gets in the next 14 days, minus its cushion. Planned transfers are counted on pay day. Nothing here moves money.</p>';
  $('sheet').innerHTML=h;openSheet();markSeen();
 }
 function detail(id){
  const r=last&&last.today===todayISO()?last:plan(),p=r.plans.find(x=>x.id===id);if(!p)return overview();IDEAS=[];
  const tabs='<div class="ap-tabs">'+r.plans.map(x=>'<button type="button" class="'+(x.id===id?'on':'')+'" onclick="acctPlanOpen(\''+e(x.id)+'\')">'+e(x.emoji)+' '+e(x.name)+'</button>').join('')+'</div>';
  const later=Math.max(0,p.balance-p.neededNow-p.buffer-Math.max(0,p.free)),pos=Math.max(1,p.balance,p.neededNow+p.buffer+Math.max(0,p.free)+later);
  const seg=(v,c)=>v>0?'<i style="width:'+(v/pos*100).toFixed(1)+'%;background:'+c+'"></i>':'';
  let h='<button class="close" onclick="closeSheet()">✕</button><button type="button" class="fh-link" style="margin:0 0 6px" onclick="acctPlanOpen()">‹ Money plan</button>'+tabs+'<h2>'+e(p.emoji)+' '+e(p.name)+'</h2>'+caution()
   +'<div class="ap-hero '+p.status+'"><div class="ap-k">In the account now</div><div class="ap-big">'+money(p.balance)+'</div><p>'+(p.status==='short'?'⚠️ <b>'+money(p.short)+' short.</b> It dips '+(p.firstNegative?'below $0 on <b>'+e(day(p.firstNegative.date))+'</b>':'under its cushion on <b>'+e(day((p.firstBelow||p.low).date))+'</b>')+'.':'✅ <b>'+money(p.free)+' free</b> after everything booked for the next 2 weeks.')+'</p></div>'
   +'<div class="ap-bar">'+seg(Math.min(p.neededNow,Math.max(0,p.balance)),'#E8927C')+seg(later,'#C9A7D8')+seg(Math.min(p.buffer,Math.max(0,p.balance-p.neededNow-later)),'#E0A43A')+seg(Math.max(0,p.free),'#5FB389')+'</div>'
   +'<div class="ap-legend"><span style="--c:#E8927C">Needed before '+e(p.nextIn?day(p.nextIn.date):'2 weeks')+' '+money(p.neededNow)+'</span>'+(later?'<span style="--c:#C9A7D8">Needed after that '+money(later)+'</span>':'')+(p.buffer?'<span style="--c:#E0A43A">Cushion '+money(p.buffer)+'</span>':'')+'<span style="--c:#5FB389">Free '+money(Math.max(0,p.free))+'</span></div>';
  if(p.flexWeekly)h+='<p class="ap-note">🛒 Spending money until '+e(p.nextIn?day(p.nextIn.date):'2 weeks')+': <b>'+money(p.spendingMoney)+'</b>, about <b>'+money(p.spendingMoney/p.daysToIn)+' a day</b>.</p>';
  try{h+='<div class="ap-h">Last 4 weeks · in and out</div>'+flowHtml(acctFlows(p.id));}catch(_){}
  h+='<div class="ap-h">Next 2 weeks</div>'+chart(p)+'<p class="ap-note">Lowest: <b>'+money(p.low.balance)+'</b> on '+e(day(p.low.date))+(p.buffer?' · dashed line = cushion '+money(p.buffer):'')+'</p>';
  const moves=r.moves.filter(m=>m.to===id||m.from===id);if(moves.length)h+=moves.map(moveHtml).join('');
  const ev=p.events.slice(0,16);
  h+='<div class="ap-h">Coming up</div>'+(ev.length?ev.map(x=>'<div class="ap-row"><span>'+e(x.label)+'<small>'+e(day(x.date))+'</small></span><b class="'+(x.amount>0?'ap-in':'')+'">'+(x.amount>0?'+':'−')+money(Math.abs(x.amount))+'</b></div>').join(''):'<p class="ap-note">Nothing booked in the next 2 weeks.</p>')
   +(p.flexWeekly?'<div class="ap-row"><span>🛒 Spent as you go<small>about '+money(p.flexWeekly)+' a week from the budget</small></span><b>−'+money(p.days.reduce((s,d)=>s+d.flex,0))+'</b></div>':'');
  try{const news=acctRegulars(p.id).filter(x=>x.isNew&&!x.confirmed&&!actedMap()['new:'+x.key]);
   if(news.length)h+='<div class="ap-h">🆕 New regular money out</div>'+news.map(x=>regularHtml(x,p.id)).join('')+'<p class="ap-note">Payments to the same place on a steady rhythm. Plan them so they are counted before they happen.</p>';
   const ideas=acctIdeas(p).filter(x=>!x.key.startsWith('new:'));
   h+='<div class="ap-h">💡 Ideas to do better</div>'+(ideas.length?ideas.slice(0,5).map(x=>ideaHtml(x)).join(''):'<p class="ap-note">✅ Nothing to trim here right now.</p>');
  }catch(_){}
  if(p.jobs.length||!p.saved.length)h+='<div class="ap-h">Everything this account is for</div>'+(p.jobs.length?p.jobs.map(j=>'<div class="ap-row"><span>'+e(j.name)+'<small>'+(j.kind==='spend'?'Spent as you go':j.kind==='saving'?'Set aside here':j.kind==='funding'?'Fills another account'+(j.next?' · next '+e(day(j.next)):''):j.next?(j.kind==='loan'?'Repayment · ':'')+'Next: '+e(day(j.next))+(j.billAmount?' · '+money(j.billAmount):''):j.kind==='loan'?'Loan repayment':'No due date yet · add it in Bills')+(j.notInBudget?' · not in your budget':'')+'</small></span><b>'+money(j.weekly)+'/wk</b></div>').join(''):'<p class="ap-note">No budget lines or bills point at this account yet.</p>');
  h+='<div class="ap-row"><span><b>Comes in</b><small>pay and planned transfers</small></span><b class="ap-in">'+money(p.inWeekly)+'/wk</b></div><div class="ap-row"><span><b>Goes out</b><small>budget + transfers to your other accounts</small></span><b>'+money(p.outWeekly)+'/wk</b></div>'
   +'<p class="ap-note">'+(p.gapWeekly>=-1?'✅ What comes in covers what this account is for.':'⚠️ About <b>'+money(-p.gapWeekly)+' a week</b> more goes out than comes in. Raise the transfer in, or trim a line here.')+'</p>';
  if(p.saved.length)h+='<div class="ap-h">Money with a job</div>'+p.saved.map(s=>'<div class="ap-row"><span>'+e(s.emoji)+' '+e(s.name)+(s.target?'<small>of '+money(s.target)+'</small>':'')+'</span><b>'+money(s.saved)+'</b></div>').join('')
   +'<p class="ap-note">'+(p.unassigned>=0?'✅ All of it is really here, and <b>'+money(p.unassigned)+'</b> has no job yet.':'⚠️ These say <b>'+money(p.assigned)+'</b>, but the account has <b>'+money(p.balance)+'</b>. <b>'+money(-p.unassigned)+'</b> was used for something else: put it back first.')+'</p>';
  h+='<button type="button" class="btn ghost" style="margin-top:12px" onclick="closeSheet();openAcct(\''+e(p.id)+'\')">See its payments ›</button>';
  $('sheet').innerHTML=h;openSheet();
 }
 window.acctPlanOpen=function(id){try{if(id)detail(id);else overview();}catch(err){try{toastMsg('The money plan could not open: '+err.message);}catch(_){}}};
 window.acctPlanRegular=async function(key,yes,id){try{await rememberRegular(key,yes);}catch(_){}window.acctPlanOpen(id);};
 window.acctPlanBill=function(prefill){try{closeSheet();openBill(null,prefill);}catch(err){try{toastMsg('Could not open Bills: '+err.message);}catch(_){}}};
 window.acctPlanData=function(){try{return plan();}catch(_){return null;}};
})();

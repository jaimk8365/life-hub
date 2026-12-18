import {readFileSync,existsSync} from 'node:fs';
// Finance redesign phases 3 to 9: wires finance/phase-glue.js and the new modules into Jaimi's Finance page.
// Each phase is its own idempotent step with its own marker. Tests replay the whole chain after the Ocean and redesign patches.
const V='20261018-phases1';
const must=(cond,msg)=>{if(!cond)throw new Error('Phases patch: '+msg)};
const once=(s,a,b,label)=>{if(s.includes(b))return s;must(s.includes(a),label+' anchor');return s.replace(a,b);};
const bump=t=>t.replace(/(profiles|meaning|coach|coach-ui|fix-numbers|goals-funds|autopilot|money-moves|files-inbox|pip|game|swap|phase-glue|autopilot|money-moves|goals-funds|files-inbox|pip|game|swap)\.(js|css)\?v=[^"']+/g,'$1.$2?v='+V);

function phase3(s){
  const head='<script src="../finance/home-redesign.js?v=20261018-redesign1"></script>';
  must(/home-redesign\.js\?v=[^"']+"><\/script>/.test(s),'head');
  if(!s.includes('<!-- Finance phases v1 -->')){
    s=s.replace(/(<script src="\.\.\/finance\/home-redesign\.js\?v=[^"']+"><\/script>)/,'$1\n<!-- Finance phases v1 -->\n<script src="../finance/profiles.js?v='+V+'"></script>\n<script src="../finance/phase-glue.js?v='+V+'"></script>');
  }
  s=once(s,'<div class="avatar" title="Jaimi Kyte">JK</div>','<button type="button" class="avatar" id="finProfileBtn" onclick="openProfilePicker()" aria-label="Switch profile" title="Switch profile" style="border:0;cursor:pointer">JK</button>','avatar');
  s=once(s,'function go(v,btn){ route.view=v;','function go(v,btn){ v=finGuardView(v);route.view=v;','go');
  s=once(s,'function goSave(sv,btn){ route.saveTab=sv;finNavSync();','function goSave(sv,btn){ sv=finGuardSave(sv);route.saveTab=sv;finNavSync();','goSave');
  s=once(s,"function renderToday(){ $('today').innerHTML=finHome()+","function renderToday(){ if(finIsMatt()){$('today').innerHTML=finHome();finAddHelp();return;} $('today').innerHTML=finHome()+",'renderToday');
  s=once(s,'function renderSaveTab(){ ','function renderSaveTab(){ if(finIsMatt()){const sv=finGuardSave(route.saveTab);route.saveTab=sv;$(sv).innerHTML=finMattSaveHtml(sv);return;} ','renderSaveTab');
  s=once(s,'FinHome.homeHtml(finHomeData())','FinHome.homeHtml(finProfileData(finHomeData()))','finHome');
  s=once(s,"function finNavSync(){\n  try{finNavInit();","function finNavSync(){\n  try{finNavInit();if(typeof finProfileStyle==='function')finProfileStyle();",'navSync');
  s=once(s,"document.body.insertAdjacentHTML('afterbegin',FinHome.navHtml());","document.body.insertAdjacentHTML('afterbegin',FinHome.navHtml(FIN_PROFILE).replace('<nav ','<nav data-profile=\"'+FIN_PROFILE+'\" '));",'navInit');
  s=once(s,"FinHome.everythingHtml()","FinHome.everythingHtml(FIN_PROFILE)",'more');
  if(!s.includes("else if(k==='pip'&&finIsMatt()){"))s=once(s,"  else if(k==='pip'){\n","  else if(k==='pip'&&finIsMatt()){\n    $('sheet').innerHTML='<button class=\"close\" onclick=\"closeSheet()\">✕</button><h2>🍊 Ask Pip</h2><div class=\"sub\">Pip\\'s chat is coming soon.</div><button class=\"btn ghost\" style=\"margin-top:12px\" onclick=\"closeSheet();openFinanceHelp()\">📖 Money guide</button>';openSheet();\n  }\n  else if(k==='pip'){\n",'pip');
  return s;
}
/* If finance/phase-glue.js ever fails to load (a dropped connection), the page must still work like the old Overview. */
function fallbacks(s){
  const marker='/* PHASES FALLBACK */';
  if(s.includes(marker))return s;
  const stub=marker+`
if(typeof finIsMatt!=='function'){var finIsMatt=()=>false;}
if(typeof finGuardView!=='function'){var finGuardView=v=>v;}
if(typeof finGuardSave!=='function'){var finGuardSave=v=>v;}
if(typeof finProfileData!=='function'){var finProfileData=d=>d;}
if(typeof finMattSaveHtml!=='function'){var finMattSaveHtml=()=>'';}
if(typeof finFundsTop!=='function'){var finFundsTop=()=>'';}
if(typeof finGoalsExtra!=='function'){var finGoalsExtra=()=>{};}
if(typeof finAct!=='function'){var finAct=()=>{};}
if(typeof openProfilePicker!=='function'){var openProfilePicker=()=>{try{toastMsg('Reload the page to switch profile.');}catch(e){}};}
`;
  const at='function openWealthSettings()';
  must(s.includes(at),'fallback anchor');
  return s.replace(at,stub+at);
}
function fallbackHome(s){
  const marker='/* PHASES FALLBACK 2 */';
  if(s.includes(marker))return s;
  const at='/* FINANCE REDESIGN v1 */';
  must(s.includes(at),'fallback2 anchor');
  return s.replace(at,marker+"\nif(typeof FinHome==='undefined'){var FinHome={hooks:{},navHtml:()=>'',everythingHtml:()=>'',homeHtml:()=>'',activeTab:()=>'home',genericHelp:t=>[t,''],help(){},tab(){},open(){},act(){},SECTIONS:[]};}\n"+at);
}
/* Home needs to know which account a personal goal or fund sits in, so Matt's profile can apply the partner rule. */
function homeDataFix(s){
  s=s.replace("saved:goalSaved(g),target:+g.target||0}));\n  const funds=","saved:goalSaved(g),target:+g.target||0,personal:true,acct:g.acct}));\n  const funds=");
  s=s.replace("saved:+f.saved||0,target:+f.annual||0})).slice(0,4);","saved:+f.saved||0,target:+f.annual||0,acct:f.acct}));");
  s=s.replace("goals:shared.concat(own).slice(0,4),funds,","goals:shared.concat(own),funds,");
  return s;
}
function fallbackProfile(s){
  const marker='/* PHASES FALLBACK 3 */';
  if(s.includes(marker))return s;
  const at='/* FINANCE REDESIGN v1 */';
  must(s.includes(at),'fallback3 anchor');
  return s.replace(at,marker+"\nif(typeof FIN_PROFILE==='undefined'){var FIN_PROFILE='jaimi';}\n"+at);
}
/* Personal settings (names, which accounts are shared, goals and amounts) live in src/finance-redesign/fin-config.json, which is never committed.
   They are written into the encrypted page only, so none of it is in the public files. */
const CONFIG_FILE=new URL('../src/finance-redesign/fin-config.json',import.meta.url);
function injectConfig(s){
  const start='/* FIN_CONFIG START */',end='/* FIN_CONFIG END */';
  if(!existsSync(CONFIG_FILE)){
    must(s.includes(start),'src/finance-redesign/fin-config.json is missing and the page has no config yet');
    return s;
  }
  const json=JSON.stringify(JSON.parse(readFileSync(CONFIG_FILE,'utf8'))).replace(/</g,'\\u003c');
  const block='<script>'+start+'window.FIN_CONFIG='+json+';'+end+'</script>';
  if(s.includes(start)){
    const a=s.lastIndexOf('<script>',s.indexOf(start)),b=s.indexOf('</script>',s.indexOf(end))+'</script>'.length;
    must(a>=0&&b>a,'config block');
    return s.slice(0,a)+block+s.slice(b);
  }
  const at='<!-- Finance redesign v1 -->';
  must(s.includes(at),'config anchor');
  return s.replace(at,block+'\n'+at);
}
function phase4(s){
  s=once(s,'<script src="../finance/profiles.js?v='+V+'"></script>','<script src="../finance/profiles.js?v='+V+'"></script>\n<script src="../finance/goals-funds.js?v='+V+'"></script>','p4 head');
  s=once(s,"function renderSharedGoals(){","function renderSharedGoals(){renderSharedGoalsBase();finGoalsExtra();}\nfunction renderSharedGoalsBase(){",'shared goals');
  s=once(s,"  $('funds').innerHTML=html;","  $('funds').innerHTML=finFundsTop()+html;",'funds');
  s=once(s,"if(typeof finProfileStyle==='function')finProfileStyle();","if(typeof finProfileStyle==='function')finProfileStyle();if(typeof finSeedGoalsFunds==='function')finSeedGoalsFunds();",'seed');
  return s;
}
function phase6(s){
  s=once(s,'<script src="../finance/autopilot.js?v='+V+'"></script>','<script src="../finance/autopilot.js?v='+V+'"></script>\n<script src="../finance/money-moves.js?v='+V+'"></script>','p6 head');
  return s;
}
function phase7(s){
  s=once(s,'<script src="../finance/money-moves.js?v='+V+'"></script>','<script src="../finance/money-moves.js?v='+V+'"></script>\n<script src="../finance/files-inbox.js?v='+V+'"></script>','p7 head');
  return s;
}
function phase8(s){
  s=once(s,'<script src="../finance/files-inbox.js?v='+V+'"></script>','<script src="../finance/files-inbox.js?v='+V+'"></script>\n<script src="../finance/pip.js?v='+V+'"></script>','p8 head');
  s=once(s,"  else if(k==='pip'){\n","  else if(k==='pip'&&typeof finOpenPip==='function'){finOpenPip();}\n  else if(k==='pip'){\n",'pip tab');
  s=once(s,"if(typeof finAutopilotRun==='function')finAutopilotRun();","if(typeof finAutopilotRun==='function')finAutopilotRun();if(typeof finPipRefresh==='function')finPipRefresh();",'pip refresh');
  return s;
}
function phase9(s){
  s=once(s,'<script src="../finance/pip.js?v='+V+'"></script>','<script src="../finance/pip.js?v='+V+'"></script>\n<script src="../finance/game.js?v='+V+'"></script>','p9 head');
  s=once(s,"if(typeof finPipRefresh==='function')finPipRefresh();","if(typeof finPipRefresh==='function')finPipRefresh();if(typeof finGameTick==='function')finGameTick();",'game tick');
  return s;
}
function phase10(s){
  s=once(s,'<script src="../finance/game.js?v='+V+'"></script>','<script src="../finance/game.js?v='+V+'"></script>\n<script src="../finance/swap.js?v='+V+'"></script>','swap head');
  return s;
}
/* Simpler Home: the old overview cards sit under one heading, and the feed keeps itself fresh while the app is open. */
function simplify(s){
  s=once(s,"if(typeof finGameTick==='function')finGameTick();","if(typeof finGameTick==='function')finGameTick();if(typeof finStartAutoSync==='function')finStartAutoSync();",'auto sync');
  const a="$('today').innerHTML=finHome()+cycleHeader()+cycleAlertsCard()+householdDashboard()+sharingStatusFooter()+`<details class=\"bsec\"><summary>All balances and planning details</summary>";
  const b="$('today').innerHTML=finHome()+cycleAlertsCard()+`<details class=\"bsec\"><summary>More overview details</summary><div class=\"body\">`+cycleHeader()+householdDashboard()+sharingStatusFooter()+`</div></details><details class=\"bsec\"><summary>All balances and planning details</summary>";
  return once(s,a,b,'fold');
}
/* One plain sentence at the top of every screen. */
function explain(s){
  s=once(s,"[route.view])();\n}\nfunction updateNotifBadge","[route.view])();finExplain();\n}\nfunction updateNotifBadge",'explain hook');
  const marker='/* PHASES FALLBACK 4 */';
  if(!s.includes(marker)){const at='/* FINANCE REDESIGN v1 */';must(s.includes(at),'fallback4 anchor');s=s.replace(at,marker+"\nif(typeof finExplain!=='function'){var finExplain=()=>{};}\n"+at);}
  return s;
}
/* Plain-English "what this means" summaries. */
function meaningHead(s){
  const a='<script src="../finance/swap.js?v='+V+'"></script>';
  return once(s,a,a+'\n<script src="../finance/meaning.js?v='+V+'"></script>','meaning head');
}
/* Fix my numbers: sort Miscellaneous and match accounts to the bank. */
function fixHead(s){
  const a='<script src="../finance/coach-ui.js?v='+V+'"></script>';
  return once(s,a,a+'\n<script src="../finance/fix-numbers.js?v='+V+'"></script>','fix head');
}
/* Money Coach: engine and the daily check-in screens. */
function coachHead(s){
  const a='<script src="../finance/meaning.js?v='+V+'"></script>';
  return once(s,a,a+'\n<script src="../finance/coach.js?v='+V+'"></script>\n<script src="../finance/coach-ui.js?v='+V+'"></script>','coach head');
}
function phase5(s){
  s=once(s,'<script src="../finance/goals-funds.js?v='+V+'"></script>','<script src="../finance/goals-funds.js?v='+V+'"></script>\n<script src="../finance/autopilot.js?v='+V+'"></script>','p5 head');
  s=once(s,"if(typeof finSeedGoalsFunds==='function')finSeedGoalsFunds();","if(typeof finSeedGoalsFunds==='function')finSeedGoalsFunds();if(typeof finAutopilotRun==='function')finAutopilotRun();",'ap run');
  s=once(s,"else if(a==='search')openAcctSearch();};","else if(a==='search')openAcctSearch();else finAct(a);};",'act');
  return s;
}
/* Your own categories, one per sinking fund, new built-ins, and payment notes (finance/categories.js). */
function catsPatch(s){
  const fx='<script src="../finance/fix-numbers.js?v='+V+'"></script>';
  s=once(s,fx,fx+'\n<script src="../finance/categories.js?v=20261104"></script>','cats head');
  s=once(s,"\nconst catOf=(id)=>","\nFinCats.sync(CATS,CUSTOM_CATS,[]);\nconst catOf=(id)=>",'cats sync');
  s=once(s,"let FUNDS=load(K_FUNDS,[]);      // sinking funds","let FUNDS=load(K_FUNDS,[]);FinCats.sync(CATS,CUSTOM_CATS,FUNDS);      // sinking funds",'cats funds');
  s=once(s,"function render(){ finNavSync();","function render(){ FinCats.sync(CATS,CUSTOM_CATS,FUNDS);finNavSync();",'cats render');
  s=once(s,"<div class=\"tm\">${fmtDate(t.date)} · ${esc(c.n)}</div></div>","<div class=\"tm\">${fmtDate(t.date)} · ${esc(c.n)}</div>${t.userNote?`<div class=\"tm tnote\">📝 ${esc(t.userNote)}</div>`:''}</div>",'note acct list');
  s=once(s,"<div class=\"tm\">${fmtDate(t.date)} · ${a?a.name:''}</div></div>","<div class=\"tm\">${fmtDate(t.date)} · ${a?a.name:''}</div>${t.userNote?`<div class=\"tm tnote\">📝 ${esc(t.userNote)}</div>`:''}</div>",'note cat list');
  s=once(s,"<div class=\"catgrid\" id=\"e_cats\"></div></div>","<div class=\"catgrid\" id=\"e_cats\"></div><div class=\"cn-host\" id=\"cn_edit\"></div></div>",'edit host');
  s=once(s,"<div class=\"field\"><label>Note</label><input id=\"e_note\" type=\"text\" value=\"${esc(t.note||'')}\"></div>","<div class=\"field\"><label>Description</label><input id=\"e_note\" type=\"text\" value=\"${esc(t.note||'')}\"></div>\n    <div class=\"field\"><label>📝 Your note · what was this?</label><textarea id=\"e_unote\" maxlength=\"200\" rows=\"2\" placeholder=\"e.g. school shoes + phone case\">${esc(t.userNote||'')}</textarea></div>",'edit note');
  s=once(s,"${esc(c.n)}</button>`).join(''); }\nasync function saveEdit","${esc(c.n)}</button>`).join('')+`<button type=\"button\" onclick=\"catNewShow('edit')\"><span class=\"ce\">＋</span>New category</button>`; }\nasync function saveEdit",'edit new cat');
  s=once(s,"cat:edit.cat,note:($('e_note').value||'').trim(),date};","cat:edit.cat,note:($('e_note').value||'').trim(),date};{const un=String(($('e_unote')||{}).value||'').trim().slice(0,200);if(un)next.userNote=un;else delete next.userNote;}",'edit save note');
  s=once(s,"<div class=\"icon-library\">${CATEGORY_ICONS.map(x=>`<button class=\"icon-choice ${x===selectedCategoryIcon?'on':''}\" onclick=\"selectedCategoryIcon='${x}';document.querySelectorAll('.icon-choice').forEach(b=>b.classList.toggle('on',b.textContent==='${x}'))\">${x}</button>`).join('')}</div>","${catEmojiPicker(selectedCategoryIcon)}",'budget emoji');
  return s;
}
/* Auto-sort payments with a "how sure" level, and goal money from a bank account (finance/auto-sort.js, finance/goal-money.js). */
function autoSortPatch(s){
  const cats='<script src="../finance/categories.js?v=20261104"></script>';
  s=once(s,cats,cats+'\n<script src="../finance/auto-sort.js?v=20261105"></script>\n<script src="../finance/goal-money.js?v=20261105"></script>','autosort head');
  s=once(s,"function openSharedGoalPayment(id){","function openSharedGoalPayment(id){if(typeof goalMoneyOpen==='function')return goalMoneyOpen('shared',id);",'goal money shared');
  s=once(s,"+(id==='bills'?BILL_ALLOC.reduce((sum,b)=>sum+(+b.allocated||0),0):0);}","+(id==='bills'?BILL_ALLOC.reduce((sum,b)=>sum+(+b.allocated||0),0):0)+(typeof goalMoneyReserved==='function'?goalMoneyReserved(id):0);}",'goal money reserved');
  s=once(s,"  if(persist)reconcileObligations();\n  pendingImport=null;","  if(persist){reconcileObligations();try{if(typeof finApplyCatRules==='function')await finApplyCatRules();}catch(e){}}\n  pendingImport=null;",'autosort csv');
  return s;
}
/* Priorities in every check-in, and pinned goals on Home (finance/priorities.js, finance/goal-pins.js). */
function prioPatch(s){
  const gm='<script src="../finance/goal-money.js?v=20261105"></script>';
  s=once(s,gm,gm+'\n<script src="../finance/priorities.js?v=20261105"></script>\n<script src="../finance/goal-pins.js?v=20261105"></script>','prio head');
  s=once(s,"function openUpcomingOneoffs(){","function openUpcomingOneoffs(){if(typeof prioListOpen==='function')return prioListOpen();",'prio list');
  s=once(s,"  if(OBLREVIEW.length) items.push(","  try{if(typeof prioBellItems==='function')prioBellItems().forEach(i=>items.push(i));}catch(e){}\n  if(OBLREVIEW.length) items.push(",'prio bell');
  s=once(s,"<button class=\"btn ghost\" style=\"flex:1;padding:9px;color:var(--good)\" onclick=\"markSharedGoalComplete('${g.id}')\">✓ Complete</button></div></div>`;}","<button class=\"btn ghost\" style=\"flex:1;padding:9px;color:var(--good)\" onclick=\"markSharedGoalComplete('${g.id}')\">✓ Complete</button></div>${typeof gpPinBtn==='function'?gpPinBtn('shared:'+g.id):''}</div>`;}",'pin shared card');
  return s;
}
/* Money plan: every dollar a job per account, and the next 14 days (finance/account-plan.js). */
function planPatch(s){
  const pins='<script src="../finance/goal-pins.js?v=20261105"></script>';
  s=once(s,pins,pins+'\n<script src="../finance/account-plan.js?v=20261119"></script>','plan head');
  const plan='<script src="../finance/account-plan.js?v=20261119"></script>';
  s=once(s,plan,plan+'\n<script src="../finance/cat-sections.js?v=20261119"></script>','sections head');
  const secs='<script src="../finance/cat-sections.js?v=20261119"></script>';
  s=once(s,secs,secs+'\n<script src="../finance/csv-check.js?v=20261119"></script>','csv head');
  const csvTag='<script src="../finance/csv-check.js?v=20261119"></script>';
  s=once(s,csvTag,csvTag+'\n<script src="../finance/cat-memory.js?v=20261120"></script>','memory head');
  const memTag='<script src="../finance/cat-memory.js?v=20261120"></script>';
  s=once(s,memTag,memTag+'\n<script src="../finance/fund-updates.js?v=20261121"></script>','fund updates head');
  const fuTag='<script src="../finance/fund-updates.js?v=20261121"></script>';
  return once(s,fuTag,fuTag+'\n<script src="../finance/income.js?v=20261123"></script>\n<script src="../finance/mindful.js?v=20261123"></script>','income head');
}
/* Editing a bank-feed payment's date, amount or account keeps your change: the next sync honours these overrides. */
function overridePatch(s){
  const old="    else if(t.pocketsmithId){next.categoryOverride=true;next.noteOverride=true;}\n";
  const neu="    else if(t.pocketsmithId){next.categoryOverride=true;next.noteOverride=true;\n      // your own date, amount or account stays yours: the next bank sync does not put the feed's back\n      if(next.date!==t.date)next.dateOverride=true;if(+next.amount!==+t.amount)next.amountOverride=true;if(next.acct!==t.acct)next.acctOverride=true;}\n";
  return once(s,old,neu,'edit overrides');
}
/* 14 Dec 2026: Buy now pay later & loans tracker, and "changed on two devices" picks. */
function debtSyncPatch(s){
  const ps='<script src="../partner-sync.js"></script>';
  return once(s,ps,'<script src="../finance/debt-plans.js?v=20261214"></script>\n<script src="../finance/sync-advice.js?v=20261214"></script>\n'+ps,'debt and sync scripts');
}
/* 15 Dec 2026: account buckets, how each bill is paid, budget vs actual any period. */
function bucketsPatch(s){
  const dp='<script src="../finance/debt-plans.js?v=20261214"></script>';
  return once(s,dp,'<script src="../finance/buckets.js?v=20261215"></script>\n'+dp,'buckets script');
}
/* 15 Dec 2026: allocated money keeps itself up to date (top-ups, dips, alerts, J and M spending money). */
function fundLedgerPatch(s){
  const bk='<script src="../finance/buckets.js?v=20261215"></script>';
  return once(s,bk,'<script src="../finance/fund-ledger.js?v=20261215"></script>\n'+bk,'fund ledger script');
}
/* 15 Dec 2026: find a payment, receipts on payments, save to trackers or Life Admin. */
function txnSearchPatch(s){
  const fl='<script src="../finance/fund-ledger.js?v=20261215"></script>';
  return once(s,fl,'<script src="../finance/txn-search.js?v=20261215"></script>\n'+fl,'txn search script');
}
/* 15 Dec 2026: split a payment; investing and super trackers. */
function splitInvestPatch(s){
  const ts='<script src="../finance/txn-search.js?v=20261215"></script>';
  return once(s,ts,'<script src="../finance/split.js?v=20261215"></script>\n<script src="../finance/investing.js?v=20261215"></script>\n'+ts,'split and investing scripts');
}
/* 15 Dec 2026: Wealth snapshot and the Wealth position card. */
function wealthPatch(s){
  const sp='<script src="../finance/split.js?v=20261215"></script>';
  return once(s,sp,'<script src="../finance/wealth-pub.js?v=20261215"></script>\n'+sp,'wealth script');
}
/* 18 Dec 2026: calm Money home. */
function calmPatch(s){
  const wp='<script src="../finance/wealth-pub.js?v=20261215"></script>';
  return once(s,wp,'<script src="../finance/calm-home.js?v=20261218"></script>\n'+wp,'calm home script');
}
export function patchPhasesFinance(source){
  let s=source;
  s=phase3(s);
  s=injectConfig(s);
  s=phase4(s);
  s=fallbacks(s);
  s=fallbackHome(s);
  s=fallbackProfile(s);
  s=homeDataFix(s);
  s=phase5(s);
  s=phase6(s);
  s=phase7(s);
  s=phase8(s);
  s=phase9(s);
  s=phase10(s);
  s=simplify(s);
  s=explain(s);
  s=meaningHead(s);
  s=coachHead(s);
  s=fixHead(s);
  s=catsPatch(s);
  s=autoSortPatch(s);
  s=prioPatch(s);
  s=planPatch(s);
  s=overridePatch(s);
  s=debtSyncPatch(s);
  s=bucketsPatch(s);
  s=fundLedgerPatch(s);
  s=txnSearchPatch(s);
  s=splitInvestPatch(s);
  s=wealthPatch(s);
  s=calmPatch(s);
  return bump(s);
}

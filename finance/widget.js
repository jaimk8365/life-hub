/* iPhone home screen widget: your spending money until pay day, on the home screen, without opening anything.
   How it works, all free and with no new accounts:
   - Finance encrypts a tiny note (spending money, until when, colour, how many new things) with a key made on this
     device (AES-256-GCM, WebCrypto) and saves it in a secret Gist of its own on your GitHub (never your sync Gist).
   - The free Scriptable app shows it as a widget. The script you copy has the key in it, so only your phone can read it.
   Loaded only once the widget is switched on (account-plan.js loads it). Pure parts are tested in tests/money-nudges.test.mjs. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FinWidget=Object.assign(root.FinWidget||{},api);})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const FILE='lifehub-widget.enc.json',OPEN_URL='https://jaimk8365.github.io/life-hub/?tab=money';
 /* What goes in the note: numbers and short words only. */
 function note(o){
  const g=o&&o.glance;if(!g)return null;
  return {at:o.at||new Date().toISOString(),safe:Math.round(+g.safe||0),daily:Math.round(+g.daily||0),until:g.until||null,status:g.status||'ok',trusted:g.trusted!==false,
   account:String(g.account||'Everyday').slice(0,24),alerts:(o.unseen||[]).length,first:o.unseen&&o.unseen[0]?String(o.unseen[0].text).slice(0,60):'',streak:+o.streak||0};
 }
 /* Push only when the note changed, or every 6 hours so the widget can show it is fresh; never more than every 5 minutes. */
 function due(n,last,now){
  if(!n)return false;const sig=JSON.stringify({...n,at:0});
  if(!last||!last.sig)return true;
  const since=now-Date.parse(last.at||0);
  if(since<5*60000)return false;
  return sig!==last.sig||since>6*3600000;
 }
 const sigOf=n=>JSON.stringify({...n,at:0});
 /* The Scriptable script, with this Gist and key in it. cryptoSource = WidgetCrypto.source. */
 function script(o){
  const raw='https://gist.githubusercontent.com/'+o.owner+'/'+o.gist+'/raw/'+FILE;
  return `// Life Hub · Spending money widget for Scriptable (free app, no sign-up).
// Made by your Life Hub Money plan. It only reads an encrypted note; the key below unlocks it, so keep this script to yourself.
const RAW=${JSON.stringify(raw)},KEY=${JSON.stringify(o.key)},OPEN=${JSON.stringify(OPEN_URL)};
const WC=${o.cryptoSource};
const fm=FileManager.local(),CACHE=fm.joinPath(fm.documentsDirectory(),'lifehub-widget-cache.json');
async function load(){
  try{const r=new Request(RAW+'?t='+Date.now());r.timeoutInterval=10;const text=await r.loadString();const n=WC.open(text,KEY);fm.writeString(CACHE,JSON.stringify(n));return n;}
  catch(e){if(fm.fileExists(CACHE))return Object.assign(JSON.parse(fm.readString(CACHE)),{offline:true});return {error:String(e.message||e)};}
}
const n=await load(),w=new ListWidget(),C={ok:['#E3F4EA','#2F7D57'],tight:['#FFF3D6','#8A6200'],short:['#FBE3DE','#B4432F']};
const col=C[n.status]||C.ok;w.backgroundColor=new Color(col[0]);w.url=OPEN;w.refreshAfterDate=new Date(Date.now()+30*60000);
const ink=new Color('#2B2A33'),soft=new Color('#6B6875'),big=config.widgetFamily!=='small'?34:30;
const t=(s,f,c)=>{const x=w.addText(s);x.font=f;x.textColor=c||ink;x.minimumScaleFactor=0.6;x.lineLimit=1;return x;};
if(n.error){t('💰 Life Hub',Font.boldSystemFont(14));w.addSpacer(6);t('Open Finance once, then this fills in.',Font.systemFont(12),soft).lineLimit=3;}
else{
  const old=(Date.now()-Date.parse(n.at))/3600000;
  t('💰 Spending money',Font.semiboldSystemFont(12),soft);
  t((n.trusted?'':'≈')+'$'+Math.max(0,n.safe).toLocaleString('en-AU'),Font.boldRoundedSystemFont(big),new Color(col[1]));
  const until=n.until?new Date(n.until+'T12:00:00').toLocaleDateString('en-AU',{weekday:'short',day:'numeric',month:'short'}):'pay day';
  t('until '+until,Font.mediumSystemFont(12));
  t('about $'+n.daily+' a day',Font.systemFont(12),soft);
  w.addSpacer();
  if(n.alerts)t('🔴 '+n.alerts+' new in Money plan',Font.semiboldSystemFont(11),new Color('#B4432F'));
  if(n.first&&config.widgetFamily!=='small')t(n.first,Font.systemFont(11),soft);
  if(n.streak&&config.widgetFamily!=='small')t('🔥 '+n.streak+' Wednesdays in a row',Font.systemFont(11),soft);
  const when=w.addDate(new Date(n.at));when.applyRelativeStyle();when.font=Font.systemFont(10);when.textColor=soft;
  if(old>48)t('Open Finance to refresh',Font.systemFont(10),new Color('#B4432F'));
}
if(config.runsInWidget)Script.setWidget(w);else await w.presentSmall();
Script.complete();
`;
 }
 return {FILE,OPEN_URL,note,due,sigOf,script};
});

/* ---------------- Page glue (Finance only) ---------------- */
(function(){
 if(typeof window==='undefined'||typeof document==='undefined'||!window.FinWidget||!window.WidgetCrypto)return;
 const W=window.FinWidget,K='fin_widget_v1',API='https://api.github.com';
 const rd=()=>{try{return JSON.parse(localStorage.getItem(K)||'null')||{};}catch(_){return {};}};
 const wr=v=>{try{localStorage.setItem(K,JSON.stringify(v));}catch(_){}};
 const token=()=>localStorage.getItem('lifehub_gh_token');
 const b64=buf=>{const b=new Uint8Array(buf);let s='';for(let i=0;i<b.length;i+=0x8000)s+=String.fromCharCode(...b.subarray(i,i+0x8000));return btoa(s);};
 const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 async function encrypt(obj,keyB64){
  const key=await crypto.subtle.importKey('raw',Uint8Array.from(atob(keyB64),c=>c.charCodeAt(0)),'AES-GCM',false,['encrypt']);
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(obj)));
  return JSON.stringify({v:1,iv:b64(iv),ct:b64(ct)});
 }
 async function gh(path,method,body){
  const r=await fetch(API+path,{method,headers:{'Authorization':'Bearer '+token(),'Accept':'application/vnd.github+json','Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
  if(!r.ok)throw new Error('GitHub said '+r.status+(r.status===401?' (sign in to Sync again)':''));return r.json();
 }
 let busy=false;
 async function push(n,force){
  const s=rd();if(!s.on||!s.gist||!s.key||!n||busy)return false;
  if(!force&&!W.due(n,s.last,Date.now()))return false;
  busy=true;
  try{await gh('/gists/'+s.gist,'PATCH',{files:{[W.FILE]:{content:await encrypt(n,s.key)}}});const t=rd();t.last={at:new Date().toISOString(),sig:W.sigOf(n)};t.error='';wr(t);return true;}
  catch(err){const t=rd();t.error=err.message;wr(t);return false;}
  finally{busy=false;}
 }
 async function turnOn(){
  if(!token()){toastMsg('Turn on Sync first (Life Hub ▸ Sync), so Finance can save the widget note to your GitHub.');return;}
  const s=rd();
  try{
   if(!s.gist){
    const key=b64(crypto.getRandomValues(new Uint8Array(32)));
    const g=await gh('/gists','POST',{description:'Life Hub widget note (encrypted)',public:false,files:{[W.FILE]:{content:'{"v":0}'}}});
    wr({on:true,gist:g.id,owner:(g.owner&&g.owner.login)||'',key,last:null});
   }else wr({...s,on:true});
   const n=current();if(n)await push(n,true);
   toastMsg('📱 Widget note is on. Next: copy the script.');
  }catch(err){toastMsg('Could not set up the widget: '+err.message);}
  open();
 }
 function turnOff(){const s=rd();wr({...s,on:false});toastMsg('The widget stops updating. Turn it on again any time.');open();}
 function current(){try{const p=window.acctPlanPublish&&window.acctPlanPublish();if(!p)return null;let st=0;try{st=AccountPlan.streak((coachState().done||{}).payday||{},todayISO());}catch(_){}
  return W.note({glance:p.glance,unseen:p.unseen,streak:st});}catch(_){return null;}}
 async function copy(){
  const s=rd();if(!s.gist){toastMsg('Turn it on first.');return;}
  const text=W.script({gist:s.gist,owner:s.owner,key:s.key,cryptoSource:WidgetCrypto.source});
  try{await navigator.clipboard.writeText(text);toastMsg('📋 Script copied. Paste it into Scriptable.');}
  catch(_){const ta=document.getElementById('wg_script');if(ta){ta.hidden=false;ta.value=text;ta.select();}toastMsg('Select all in the box and copy it.');}
 }
 function open(){
  const s=rd(),on=!!(s.on&&s.gist);
  let h='<button class="close" onclick="closeSheet()">✕</button><button type="button" class="fh-link" style="margin:0 0 6px" onclick="acctPlanOpen()">‹ Money plan</button><h2>📱 iPhone widget</h2>'
   +'<p class="ap-note" style="margin-top:2px">Your spending money until pay day, on your home screen. Green, amber or red, with a dot when something new needs a look. Tap it to open Life Hub.</p>';
  h+='<div class="ap-idea"><b>1. Turn on the widget note</b><small>Finance keeps a tiny encrypted note (the number, the day, the colour) in a secret Gist of its own on your GitHub. It updates whenever Finance is open on this device.</small><div class="ap-act">'
   +(on?'<button type="button" onclick="finWidgetPush()">🔄 Update now</button><button type="button" onclick="finWidgetOff()">⏸️ Stop updating</button>':'<button type="button" onclick="finWidgetOn()">✅ Turn it on</button>')+'</div>'
   +(on&&s.last?'<small>✅ Last updated '+e(new Date(s.last.at).toLocaleString('en-AU',{weekday:'short',hour:'numeric',minute:'2-digit'}))+'</small>':'')+(s.error?'<small>⚠️ '+e(s.error)+'</small>':'')+'</div>';
  h+='<div class="ap-idea"><b>2. Get Scriptable</b><small>Free on the App Store, no sign-up.</small><div class="ap-act"><button type="button" onclick="window.open(\'https://apps.apple.com/app/scriptable/id1405459188\',\'_blank\')">⬇️ Open App Store</button></div></div>';
  h+='<div class="ap-idea"><b>3. Copy the script into Scriptable</b><small>Tap Copy, open Scriptable, tap ＋, paste, then name it <b>Money</b> at the top. It has your key in it, so keep it to yourself.</small><div class="ap-act"><button type="button" '+(on?'':'disabled ')+'onclick="finWidgetCopy()">📋 Copy widget script</button></div><textarea id="wg_script" hidden rows="4" style="width:100%;margin-top:8px;font:12px ui-monospace,monospace"></textarea></div>';
  h+='<div class="ap-idea"><b>4. Add it to your home screen</b><small>Press and hold the home screen ▸ ＋ ▸ Scriptable ▸ Small ▸ Add Widget. Tap the widget once ▸ Script ▸ <b>Money</b>.</small></div>';
  h+='<p class="ap-note">Only the spending number, the day, the colour, how many new things and the first one’s short name go in the note, encrypted. Nothing else from Finance leaves this device this way.</p>';
  $('sheet').innerHTML=h;openSheet();
 }
 Object.assign(window,{finWidgetOpen:open,finWidgetOn:turnOn,finWidgetOff:turnOff,finWidgetCopy:copy,finWidgetPush:async()=>{const ok=await push(current(),true);toastMsg(ok?'📱 Widget note updated.':'Could not update: '+(rd().error||'turn it on first'));open();},finWidgetAuto:n=>push(n,false)});
 window.FinWidget.current=current;
})();

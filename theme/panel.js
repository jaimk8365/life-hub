/* The ❓ "How to use this" button and the 🎨 "Look & settings" panel for Life Hub. No personal data in this file. */
(function(){
 'use strict';
 const HOW={
  overview:['Overview',['Start here each morning.','“Your days” shows school days, holidays and your time off. Put “Annual leave”, “RDO” or “Holidays” in your calendar and it picks them up.','Up to four suggestions come from your calendar and Life Admin.','Every tick adds a shell to the jar.']],
  finance:['Finance',['1. Read the big number: safe to spend.','2. Do the “One thing to do” card. Just that one.','3. Glance at “Coming up” so no bill surprises you.','4. Wednesday: do the money check-in.','Tap any ? on a card to learn what it means.','🔍 Deep dive holds everything else: budget, buckets, wealth.','Sync (top) keeps your phone and Mac the same.']],
  copilot:['Today, Now and Inbox',['Today shows your day. Now shows one next step.','Tip anything into the Inbox and sort it later.','Plan guides walk you through daily, Sunday and monthly resets.']],
  plan:['Planner',['Add a task, then drag it onto a time.','Week view shows what is coming.','Holidays and school terms show on their dates.']],
  tasks:['Tasks',['Add one job per line.','Pick what is for today. Leave the rest.']],
  focus:['Focus',['Pick one job, start the timer, stop when it rings.']],
  family:['Family',['The family calendar and kids’ things.','To send things to the kitchen screen, open Look & settings → Kitchen screen.']],
  board:['Family board',['A shared screen for the calendar, dinners and shopping.','Set sharing up in Sync → Family board.']],
  kitchen:['Food',['Plan dinners, then build the shopping list.']],
  admin:['Life Admin',['One card per bill, renewal or warranty.','Give it a date and it shows on Overview before it is due.']],
  travel:['Travel',['Open a trip to see budget, packing and bookings.']],
  occasions:['Celebrations',['Birthdays, Christmas and Easter: budgets, gift ideas and food.']]
 };
 const MODE_WORDS={off:'Off',gentle:'Gentle',strict:'Strict'},AREAS=[['day','My Day'],['habits','Habits'],['home','Home'],['money','Money (weekly)']],DEFAULTS={day:'strict',habits:'gentle',home:'off',money:'gentle'};
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const get=(k,d)=>{try{const v=localStorage.getItem(k);return v==null?d:v;}catch(e){return d;}};
 const set=(k,v)=>{try{localStorage.setItem(k,v);}catch(e){}};
 const modes=()=>{let v={};try{v=JSON.parse(get('lifehub_streaks_v1','{}'))||{};}catch(e){}return Object.assign({},DEFAULTS,v);};
 const where=()=>{const f=document.querySelector('.stage iframe.active');return f?f.id.replace(/^f-/,''):'overview';};
 let box=null;
 function shut(){if(box){box.remove();box=null;}}
 function sheet(title,html){
  shut();box=document.createElement('div');box.className='lhp-back';
  box.innerHTML='<div class="lhp" role="dialog" aria-modal="true" aria-label="'+esc(title)+'"><button type="button" class="lhp-x" data-lhp="shut" aria-label="Close">✕</button><h2>'+esc(title)+'</h2>'+html+'</div>';
  document.body.appendChild(box);box.querySelector('.lhp-x').focus();
 }
 function how(){
  const h=HOW[where()]||['Life Hub',['Pick a section from the menu.','‹ Back takes you to where you were.','🎨 Look & settings changes the season, streaks and nudges.']];
  sheet('How to use: '+h[0],'<ul>'+h[1].map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul><button type="button" class="lhp-b" data-lhp="settings">🎨 Look &amp; settings</button>');
 }
 function settings(){
  const pref=get('lifehub_season','auto'),m=modes();
  const season=[['auto','Auto'],['summer','Summer'],['autumn','Autumn'],['winter','Winter'],['spring','Spring'],['off','Old look']].map(([k,n])=>'<button type="button" class="lhp-s'+(pref===k?' on':'')+'" aria-pressed="'+(pref===k)+'" data-lhp="season" data-v="'+k+'">'+(k!=='auto'&&k!=='off'?'<img src="./theme/art/'+k+'.jpg" alt="">':'')+n+'</button>').join('');
  const streaks=AREAS.map(([a,n])=>'<div class="lhp-r"><b>'+n+'</b>'+Object.keys(MODE_WORDS).map(k=>'<button type="button" class="lhp-m'+(m[a]===k?' on':'')+'" aria-pressed="'+(m[a]===k)+'" data-lhp="streak" data-a="'+a+'" data-v="'+k+'">'+MODE_WORDS[k]+'</button>').join('')+'</div>').join('');
  const nudges=(window.LHReminders?LHReminders.LIST:[]).map(p=>'<label class="lhp-r"><input type="checkbox" data-nudge-id="'+p.id+'"'+(p.on?' checked':'')+'><b>'+esc(p.name)+'</b><input type="time" data-nudge-time="'+p.id+'" value="'+p.time+'" aria-label="Time for '+esc(p.name)+'"></label>').join('');
  sheet('Look & settings','<h3>Season</h3><div class="lhp-g">'+season+'</div><h3>Streaks</h3><p>Gentle forgives one missed day a week. Strict goes back to zero.</p>'+streaks
   +'<h3>Nudges on iPhone and Watch</h3><p>Makes a calendar file. Open it, choose your own calendar (not the family one), and Apple Calendar does the buzzing.</p>'+nudges+'<button type="button" class="lhp-b" data-lhp="ics">🔔 Add these to my calendar</button><p data-lhp-said role="status"></p>'
   +'<h3>Kitchen screen</h3><p>Calendar events go across by themselves from Apple Calendar (Work stays private). For shopping, reminders, dinners and notes, open the kitchen screen on your phone and use its Lists.</p><a class="lhp-b" href="https://k-familyhub.github.io/" target="_blank" rel="noopener">📺 Open the kitchen screen</a><p>First time: in its grown-up settings, paste your read key and share key.</p>'
   +'<h3>More</h3><button type="button" class="lhp-b" data-lhp="sync">🔄 Device sync</button> <button type="button" class="lhp-b" data-lhp="backup">💾 Backup</button>');
 }
 async function nudgeFile(){
  const picks=LHReminders.LIST.filter(p=>box.querySelector('[data-nudge-id="'+p.id+'"]').checked).map(p=>Object.assign({},p,{time:box.querySelector('[data-nudge-time="'+p.id+'"]').value}));
  const said=box.querySelector('[data-lhp-said]');
  if(!picks.length){said.textContent='Tick at least one.';return;}
  const d=new Date(),from=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  const file=new File([LHReminders.ics(picks,from)],'life-hub-nudges.ics',{type:'text/calendar'});
  try{if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file]});return;}}catch(e){if(e&&e.name==='AbortError')return;}
  const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=file.name;document.body.appendChild(a);a.click();a.remove();
  said.textContent='Saved life-hub-nudges.ics. Open it to add the nudges.';
 }
 document.addEventListener('click',e=>{
  if(box&&e.target===box)return shut();
  const t=e.target.closest&&e.target.closest('[data-lhp]');if(!t)return;
  const k=t.dataset.lhp;
  if(k==='shut')return shut();
  if(k==='how')return how();
  if(k==='settings')return settings();
  if(k==='season'){set('lifehub_season',t.dataset.v);if(window.LHSeason&&LHSeason.apply)LHSeason.apply();return settings();}
  if(k==='streak'){const m=modes();m[t.dataset.a]=t.dataset.v;set('lifehub_streaks_v1',JSON.stringify(m));try{document.getElementById('f-overview').contentWindow.ovDraw();}catch(x){}const top=box.querySelector('.lhp').scrollTop;settings();box.querySelector('.lhp').scrollTop=top;return;}
  if(k==='ics')return nudgeFile();
  if(k==='sync'){shut();if(typeof toggleSync==='function')setTimeout(toggleSync,0);return;}
  if(k==='backup'){shut();if(typeof openBackup==='function')openBackup();}
 });
 document.addEventListener('keydown',e=>{if(e.key==='Escape')shut();});
 const style=document.createElement('style');
 style.textContent='.lhp-fab{position:fixed;z-index:49;right:16px;bottom:120px;display:flex;flex-direction:column;gap:8px}.lhp-fab button{width:44px;height:44px;border-radius:50%;border:1.5px solid rgba(182,148,100,.5);background:#fffdf8;font-size:19px;box-shadow:0 3px 10px rgba(21,56,77,.2);cursor:pointer}'
  +'@media(max-width:820px){.lhp-fab{bottom:calc(var(--tabbar-h,62px) + env(safe-area-inset-bottom) + 12px)}body.in-finance .lhp-fab{bottom:calc(150px + env(safe-area-inset-bottom))}}'
  +'.lhp-back{position:fixed;inset:0;z-index:2000;background:rgba(21,56,77,.35);display:flex;align-items:flex-end;justify-content:center}.lhp{position:relative;width:min(560px,100%);max-height:90vh;overflow:auto;background:#FDF8EE url(./theme/art/paper.jpg);color:#15384d;border-radius:26px 26px 0 0;padding:18px 18px calc(28px + env(safe-area-inset-bottom));font:600 15px/1.45 "Hanken Grotesk",system-ui,sans-serif}@media(min-width:700px){.lhp-back{align-items:center}.lhp{border-radius:26px}}'
  +'.lhp h2{margin:0 44px 10px 0;font:600 23px Fraunces,serif}.lhp h3{margin:18px 0 6px;font:600 18px Fraunces,serif}.lhp li{margin:6px 0}.lhp p{margin:6px 0}.lhp-x{position:absolute;right:14px;top:14px;width:44px;height:44px;border-radius:50%;border:0;background:#fff;color:#15384d;font-size:16px;cursor:pointer}'
  +'.lhp-b{display:inline-flex;align-items:center;min-height:46px;margin-top:8px;padding:0 16px;border:0;border-radius:16px;background:#FFD66B;color:#15384d;font:800 14px inherit;font-family:inherit;text-decoration:none;cursor:pointer}'
  +'.lhp-g{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.lhp-s{min-height:46px;border-radius:14px;border:3px solid transparent;background:#fff;color:#15384d;font:800 13px inherit;font-family:inherit;padding:4px;cursor:pointer}.lhp-s img{display:block;width:100%;height:42px;object-fit:cover;border-radius:10px}.lhp-s.on{border-color:#15384d}'
  +'.lhp-r{display:flex;align-items:center;gap:6px;min-height:48px}.lhp-r b{flex:1}.lhp-m{min-height:40px;min-width:62px;border:0;border-radius:12px;background:#f0e7d3;color:#15384d;font:800 13px inherit;font-family:inherit;cursor:pointer}.lhp-m.on{background:#15384d;color:#fff}.lhp-r input[type=checkbox]{width:22px;height:22px}.lhp-r input[type=time]{min-height:40px;border-radius:10px;border:1px solid #d9c9a8;background:#fff;color:#15384d;font:inherit;padding:0 6px}';
 const start=()=>{document.head.appendChild(style);const fab=document.createElement('div');fab.className='lhp-fab';fab.innerHTML='<button type="button" data-lhp="how" aria-label="How to use this page" title="How to use this page">❓</button><button type="button" data-lhp="settings" aria-label="Look and settings" title="Look and settings">🎨</button>';document.body.appendChild(fab);};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();

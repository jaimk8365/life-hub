/* Watercolour beach seasons for Life Hub and Our Money. Colours and pictures only: it reads no personal data.
   Season is picked in Look & settings and kept on this device (lifehub_season). 'auto' follows the Queensland seasons,
   'off' goes back to the old look. It dresses this page and any same-origin section frames inside it. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else{root.LHSeason=api;api.start(root);}})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const KEY='lifehub_season',SEASONS=['summer','autumn','winter','spring'];
 function seasonFor(pref,date){
  if(pref==='off'||SEASONS.includes(pref))return pref;
  const m=(date||new Date()).getMonth()+1;
  return m===12||m<=2?'summer':m<=5?'autumn':m<=8?'winter':'spring';
 }
 /* Menu emoji → painted icon. Anything not listed keeps its emoji. */
 const ICONS={'📊':'dollar','☀️':'sun','🎯':'scallop','📥':'conch','⏱️':'jelly','🗓️':'turtle','🧭':'nautilus','✅':'starfish','👨‍👩‍👧‍👦':'hibiscus','🧒':'bluestar','🖥️':'blueshell','🍳':'oyster','🍲':'oyster','📖':'nautilus','🏠':'coral','🪴':'frangipani','💰':'gold','💎':'oyster','📋':'dollar','🛍️':'blueshell','🎉':'plumeria','✈️':'turtle','🧠':'jelly','❤️':'hibiscus','🏡':'scallop','🌙':'nautilus','💡':'sun','🗒️':'dollar','📚':'conch','💄':'plumeria','👗':'frangipani'};
 function isDark(hex){
  const m=String(hex||'').trim().match(/^#([0-9a-f]{6})$/i);if(!m)return false;
  const n=parseInt(m[1],16);return (0.299*(n>>16)+0.587*((n>>8)&255)+0.114*(n&255))<110;
 }
 function css(base,season){
  const art=base+'art/';
  return 'html.lh-season body{background:url("'+art+season+'.jpg") top center/100% 150px no-repeat,url("'+art+'paper.jpg") repeat,#FDF8EE!important}'
  +'html.lh-season h1{text-shadow:0 0 10px #fffdf8,0 0 4px #fffdf8}'
  +'html.lh-season :is(.card,.ov,.scard,.fh-card,.tile,.stat){background-color:rgba(255,253,248,.95)!important;border-radius:22px 18px 24px 17px!important;box-shadow:0 3px 12px rgba(150,118,70,.13)!important}'
  +'html.lh-season nav[aria-label="Life Hub sections"],html.lh-season .mobile-bar,html.lh-season .morepanel{background:url("'+art+'paper.jpg") repeat,#FDF8EE!important}'
  +'html.lh-season .ico:has(img.lh-ico){filter:none!important;opacity:1!important}'
  +'img.lh-ico{width:1.65em;height:1.65em;vertical-align:middle;object-fit:contain}';
 }
 function start(win){
  const doc=win.document;if(!doc)return;
  const me=doc.currentScript&&doc.currentScript.src,base=me?me.replace(/season\.js.*$/,''):new URL('../theme/',win.location.href).href;
  const read=()=>{try{return win.localStorage.getItem(KEY)||'auto';}catch(e){return 'auto';}};
  function dress(d,season){
   if(!d||!d.body||!d.documentElement)return;
   let st=d.getElementById('lh-season');
   const dark=(()=>{try{return isDark(d.defaultView.getComputedStyle(d.documentElement).getPropertyValue('--paper'));}catch(e){return false;}})();
   const on=season!=='off'&&!dark;
   d.documentElement.classList.toggle('lh-season',on);
   if(!on)return;
   if(!st){st=d.createElement('style');st.id='lh-season';(d.head||d.documentElement).appendChild(st);}
   const text=css(base,season);if(st.textContent!==text)st.textContent=text;
  }
  function icons(on){
   doc.querySelectorAll('nav .ico,.mobile-bar .ico,.morepanel .tile .ico').forEach(el=>{
    if(!el.dataset.emoji){if(el.children.length)return;el.dataset.emoji=el.textContent.trim();}
    const name=ICONS[el.dataset.emoji];if(!name)return;
    const has=el.firstElementChild&&el.firstElementChild.className==='lh-ico';
    if(on&&!has){const i=doc.createElement('img');i.className='lh-ico';i.alt='';i.src=base+'art/'+name+'.png';el.textContent='';el.appendChild(i);}
    else if(!on&&has)el.textContent=el.dataset.emoji;
   });
  }
  function apply(){
   const season=seasonFor(read(),new Date());
   dress(doc,season);icons(season!=='off');
   doc.querySelectorAll('iframe').forEach(f=>{if(!f.src||/quest/.test(f.id))return;try{dress(f.contentDocument,season);}catch(e){}});
  }
  const go=()=>{apply();doc.addEventListener('load',apply,true);win.setInterval(apply,1500);};
  if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',go);else go();
  api.apply=apply;
 }
 const api={KEY,SEASONS,ICONS,seasonFor,isDark,css,start};
 return api;
});

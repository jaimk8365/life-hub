/* Nudges for iPhone and Apple Watch without any server or sign-up: a calendar file with repeating alerts.
   Added once to Apple Calendar, iCloud puts the alerts on the phone and watch. Holds no personal data. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LHReminders=api;})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const LIST=[
  {id:'morning',name:'☀️ Plan my day',note:'Open Life Hub → Overview. Pick one thing.',time:'07:30',rule:'FREQ=DAILY',on:true},
  {id:'evening',name:'🌙 Ready for tomorrow',note:'Check tomorrow on Overview: school, lunches, bags.',time:'19:30',rule:'FREQ=DAILY',on:true},
  {id:'sunday',name:'🧭 Sunday reset',note:'Life Hub → Plan guides → Sunday reset.',time:'17:00',rule:'FREQ=WEEKLY;BYDAY=SU',on:true},
  {id:'money',name:'💰 Money check-in',note:'Life Hub → Finance. Ten minutes.',time:'18:00',rule:'FREQ=WEEKLY;BYDAY=WE',on:true}
 ];
 const text=s=>String(s).replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\n/g,'\\n');
 /* from: YYYY-MM-DD. Times have no time zone, so they ring at that time wherever the phone is. */
 function ics(picks,from,stamp){
  const day=String(from).replace(/-/g,''),out=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Life Hub//Nudges//EN','CALSCALE:GREGORIAN'];
  for(const p of picks){
   if(!/^\d{2}:\d{2}$/.test(p.time))continue;
   out.push('BEGIN:VEVENT','UID:lifehub-'+p.id+'@lifehub','DTSTAMP:'+(stamp||day+'T000000Z'),'DTSTART:'+day+'T'+p.time.replace(':','')+'00','DURATION:PT10M','RRULE:'+p.rule,'SUMMARY:'+text(p.name),'DESCRIPTION:'+text(p.note),'TRANSP:TRANSPARENT','BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+text(p.name),'TRIGGER:PT0S','END:VALARM','END:VEVENT');
  }
  out.push('END:VCALENDAR');return out.join('\r\n')+'\r\n';
 }
 return {LIST,ics};
});

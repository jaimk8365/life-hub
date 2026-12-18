/* Queensland state school terms, school holidays, student-free days and public holidays, for the Planner.
   Sources: education.qld.gov.au (school holidays and term dates; future dates) and qld.gov.au (public holidays;
   show holidays), read 17-18 Dec 2026. Gympie show holiday is local to the Gympie region. Ekka is Brisbane only,
   so it is not listed. Check the official pages each year; add new years to YEARS below. Pure, tested. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.QLDHolidays=api;})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const YEARS={
  2026:{
   terms:[['2026-01-27','2026-04-02'],['2026-04-20','2026-06-26'],['2026-07-13','2026-09-18'],['2026-10-06','2026-12-11']],
   breaks:[['2026-04-03','2026-04-19','Easter school holidays'],['2026-06-27','2026-07-12','Winter school holidays'],['2026-09-19','2026-10-05','Spring school holidays'],['2026-12-12','2027-01-26','Summer school holidays']],
   free:['2026-01-22','2026-01-23','2026-04-16','2026-04-17','2026-09-04'],
   public:[['2026-01-01',"New Year's Day"],['2026-01-26','Australia Day'],['2026-04-03','Good Friday'],['2026-04-04','Day after Good Friday'],['2026-04-05','Easter Sunday'],['2026-04-06','Easter Monday'],['2026-04-25','Anzac Day'],['2026-05-04','Labour Day'],['2026-05-15','Gympie Show holiday (Gympie region)'],['2026-10-05',"King's Birthday"],['2026-12-24','Christmas Eve (from 6pm)'],['2026-12-25','Christmas Day'],['2026-12-26','Boxing Day'],['2026-12-28','Boxing Day (extra day)']]
  },
  2027:{
   terms:[['2027-01-27','2027-03-25'],['2027-04-12','2027-06-25'],['2027-07-12','2027-09-17'],['2027-10-05','2027-12-10']],
   breaks:[['2027-03-26','2027-04-11','Easter school holidays'],['2027-06-26','2027-07-11','Winter school holidays'],['2027-09-18','2027-10-04','Spring school holidays'],['2027-12-11','2028-01-23','Summer school holidays']],
   free:['2027-01-21','2027-01-22','2027-01-25','2027-04-08','2027-04-09','2027-09-03'],
   public:[['2027-01-01',"New Year's Day"],['2027-01-26','Australia Day'],['2027-03-26','Good Friday'],['2027-03-27','Day after Good Friday'],['2027-03-28','Easter Sunday'],['2027-03-29','Easter Monday'],['2027-04-26','Anzac Day (Monday holiday)'],['2027-05-03','Labour Day'],['2027-05-14','Gympie Show holiday (Gympie region)'],['2027-10-04',"King's Birthday"],['2027-12-24','Christmas Eve (from 6pm)'],['2027-12-25','Christmas Day'],['2027-12-26','Boxing Day'],['2027-12-27','Christmas Day (extra day)'],['2027-12-28','Boxing Day (extra day)']]
  },
  2028:{
   terms:[['2028-01-24','2028-03-31'],['2028-04-18','2028-06-23'],['2028-07-10','2028-09-15'],['2028-10-03','2028-12-08']],
   breaks:[['2028-04-01','2028-04-17','Easter school holidays'],['2028-06-24','2028-07-09','Winter school holidays'],['2028-09-16','2028-10-02','Spring school holidays'],['2028-12-09','2029-01-21','Summer school holidays']],
   free:['2028-01-20','2028-01-21','2028-04-12','2028-04-13','2028-09-01'],
   public:[['2028-01-01',"New Year's Day"],['2028-01-03',"New Year's Day (extra day)"],['2028-01-26','Australia Day'],['2028-04-14','Good Friday'],['2028-04-15','Day after Good Friday'],['2028-04-16','Easter Sunday'],['2028-04-17','Easter Monday'],['2028-04-25','Anzac Day'],['2028-05-01','Labour Day'],['2028-10-02',"King's Birthday"],['2028-12-24','Christmas Eve (from 6pm)'],['2028-12-25','Christmas Day'],['2028-12-26','Boxing Day']]
  }
 };
 const all=k=>Object.values(YEARS).flatMap(y=>y[k]||[]);
 const wd=iso=>new Date(iso+'T12:00:00Z').getUTCDay();
 const known=iso=>!!YEARS[+String(iso).slice(0,4)];
 /* Everything for a day: [{title, kind:'public'|'holidays'|'free'|'term'}] */
 function on(iso){
  const out=[];
  all('public').forEach(([d,n])=>{if(d===iso)out.push({title:'🇦🇺 '+n+(/Christmas Eve/.test(n)?'':' · public holiday'),kind:'public'});});
  all('breaks').forEach(([a,b,n])=>{if(iso>=a&&iso<=b)out.push({title:'🏖️ '+n+(iso===a?' start':iso===b?' (last day)':''),kind:'holidays'});});
  all('free').forEach(d=>{if(d===iso)out.push({title:'🍎 Student-free day (no school)',kind:'free'});});
  all('terms').forEach(([a,b],i)=>{const t=(i%4)+1;if(iso===a)out.push({title:'🎒 Term '+t+' starts',kind:'term'});if(iso===b)out.push({title:'🎉 Last day of Term '+t,kind:'term'});});
  return out;
 }
 /* Is there school today? Weekends, school holidays, student-free days and public holidays are not school days. */
 function isSchoolDay(iso){
  const d=wd(iso);if(d===0||d===6)return false;if(!known(iso))return true;
  if(all('breaks').some(([a,b])=>iso>=a&&iso<=b))return false;
  if(all('free').includes(iso))return false;
  if(all('public').some(([x,n])=>x===iso&&!/Christmas Eve/.test(n)))return false;
  return all('terms').some(([a,b])=>iso>=a&&iso<=b);
 }
 const SCHOOL_RE=/(school|drop.?off|pick.?up|daycare|kinder|kindy|tuckshop|lunch ?box|lunches|uniform|homework|school bus|oshc|before.?school|after.?school)/i;
 return {YEARS,on,isSchoolDay,known,SCHOOL_RE};
});

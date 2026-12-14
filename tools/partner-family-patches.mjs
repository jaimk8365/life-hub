// Matthew's page: adds the 👨‍👩‍👧‍👦 Family tab (calendar, kids' quests & screen time, add to the Family Hub).
// Idempotent; tests replay it. Logic lives in partner/family.js (public, no personal data).
const must=(cond,msg)=>{if(!cond)throw new Error('Partner family patch: '+msg)};
export function patchPartnerFamily(source){
  let s=source;
  if(s.includes('<button data-v="family"'))return s;
  const pill='    <button data-v="insights" onclick="go(\'insights\',this)">Insights</button>\n';
  must(s.split(pill).length===2,'pill anchor');
  s=s.replace(pill,pill+'    <button data-v="family" onclick="go(\'family\',this)">👨‍👩‍👧‍👦 Family</button>\n');
  const view='  <div id="overview" class="view on"></div>\n';
  must(s.split(view).length===2,'view anchor');
  s=s.replace(view,view+'  <div id="family" class="view"></div>\n');
  const r="  else if(route.view==='insights') renderReview();";
  must(s.split(r).length===2,'render anchor');
  s=s.replace(r,"  else if(route.view==='family'&&window.PartnerFamily) PartnerFamily.render($('family'));\n"+r);
  const sync='<script src="../partner-sync.js';
  must(s.split(sync).length===2,'script anchor');
  s=s.replace(sync,'<script src="../partner/family.js?v=20261214"></script>\n'+sync);
  s=s.replace(/\.\.\/finance\/partner-glue\.js\?v=[^"']+/,'../finance/partner-glue.js?v=20261214-family');
  return s;
}

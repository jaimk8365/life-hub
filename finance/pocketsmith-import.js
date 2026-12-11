/* PocketSmith -> Finance runtime adapter.
   Runs in the public shell but writes only to the already-unlocked same-origin Finance iframe.
   No bank credentials are stored here. */
(function(root,factory){
  const api=factory(root);
  if(typeof module==='object'&&module.exports) module.exports=api;
  else root.PocketSmithImporter=api;
})(typeof window==='object'?window:globalThis,function(root){
  const HISTORY_DAYS=730,MAX_BANK_ROWS=5000,MAX_LEDGER_CHARS=2000000;
  const MAP_KEY='fin_pocketsmith_account_map_v1';
  const aliases={
    everyday:['everyday','everyday expenses','main offset','everyday offset'],
    bills:['bills','bills offset'],
    jspend:['j spending','j spend','jaimi spending','jaimi spend'],
    jspend2:['j spending 2','j spend 2','jaimi spending 2','ubank','ubank spend','ubank spend account'],
    mspend:['m spending','m spend','matt spending','matt spend'],
    savings:['sinking funds','sinking fund','sinking funds offset'],
    loanrepay:['loan repayment','loan repayments','loan repay','loan repayments account'],
    house:['house loan','home loan','mortgage'],
    land:['land loan'],
    car:['car loan','vehicle loan'],
    kubota:['kubota','kubota loan']
  };

  const validDate=v=>{const text=String(v||'').slice(0,10);const d=new Date(text+'T00:00:00Z');return /^\d{4}-\d{2}-\d{2}$/.test(text)&&Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===text;};
  const norm=v=>String(v??'').toLowerCase().replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ').trim();
  const cents=v=>Math.round((Number(v)||0)*100);
  const round2=v=>Math.round((Number(v)||0)*100)/100;
  const isLoan=a=>a&&((norm(a.type).includes('loan'))||['house','land','car','kubota'].includes(norm(a.id)));

  function scoreAccount(ps,finance){
    const p=norm(ps?.title||ps?.name), id=norm(finance?.id), name=norm(finance?.name);
    if(!p||!finance) return 0;
    const psLoan=norm(ps?.type).includes('loan')||Number(ps?.currentBalance)<-1000&&/loan|mortgage/.test(p);
    if(psLoan&&!isLoan(finance)) return 0;
    if(!psLoan&&isLoan(finance)&&!/loan|mortgage/.test(p)) return 0;
    if(p===name||p===id) return 100;
    const list=[...(aliases[finance.id]||[]),name,id].map(norm).filter(Boolean);
    if(list.some(a=>p===a)) return 95;
    if(list.some(a=>a.length>=4&&(p.includes(a)||a.includes(p)))) return 80;
    const pTokens=new Set(p.split(' '));
    const nTokens=name.split(' ').filter(x=>x.length>2);
    const overlap=nTokens.filter(x=>pTokens.has(x)).length;
    return overlap?40+overlap*10:0;
  }

  function buildAccountMapping(psAccounts=[],financeAccounts=[],overrides={}){
    const financeById=new Map(financeAccounts.map(a=>[String(a.id),a]));
    const usedPs=new Set(),usedFinance=new Set(),mappings=[];

    for(const ps of psAccounts){
      const psId=String(ps.id);
      const saved=financeAccounts.find(a=>String(a.pocketSmithAccountId||'')===psId);
      const target=overrides&&overrides[psId]!=null?String(overrides[psId]):saved?String(saved.id):'';
      const finance=financeById.get(target);
      if(!finance||usedFinance.has(finance.id))continue;
      mappings.push({psId,financeId:finance.id,score:1000,manual:true,psTitle:ps.title||ps.name||'',financeName:finance.name||finance.id});
      usedPs.add(psId);usedFinance.add(finance.id);
    }

    const byPs=new Map();
    for(const ps of psAccounts){
      const psId=String(ps.id);
      if(usedPs.has(psId))continue;
      const rows=[];
      for(const finance of financeAccounts){
        if(usedFinance.has(finance.id))continue;
        const score=scoreAccount(ps,finance);
        if(score>=80)rows.push({psId,financeId:finance.id,score,manual:false,psTitle:ps.title||ps.name||'',financeName:finance.name||finance.id});
      }
      rows.sort((a,b)=>b.score-a.score);
      byPs.set(psId,rows);
    }

    const ordered=[...byPs.entries()].sort((a,b)=>(b[1][0]?.score||0)-(a[1][0]?.score||0));
    for(const [psId,rows] of ordered){
      const available=rows.filter(x=>!usedFinance.has(x.financeId));
      if(!available.length)continue;
      const top=available[0],runner=available[1];
      if(runner&&runner.score===top.score)continue;
      if([...byPs.entries()].some(([other,candidates])=>other!==psId&&!usedPs.has(other)&&candidates.some(c=>c.financeId===top.financeId&&c.score===top.score)))continue;
      mappings.push(top);usedPs.add(psId);usedFinance.add(top.financeId);
    }

    const map=Object.fromEntries(mappings.map(x=>[x.psId,x.financeId]));
    const unmatched=psAccounts.filter(a=>!usedPs.has(String(a.id))).map(a=>({id:String(a.id),title:a.title||a.name||'PocketSmith account',type:a.type||null,currentBalance:a.currentBalance}));
    return {map,mappings,unmatched,financeAccounts:financeAccounts.map(a=>({id:a.id,name:a.name,type:a.type||null}))};
  }

  function categoryFor(t){
    const type=norm(t?.type),cat=norm(t?.category?.title),payee=norm(t?.payee),all=[type,cat,payee].join(' ');
    if(t?.isTransfer===true||/transfer|internal transfer/.test(all))return'transfer';
    if(/redraw|loan proceeds|borrow/.test(all))return'transfer';
    if(/refund|reversal|reimbursement/.test(all))return'refund';
    if(Number(t?.amount)>0&&/salary|wage|payroll|income|interest earned/.test(all))return'income';
    for(const [id,pattern] of Object.entries({medical:/medical|doctor|dentist|pharmacy/,rates:/council|rates/,rego:/registration|rego/,kids:/childcare|school|swim/,pets:/pet|vet/,fitness:/pilates|fitness|gym/,clothing:/clothing|apparel/,home:/maintenance|hardware/,union:/union/,loan:/loan repayment/}))if(pattern.test(all))return id;
    if(/grocery|supermarket|woolworth|coles|aldi|iga/.test(all))return'groceries';
    if(/restaurant|cafe|coffee|takeaway|fast food|dining/.test(all))return'eating';
    if(/fuel|petrol|service station|ampol|shell|bp /.test(all+' '))return'fuel';
    if(/subscription|streaming|netflix|spotify|prime|disney/.test(all))return'subs';
    if(/insurance/.test(all))return'insurance';
    if(/shopping|retail|department store/.test(all))return'shopping';
    return'other';
  }

  const dayGap=(a,b)=>Math.abs(Math.round((Date.parse(a+'T12:00:00Z')-Date.parse(b+'T12:00:00Z'))/864e5));
  const COMMON=new Set(['debit','credit','eftpos','visa','online','payment','paypal','transfer','linked','trns','miscellaneous','gympie','brisbane','qld','australia','pty','ltd','from','card','purchase','direct','internet','banking','pocketsmith','transaction']);
  const words=n=>new Set(norm(n).split(' ').filter(w=>w.length>=4&&!/\d/.test(w)&&!COMMON.has(w)));
  const sameShop=(a,b)=>{const A=words(a);for(const w of words(b))if(A.has(w))return true;return false;};
  /* The same payment already in Finance (typed, from a statement or added from a bank CSV), so the feed links to it
     instead of adding a second copy. Same account and amount; the bank's day can differ from the day typed or the day the
     CSV shows (processing day), so up to 5 days apart counts, as long as the description shares a word.
     A line you removed is never used: the feed's own copy comes in instead. Closest day wins. */
  function existingMatch(existing=[],row){
    const p=norm(row.note);
    const cands=existing.filter(t=>t&&!t.deleted&&String(t.acct)===String(row.acct)&&cents(t.amount)===cents(row.amount)&&validDate(t.date)).map(t=>{
      const g=dayGap(t.date,row.date),n=norm(t.note),exact=p&&n&&(p===n||Math.min(p.length,n.length)>=6&&(p.startsWith(n+' ')||n.startsWith(p+' ')));
      const shop=exact||sameShop(t.note,row.note);
      return {t,g,score:g,ok:shop&&g<=5};   // never an unrelated shop, even on the same day
    }).filter(x=>x.ok).sort((a,b)=>a.score-b.score);
    if(!cands.length)return null;
    if(cands[1]&&cands[1].score===cands[0].score&&cands[0].g>0)return null;   // two equally good, a few days out: leave it for the check
    return cands[0].t;
  }

  function planTransactions(existing=[],snapshotTransactions=[],accountMap={},asAt=null,largeStore=false,booksStart=null,full=false){
    // Keep every existing row, including manual edits and older linked records.
    // Only previously unseen source history is subject to the import window.
    // the books start: one date for everything, and/or a later date for an account started from its bank file
    const bs=typeof booksStart==='string'?{all:booksStart,accts:{}}:(booksStart||{}),startOf=a=>[bs.all,(bs.accts||{})[a]].filter(validDate).sort().pop()||null;
    const anchor=validDate(asAt)?new Date(String(asAt).slice(0,10)+'T00:00:00Z'):null;
    const cutoff=anchor?new Date(anchor.getTime()-HISTORY_DAYS*86400000).toISOString().slice(0,10):null;
    const byExternal=new Map();
    for(const t of existing){
      if(t?.pocketsmithId!=null)byExternal.set(String(t.pocketsmithId),t);
      if(String(t?.importKey||'').startsWith('pocketsmith:'))byExternal.set(String(t.importKey).slice(12),t);
    }
    const additions=[],updates=[],links=[],skipped=[],outsideWindow=[],unmapped=[],used=new Set(),seenExternal=new Set(),replaced=[],dropped=[];
    for(const src of snapshotTransactions){
      const psId=String(src?.id??'');
      const acct=accountMap[String(src?.transactionAccountId??'')];
      // A bank account that is not matched yet (for example a newly linked account) is set aside, not treated as bad data,
      // so it cannot stop the matched accounts from updating.
      if(psId&&!acct){unmapped.push(psId);continue;}
      if(!psId||!acct||!validDate(src?.date)||src?.currencyCode&&String(src.currencyCode).trim().toUpperCase()!=='AUD'||src?.amount==null||src?.amount===''||!Number.isFinite(Number(src?.amount))){skipped.push(psId||'unknown');continue;}
      if(seenExternal.has(psId)){skipped.push(psId);continue;}seenExternal.add(psId);
      const row={id:'ps_'+psId,acct,date:String(src.date).slice(0,10),amount:round2(src.amount),cat:categoryFor(src),note:String(src.payee||src.category?.title||'PocketSmith transaction'),src:'pocketsmith',pocketsmithId:psId,importKey:'pocketsmith:'+psId,sourceCategory:src.category||null,sourceStatus:src.status||null,needsReview:src.needsReview===true||categoryFor(src)==='other'||/pending/i.test(src.status||''),currencyCode:src.currencyCode||'AUD',sourceUpdatedAt:src.updatedAt||null,sourceCat:categoryFor(src)};
      const linked=byExternal.get(psId);
      if(linked){
        // a date, amount or account you changed yourself (e.g. in Check with a bank CSV) is kept, like a category or note you changed
        const own=k=>linked[k+'Override']===true;
        const changed=['amount','date','acct','sourceStatus','sourceUpdatedAt','sourceCat'].filter(k=>!own(k)).some(k=>JSON.stringify(linked[k]??null)!==JSON.stringify(row[k]??null));
        if(linked.reviewedAt){row.needsReview=changed||/pending/i.test(row.sourceStatus||'');if(changed){row.reviewedAt=null;row.sourceChanged=true;}}
        const overridden=linked.categoryOverride===true||(linked.sourceCat&&linked.cat!==linked.sourceCat);
        updates.push({existingId:linked.id,...row,id:linked.id,acct:own('acct')?linked.acct:row.acct,date:own('date')?linked.date:row.date,amount:own('amount')?linked.amount:row.amount,cat:overridden?linked.cat:row.cat,categoryOverride:overridden,note:linked.noteOverride?linked.note:row.note,noteOverride:!!linked.noteOverride});
        continue;
      }
      const match=existingMatch(existing.filter(t=>!used.has(String(t.id))&&!t.pocketsmithId),row);
      if(match&&match.id!=null){used.add(String(match.id));links.push({existingId:match.id,pocketsmithId:psId,importKey:row.importKey,sourceCategory:row.sourceCategory,sourceCat:row.sourceCat});}
      else if(cutoff&&row.date<cutoff||startOf(acct)&&row.date<startOf(acct))outsideWindow.push(psId); // before the books start: never brought back
      else additions.push(row);
    }
    // A full snapshot says which bank lines still exist. A pending line the bank has since posted under a new id is
    // the same payment: the new line replaces it (same account, a few days apart, same shop, about the same amount).
    // A pending line the bank simply dropped is removed. Posted lines that disappear are only flagged, never removed.
    if(full){
      const acctFirst={};
      for(const src of snapshotTransactions){const a=accountMap[String(src?.transactionAccountId??'')];if(a&&validDate(src?.date)){const d=String(src.date).slice(0,10);if(!acctFirst[a]||d<acctFirst[a])acctFirst[a]=d;}}
      const gone=existing.filter(t=>t&&!t.deleted&&t.pocketsmithId!=null&&!seenExternal.has(String(t.pocketsmithId))&&validDate(t.date)&&acctFirst[t.acct]&&t.date>=acctFirst[t.acct]);
      const takenGone=new Set();
      for(let i=additions.length-1;i>=0;i--){
        const row=additions[i];
        const best=gone.filter(t=>!takenGone.has(t)&&String(t.acct)===String(row.acct)&&Math.sign(+t.amount)===Math.sign(+row.amount)&&dayGap(t.date,row.date)<=7
          &&(cents(t.amount)===cents(row.amount)||sameShop(t.note,row.note)&&Math.abs(cents(t.amount)-cents(row.amount))<=Math.max(100,Math.abs(cents(row.amount))*0.2)))
          .sort((a,b)=>(/pending/i.test(b.sourceStatus||'')?1:0)-(/pending/i.test(a.sourceStatus||'')?1:0)||dayGap(a.date,row.date)-dayGap(b.date,row.date))[0];
        if(!best)continue;
        takenGone.add(best);additions.splice(i,1);
        const own=k=>best[k+'Override']===true,overridden=best.categoryOverride===true||(best.sourceCat&&best.cat!==best.sourceCat);
        updates.push({existingId:best.id,...row,id:best.id,acct:own('acct')?best.acct:row.acct,date:own('date')?best.date:row.date,amount:own('amount')?best.amount:row.amount,cat:overridden?best.cat:row.cat,categoryOverride:overridden,note:best.noteOverride?best.note:row.note,noteOverride:!!best.noteOverride,sourceMissing:false,replacedPending:best.pocketsmithId});
        replaced.push(best.id);
      }
      gone.filter(t=>!takenGone.has(t)&&/pending/i.test(t.sourceStatus||'')).forEach(t=>dropped.push(t.id));
    }
    const bankRows=existing.filter(t=>t.pocketsmithId!=null||String(t.importKey||'').startsWith('pocketsmith:')).length;
    if(!largeStore&&additions.length&&bankRows+additions.length>MAX_BANK_ROWS)throw new Error('Bank history has reached its safe storage limit. Existing records were kept; no new import was saved. Download a recovery backup before expanding history.');
    return {additions,updates,links,skipped,outsideWindow,unmapped,replaced,dropped};
  }

  let lastMapping=null;
  let state={status:'idle',detail:'',result:null};
  const emit=()=>{
    if(root.document)root.document.dispatchEvent(new CustomEvent('pocketsmith-import-state',{detail:{...state}}));
  };
  const setState=(status,detail,result=null)=>{state={status,detail,result};emit();return state;};

  function financeFrame(){
    return root.document&&root.document.getElementById('f-finance');
  }
  function evalFinance(code){
    const frame=financeFrame(),w=frame&&frame.contentWindow;
    if(!w)throw new Error('Finance screen is not loaded.');
    return w.eval(code);
  }
  function runtimeReady(){
    try{
      return !!evalFinance(`typeof ACCTS!=="undefined"&&Array.isArray(ACCTS)&&typeof TXNS!=="undefined"&&Array.isArray(TXNS)&&typeof balance==="function"`);
    }catch(_){return false;}
  }
  async function waitReady(timeoutMs=20000){
    const started=Date.now();
    while(Date.now()-started<timeoutMs){
      if(runtimeReady())return true;
      await new Promise(r=>setTimeout(r,400));
    }
    return false;
  }

  function financeModel(){
    return evalFinance(`(()=>({accounts:ACCTS.map(a=>({...a})),transactions:TXNS.map(t=>({...t})),booksStart:(typeof load==='function'?{all:load('fin_books_start_v1',null),accts:load('fin_books_start_accts_v1',{})||{}}:null)}))()`);
  }

  async function applyOps(snapshot,mapping,plan){
    const frame=financeFrame(),w=frame.contentWindow;
    w.__PS_IMPORT_PAYLOAD__={
      generatedAt:snapshot.generatedAt||new Date().toISOString(),
      full:snapshot.full===true&&snapshot.complete===true&&!snapshot.historyStart,sourceIds:(snapshot.transactions||[]).map(t=>String(t.id)),
      mappings:mapping.mappings,
      balances:(snapshot.accounts||[]).filter(a=>mapping.map[String(a.id)]&&a.currentBalance!=null&&a.currentBalance!==''&&Number.isFinite(Number(a.currentBalance))).map(a=>({financeId:mapping.map[String(a.id)],pocketsmithId:String(a.id),balance:round2(a.currentBalance),asAt:a.currentBalanceDate||null})),
      additions:plan.additions,
      updates:plan.updates,
      links:plan.links,
      dropped:plan.dropped||[]
    };
    try{
      return await w.eval(`(async()=>{
        const payload=window.__PS_IMPORT_PAYLOAD__;
        if(!payload||typeof ACCTS==="undefined"||typeof TXNS==="undefined")return {ok:false,reason:"runtime_missing"};

        const oldAccounts=JSON.parse(JSON.stringify(ACCTS)),oldTransactions=JSON.parse(JSON.stringify(TXNS));
        let updated=0,added=0;const balanceResults=[];
        try{
        for(const link of payload.links){
          const row=TXNS.find(t=>String(t.id)===String(link.existingId));
          if(row){row.pocketsmithId=link.pocketsmithId;row.importKey=link.importKey;row.pocketsmithLinked=true;}
        }
        for(const next of payload.updates||[]){
          const row=TXNS.find(t=>String(t.id)===String(next.existingId));
          if(!row)continue;
          const {existingId,...record}=next;Object.assign(row,record);
          updated++;
        }
        for(const id of payload.dropped||[]){const row=TXNS.find(t=>String(t.id)===String(id));if(row&&!row.deleted){row.deleted=true;row.deletedAt=payload.generatedAt;row.deletedReason='Pending payment the bank dropped';updated++;}}
        const known=new Set(TXNS.map(t=>t.importKey).filter(Boolean));
        for(const row of payload.additions){
          if(known.has(row.importKey))continue;
          TXNS.push({...row});known.add(row.importKey);added++;
        }

        if(payload.full){const ids=new Set(payload.sourceIds);for(const t of TXNS)if(t.pocketsmithId){const missing=!ids.has(String(t.pocketsmithId));t.sourceMissing=missing&&!t.sourceMissingConfirmed;if(!missing)delete t.sourceMissingConfirmed;}}
        for(const b of payload.balances){
          const acct=ACCTS.find(a=>String(a.id)===String(b.financeId));
          if(!acct)continue;
          const total=TXNS.filter(t=>String(t.acct)===String(acct.id)).reduce((s,t)=>s+(Number(t.amount)||0),0);
          const ledger=Math.round((Number(acct.openBal)+TXNS.filter(t=>String(t.acct)===String(acct.id)&&t.date<=b.asAt).reduce((s,t)=>s+(Number(t.amount)||0),0))*100)/100;
          acct.sourceBalance={amount:Number(b.balance),date:b.asAt,source:"pocketsmith",ledgerTotal:ledger-Number(acct.openBal),dayTotal:TXNS.filter(t=>String(t.acct)===String(acct.id)&&t.date===b.asAt).reduce((s,t)=>s+(Number(t.amount)||0),0)};
          acct.reconciliation={difference:Math.round((Number(b.balance)-ledger)*100)/100,at:payload.generatedAt,historyVerified:false};
          acct.pocketSmithAccountId=b.pocketsmithId;
          acct.pocketSmithBalanceAsAt=b.asAt;
          acct.pocketSmithSyncedAt=payload.generatedAt;
          balanceResults.push({financeId:acct.id,target:Number(b.balance),calculated:Number(b.balance),ledger,difference:acct.reconciliation.difference});
        }

        if(typeof FinFix!=="undefined"&&typeof load==="function"){try{const r=FinFix.applyRules(TXNS,load("fin_cat_rules_v1",[]));if(r.changed){TXNS.length=0;r.txns.forEach(t=>TXNS.push(t));}}catch(_){}}
        const accountsKey=typeof K_ACCTS!=="undefined"?K_ACCTS:"fin_accounts_v3";
        const txnsKey=typeof K_TXNS!=="undefined"?K_TXNS:"fin_txns_v3";
        if(typeof saveAtomic!=="function")throw new Error("Refresh Finance before importing: safe storage is not ready.");
        // Legacy large ledgers may still be updated if they do not grow.
        const previousSize=JSON.stringify(oldTransactions).length,nextSize=JSON.stringify(TXNS).length;
        if(!window.FinanceStore&&nextSize>Math.max(${MAX_LEDGER_CHARS},previousSize))throw new Error("Bank history is too large for a safe import. Existing balances and records were kept; download a recovery backup.");
        await saveAtomic({[accountsKey]:ACCTS,[txnsKey]:TXNS});
        }catch(error){ACCTS=oldAccounts;TXNS=oldTransactions;throw error;}

        window.financeDataAsAt=payload.generatedAt;
        if(typeof buildWeeklyEverydayPlan==="function"){
          try{const p=buildWeeklyEverydayPlan();window.safeSavingsSuggestion=typeof financeEvidence==="function"&&financeEvidence().trusted&&p&&p.safeSavingsSuggestion!=null?p.safeSavingsSuggestion:null;}catch(_){}
        }
        if(typeof publishPartnerSnapshot==="function"){try{publishPartnerSnapshot();}catch(_){}}
        if(typeof render==="function"){try{render();}catch(_){}}
        return {ok:true,added,updated,linked:payload.links.length,balances:balanceResults};
      })()`);
    }finally{
      try{delete w.__PS_IMPORT_PAYLOAD__;}catch(_){}
    }
  }

  async function apply(snapshot){
    if(!snapshot||!Array.isArray(snapshot.accounts)||!Array.isArray(snapshot.transactions))throw new Error('PocketSmith returned an incomplete snapshot.');
    setState('working','Applying PocketSmith data to Finance…');
    if(!await waitReady())return setState('attention','Unlock My Finance so the bank data can be applied.');
    try{
      const model=financeModel();
      let overrides={};
      try{overrides=JSON.parse(root.localStorage?.getItem(MAP_KEY)||'{}')||{};}catch(_){}
      const mapping=buildAccountMapping(snapshot.accounts,model.accounts,overrides);lastMapping=mapping;
      if(!mapping.mappings.length)return setState('attention','PocketSmith downloaded data, but none of its accounts matched your Finance accounts.',{mapping});
      const invalid=snapshot.accounts.filter(a=>mapping.map[String(a.id)]).map(a=>{const problems=[];if(a.currentBalance==null||a.currentBalance===''||!Number.isFinite(Number(a.currentBalance)))problems.push('missing valid balance');if(!validDate(a.currentBalanceDate))problems.push('missing valid balance date');if(a.currencyCode&&String(a.currencyCode).trim().toUpperCase()!=='AUD')problems.push('unsupported currency');return problems.length?String(a.title||a.name||'Bank account')+': '+problems.join(', '):null;}).filter(Boolean);
      if(invalid.length)throw new Error('Bank feed needs attention — '+invalid.join('; ')+'. Nothing was imported.');
      const plan=planTransactions(model.transactions,snapshot.transactions,mapping.map,snapshot.generatedAt,!!financeFrame()?.contentWindow?.FinanceStore,model.booksStart,snapshot.full===true&&snapshot.complete===true&&!snapshot.historyStart);
      if(plan.skipped.length)return setState('attention','Some bank transactions look invalid, so nothing was imported. Open Bank feed to review them.',{mapping});
      const applied=await applyOps(snapshot,mapping,plan);
      if(!applied||!applied.ok)throw new Error('Finance runtime did not accept the PocketSmith update.');
      const badBalances=(applied.balances||[]).filter(x=>cents(x.target)!==cents(x.calculated));
      if(badBalances.length)throw new Error('A synced account did not reconcile to the PocketSmith balance.');
      const historyNote=plan.outsideWindow.length?` Older bank history (${plan.outsideWindow.length} rows) remains in PocketSmith; your existing Finance history was kept.`:'';
      const detail=mapping.unmatched.length
        ? `Updated ${applied.balances.length} account(s) and imported ${applied.added} new transaction(s). ${mapping.unmatched.length} new bank account(s) (${mapping.unmatched.map(a=>a.title).join(', ')}) still need matching in Bank feed.`
        : `Updated ${applied.balances.length} account(s), imported ${applied.added} new transaction(s) and refreshed ${applied.updated||0} changed transaction(s).`;
      return setState(mapping.unmatched.length?'attention':'ok',detail+historyNote,{mapping,plan:{added:applied.added,updated:applied.updated||0,linked:applied.linked,skipped:plan.skipped.length},balances:applied.balances});
    }catch(e){
      return setState('error',e.message||'PocketSmith data could not be applied to Finance.');
    }
  }

  async function setMappings(choices){
    const mapping=lastMapping;
    if(!mapping)throw new Error('Open the current account matches before saving.');
    const psIds=[...mapping.mappings.map(m=>String(m.psId)),...mapping.unmatched.map(a=>String(a.id))];
    const financeIds=new Set(mapping.financeAccounts.map(a=>String(a.id))),used=new Set(),next={};
    if(Object.keys(choices||{}).length!==psIds.length)throw new Error('The bank account list changed. Cancel changes and review it again.');
    for(const id of psIds){const target=String(choices[id]||'');if(!target||!financeIds.has(target))throw new Error('Choose a Finance account for every bank account before saving.');if(used.has(target))throw new Error('Two bank accounts have the same Finance account selected. Choose a different Finance account for each row.');used.add(target);next[id]=target;}
    const model=financeModel();
    if(root.FinanceStore)await root.FinanceStore.save({[MAP_KEY]:next});else root.localStorage.setItem(MAP_KEY,JSON.stringify(next));
    root.localStorage.removeItem('finance_pocketsmith_import_version');
    // Keep the last-success timestamp and ledger intact until a separate import succeeds.
    const accounts=psIds.map(id=>{const matched=mapping.mappings.find(m=>String(m.psId)===id),unmatched=mapping.unmatched.find(a=>String(a.id)===id);return {id,title:matched?.psTitle||unmatched?.title};});
    lastMapping=buildAccountMapping(accounts,model.accounts,next);if(state.result)state.result.mapping=lastMapping;
    return next;
  }
  function setMapping(psId,financeId){
    let map={};
    try{map=JSON.parse(root.localStorage?.getItem(MAP_KEY)||'{}')||{};}catch(_){}
    if(financeId)map[String(psId)]=String(financeId);else delete map[String(psId)];
    if(root.localStorage){
      root.localStorage.setItem(MAP_KEY,JSON.stringify(map));
      root.localStorage.removeItem('finance_pocketsmith_import_version');
      root.localStorage.removeItem('finance_pocketsmith_last_sync');
    }
    return map;
  }
  function getState(){return {...state};}
  const api={norm,buildAccountMapping,categoryFor,planTransactions,apply,setMapping,setMappings,state:getState,MAP_KEY,HISTORY_DAYS,MAX_BANK_ROWS,MAX_LEDGER_CHARS};
  return api;
});
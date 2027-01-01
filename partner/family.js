/*
 * Family tab for Matthew's "Our Money" view.
 * Reads the family calendar (family-hub-data) and the kids' quests and screen
 * time (questworld-sync) with a read-only key, and adds shopping / reminders /
 * for-tomorrow items / notes to the Family Hub inbox (family-hub-inbox) with a
 * separate "add" key that can write ONLY to that inbox. Both keys live only on
 * Matthew's device. Nothing from
 * Finance is read or sent here. No family data is in this file.
 */
(function () {
  const KEY = 'pf_family_key_v1', ADD_KEY = 'pf_family_add_key_v1', CACHE = 'pf_family_cache_v1';
  const CAL = 'https://api.github.com/repos/jaimk8365/family-hub-data/contents/calendar.json?ref=live';
  const QW = 'https://api.github.com/repos/jaimk8365/questworld-sync/contents/data.json';
  const INBOX = 'https://api.github.com/repos/jaimk8365/family-hub-inbox/contents/inbox.json';
  const HUB = 'https://k-familyhub.github.io/';
  const TZ = 'Australia/Brisbane', MAX_AGE = 48 * 3600e3;
  const DATE = /^\d{4}-\d{2}-\d{2}$/, TIME = /^\d{2}:\d{2}$/;
  const txt = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };

  /* ---------- dates (Brisbane) ---------- */
  const todayISO = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(now);
  const nowHHMM = (now = new Date()) => { const p = new Intl.DateTimeFormat('en-AU', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now); return p.find(x => x.type === 'hour').value + ':' + p.find(x => x.type === 'minute').value; };
  const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const dayName = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const to12 = t => { if (!t) return 'All day'; const [h, m] = t.split(':').map(Number); return (h % 12 || 12) + (m ? ':' + String(m).padStart(2, '0') : '') + (h < 12 ? 'am' : 'pm'); };
  const mins = m => m >= 60 ? Math.floor(m / 60) + ' hr' + (m % 60 ? ' ' + (m % 60) + ' min' : '') : m + ' min';

  /* ---------- reading (same rules as the Family Hub) ---------- */
  function cleanCalendar(feed) {
    if (!feed || !Array.isArray(feed.events)) return null;
    const events = feed.events.filter(e => e && DATE.test(e.date) && (e.start == null || TIME.test(e.start))).map(e => ({
      date: e.date, start: e.start || null, end: TIME.test(e.end) ? e.end : null,
      title: e.busy ? (e.free ? 'Free' : 'Busy') : txt(e.title, 120), calendar: txt(e.calendar, 40), busy: !!e.busy, free: !!e.free }));
    const people = (feed.family && Array.isArray(feed.family.people) ? feed.family.people : []).map(p => ({ name: txt(p && p.name, 30), calendars: (p && Array.isArray(p.calendars) ? p.calendars : []).map(c => txt(c, 40)) })).filter(p => p.name);
    return { events, people };
  }
  const unionCase = v => typeof v === 'string' ? v : Array.isArray(v) ? v[0] : v && v.Case ? v.Case : null;
  function kidsToday(data, today) {
    const users = Array.isArray(data && data.users) ? data.users : [], quests = Array.isArray(data && data.quests) ? data.quests : [], done = Array.isArray(data && data.completions) ? data.completions : [];
    const screen = Array.isArray(data && data.screen) ? data.screen : [], limits = Array.isArray(data && data.screenLimits) ? data.screenLimits : [];
    const wk = iso => addDays(iso, -((new Date(iso + 'T12:00:00Z').getUTCDay() + 6) % 7));
    return users.filter(u => u && unionCase(u.role) === 'Child').map(u => {
      const mine = quests.filter(q => q && q.active && (q.assignedTo || []).includes(u.id) && (!q.schedule || !q.schedule.startDate || q.schedule.startDate <= today));
      const key = q => { const r = unionCase(q.recurrence); return r === 'EveryDay' ? today : r === 'EveryWeek' ? wk(today) : 'once'; };
      const status = q => { const c = done.find(x => x.questId === q.id && x.userId === u.id && x.periodKey === key(q)); return c ? unionCase(c.status) : null; };
      const lim = limits.find(l => l && l.userId === u.id);
      return {
        name: txt(u.displayName || u.username || 'Child', 30),
        done: mine.filter(q => status(q) === 'Completed').length, total: mine.length,
        waiting: mine.filter(q => status(q) === 'PendingApproval').length,
        screen: screen.filter(s => s && s.userId === u.id && !s.deleted && typeof s.start === 'string' && s.start.slice(0, 10) === today)
          .map(s => ({ start: s.start.slice(11, 16), stop: typeof s.stop === 'string' ? s.stop.slice(11, 16) : null })),
        limit: lim && Number.isFinite(lim.minutes) ? lim.minutes : 60
      };
    });
  }
  function screenMinutes(screen, now) {
    const m = t => +t.slice(0, 2) * 60 + +t.slice(3, 5);
    return (screen || []).reduce((n, x) => n + Math.max(0, Math.min(240, m(x.stop || now) - m(x.start))), 0);
  }

  /* ---------- inbox (adding from this phone) ---------- */
  const KINDS = { shopping: ['🛒', 'Shopping'], reminders: ['⏰', 'Reminder'], tomorrow: ['🌙', 'For tomorrow'], notes: ['📌', 'Note'] };
  const toB64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
  const fromB64 = b => new TextDecoder().decode(Uint8Array.from(atob(String(b).replace(/\s/g, '')), c => c.charCodeAt(0)));
  const hdr = (raw) => ({ Authorization: 'Bearer ' + localStorage.getItem(ADD_KEY), Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' });
  async function addToInbox(item, fetchFn = fetch) {
    const text = txt(item.text, item.kind === 'notes' ? 200 : 120);
    if (!text || !KINDS[item.kind]) return 'empty';
    if (!localStorage.getItem(ADD_KEY)) return 'nokey';
    const it = { id: 'm-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8), kind: item.kind, text, who: txt(item.who, 30), due: DATE.test(item.due) ? item.due : null, at: new Date().toISOString() };
    for (let attempt = 0; attempt < 2; attempt++) {
      let r = await fetchFn(INBOX, { headers: hdr(false), cache: 'no-store' }).catch(() => null);
      if (!r) return 'offline';
      if (r.status === 401 || r.status === 403) return 'key';
      let items = [], sha = null;
      if (r.ok) { const j = await r.json(); sha = j.sha; try { items = JSON.parse(fromB64(j.content)).items || []; } catch (e) { items = []; } }
      else if (r.status !== 404) return 'offline';
      const cut = new Date(Date.now() - 30 * 864e5).toISOString();
      items = items.filter(i => i && (!i.at || i.at >= cut)).concat([it]).slice(-300);
      const body = { message: 'Add from phone', content: toB64(JSON.stringify({ items }, null, 1)) };
      if (sha) body.sha = sha;
      r = await fetchFn(INBOX, { method: 'PUT', headers: Object.assign(hdr(false), { 'Content-Type': 'application/json' }), body: JSON.stringify(body) }).catch(() => null);
      if (!r) return 'offline';
      if (r.ok) return 'ok';
      if (r.status === 401 || r.status === 403 || r.status === 404) return 'key';
      if (r.status !== 409 && r.status !== 422) return 'offline';
    }
    return 'busy';
  }

  /* ---------- refresh ---------- */
  let state = { msg: '', kind: 'shopping', loading: false };
  async function refresh(fetchFn = fetch) {
    const token = localStorage.getItem(KEY); if (!token) return 'none';
    const h = { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github.raw+json' };
    const out = get(CACHE) || {};
    try {
      const r = await fetchFn(CAL, { headers: h, cache: 'no-store' });
      if (r.status === 401 || r.status === 403 || r.status === 404) { localStorage.removeItem(CACHE); return 'key'; }
      if (r.ok) { const c = cleanCalendar(await r.json()); if (c) { out.cal = c; out.at = Date.now(); } }
    } catch (e) { return 'offline'; }
    try {
      const r = await fetchFn(QW, { headers: h, cache: 'no-store' });
      out.kids = r.ok ? { day: todayISO(), list: kidsToday(await r.json(), todayISO()) } : null;
    } catch (e) {}
    localStorage.setItem(CACHE, JSON.stringify(out));
    return 'ok';
  }

  /* ---------- screen ---------- */
  function card(inner, style) { return `<div class="card" style="${style || ''}">${inner}</div>`; }
  function setupHtml(err) {
    return card(`<h2 style="margin:0 0 4px">👨‍👩‍👧‍👦 Family</h2><div class="sub" style="margin-bottom:10px">The family calendar, the kids' quests and screen time, and adding to the shopping list. One-time setup on this phone.</div>
      <ol style="padding-left:20px;margin:0 0 10px;line-height:1.6;font-size:14px">
        <li>Ask Jaimi for the two Family Hub keys: the <b>read key</b> (calendar and quests, read-only) and the <b>add key</b> (can only add to the Family Hub inbox).</li>
        <li>Paste them here. They stay on this phone only.</li></ol>
      <label style="font-weight:700;font-size:13px">Read key</label>
      <input id="pfFamKey" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_…" style="width:100%;box-sizing:border-box;padding:12px;border-radius:12px;border:1px solid var(--t-line,#E7E0D4);font-size:16px;margin-bottom:8px">
      <label style="font-weight:700;font-size:13px">Add key (optional — for adding shopping and reminders)</label>
      <input id="pfFamAddKey" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_…" style="width:100%;box-sizing:border-box;padding:12px;border-radius:12px;border:1px solid var(--t-line,#E7E0D4);font-size:16px">
      <div style="color:#C75B45;font-weight:700;min-height:18px;margin:6px 0">${esc(err || '')}</div>
      <button class="btn" style="width:100%" onclick="PartnerFamily.saveKey()">Save</button>`);
  }
  function eventRow(e, people) {
    const p = people.find(x => x.calendars.includes(e.calendar));
    const who = p ? p.name : e.calendar;
    return `<div style="display:flex;gap:12px;padding:8px 0;border-bottom:1px solid var(--t-line,#EEE);${e.free ? 'opacity:.6' : ''}">
      <span style="width:62px;flex:none;font-weight:700;color:var(--ink-faint,#6B655C)">${esc(to12(e.start))}</span>
      <span style="flex:1"><b style="${e.busy ? 'font-weight:600;color:var(--ink-faint,#6B655C)' : ''}">${esc(e.busy ? who + ' · ' + e.title : e.title)}</b>${e.busy ? '' : `<span style="display:block;font-size:12.5px;color:var(--ink-faint,#6B655C)">${esc(who)}</span>`}</span></div>`;
  }
  function render(el) {
    if (!el) return;
    if (!localStorage.getItem(KEY)) { el.innerHTML = setupHtml(); return; }
    const c = get(CACHE) || {}, today = todayISO(), now = nowHHMM();
    const fresh = c.at && Date.now() - c.at <= MAX_AGE;
    if (c.at && !fresh) localStorage.removeItem(CACHE);
    const cal = fresh ? c.cal : null, people = cal ? cal.people : [];
    let html = `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px"><h2 style="margin:0;white-space:nowrap">👨‍👩‍👧‍👦 Family</h2><a class="btn" href="${HUB}" target="_blank" rel="noopener" style="width:auto;flex:none;margin:0;text-decoration:none;padding:8px 12px;white-space:nowrap;font-size:13px">Family Hub ↗</a></div>`;
    if (state.msg) html += card(`<b>${esc(state.msg)}</b>`, 'background:var(--t-good,#EAF5EE)');
    // add box
    html += card(`<div class="tiny" style="margin-bottom:6px">Add to the Family Hub</div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:8px">${Object.entries(KINDS).map(([k, [ic, n]]) => `<button onclick="PartnerFamily.kind('${k}')" style="border:2px solid ${state.kind === k ? '#2B2722' : 'var(--t-line,#E7E0D4)'};background:${state.kind === k ? 'var(--t-paper2,#F2EDE4)' : '#fff'};border-radius:12px;padding:8px 2px;font-weight:700;font-size:12px;cursor:pointer"><span style="display:block;font-size:20px">${ic}</span>${n}</button>`).join('')}</div>
      <input id="pfFamText" maxlength="120" placeholder="${state.kind === 'shopping' ? 'e.g. Milk' : state.kind === 'reminders' ? 'e.g. Book the car service' : state.kind === 'tomorrow' ? 'e.g. Take mince out' : 'e.g. Bin night tonight'}" style="width:100%;box-sizing:border-box;padding:12px;border-radius:12px;border:1px solid var(--t-line,#E7E0D4);font-size:16px;margin-bottom:8px" onkeydown="if(event.key==='Enter')PartnerFamily.add()">
      ${state.kind === 'reminders' ? '<input id="pfFamDue" type="date" style="width:100%;box-sizing:border-box;padding:10px;border-radius:12px;border:1px solid var(--t-line,#E7E0D4);margin-bottom:8px">' : ''}
      <button class="btn" style="width:100%" onclick="PartnerFamily.add()">Add</button>
      <div class="sub" style="margin-top:6px">Shows on the kitchen iPad within about 2 minutes.</div>`);
    // calendar
    if (!cal) html += card(state.loading ? 'Loading…' : 'The calendar hasn\'t loaded yet. <button class="btn" onclick="PartnerFamily.reload()">Try again</button>');
    else {
      for (let i = 0; i < 7; i++) {
        const d = addDays(today, i), ev = cal.events.filter(e => e.date === d).sort((a, b) => String(a.start || '').localeCompare(String(b.start || '')));
        if (!ev.length && i > 1) continue;
        html += card(`<div class="tiny" style="margin-bottom:4px">${i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : esc(dayName(d))}</div>${ev.map(e => eventRow(e, people)).join('') || '<div class="sub">Nothing on.</div>'}`);
      }
    }
    // kids
    const kids = c.kids && c.kids.day === today ? c.kids.list : null;
    if (kids && kids.length) html += card(`<div class="tiny" style="margin-bottom:6px">Kids today</div>${kids.map(k => {
      const used = screenMinutes(k.screen, now), on = k.screen.find(s => !s.stop), over = k.limit > 0 && used > k.limit;
      return `<div style="padding:8px 0;border-bottom:1px solid var(--t-line,#EEE)"><b>${esc(k.name)}</b>
        <div class="sub">⭐ ${k.done} of ${k.total} quests${k.waiting ? ' · ⏳ ' + k.waiting + ' waiting for a grown-up' : ''}</div>
        <div class="sub" style="${over ? 'color:#C75B45;font-weight:700' : ''}">📺 ${mins(used)}${k.limit > 0 ? ' of ' + mins(k.limit) : ''} screen time${on ? ' · on now since ' + esc(to12(on.start)) : ''}</div></div>`;
    }).join('')}`);
    html += `<div class="sub" style="text-align:center;margin:10px 0"><button class="btn" onclick="PartnerFamily.reload()">↻ Update</button> <button class="btn" style="background:#fff;color:#2B2722;border:1px solid var(--t-line,#E7E0D4)" onclick="PartnerFamily.forget()">Remove the Family keys</button></div>`;
    el.innerHTML = html;
  }

  let host = null;
  const api = {
    render(el) { host = el; render(el); const c = get(CACHE); if (localStorage.getItem(KEY) && (!c || !c.at || Date.now() - c.at > 5 * 60e3)) api.reload(); },
    async reload() { state.loading = true; const r = await refresh(); state.loading = false; state.msg = r === 'key' ? "GitHub didn't accept the read key. Ask Jaimi to check it." : r === 'offline' ? 'Offline — showing the last update.' : ''; render(host); },
    async saveKey() {
      const v = (document.getElementById('pfFamKey') || {}).value || '';
      if (!/^(github_pat_|ghp_)[A-Za-z0-9_]{20,250}$/.test(v.trim())) { host.innerHTML = setupHtml("That doesn't look like a GitHub key."); return; }
      const add = ((document.getElementById('pfFamAddKey') || {}).value || '').trim();
      if (add && !/^(github_pat_|ghp_)[A-Za-z0-9_]{20,250}$/.test(add)) { host.innerHTML = setupHtml("The add key doesn't look like a GitHub key."); return; }
      localStorage.setItem(KEY, v.trim()); if (add) localStorage.setItem(ADD_KEY, add);
      const r = await refresh();
      if (r === 'key') { localStorage.removeItem(KEY); host.innerHTML = setupHtml("GitHub didn't accept that key. Ask Jaimi to check it can read family-hub-data."); return; }
      render(host);
    },
    kind(k) { state.kind = k; state.msg = ''; render(host); },
    async add() {
      const t = document.getElementById('pfFamText'); if (!t || !t.value.trim()) return;
      state.msg = 'Adding…'; const due = (document.getElementById('pfFamDue') || {}).value;
      const r = await addToInbox({ kind: state.kind, text: t.value, due });
      state.msg = r === 'ok' ? `${KINDS[state.kind][0]} Added: ${txt(t.value, 60)}` : r === 'nokey' ? 'To add things, paste the add key: tap "Remove the Family keys" below and set up again with both keys.' : r === 'key' ? "Couldn't add it: the add key can't write to the Family Hub inbox." : r === 'empty' ? 'Type something first.' : "Couldn't reach GitHub. Try again.";
      render(host);
    },
    forget() { localStorage.removeItem(KEY); localStorage.removeItem(ADD_KEY); localStorage.removeItem(CACHE); render(host); },
    _test: { cleanCalendar, kidsToday, screenMinutes, addToInbox, todayISO }
  };
  window.PartnerFamily = api;
})();

// The Brain dump screen: speak or type, tick entries, "Make sense of it", then choose where each item goes.
import * as D from './dump.mjs';
import { SUPPORT } from './core.mjs';
import * as V from '../voice.mjs';
import { upsertTask } from '../copilot/store.mjs';

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch { return d; } };
const readList = k => { const raw = localStorage.getItem(k), v = raw === null ? [] : JSON.parse(raw); if (!Array.isArray(v)) throw new Error('Saved data could not be read, so nothing was changed.'); return v; };
const ui = { draft: '', picked: new Set(), plan: null, said: '' };
const entries = () => read(D.KEY, { entries: [] }).entries || [];

export const CSS = `.dmp textarea{min-height:96px}.dmprow{display:flex;gap:8px;margin-top:8px}.dmprow .btn{flex:1}.mic{flex:0 0 64px;border:0;border-radius:14px;background:var(--sun-soft);font-size:26px;min-height:52px}.mic[aria-pressed=true]{background:var(--rose-soft)}
.ent{display:grid;grid-template-columns:44px minmax(0,1fr) 40px;gap:6px;align-items:start;padding:10px 0;border-top:1px solid var(--line-soft)}.ent input{width:24px;height:24px;margin:2px 8px;accent-color:var(--coral)}.ent small{display:block;font-weight:800;font-size:12px;color:var(--ink-faint)}.ent p{margin:2px 0 0;white-space:pre-wrap;overflow-wrap:anywhere}.ent button{border:0;background:transparent;min-height:40px;color:var(--ink-faint)}
.it{border-top:1px solid var(--line-soft);padding:10px 0;display:grid;gap:6px}.it .f{display:flex;gap:6px;flex-wrap:wrap}.it select,.it input[type=date],.it input[type=time]{min-height:44px;border:1.5px solid var(--line);border-radius:12px;background:var(--paper);color:var(--ink);font:700 14px inherit;font-family:inherit;padding:0 8px}.first{border:2px solid var(--coral);border-radius:18px;padding:12px;background:var(--sun-soft);font-weight:800;margin:0 0 12px}`;

const DEST = [['planner', '🗓️ Planner'], ['tasks', '✅ Tasks'], ['inbox', '📥 Inbox'], ['keep', '✖ Leave it']];
function planHtml() {
  const p = ui.plan, first = p.items.find(i => i.n === p.first);
  return `${p.heavy ? `<div class="help" style="margin-bottom:12px">Some of this sounds really heavy. You don't have to sort it on your own: ${SUPPORT.map(s => `<a href="tel:${s.tel}">${esc(s.n)} ${esc(s.say)}</a>`).join(' · ')}</div>` : ''}
    ${first ? `<div class="first">☝️ Start here: ${esc(first.title)}</div>` : ''}
    <form id="dmpPlan">${Object.entries(D.KINDS).map(([k, n]) => { const its = p.items.filter(i => i.kind === k); return its.length ? `<section class="card"><h2>${n}</h2>${its.map(i => `<div class="it"><input type="text" name="title${i.n}" value="${esc(i.title)}" aria-label="What"><div class="f"><select name="dest${i.n}" aria-label="Where should it go">${DEST.map(([v, t]) => `<option value="${v}"${i.dest === v ? ' selected' : ''}>${t}</option>`).join('')}</select><input type="date" name="date${i.n}" value="${esc(i.date)}" aria-label="Day"><input type="time" name="time${i.n}" value="${esc(i.time)}" aria-label="Time"></div></div>`).join('')}</section>` : ''; }).join('')}
    <div class="dmprow"><button type="button" class="btn soft" data-dmp="back">‹ Back</button><button type="submit" class="btn">Add to my plan</button></div></form>
    <div class="dmprow"><button type="button" class="btn soft small" data-dmp="claude">📋 Copy to ask Claude</button></div><div class="none" role="status">${esc(ui.said)}</div>`;
}
export function dumpHtml() {
  if (ui.plan) return planHtml();
  const all = entries(), n = all.filter(e => ui.picked.has(e.id)).length;
  return `<section class="card dmp"><h2>🧠 Empty your head</h2><textarea data-dmp-text placeholder="Say it or type it. Messy is fine." aria-label="Brain dump">${esc(ui.draft)}</textarea>
      <div class="dmprow"><button type="button" class="mic" id="dmpMic" aria-label="Speak instead of typing">🎤</button><button type="button" class="btn" data-dmp="save">Save dump</button></div>
      ${V.supported(window) ? '' : '<div class="none">To speak: tap in the box, then the 🎤 on your keyboard.</div>'}<div class="none" role="status">${esc(ui.said)}</div></section>
    <section class="card"><h2>Your dumps</h2>${all.length ? `<div class="dmprow" style="margin:0 0 8px"><button type="button" class="btn" data-dmp="sort">✨ Make sense of ${n ? n + ' ticked' : 'new ones'}</button></div>` : ''}
      ${all.slice(0, 40).map(e => `<div class="ent"><input type="checkbox" data-pickdump="${esc(e.id)}"${ui.picked.has(e.id) ? ' checked' : ''} aria-label="Pick the dump from ${esc(D.stamp(e.at))}"><div><small>${esc(D.stamp(e.at))}${e.plannedAt ? ' · ✅ planned' : ''}</small><p>${esc(e.text)}</p></div><button type="button" data-dmp="del" data-id="${esc(e.id)}" aria-label="Delete">✕</button></div>`).join('') || '<div class="none">Nothing yet.</div>'}</section>`;
}
export function afterDraw() {
  const mic = document.getElementById('dmpMic'), box = document.querySelector('[data-dmp-text]'); if (mic && box) V.attach(mic, box);
}
function apply(form, redraw) {
  const at = new Date().toISOString(), day = today(), chosen = ui.plan.items.map(i => ({ ...i, title: String(form['title' + i.n].value).trim().slice(0, 140), dest: form['dest' + i.n].value, date: form['date' + i.n].value, time: form['time' + i.n].value })).filter(i => i.title && i.dest !== 'keep');
  try {
    const blocks = readList('plan_blocks'), inbox = readList('cp_inbox_v1');
    for (const i of chosen.filter(i => i.dest === 'tasks')) upsertTask(D.task(i, uid(), day, at));
    const toPlan = chosen.filter(i => i.dest === 'planner'), toInbox = chosen.filter(i => i.dest === 'inbox');
    if (toPlan.length) localStorage.setItem('plan_blocks', JSON.stringify([...blocks, ...toPlan.map(i => D.block(i, uid(), day))]));
    if (toInbox.length) localStorage.setItem('cp_inbox_v1', JSON.stringify([...inbox, ...toInbox.map(i => ({ id: uid(), text: i.title, at, source: 'park' }))]));
    localStorage.setItem(D.KEY, JSON.stringify(D.markPlanned(read(D.KEY, { entries: [] }), ui.plan.ids, at)));
    const count = d => chosen.filter(i => i.dest === d).length;
    ui.said = chosen.length ? `✓ Added ${count('planner')} to Planner, ${count('tasks')} to Tasks, ${count('inbox')} to Inbox.` : 'Nothing added. Your dumps are kept.';
    ui.plan = null; ui.picked.clear(); redraw(); window.scrollTo(0, 0);
  } catch (err) { alert(err.message || 'That could not be saved.'); }
}
export function wire(redraw) {
  document.addEventListener('input', e => { if (e.target.matches('[data-dmp-text]')) { ui.draft = e.target.value; ui.said = ''; } });
  document.addEventListener('change', e => { const id = e.target.dataset && e.target.dataset.pickdump; if (id) { e.target.checked ? ui.picked.add(id) : ui.picked.delete(id); redraw(); } });
  document.addEventListener('submit', e => { if (e.target.id === 'dmpPlan') { e.preventDefault(); apply(e.target.elements, redraw); } });
  document.addEventListener('click', async e => {
    const t = e.target.closest('[data-dmp]'); if (!t) return;
    const a = t.dataset.dmp;
    if (a === 'save') { try { localStorage.setItem(D.KEY, JSON.stringify(D.entryAdd(read(D.KEY, { entries: [] }), ui.draft, uid(), new Date().toISOString()))); ui.draft = ''; ui.said = '✓ Saved. It’s out of your head.'; } catch (err) { ui.said = err.message; } return redraw(); }
    if (a === 'sort') {
      const all = entries(), ids = ui.picked.size ? all.filter(x => ui.picked.has(x.id)) : all.filter(x => !x.plannedAt);
      if (!ids.length) { ui.said = 'Tick the dumps you want to sort.'; return redraw(); }
      ui.plan = { ...D.plan(ids, today()), ids: ids.map(x => x.id) }; ui.said = ''; redraw(); return window.scrollTo(0, 0);
    }
    if (a === 'back') { ui.plan = null; ui.said = ''; return redraw(); }
    if (a === 'del') { if (confirm('Delete this dump?')) { localStorage.setItem(D.KEY, JSON.stringify(D.entryRemove(read(D.KEY, { entries: [] }), t.dataset.id))); ui.picked.delete(t.dataset.id); redraw(); } return; }
    if (a === 'claude') { const text = D.claudePrompt(entries().filter(x => ui.plan.ids.includes(x.id))); try { await navigator.clipboard.writeText(text); t.textContent = '✓ Copied. Paste it into Claude.'; } catch { t.textContent = 'Could not copy on this device.'; } }
  });
}

// One 🎤 for the whole app: tap into any text box in any section, then tap the mic and talk.
import * as V from '../voice.mjs';
const SKIP = /password|email|number|date|time|search|url|tel|checkbox|radio|file|color|range|hidden|button|submit/;
const usable = el => !!el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !SKIP.test(el.type))) && !el.readOnly && !el.disabled;
if (V.supported(window)) {
  let last = null, live = null;
  const btn = Object.assign(document.createElement('button'), { type: 'button', id: 'lhVoice' });
  btn.style.cssText = 'position:fixed;right:16px;bottom:180px;z-index:49;width:52px;height:52px;border-radius:50%;border:2px solid #f1e1bd;background:#fff3c4;font-size:24px;box-shadow:0 4px 12px rgba(0,0,0,.15);display:none';
  document.body.appendChild(btn);
  const box = { get value() { return live ? live.value : ''; }, set value(v) { if (live) live.value = live.tagName === 'INPUT' ? v.replace(/\n/g, ' ') : v; }, dispatchEvent: e => live && live.dispatchEvent(new live.ownerDocument.defaultView.Event(e.type, { bubbles: true })) };
  btn.addEventListener('pointerdown', e => e.preventDefault()); // keep the cursor where it is
  btn.addEventListener('click', () => { if (!live || btn.getAttribute('aria-pressed') !== 'true') live = last; }, true);
  V.attach(btn, box, { onState: on => { btn.style.background = on ? '#ffe8dc' : '#fff3c4'; } });
  const onFocus = e => { if (usable(e.target)) { last = e.target; btn.style.display = 'block'; } };
  const seen = new WeakSet();
  const watch = doc => { if (doc && !seen.has(doc)) { seen.add(doc); doc.addEventListener('focusin', onFocus, true); } };
  const sweep = () => { watch(document); document.querySelectorAll('iframe').forEach(f => { try { watch(f.contentDocument); } catch { /* another site */ } });
    if (last && (!last.isConnected || !last.getClientRects().length) && btn.getAttribute('aria-pressed') !== 'true') { last = null; btn.style.display = 'none'; } };
  sweep(); setInterval(sweep, 1500);
}

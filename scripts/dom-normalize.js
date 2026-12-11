(() => {
  const hex = s => s.replace(/#([0-9a-f]{3,8})\b/gi, (_, h) => { if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h.slice(0, 6), 16); return `rgb(${n >> 16 & 255} ${n >> 8 & 255} ${n & 255})`; });
  const st = s => hex((s || '').toLowerCase()).replace(/rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/g, 'rgb($1 $2 $3)').replace(/\s*([:;,])\s*/g, '$1').replace(/([:\s(,])0px\b/g, '$10').replace(/;$/, '').split(';').filter(Boolean).sort().join(';');
  const out = [];
  const walk = (el, dep) => {
    if (el.nodeType === 3) { const t = el.textContent.replace(/\s+/g, ' ').trim(); if (t) out.push('  '.repeat(dep) + '"' + t + '"'); return; }
    if (el.nodeType !== 1) return;
    const tag = el.tagName.toLowerCase();
    if (tag === 'script' || tag === 'style') return;
    const cls = (el.getAttribute('class') || '').split(/\s+/).filter(Boolean).sort().join('.');
    const a = [];
    for (const k of ['href', 'role', 'aria-label', 'aria-pressed', 'aria-expanded', 'title', 'type', 'value', 'placeholder', 'disabled', 'src', 'tabindex']) { if (el.hasAttribute(k)) a.push(k + '=' + (k === 'src' ? el.getAttribute(k).replace(/^\/?assets\//, 'A/').slice(0, 40) : el.getAttribute(k))); }
    const s = st(el.getAttribute('style')); if (s) a.push('style=' + s);
    out.push('  '.repeat(dep) + tag + (cls ? '.' + cls : '') + (a.length ? ' [' + a.join(' | ') + ']' : ''));
    if (tag === 'svg') return;
    let prevText = null;
    const kids = [];
    el.childNodes.forEach(c => { if (c.nodeType === 3) { prevText = (prevText || '') + c.textContent; } else { if (prevText !== null) { kids.push({ t: prevText }); prevText = null; } kids.push({ n: c }); } });
    if (prevText !== null) kids.push({ t: prevText });
    kids.forEach(k => k.n ? walk(k.n, dep + 1) : walk({ nodeType: 3, textContent: k.t }, dep + 1));
  };
  const root = document.querySelector(window.__NSEL || '#app');
  walk(root, 0);
  return out.join('\n');
})()

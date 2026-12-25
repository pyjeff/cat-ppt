/* ppt-forge · editor.js —— 浏览器内编辑模式（由 runtime.js 按需加载，E 键开关）
   单击选中 · 拖动移动 · 右下角手柄缩放（按住 Shift 只改宽度）· 方向键微调（Shift ×10）
   双击改字 · A− / A+ 字号 · B 加粗 · Ctrl+D 复制 · Delete 删除 · Ctrl+Z 撤销 · Ctrl+S 保存
   保存：用 scripts/serve.mjs 打开时直接写回文件；双击打开的本地文件则下载修改后的 HTML
*/
(function () {
  if (window.PFEditor) return;
  const root = document.documentElement;
  const deck = document.querySelector('.deck');
  let on = false, sel = null, editingText = null, drag = null;
  const undo = [];

  const css = `
  html.pf-editing .slide.is-active * { cursor: default; }
  html.pf-editing .slide.is-active [contenteditable="true"] { cursor: text; outline: 2px dashed #ffb020 !important; outline-offset: 3px; }
  .pf-sel { outline: 2px solid #3d7dff !important; outline-offset: 2px; }
  .pf-hover { outline: 1px dashed rgba(61,125,255,.7) !important; outline-offset: 2px; }
  #pf-ed-bar { position: fixed; z-index: 1000; left: 50%; top: 12px; transform: translateX(-50%); display: flex; gap: 4px; align-items: center;
    padding: 6px 8px; border-radius: 12px; background: rgba(20,22,28,.94); color: #e8eaf0; font: 13px/1 "Microsoft YaHei", sans-serif; box-shadow: 0 8px 30px rgba(0,0,0,.35); user-select: none; }
  #pf-ed-bar button { all: unset; padding: 7px 10px; border-radius: 8px; cursor: pointer; color: #e8eaf0; }
  #pf-ed-bar button:hover { background: rgba(255,255,255,.1); }
  #pf-ed-bar button.primary { background: #3d7dff; color: #fff; }
  #pf-ed-bar .sep { width: 1px; height: 18px; background: rgba(255,255,255,.15); margin: 0 4px; }
  #pf-ed-bar .info { opacity: .6; padding: 0 6px; max-width: 220px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  #pf-ed-handle { position: fixed; z-index: 1001; width: 12px; height: 12px; border-radius: 3px; background: #3d7dff; border: 2px solid #fff; cursor: nwse-resize; display: none; }
  #pf-ed-toast { position: fixed; z-index: 1002; left: 50%; bottom: 40px; transform: translateX(-50%); padding: 10px 16px; border-radius: 10px; background: rgba(20,22,28,.94); color: #fff; font: 14px "Microsoft YaHei", sans-serif; display: none; }`;
  const style = document.createElement('style'); style.id = 'pf-ed-style'; style.textContent = css;
  const bar = document.createElement('div'); bar.id = 'pf-ed-bar';
  bar.innerHTML = `<span class="info">编辑模式</span><span class="sep"></span>
    <button data-a="parent" title="选中上一级">↑ 上一级</button>
    <button data-a="smaller" title="字号减小">A−</button><button data-a="bigger" title="字号增大">A+</button>
    <button data-a="bold" title="加粗"><b>B</b></button>
    <button data-a="dup" title="复制（Ctrl+D）">复制</button><button data-a="del" title="删除（Delete）">删除</button>
    <span class="sep"></span><button data-a="undo" title="撤销（Ctrl+Z）">撤销</button>
    <button data-a="save" class="primary" title="保存（Ctrl+S）">保存</button><button data-a="exit" title="退出（E）">完成</button>`;
  const handle = document.createElement('div'); handle.id = 'pf-ed-handle';
  const toast = document.createElement('div'); toast.id = 'pf-ed-toast';
  [style, bar, handle, toast].forEach(n => n.setAttribute('data-pf-ui', ''));

  const activeSlide = () => deck.querySelector('.slide.is-active');
  const scale = () => { const m = (deck.style.transform || '').match(/scale\(([\d.]+)\)/); return m ? parseFloat(m[1]) : 1; };
  const say = (msg, ms = 1800) => { toast.textContent = msg; toast.style.display = 'block'; clearTimeout(say.t); say.t = setTimeout(() => toast.style.display = 'none', ms); };
  const info = el => { const t = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 14); return `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.split(' ').filter(c => !c.startsWith('pf-'))[0] : ''}${t ? ' · ' + t : ''}`; };

  function snapshot() { const s = activeSlide(); if (!s) return; undo.push({ slide: s, html: s.innerHTML }); if (undo.length > 80) undo.shift(); }
  function doUndo() {
    const u = undo.pop(); if (!u) return say('没有可撤销的操作');
    select(null); u.slide.innerHTML = u.html; u.slide.querySelectorAll('.pf-sel,.pf-hover').forEach(n => n.classList.remove('pf-sel', 'pf-hover'));
    if (window.PFCharts) window.PFCharts.renderAll(u.slide);
  }

  function select(el) {
    if (sel) sel.classList.remove('pf-sel');
    endText();
    sel = el;
    if (sel) { sel.classList.add('pf-sel'); bar.querySelector('.info').textContent = info(sel); }
    else bar.querySelector('.info').textContent = '编辑模式 · 单击选中';
    place();
  }
  function place() {
    if (!sel || !on) { handle.style.display = 'none'; return; }
    const r = sel.getBoundingClientRect();
    handle.style.display = 'block'; handle.style.left = (r.right - 6) + 'px'; handle.style.top = (r.bottom - 6) + 'px';
  }
  function pickable(t) {
    const s = activeSlide();
    if (!s || !s.contains(t) || t === s) return null;
    // 行内元素（b/em/span）选中其所在的块
    while (t && t !== s && getComputedStyle(t).display === 'inline' && t.parentElement !== s) t = t.parentElement;
    if (t && t.closest('svg') && t.tagName.toLowerCase() !== 'svg') t = t.closest('svg');
    return t === s ? null : t;
  }
  function hasText(el) { return Array.from(el.childNodes).some(n => n.nodeType === 3 && n.textContent.trim()) || el.matches('h1,h2,h3,h4,p,li,td,th,span,b,em,div') && el.textContent.trim() && !el.querySelector('div,section,figure,ul,ol,table,img,svg'); }
  function startText(el) {
    if (!hasText(el)) return say('这个元素里没有可直接修改的文字，先点“上一级”或选中文字本身');
    snapshot(); editingText = el; el.setAttribute('contenteditable', 'true'); el.setAttribute('spellcheck', 'false'); el.focus();
    const rg = document.createRange(); rg.selectNodeContents(el); const ss = getSelection(); ss.removeAllRanges(); ss.addRange(rg);
  }
  function endText() { if (editingText) { editingText.removeAttribute('contenteditable'); editingText.removeAttribute('spellcheck'); editingText = null; } }

  function offsetOf(el) {
    const cs = getComputedStyle(el);
    if (cs.position === 'static') { el.style.position = 'relative'; return { left: 0, top: 0 }; }
    return { left: parseFloat(cs.left) || 0, top: parseFloat(cs.top) || 0, right: cs.right, bottom: cs.bottom };
  }
  function moveBy(el, dx, dy) {
    const o = offsetOf(el);
    const cs = getComputedStyle(el);
    if (cs.position === 'absolute' && el.style.right && !el.style.left) { el.style.right = (parseFloat(cs.right) - dx) + 'px'; }
    else { el.style.left = (o.left + dx) + 'px'; if (cs.position === 'absolute') el.style.right = 'auto'; }
    if (cs.position === 'absolute' && el.style.bottom && !el.style.top) { el.style.bottom = (parseFloat(cs.bottom) - dy) + 'px'; }
    else { el.style.top = (o.top + dy) + 'px'; if (cs.position === 'absolute') el.style.bottom = 'auto'; }
  }

  function onDown(e) {
    if (!on || e.button !== 0 || e.target.closest('[data-pf-ui]')) return;
    if (editingText && editingText.contains(e.target)) return;
    const t = pickable(e.target);
    if (!t) { select(null); return; }
    e.preventDefault();
    if (t !== sel) select(t);
    snapshot();
    const k = scale();
    drag = { x: e.clientX, y: e.clientY, k, moved: false };
  }
  function onMove(e) {
    if (!on) return;
    if (drag && sel) {
      const dx = (e.clientX - drag.x) / drag.k, dy = (e.clientY - drag.y) / drag.k;
      if (!drag.moved && Math.hypot(dx, dy) < 3) return;
      drag.moved = true; drag.x = e.clientX; drag.y = e.clientY;
      if (drag.resize) {
        const r = sel.getBoundingClientRect();
        sel.style.width = Math.max(10, r.width / drag.k + dx) + 'px';
        if (!e.shiftKey && !getComputedStyle(sel).aspectRatio.includes('/')) sel.style.height = Math.max(10, r.height / drag.k + dy) + 'px';
        if (sel.matches('[data-chart]') && window.PFCharts) window.PFCharts.render(sel);
      } else moveBy(sel, dx, dy);
      place();
      return;
    }
    const s = activeSlide();
    s && s.querySelectorAll('.pf-hover').forEach(n => n.classList.remove('pf-hover'));
    const t = pickable(e.target);
    if (t && t !== sel) t.classList.add('pf-hover');
  }
  function onUp() { if (drag && !drag.moved) undo.pop(); drag = null; }
  function onDbl(e) { if (!on) return; const t = pickable(e.target); if (t) { select(t); startText(t); } }
  handle.addEventListener('mousedown', e => { if (!sel) return; e.preventDefault(); e.stopPropagation(); snapshot(); drag = { x: e.clientX, y: e.clientY, k: scale(), moved: false, resize: true }; });

  function act(a) {
    if (a === 'exit') return toggle(false);
    if (a === 'save') return save();
    if (a === 'undo') return doUndo();
    if (!sel) return say('先单击选中一个元素');
    if (a === 'parent') { const p = sel.parentElement; if (p && !p.classList.contains('slide')) select(p); return; }
    snapshot();
    if (a === 'smaller' || a === 'bigger') {
      const fs = parseFloat(getComputedStyle(sel).fontSize); sel.style.fontSize = Math.max(8, fs + (a === 'bigger' ? 2 : -2)) + 'px';
    } else if (a === 'bold') {
      sel.style.fontWeight = parseInt(getComputedStyle(sel).fontWeight, 10) >= 600 ? '400' : '700';
    } else if (a === 'dup') {
      const c = sel.cloneNode(true); c.classList.remove('pf-sel'); sel.after(c); select(c); moveBy(c, 16, 16);
      if (window.PFCharts) c.querySelectorAll('[data-chart]').forEach(n => window.PFCharts.render(n));
    } else if (a === 'del') {
      const n = sel; select(null); n.remove();
    }
    place();
  }
  bar.addEventListener('click', e => { const b = e.target.closest('button'); if (b) act(b.dataset.a); });

  function onKey(e) {
    if (!on) return;
    const k = e.key;
    if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 's') { e.preventDefault(); e.stopImmediatePropagation(); return save(); }
    if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z' && !editingText) { e.preventDefault(); e.stopImmediatePropagation(); return doUndo(); }
    if (editingText) { if (k === 'Escape') { e.preventDefault(); endText(); } e.stopImmediatePropagation(); return; }
    if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'd') { e.preventDefault(); e.stopImmediatePropagation(); return act('dup'); }
    if ((k === 'Delete' || k === 'Backspace') && sel) { e.preventDefault(); e.stopImmediatePropagation(); return act('del'); }
    if (k === 'Enter' && sel) { e.preventDefault(); e.stopImmediatePropagation(); return startText(sel); }
    if (k === 'Escape') { e.stopImmediatePropagation(); return sel ? select(null) : toggle(false); }
    if (sel && k.startsWith('Arrow')) {
      e.preventDefault(); e.stopImmediatePropagation();
      const d = e.shiftKey ? 10 : 1; snapshot();
      moveBy(sel, k === 'ArrowLeft' ? -d : k === 'ArrowRight' ? d : 0, k === 'ArrowUp' ? -d : k === 'ArrowDown' ? d : 0); place();
    }
  }

  // ---------- 保存 ----------
  function serialize() {
    const doc = document.documentElement.cloneNode(true);
    doc.querySelectorAll('[data-pf-ui], .deck-chrome').forEach(n => n.remove());
    const stage = doc.querySelector('.deck-stage');
    if (stage) { const d = stage.querySelector('.deck'); stage.replaceWith(d); }
    const d = doc.querySelector('.deck'); if (d) { d.style.removeProperty('transform'); if (!d.getAttribute('style')) d.removeAttribute('style'); }
    doc.classList.remove('pf-editing', 'is-export', 'is-overview');
    if (!doc.getAttribute('class')) doc.removeAttribute('class');
    doc.querySelectorAll('*').forEach(n => {
      n.classList && n.classList.remove('is-active', 'pf-sel', 'pf-hover');
      if (n.classList && !n.classList.length) n.removeAttribute('class');
      ['data-index', 'contenteditable', 'spellcheck', 'data-chart-max'].forEach(a => n.removeAttribute(a));
      if (n.hasAttribute && n.hasAttribute('data-pf-auto-i')) { n.style.removeProperty('--i'); n.removeAttribute('data-pf-auto-i'); if (!n.getAttribute('style')) n.removeAttribute('style'); }
    });
    doc.querySelectorAll('[data-chart]').forEach(n => { n.innerHTML = ''; });
    const theme = doc.querySelector('#theme'); if (theme && theme.dataset.orig) { theme.setAttribute('href', theme.dataset.orig); theme.removeAttribute('data-orig'); }
    return '<!doctype html>\n' + doc.outerHTML.replace(/\n{3,}/g, '\n\n') + '\n';
  }
  async function save() {
    endText();
    const html = serialize();
    const file = decodeURIComponent(location.pathname.split('/').pop() || 'index.html');
    if (location.protocol.startsWith('http')) {
      try {
        const r = await fetch('/__pf/save?path=' + encodeURIComponent(decodeURIComponent(location.pathname)), { method: 'POST', headers: { 'Content-Type': 'text/html; charset=utf-8' }, body: html });
        if (r.ok) return say('已保存到 ' + file + '（首次保存会留一份 .bak 备份）');
      } catch (e) { /* 落到下载 */ }
    }
    if (window.showSaveFilePicker) {
      try {
        const h = await window.showSaveFilePicker({ suggestedName: file, types: [{ description: 'HTML', accept: { 'text/html': ['.html'] } }] });
        const w = await h.createWritable(); await w.write(html); await w.close();
        return say('已保存');
      } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    a.download = file; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    say('已下载修改后的 ' + file + '，用它替换原文件即可');
  }

  function toggle(v) {
    on = v === undefined ? !on : v;
    root.classList.toggle('pf-editing', on);
    if (on) {
      document.head.appendChild(style); document.body.append(bar, handle, toast);
      select(null); say('编辑模式：单击选中，拖动移动，双击改字，Ctrl+S 保存', 2600);
    } else {
      select(null); [bar, handle].forEach(n => n.remove());
      activeSlide() && activeSlide().querySelectorAll('.pf-hover').forEach(n => n.classList.remove('pf-hover'));
    }
  }

  document.addEventListener('mousedown', onDown, true);
  document.addEventListener('mousemove', onMove, true);
  document.addEventListener('mouseup', onUp, true);
  document.addEventListener('dblclick', onDbl, true);
  document.addEventListener('keydown', onKey, true);
  addEventListener('resize', place);
  document.addEventListener('pf:slidechange', () => select(null));

  window.PFEditor = { toggle, save, serialize, isOn: () => on };
})();

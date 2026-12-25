/* ppt-forge · runtime.js
   放映：← → 空格 PgUp PgDn Home End 翻页 · F 全屏 · O 总览 · N 备注 · E 编辑模式 · 触屏左右滑
   URL 参数：?export=1 平铺所有页（转换/截图用） · ?theme=<名> 临时换主题 · #/3 跳到第 3 页
*/
(function () {
  const SELF = document.currentScript ? document.currentScript.src : '';
  const params = new URLSearchParams(location.search);
  const root = document.documentElement;
  const isExport = params.has('export');
  if (isExport) root.classList.add('is-export');

  // 临时换主题：<link id="theme" href=".../themes/xxx.css">
  const themeParam = params.get('theme');
  let themeReady = Promise.resolve();
  if (themeParam) {
    const link = document.getElementById('theme');
    const next = link && link.getAttribute('href').replace(/[^/]+\.css$/, themeParam + '.css');
    if (link && next !== link.getAttribute('href')) {
      link.dataset.orig = link.getAttribute('href');
      themeReady = new Promise(r => {
        link.addEventListener('load', r, { once: true });
        link.addEventListener('error', r, { once: true });
        setTimeout(r, 5000); // 兜底，避免永远等待
      });
      link.href = next;
    }
  }

  function boot() {
    const deck = document.querySelector('.deck');
    if (!deck) return;
    if (!deck.parentElement.classList.contains('deck-stage')) {
      const stage = document.createElement('div');
      stage.className = 'deck-stage';
      deck.parentNode.insertBefore(stage, deck);
      stage.appendChild(deck);
    }
    const slides = Array.from(deck.querySelectorAll(':scope > .slide'));
    slides.forEach((s, i) => {
      s.dataset.index = i + 1;
      s.querySelectorAll('[data-anim]').forEach((el, k) => {
        if (!el.style.getPropertyValue('--i')) { el.style.setProperty('--i', k); el.setAttribute('data-pf-auto-i', ''); }
      });
    });

    // 图表：先让所有页可见，按真实尺寸画完，再交给 go() 只留当前页
    slides.forEach(s => s.classList.add('is-active'));
    if (window.PFCharts) window.PFCharts.renderAll(document);

    // 就绪标记：字体 + 图片都加载完，转换器和截图脚本等待它
    const imgs = Array.from(document.images).map(img => img.complete ? Promise.resolve() :
      new Promise(r => { img.addEventListener('load', r, { once: true }); img.addEventListener('error', r, { once: true }); }));
    Promise.all([document.fonts ? document.fonts.ready : Promise.resolve(), ...imgs])
      .then(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))
      .then(() => { window.__pfReady = true; });

    if (isExport) { slides.forEach(s => s.classList.add('is-active')); return; }

    // ---------- 放映界面 ----------
    const progress = mk('div', 'deck-chrome deck-progress'); progress.appendChild(document.createElement('i'));
    const counter = mk('div', 'deck-chrome deck-counter');
    const notes = mk('div', 'deck-chrome deck-notes');
    document.body.append(progress, counter, notes);

    let cur = 0;
    const transOf = s => s.dataset.transition || root.dataset.transition || '';
    function go(n, fromHash) {
      const prev = cur;
      cur = Math.max(0, Math.min(slides.length - 1, n));
      // 一镜到底：记下上一页中带 data-morph-id 的元素位置
      const k = (parseFloat((deck.style.transform.match(/scale\(([\d.]+)\)/) || [])[1]) || 1);
      const before = {};
      if (prev !== cur && slides[prev].classList.contains('is-active')) {
        slides[prev].querySelectorAll('[data-morph-id]').forEach(el => {
          const cs = getComputedStyle(el);
          const m = (cs.transform || '').match(/matrix\(([^)]+)\)/);
          const rot = m ? Math.atan2(Number(m[1].split(',')[1]), Number(m[1].split(',')[0])) * 180 / Math.PI : 0;
          before[el.dataset.morphId] = { rect: el.getBoundingClientRect(), rot };
        });
      }
      slides.forEach((s, i) => s.classList.toggle('is-active', i === cur));
      const t = transOf(slides[cur]);
      const dur = parseInt(slides[cur].dataset.transitionDur || root.dataset.transitionDur || '', 10) || (t === 'morph' ? 1800 : 500);
      if (prev !== cur && t && !root.classList.contains('is-overview')) {
        if (t === 'morph') {
          slides[cur].querySelectorAll('[data-morph-id]').forEach(el => {
            const prevInfo = before[el.dataset.morphId]; if (!prevInfo) return;
            const a = prevInfo.rect;
            const b = el.getBoundingClientRect();
            if (!b.width || !b.height) return;
            const cs = getComputedStyle(el);
            const m = (cs.transform || '').match(/matrix\(([^)]+)\)/);
            const curRot = m ? Math.atan2(Number(m[1].split(',')[1]), Number(m[1].split(',')[0])) * 180 / Math.PI : 0;
            const dx = ((a.left + a.width / 2) - (b.left + b.width / 2)) / k;
            const dy = ((a.top + a.height / 2) - (b.top + b.height / 2)) / k;
            const sx = a.width / b.width, sy = a.height / b.height;
            el.animate([
              { transformOrigin: 'center center', transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy}) rotate(${prevInfo.rot}deg)` },
              { transformOrigin: 'center center', transform: `translate(0px, 0px) scale(1, 1) rotate(${curRot}deg)` }
            ], { duration: dur, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
          });
          slides[cur].animate([{ opacity: .55 }, { opacity: 1 }], { duration: Math.min(700, dur * 0.45) });
        } else if (t === 'fade') slides[cur].animate([{ opacity: 0 }, { opacity: 1 }], { duration: dur });
        else if (t === 'push') slides[cur].animate([{ transform: `translateY(${cur > prev ? 40 : -40}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: dur, easing: 'cubic-bezier(.2,.7,.2,1)' });
      }
      progress.firstChild.style.width = ((cur + 1) / slides.length * 100) + '%';
      counter.textContent = (cur + 1) + ' / ' + slides.length;
      const n2 = slides[cur].querySelector('.notes');
      notes.textContent = n2 ? n2.textContent.trim() : '（本页没有备注）';
      if (!fromHash) history.replaceState(null, '', '#/' + (cur + 1));
      document.dispatchEvent(new CustomEvent('pf:slidechange', { detail: cur }));
    }
    function editor() {
      if (window.PFEditor) return window.PFEditor.toggle();
      const s = document.createElement('script');
      s.src = SELF.replace(/runtime\.js(\?.*)?$/, 'editor.js');
      s.onload = () => window.PFEditor && window.PFEditor.toggle(true);
      s.onerror = () => alert('没找到 editor.js（应与 runtime.js 在同一目录）');
      document.head.appendChild(s);
    }
    function fromHash() {
      const m = location.hash.match(/#\/(\d+)/);
      go(m ? parseInt(m[1], 10) - 1 : 0, true);
    }

    function fit() {
      if (root.classList.contains('is-overview')) return;
      const k = Math.min(innerWidth / deck.offsetWidth, innerHeight / deck.offsetHeight);
      deck.style.transform = 'scale(' + k + ')';
    }
    addEventListener('resize', fit);
    fit();

    addEventListener('keydown', e => {
      if (e.target.isContentEditable || /input|textarea|select|button/i.test(e.target.tagName)) return;
      const k = e.key;
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(k)) { e.preventDefault(); go(cur + 1); }
      else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(k)) { e.preventDefault(); go(cur - 1); }
      else if (k === 'Home') go(0);
      else if (k === 'End') go(slides.length - 1);
      else if (k === 'f' || k === 'F') { document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen(); }
      else if (k === 'n' || k === 'N') notes.classList.toggle('is-open');
      else if ((k === 'e' || k === 'E') && !e.ctrlKey && !e.metaKey) editor();
      else if (k === 'o' || k === 'O') { root.classList.toggle('is-overview'); deck.style.transform = ''; fit(); }
      else if (k === 'Escape') { root.classList.remove('is-overview'); notes.classList.remove('is-open'); fit(); }
    });
    deck.addEventListener('click', e => {
      if (!root.classList.contains('is-overview')) return;
      const s = e.target.closest('.slide');
      if (s) { root.classList.remove('is-overview'); go(slides.indexOf(s)); fit(); }
    });
    let tx = null;
    addEventListener('touchstart', e => { if (e.target.closest('input, button, select, [data-lab]')) return; tx = e.touches[0].clientX; }, { passive: true });
    addEventListener('touchend', e => {
      if (tx === null) return;
      const dx = e.changedTouches[0].clientX - tx; tx = null;
      if (Math.abs(dx) > 50) go(cur + (dx < 0 ? 1 : -1));
    });
    addEventListener('hashchange', fromHash);
    fromHash();
  }

  function mk(tag, cls) { const el = document.createElement(tag); el.className = cls; return el; }

  const domReady = document.readyState === 'loading' ? new Promise(r => document.addEventListener('DOMContentLoaded', r, { once: true })) : Promise.resolve();
  Promise.all([domReady, themeReady]).then(boot);
})();

/* ppt-forge · charts.js
   <div class="chart" data-chart='{"type":"bar","labels":["Q1","Q2"],"series":[{"name":"营收","values":[12,18]}],"unit":"亿"}'></div>
   type: bar（竖柱）| hbar（横条）| line | pie | donut
   可选：unit 单位、showValues（默认 true）、showLegend（默认多序列/饼图 true）、colorByPoint（单序列逐条着色）、min / max 轴范围、colors 自定义色数组
   同一份 JSON 会被转换器写成 PPTX 原生图表，所以数据必须写全、写真。
*/
(function () {
  const NS = 'http://www.w3.org/2000/svg';

  function css(el, name, fallback) {
    const v = getComputedStyle(el).getPropertyValue(name).trim();
    return v || fallback;
  }
  function palette(el, spec) {
    if (spec.colors && spec.colors.length) return spec.colors;
    return ['--c1', '--c2', '--c3', '--c4', '--c5', '--c6'].map((n, i) => css(el, n, ['#2f5bff', '#00b3a4', '#ff8a3d', '#a35cff', '#f0b400', '#8a909c'][i]));
  }
  function node(tag, attrs, parent) {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function text(parent, x, y, str, o) {
    const t = node('text', Object.assign({ x, y, 'font-size': 15, fill: o.color, 'font-family': o.font, 'text-anchor': o.anchor || 'middle', 'dominant-baseline': o.baseline || 'auto', 'font-weight': o.weight || 400 }, o.attrs || {}), parent);
    t.textContent = str;
    return t;
  }
  function fmt(v, unit) {
    const s = Math.abs(v) >= 1000 ? v.toLocaleString('zh-CN') : String(+v.toFixed(2));
    return s + (unit || '');
  }
  function niceMax(v) {
    if (v <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / p;
    const steps = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
    return steps.find(s => n <= s + 1e-9) * p;
  }

  function render(el) {
    let spec;
    try { spec = JSON.parse(el.getAttribute('data-chart')); } catch (e) { el.textContent = '图表 JSON 格式错误'; return; }
    el.innerHTML = '';
    const W = el.clientWidth || 600, H = el.clientHeight || 360;
    const svg = node('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H }, el);
    const o = {
      color: css(el, '--text-2', '#4a4f5a'), strong: css(el, '--text-1', '#15171c'),
      line: css(el, '--line', '#dfe2e8'), font: getComputedStyle(el).fontFamily
    };
    const cols = palette(el, spec);
    const series = spec.series || [];
    const labels = spec.labels || [];
    const showValues = spec.showValues !== false;
    const type = spec.type || 'bar';

    // 图例（多序列或饼图；支持 showLegend: false 显式关闭）
    let top = 12;
    const showLegend = spec.showLegend !== undefined ? !!spec.showLegend : (type === 'pie' || type === 'donut' || series.length > 1);
    const legendItems = (type === 'pie' || type === 'donut') ? labels : (series.length > 1 ? series.map(s => s.name) : []);
    if (showLegend && legendItems.length && type !== 'pie' && type !== 'donut') {
      let lx = 0;
      legendItems.forEach((name, i) => {
        node('rect', { x: lx, y: 4, width: 14, height: 14, rx: 3, fill: cols[i % cols.length] }, svg);
        const t = text(svg, lx + 22, 16, name, Object.assign({}, o, { anchor: 'start' }));
        lx += 22 + t.getComputedTextLength() + 28;
      });
      top = 42;
    }

    if (type === 'pie' || type === 'donut') {
      const vals = (series[0] || { values: [] }).values;
      const total = vals.reduce((a, b) => a + b, 0) || 1;
      const legendW = showLegend ? Math.min(280, W * 0.48) : 0;
      const R = Math.min((W - legendW) / 2, H / 2) - 12;
      const cx = showLegend ? (R + 12) : (W / 2), cy = H / 2;
      let a0 = -Math.PI / 2;
      vals.forEach((v, i) => {
        const a1 = a0 + v / total * Math.PI * 2;
        const large = a1 - a0 > Math.PI ? 1 : 0;
        const p = `M${cx},${cy} L${cx + R * Math.cos(a0)},${cy + R * Math.sin(a0)} A${R},${R} 0 ${large} 1 ${cx + R * Math.cos(a1)},${cy + R * Math.sin(a1)} Z`;
        node('path', { d: p, fill: cols[i % cols.length], stroke: css(el, '--bg', '#fff'), 'stroke-width': 2 }, svg);
        a0 = a1;
      });
      if (type === 'donut') node('circle', { cx, cy, r: R * 0.58, fill: css(el, '--bg', '#fff') }, svg);
      if (showLegend) {
        const lx = cx + R + 32;
        const step = Math.min(44, (H - 20) / Math.max(1, labels.length));
        const ly0 = cy - step * (labels.length - 1) / 2;
        labels.forEach((name, i) => {
          const y = ly0 + i * step;
          node('rect', { x: lx, y: y - 8, width: 16, height: 16, rx: 4, fill: cols[i % cols.length] }, svg);
          const pctStr = showValues ? ('  ' + Math.round(vals[i] / total * 100) + '%') : '';
          const nameT = text(svg, lx + 26, y + 6, name, Object.assign({}, o, { anchor: 'start', attrs: { 'font-size': 15 } }));
          if (showValues) {
            const pctX = Math.max(W - 4, lx + 26 + nameT.getComputedTextLength() + 48);
            text(svg, Math.min(W - 4, pctX), y + 6, pctStr.trim(), Object.assign({}, o, { anchor: 'end', weight: 700, color: o.strong, attrs: { 'font-size': 15 } }));
          }
        });
      }
      return;
    }

    const allVals = series.flatMap(s => s.values);
    const rawMin = Math.min(...allVals, 0);
    const rawMax = Math.max(...allVals, 0);
    const vmin = spec.min !== undefined ? spec.min : (rawMin < 0 ? -niceMax(Math.abs(rawMin) * 1.12) : 0);
    const vmax = spec.max !== undefined ? spec.max : (rawMax > 0 ? niceMax(rawMax * 1.12) : 0);
    const span = (vmax - vmin) || 1;
    el.setAttribute('data-chart-min', vmin);
    el.setAttribute('data-chart-max', vmax); // 转换器读取，保证 PPTX 坐标轴一致
    const colorByPoint = !!spec.colorByPoint && series.length === 1;

    if (type === 'hbar') {
      const labelW = Math.min(180, W * 0.28);
      const x0 = labelW + 12, x1 = W - (showValues ? 74 : 12);
      const band = (H - top) / Math.max(1, labels.length);
      const bh = Math.min(36, band * 0.62 / series.length);
      const zeroX = x0 + (x1 - x0) * (0 - vmin) / span;
      if (vmin < 0) node('line', { x1: zeroX, x2: zeroX, y1: top, y2: H - 6, stroke: o.color, 'stroke-width': 1.2, 'stroke-dasharray': '4 3' }, svg);
      labels.forEach((lab, i) => {
        const cy = top + band * i + band / 2;
        text(svg, labelW, cy + 5, lab, Object.assign({}, o, { anchor: 'end' }));
        series.forEach((s, k) => {
          const v = s.values[i] || 0;
          const y = cy - (bh * series.length) / 2 + k * bh;
          const vx = x0 + (x1 - x0) * (v - vmin) / span;
          const bx = Math.min(zeroX, vx), bw = Math.abs(vx - zeroX);
          const fill = colorByPoint ? cols[i % cols.length] : cols[k % cols.length];
          node('rect', { x: bx, y, width: Math.max(0, bw), height: bh - 4, rx: 4, fill }, svg);
          if (showValues) {
            const tx = v >= 0 ? (vx + 8) : (vx - 8);
            text(svg, tx, y + bh / 2 + 3, fmt(v, spec.unit), Object.assign({}, o, { anchor: v >= 0 ? 'start' : 'end', weight: 700, color: o.strong }));
          }
        });
      });
      return;
    }

    // bar / line：坐标轴（支持负值 vmin < 0）
    const left = 58, bottom = H - 36, right = W - 10;
    const yOf = v => bottom - (bottom - top) * (v - vmin) / span;
    const ticks = 4;
    for (let t = 0; t <= ticks; t++) {
      const val = vmin + span * t / ticks;
      const y = yOf(val);
      node('line', { x1: left, x2: right, y1: y, y2: y, stroke: o.line, 'stroke-width': 1 }, svg);
      text(svg, left - 10, y + 5, fmt(val, ''), Object.assign({}, o, { anchor: 'end', attrs: { 'font-size': 13 } }));
    }
    if (vmin < 0 && vmax > 0) {
      const zy = yOf(0);
      node('line', { x1: left, x2: right, y1: zy, y2: zy, stroke: o.color, 'stroke-width': 1.5, 'stroke-dasharray': '4 3' }, svg);
    }
    const band = (right - left) / Math.max(1, labels.length);
    labels.forEach((lab, i) => text(svg, left + band * i + band / 2, H - 10, lab, o));

    if (type === 'line') {
      const allPts = series.map(s => s.values.map((v, i) => [left + band * i + band / 2, yOf(v)]));
      series.forEach((s, k) => {
        const pts = allPts[k];
        node('polyline', { points: pts.map(p => p.join(',')).join(' '), fill: 'none', stroke: cols[k % cols.length], 'stroke-width': 3.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg);
        pts.forEach((p, i) => {
          node('circle', { cx: p[0], cy: p[1], r: 5, fill: cols[k % cols.length] }, svg);
          if (showValues) {
            // 多序列防碰撞：若存在其他序列在同 X 位置且位于本点上方 26px 内，则本标签放到点下方
            let below = false;
            if (series.length > 1) {
              for (let m = 0; m < series.length; m++) {
                if (m === k) continue;
                const oy = allPts[m][i][1];
                if (oy <= p[1] && (p[1] - oy) < 26 && (oy < p[1] || m < k)) { below = true; break; }
              }
            }
            const ly = below ? Math.min(bottom - 4, p[1] + 20) : Math.max(top + 12, p[1] - 12);
            text(svg, p[0], ly, fmt(s.values[i], spec.unit), Object.assign({}, o, { weight: 700, color: o.strong, attrs: { 'font-size': 14 } }));
          }
        });
      });
      return;
    }

    // bar（支持负值向下画柱）
    const groupW = band * 0.64;
    const bw = groupW / Math.max(1, series.length);
    const zeroY = yOf(0);
    labels.forEach((lab, i) => {
      series.forEach((s, k) => {
        const v = s.values[i] || 0;
        const vy = yOf(v);
        const y = Math.min(zeroY, vy), h = Math.abs(vy - zeroY);
        const x = left + band * i + (band - groupW) / 2 + k * bw;
        const fill = colorByPoint ? cols[i % cols.length] : cols[k % cols.length];
        node('rect', { x: x + 2, y, width: Math.max(0, bw - 4), height: Math.max(0, h), rx: 4, fill }, svg);
        if (showValues) {
          const ty = v >= 0 ? Math.max(top + 12, y - 8) : Math.min(bottom - 4, y + h + 16);
          text(svg, x + bw / 2, ty, fmt(v, spec.unit), Object.assign({}, o, { weight: 700, color: o.strong, attrs: { 'font-size': 14 } }));
        }
      });
    });
  }

  window.PFCharts = {
    renderAll(scope) { (scope || document).querySelectorAll('[data-chart]').forEach(render); },
    render
  };
})();

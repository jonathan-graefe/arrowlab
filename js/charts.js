'use strict';
/* Small dependency-free SVG charts. Colours come from CSS variables (see app.css), so
   light and dark mode swap in one place. Every chart can carry a data table. */
const Charts = (() => {
  const { s, h } = U;
  const W = 340;
  const M = { l: 38, r: 14, t: 14, b: 24 };

  // ---------------------------------------------------------------- tooltip
  let tipEl = null;
  function showTip(content, cx, cy) {
    if (!tipEl) { tipEl = h('div', { class: 'tip', role: 'status' }); document.body.append(tipEl); }
    tipEl.replaceChildren(...[content].flat());
    tipEl.style.display = 'block';
    const r = tipEl.getBoundingClientRect();
    const left = U.clamp(cx - r.width / 2, 8, window.innerWidth - r.width - 8);
    let top = cy - r.height - 14;
    if (top < 8) top = cy + 18;
    tipEl.style.left = left + 'px';
    tipEl.style.top = top + 'px';
  }
  function hideTip() { if (tipEl) tipEl.style.display = 'none'; }
  window.addEventListener('scroll', hideTip, true);
  window.addEventListener('hashchange', hideTip);
  document.addEventListener('pointerdown', e => { if (!e.target.closest || !e.target.closest('.chart')) hideTip(); });

  const tipRows = (title, rows) => [
    h('div', { class: 'tip-title' }, title),
    ...rows.map(r => h('div', { class: 'tip-row' },
      r.color && h('span', { class: 'swatch', style: { background: r.color } }), h('span', null, r.name), h('b', null, r.value))),
  ];

  // ---------------------------------------------------------------- scales
  function niceTicks(min, max, count = 4) {
    if (!isFinite(min) || !isFinite(max)) { min = 0; max = 1; }
    if (min === max) { min -= 1; max += 1; }
    const raw = (max - min) / count, mag = 10 ** Math.floor(Math.log10(raw)), norm = raw / mag;
    const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
    const lo = Math.floor(min / step + 1e-9) * step, hi = Math.ceil(max / step - 1e-9) * step;
    const ticks = [];
    for (let v = lo; v <= hi + step / 2; v += step) ticks.push(+v.toFixed(8));
    return { lo, hi, ticks, step };
  }
  const digitsFor = step => step >= 1 ? 0 : step >= 0.1 ? 1 : 2;

  function frame(height, yt, yFmt) {
    const H = height;
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img' });
    const sy = y => H - M.b - (y - yt.lo) / (yt.hi - yt.lo) * (H - M.t - M.b);
    const d = digitsFor(yt.step);
    for (const t of yt.ticks) {
      svg.append(s('line', { x1: M.l, x2: W - M.r, y1: sy(t), y2: sy(t), class: t === yt.lo ? 'axis' : 'grid' }));
      svg.append(s('text', { x: M.l - 6, y: sy(t) + 3.5, class: 'tick', 'text-anchor': 'end' }, yFmt ? yFmt(t) : U.fmt(t, d)));
    }
    return { svg, sy, H };
  }

  function refLines(svg, refs, sy) {
    for (const r of refs || []) {
      if (isFinite(r.y)) svg.append(s('line', { x1: M.l, x2: W - M.r, y1: sy(r.y), y2: sy(r.y), class: 'ref' }));
    }
  }
  /** Name and number of each reference line, on a small plate so data crossing it stays readable. */
  function refLabels(svg, refs, sy, H) {
    for (const r of refs || []) {
      if (!isFinite(r.y)) continue;
      const w = r.label.length * 5.5 + 10;
      const below = sy(r.y) - 17 < 2;                 // no room above the line: put the label under it
      const top = below ? sy(r.y) + 4 : sy(r.y) - 17;
      svg.append(s('rect', { x: W - M.r - w, y: top, width: w, height: 14, rx: 4, class: 'ref-plate' }));
      svg.append(s('text', { x: W - M.r - 5, y: top + 10.5, class: 'ref-label', 'text-anchor': 'end' }, r.label));
    }
  }

  function xTicks(svg, ticks, sx, H) {
    for (const t of ticks || []) svg.append(s('text', { x: sx(t.x), y: H - 7, class: 'tick', 'text-anchor': t.anchor || 'middle' }, t.label));
  }

  /** Evenly spread tick labels for an ordinal x axis. */
  function spreadTicks(n, labelOf, max = 5) {
    if (n <= 0) return [];
    const count = Math.min(max, n), out = [];
    for (let i = 0; i < count; i++) {
      const x = count === 1 ? 0 : Math.round(i * (n - 1) / (count - 1));
      out.push({ x, label: labelOf(x), anchor: i === 0 && count > 1 ? 'start' : i === count - 1 && count > 1 ? 'end' : 'middle' });
    }
    return out;
  }

  // ---------------------------------------------------------------- line chart
  /** opts: { series:[{name,color,points:[{x,y}],dots}], refs:[{y,label}], ticks:[{x,label}], yFmt, tipTitle(x), yMin, yMax, height } */
  function line(opts) {
    const series = opts.series.filter(sr => sr.points.length);
    const ys = series.flatMap(sr => sr.points.map(p => p.y)).concat((opts.refs || []).map(r => r.y)).filter(isFinite);
    if (!ys.length) return empty();
    if (opts.yMin != null) ys.push(opts.yMin);
    if (opts.yMax != null) ys.push(opts.yMax);
    const yt = niceTicks(Math.min(...ys), Math.max(...ys));
    const xs = series.flatMap(sr => sr.points.map(p => p.x));
    const x0 = Math.min(...xs), x1 = Math.max(...xs);
    const { svg, sy, H } = frame(opts.height || 180, yt, opts.yFmt);
    const sx = x => x1 === x0 ? (M.l + W - M.r) / 2 : M.l + 8 + (x - x0) / (x1 - x0) * (W - M.l - M.r - 16);
    xTicks(svg, opts.ticks, sx, H);
    refLines(svg, opts.refs, sy);
    const fmtY = opts.yFmt || (v => U.fmt(v, opts.digits == null ? digitsFor(yt.step) : opts.digits));

    for (const sr of series) {
      const d = sr.points.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join('');
      if (sr.points.length > 1 && !sr.dotsOnly) svg.append(s('path', { d, class: 'line', style: `stroke:${sr.color}` }));
      if (sr.dots !== false && sr.points.length <= 45) {
        for (const p of sr.points) svg.append(s('circle', { cx: sx(p.x), cy: sy(p.y), r: sr.points.length > 24 ? 2.6 : 3.6, class: 'dot', style: `fill:${sr.color}` }));
      }
    }

    refLabels(svg, opts.refs, sy, H);
    const cross = s('line', { y1: M.t, y2: H - M.b, class: 'cross', style: 'display:none' });
    const marks = s('g');
    svg.append(cross, marks);
    const xsSorted = [...new Set(xs)].sort((a, b) => a - b);
    const pick = ev => {
      const r = svg.getBoundingClientRect();
      const px = (ev.clientX - r.left) / r.width * W;
      let best = xsSorted[0];
      for (const x of xsSorted) if (Math.abs(sx(x) - px) < Math.abs(sx(best) - px)) best = x;
      cross.setAttribute('x1', sx(best)); cross.setAttribute('x2', sx(best)); cross.style.display = '';
      marks.replaceChildren();
      const rows = [];
      for (const sr of series) {
        const p = sr.points.find(q => q.x === best);
        if (!p) continue;
        marks.append(s('circle', { cx: sx(p.x), cy: sy(p.y), r: 5, class: 'dot', style: `fill:${sr.color}` }));
        rows.push({ color: sr.color, name: sr.name, value: fmtY(p.y) });
      }
      showTip(tipRows(opts.tipTitle ? opts.tipTitle(best) : String(best), rows), r.left + sx(best) / W * r.width, r.top + M.t / H * r.height);
    };
    svg.addEventListener('pointerdown', pick);
    svg.addEventListener('pointermove', ev => { if (ev.pointerType === 'mouse' || ev.buttons) pick(ev); });
    svg.addEventListener('pointerleave', () => { cross.style.display = 'none'; marks.replaceChildren(); hideTip(); });
    return svg;
  }

  // ---------------------------------------------------------------- column chart
  /** opts: { data:[{label,value,tip}], color, refs, yFmt, ticks:[{x,label}], height, partial: index of a period still running (drawn lighter) } */
  function bars(opts) {
    const data = opts.data;
    if (!data.length) return empty();
    const ys = data.map(d => d.value).concat((opts.refs || []).map(r => r.y)).filter(isFinite);
    const yt = niceTicks(0, Math.max(1e-9, ...ys));
    const { svg, sy, H } = frame(opts.height || 170, yt, opts.yFmt);
    const band = (W - M.l - M.r) / data.length;
    const bw = Math.max(2, Math.min(24, band - 2));
    const sx = i => M.l + band * i + band / 2;
    const color = opts.color || 'var(--series-1)';
    const fmtY = opts.yFmt || (v => U.fmt(v, opts.digits || 0));
    data.forEach((d, i) => {
      if (!(d.value > 0)) return;
      const x = sx(i) - bw / 2, y = sy(d.value), y0 = sy(0), r = Math.min(4, bw / 2, y0 - y);
      const path = `M${x},${y0}V${y + r}Q${x},${y} ${x + r},${y}H${x + bw - r}Q${x + bw},${y} ${x + bw},${y + r}V${y0}Z`;
      svg.append(s('path', { d: path, style: `fill:${d.color || color}`, opacity: opts.partial === i ? 0.5 : 1 }));
    });
    refLines(svg, opts.refs, sy);
    refLabels(svg, opts.refs, sy, H);
    xTicks(svg, opts.ticks || spreadTicks(data.length, i => data[i].label, opts.maxTicks || 6).map(t => ({ ...t, anchor: 'middle' })), sx, H);
    const pick = ev => {
      const r = svg.getBoundingClientRect();
      const i = U.clamp(Math.floor(((ev.clientX - r.left) / r.width * W - M.l) / band), 0, data.length - 1);
      const d = data[i];
      showTip(tipRows(d.tip || d.label, [{ color: d.color || color, name: opts.name || 'Value', value: fmtY(d.value) }]),
        r.left + sx(i) / W * r.width, r.top + sy(d.value) / H * r.height);
    };
    svg.addEventListener('pointerdown', pick);
    svg.addEventListener('pointermove', ev => { if (ev.pointerType === 'mouse') pick(ev); });
    svg.addEventListener('pointerleave', hideTip);
    return svg;
  }

  // ---------------------------------------------------------------- horizontal bars (HTML)
  /** rows: [{label, value, display, chip}] — one colour, value at the bar end. */
  function hbars(rows, opts = {}) {
    const max = opts.max || Math.max(1e-9, ...rows.map(r => r.value));
    return h('div', { class: 'hbars' + (opts.wide ? ' wide' : '') }, rows.map(r => h('div', { class: 'hbar' },
      h('span', { class: 'hbar-label' }, r.chip ? h('span', { class: 'chip ' + r.chip }, r.label) : r.label),
      h('span', { class: 'hbar-track' }, h('span', { class: 'hbar-fill', style: { width: (U.clamp(r.value / max, 0, 1) * 100).toFixed(1) + '%', background: opts.color || 'var(--series-1)' } })),
      h('span', { class: 'hbar-value' }, r.display))));
  }

  // ---------------------------------------------------------------- calendar heatmap
  /** map: date -> value, for the last `weeks` weeks. One hue, light to dark. */
  function calendar(map, weeks = 26, unit = 'arrows') {
    const cell = 11, gap = 2, left = 22, top = 14;
    const lastWeek = U.weekStart(U.today()), first = U.addDays(lastWeek, -7 * (weeks - 1));
    const vals = Object.entries(map).filter(([d]) => d >= first).map(([, v]) => v).filter(v => v > 0).sort((a, b) => a - b);
    const q = [0.25, 0.5, 0.75].map(p => U.quantile(vals, p));
    const step = v => !v ? 0 : v <= q[0] ? 1 : v <= q[1] ? 2 : v <= q[2] ? 3 : 4;
    const width = left + weeks * (cell + gap), height = top + 7 * (cell + gap) + 2;
    const svg = s('svg', { viewBox: `0 0 ${width} ${height}`, class: 'chart calendar', role: 'img' });
    ['Mon', 'Wed', 'Fri', 'Sun'].forEach((d, i) => svg.append(s('text', { x: 0, y: top + (i * 2) * (cell + gap) + 9, class: 'tick' }, d)));
    let lastMonth = -1, lastLabel = -9;
    for (let w = 0; w < weeks; w++) {
      const week = U.addDays(first, 7 * w), month = U.parse(U.addDays(week, 6)).getMonth();
      if (month !== lastMonth) {
        if (w - lastLabel >= 3 && w < weeks - 1) { svg.append(s('text', { x: left + w * (cell + gap), y: 9, class: 'tick' }, U.fmtDate(U.addDays(week, 6), { month: 'short' }))); lastLabel = w; }
        lastMonth = month;
      }
      for (let d = 0; d < 7; d++) {
        const date = U.addDays(week, d);
        if (date > U.today()) continue;
        const v = map[date] || 0;
        const rect = s('rect', { x: left + w * (cell + gap), y: top + d * (cell + gap), width: cell, height: cell, rx: 2.5, class: 'heat heat-' + step(v) });
        rect.addEventListener('pointerdown', ev => { ev.stopPropagation(); showTip(tipRows(U.fmtDateLong(date), [{ name: unit, value: U.fmt(v) }]), ev.clientX, ev.clientY); });
        svg.append(rect);
      }
    }
    return h('div', null, svg, h('div', { class: 'heat-legend' }, 'Less', ...[0, 1, 2, 3, 4].map(i => h('span', { class: 'heat-key heat-' + i })), 'More'));
  }

  function spark(values, color = 'var(--series-1)') {
    const v = values.filter(isFinite);
    if (v.length < 2) return h('span');
    const lo = Math.min(...v), hi = Math.max(...v), w = 72, ht = 22;
    const pts = v.map((y, i) => `${(i / (v.length - 1) * (w - 6) + 3).toFixed(1)},${(ht - 3 - (hi === lo ? 0.5 : (y - lo) / (hi - lo)) * (ht - 6)).toFixed(1)}`);
    const last = pts[pts.length - 1].split(',');
    return s('svg', { viewBox: `0 0 ${w} ${ht}`, class: 'spark', 'aria-hidden': 'true' },
      s('polyline', { points: pts.join(' '), class: 'line', style: `stroke:${color}` }),
      s('circle', { cx: last[0], cy: last[1], r: 2.6, style: `fill:${color}` }));
  }

  const empty = (text = 'Not enough data yet') => h('div', { class: 'empty-chart' }, text);

  const legend = items => h('div', { class: 'legend' }, items.map(i =>
    h('span', { class: 'legend-item' }, h('span', { class: 'swatch' + (i.dashed ? ' dashed' : ''), style: { background: i.dashed ? 'none' : i.color } }), i.name)));

  /** Card with title, optional subtitle, body and an optional data table (the non-visual twin of the chart). */
  function card(title, sub, body, table) {
    return h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h3', null, title), sub && h('p', { class: 'sub' }, sub)),
      body,
      table && table.rows.length ? h('details', { class: 'table-view' },
        h('summary', null, 'Data table'),
        h('div', { class: 'table-scroll' }, h('table', null,
          h('thead', null, h('tr', null, table.head.map(c => h('th', null, c)))),
          h('tbody', null, table.rows.map(r => h('tr', null, r.map(c => h('td', null, c)))))))) : null);
  }

  return { line, bars, hbars, calendar, spark, legend, card, empty, spreadTicks, showTip, hideTip, tipRows };
})();

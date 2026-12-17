'use strict';
/* Target face drawing and the touch plotter. The SVG works in centimetres from the
   face centre; screen y points down, so stored +y (high) is drawn at -y. */
const Target = (() => {
  const { s, h } = U;

  /** Half-width of the visible area in cm. 'gold' zooms to the 8-ring for compound-size groups. */
  function viewRadius(face, zoom) {
    const w = Rounds.ringWidth(face);
    return zoom === 'gold' ? w * 3 * 1.1 : Rounds.outerRadius(face) * 1.08;
  }

  function faceGroup(face) {
    const g = s('g'), w = Rounds.ringWidth(face);
    for (let k = face.minRing; k <= 10; k++) {
      const hidden = face.compoundInner && k === 10;       // compound spot shows only the inner ten
      g.append(s('circle', { r: (11 - k) * w, fill: Rounds.RING_FILL(k), stroke: hidden ? 'none' : (k === 3 ? '#ffffff' : '#222222'),
        'stroke-width': 0.8, 'vector-effect': 'non-scaling-stroke' }));
    }
    g.append(s('circle', { r: w / 2, fill: 'none', stroke: '#222222', 'stroke-width': 0.8, 'vector-effect': 'non-scaling-stroke' }));
    const c = w * 0.1;
    g.append(s('path', { d: `M${-c},0H${c}M0,${-c}V${c}`, stroke: '#222222', 'stroke-width': 0.8, 'vector-effect': 'non-scaling-stroke' }));
    return g;
  }

  /** How arrow marks are drawn: 'scale' = real shaft diameter, 'small' or 'large' = fixed dots (Me → Arrow marks). */
  const marksMode = () => Store.state.profile.arrowMarks || 'scale';

  /** Radius of an arrow mark in cm. To-scale marks never get smaller than `min` × view size, so thin shafts stay visible on a whole face. */
  function markRadius(V, dia, min) {
    const mode = marksMode();
    if (mode === 'small') return V * 0.017;
    if (mode === 'large') return V * 0.034;
    return Math.max((dia || 0) / 20, V * min);
  }

  /** Arrow marks. In group pictures to-scale marks are see-through, so sixty fat indoor shafts still show where the group is dense. */
  function arrowDots(arrows, V, dia, plotting) {
    const g = s('g');
    // pictures that pool several sessions (hundreds of arrows) are density pictures: always small dots
    const pooled = !plotting && arrows.length > 100;
    const r = pooled ? V * 0.017 : markRadius(V, dia, plotting ? 0.021 : 0.017);
    // see-through only where the real shaft is larger than a plain dot; thin shafts on a big face stay solid dots
    const cls = 'arrow' + (!plotting && !pooled && marksMode() === 'scale' && (dia || 0) / 20 > V * 0.017 ? ' scale' : '');
    for (const a of arrows) {
      if (a.px == null) continue;
      g.append(s('circle', { cx: a.px, cy: -a.py, r, class: cls + (a.cur ? ' cur' : '') + (a.dim ? ' dim' : '') }));
    }
    return g;
  }

  /** Group centre and 2-sigma ellipse (holds about 86% of a normally distributed group). */
  function groupOverlay(g, V) {
    const el = s('g', { class: 'group-overlay' });
    const deg = -g.ellipse.angle * 180 / Math.PI;
    el.append(s('ellipse', { cx: g.mx, cy: -g.my, rx: 2 * g.ellipse.a, ry: 2 * g.ellipse.b, transform: `rotate(${deg} ${g.mx} ${-g.my})`,
      class: 'ellipse', 'vector-effect': 'non-scaling-stroke' }));
    const c = V * 0.05;
    el.append(s('path', { d: `M${g.mx - c},${-g.my}H${g.mx + c}M${g.mx},${-g.my - c}V${-g.my + c}`, class: 'mpi-halo', 'vector-effect': 'non-scaling-stroke' }));
    el.append(s('path', { d: `M${g.mx - c},${-g.my}H${g.mx + c}M${g.mx},${-g.my - c}V${-g.my + c}`, class: 'mpi', 'vector-effect': 'non-scaling-stroke' }));
    return el;
  }

  /** Static face with arrows. opts: { arrows, zoom, dia, group, plotting } */
  function render(face, opts = {}) {
    const V = viewRadius(face, opts.zoom);
    const svg = s('svg', { viewBox: `${-V} ${-V} ${2 * V} ${2 * V}`, class: 'target', role: 'img', 'aria-label': face.name });
    svg.append(s('rect', { x: -V, y: -V, width: 2 * V, height: 2 * V, class: 'target-bg' }));
    svg.append(faceGroup(face));
    if (opts.arrows) svg.append(arrowDots(opts.arrows, V, opts.dia, !!opts.plotting));
    if (opts.group) svg.append(groupOverlay(opts.group, V));
    return svg;
  }

  /** Bounds of a triple-spot layout in units of the spot radius: { x0, x1, y0, y1 } with a margin around the spots. */
  function spotBounds(lay, margin) {
    const xs = lay.at.map(p => p[0]), ys = lay.at.map(p => p[1]);
    return { x0: Math.min(...xs) - margin, x1: Math.max(...xs) + margin, y0: Math.min(...ys) - margin, y1: Math.max(...ys) + margin };
  }

  /** Small picture of a triple face that shows which spot is being plotted. active: spot index, filled: spots that already hold an arrow. */
  function spotMap(layoutKey, active, filled) {
    const lay = Rounds.SPOTS[layoutKey], b = spotBounds(lay, 1.2);
    const svg = s('svg', { viewBox: `${b.x0} ${-b.y1} ${b.x1 - b.x0} ${b.y1 - b.y0}`, class: 'spot-map ' + layoutKey, 'aria-hidden': 'true' });
    lay.at.forEach(([x, y], i) => svg.append(s('circle', { cx: x, cy: -y, r: 1, class: 'spot' + (i === active ? ' on' : filled[i] ? ' done' : '') })));
    return h('div', { class: 'spot-map-box ' + layoutKey }, svg);
  }

  /** A whole triple face with every arrow on its own spot. opts: { dia, groups: [group per spot] } */
  function renderSpots(face, layoutKey, arrows, opts = {}) {
    const lay = Rounds.SPOTS[layoutKey], R = Rounds.outerRadius(face), V = R * 1.08, b = spotBounds(lay, 1.12);
    const svg = s('svg', { viewBox: `${b.x0 * R} ${-b.y1 * R} ${(b.x1 - b.x0) * R} ${(b.y1 - b.y0) * R}`, class: 'target spots ' + layoutKey, role: 'img',
      'aria-label': `${lay.name}: ${lay.labels.join(', ')}` });
    svg.append(s('rect', { x: b.x0 * R, y: -b.y1 * R, width: (b.x1 - b.x0) * R, height: (b.y1 - b.y0) * R, class: 'target-bg' }));
    lay.at.forEach(([x, y], i) => {
      const g = s('g', { transform: `translate(${x * R} ${-y * R})` }, faceGroup(face), arrowDots(arrows.filter(a => a.spot === i), V, opts.dia, false));
      if (opts.groups && opts.groups[i]) g.append(groupOverlay(opts.groups[i], V));
      svg.append(g);
    });
    return svg;
  }

  /**
   * Interactive plotter. Touch and drag: the aim point sits above the finger and a loupe
   * shows the exact spot with the arrow's real diameter; lifting the finger places the arrow.
   * opts: { face, dia, zoom, arrows, onCommit(px, py), corner: element shown in the top right corner }
   */
  function plotter(opts) {
    const { face, dia } = opts;
    const V = viewRadius(face, opts.zoom);
    const svg = render(face, { ...opts, plotting: true });
    const aim = s('g', { class: 'aim', style: 'display:none' },
      s('circle', { r: markRadius(V, dia, 0.021), class: 'aim-dot' }));
    svg.append(aim);

    const L = V / 3.4;
    const loupeSvg = s('svg', { class: 'target' });
    // the loupe always shows shafts at their real diameter: that is what decides a line cutter
    const shafts = s('g');
    for (const a of opts.arrows || []) if (a.px != null) shafts.append(s('circle', { cx: a.px, cy: -a.py, r: Math.max(dia / 20, L * 0.03), class: 'arrow' + (a.cur ? ' cur' : '') + (a.dim ? ' dim' : '') }));
    loupeSvg.append(s('rect', { x: -3 * V, y: -3 * V, width: 6 * V, height: 6 * V, class: 'target-bg' }), faceGroup(face), shafts);
    const loupeAim = s('g', null,
      s('circle', { r: dia / 20, class: 'aim-shaft', 'vector-effect': 'non-scaling-stroke' }),
      s('path', { d: `M${-L * 0.3},0H${-dia / 20}M${dia / 20},0H${L * 0.3}M0,${-L * 0.3}V${-dia / 20}M0,${dia / 20}V${L * 0.3}`, class: 'aim-cross', 'vector-effect': 'non-scaling-stroke' }));
    loupeSvg.append(loupeAim);
    const loupeLabel = h('div', { class: 'loupe-score' });
    const loupe = h('div', { class: 'loupe', style: { display: 'none' } }, loupeSvg, loupeLabel);
    const wrap = h('div', { class: 'target-wrap plot' }, svg, opts.corner || null, loupe);

    let active = false, pos = null;
    const locate = ev => {
      const r = svg.getBoundingClientRect();
      const lift = ev.pointerType === 'mouse' ? 0 : r.height * 0.15;      // keep the aim point clear of the finger
      const px = U.clamp((ev.clientX - r.left) / r.width * 2 * V - V, -V, V);
      const py = U.clamp(-((ev.clientY - lift - r.top) / r.height * 2 * V - V), -V, V);
      pos = { px, py };
      aim.setAttribute('transform', `translate(${px} ${-py})`);
      aim.style.display = '';
      loupeSvg.setAttribute('viewBox', `${px - L} ${-py - L} ${2 * L} ${2 * L}`);
      loupeAim.setAttribute('transform', `translate(${px} ${-py})`);
      const sc = Rounds.scoreAt(face, px, py, dia);
      loupeLabel.textContent = Rounds.label(sc);
      loupeLabel.className = 'loupe-score chip ' + Rounds.ringClass(sc.s);
      loupe.style.display = '';
      loupe.classList.toggle('right', (ev.clientX - r.left) < r.width / 2);
    };
    const stop = () => { active = false; aim.style.display = 'none'; loupe.style.display = 'none'; };
    wrap.addEventListener('pointerdown', ev => {
      if (ev.button > 0) return;
      active = true;
      try { wrap.setPointerCapture(ev.pointerId); } catch (e) { /* not capturable */ }
      locate(ev); ev.preventDefault();
    });
    wrap.addEventListener('pointermove', ev => { if (active) locate(ev); });
    wrap.addEventListener('pointerup', ev => {
      if (!active) return;
      locate(ev); stop();
      opts.onCommit(+pos.px.toFixed(2), +pos.py.toFixed(2));
    });
    wrap.addEventListener('pointercancel', stop);
    return wrap;
  }

  return { render, renderSpots, spotMap, plotter, viewRadius, markRadius };
})();

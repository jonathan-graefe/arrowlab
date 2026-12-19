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
    const g = s('g'), mode = marksMode(), real = (dia || 0) / 20;
    // pictures that pool several sessions (hundreds of arrows) are density pictures: always small dots
    const pooled = !plotting && arrows.length > 100;
    // k is the zoom factor of the picture: plain dots keep their size on the screen, so zooming in pulls a dense
    // group apart, while to-scale marks keep the real shaft diameter and grow with the face
    const radius = k => (pooled || mode === 'small' ? V * 0.017 / k : mode === 'large' ? V * 0.034 / k : Math.max(real, V * (plotting ? 0.021 : 0.017) / k));
    // see-through only where the real shaft is larger than a plain dot; thin shafts on a big face stay solid dots
    const seeThrough = k => !plotting && !pooled && mode === 'scale' && real > V * 0.017 / k;
    const dots = [];
    for (const a of arrows) {
      if (a.px == null) continue;
      dots.push(g.appendChild(s('circle', { cx: a.px, cy: -a.py, class: 'arrow' + (a.cur ? ' cur' : '') + (a.dim ? ' dim' : '') })));
    }
    let clear = null;
    g.zoomTo = k => {
      const r = radius(k), st = seeThrough(k);
      for (const c of dots) { c.setAttribute('r', r); if (st !== clear) c.classList.toggle('scale', st); }
      clear = st;
    };
    g.zoomTo(1);
    return g;
  }

  /** Group centre and 2-sigma ellipse (holds about 86% of a normally distributed group). */
  function groupOverlay(g, V) {
    const el = s('g', { class: 'group-overlay' });
    const deg = -g.ellipse.angle * 180 / Math.PI;
    el.append(s('ellipse', { cx: g.mx, cy: -g.my, rx: 2 * g.ellipse.a, ry: 2 * g.ellipse.b, transform: `rotate(${deg} ${g.mx} ${-g.my})`,
      class: 'ellipse', 'vector-effect': 'non-scaling-stroke' }));
    const halo = s('path', { class: 'mpi-halo', 'vector-effect': 'non-scaling-stroke' }), mark = s('path', { class: 'mpi', 'vector-effect': 'non-scaling-stroke' });
    el.append(halo, mark);
    // the cross keeps its size on the screen when the picture is zoomed
    el.zoomTo = k => {
      const c = V * 0.05 / k, d = `M${g.mx - c},${-g.my}H${g.mx + c}M${g.mx},${-g.my - c}V${-g.my + c}`;
      halo.setAttribute('d', d); mark.setAttribute('d', d);
    };
    el.zoomTo(1);
    return el;
  }

  /** Static face with arrows. opts: { arrows, zoom, dia, group, plotting } */
  function render(face, opts = {}) {
    const V = viewRadius(face, opts.zoom);
    const svg = s('svg', { viewBox: `${-V} ${-V} ${2 * V} ${2 * V}`, class: 'target', role: 'img', 'aria-label': face.name });
    svg.append(s('rect', { x: -V, y: -V, width: 2 * V, height: 2 * V, class: 'target-bg' }));
    svg.append(faceGroup(face));
    svg.zoomLayers = [];
    if (opts.arrows) svg.zoomLayers.push(svg.appendChild(arrowDots(opts.arrows, V, opts.dia, !!opts.plotting)));
    if (opts.group) svg.zoomLayers.push(svg.appendChild(groupOverlay(opts.group, V)));
    return svg;
  }

  /** Bounds of a triple-spot layout in units of the spot radius: { x0, x1, y0, y1 } with a margin around the spots. */
  function spotBounds(lay, margin) {
    const xs = lay.at.map(p => p[0]), ys = lay.at.map(p => p[1]);
    return { x0: Math.min(...xs) - margin, x1: Math.max(...xs) + margin, y0: Math.min(...ys) - margin, y1: Math.max(...ys) + margin };
  }

  /** A layout as Rounds.spotsOf gives it; the name of a triple layout is taken as that triple. */
  const layoutOf = lay => (typeof lay === 'string' ? { ...Rounds.SPOTS[lay], key: lay } : lay);

  /** Small picture of the spots of an end that shows which one is being plotted. active: spot index, filled: spots that already hold their arrows. */
  function spotMap(layout, active, filled) {
    const lay = layoutOf(layout), b = spotBounds(lay, 1.2);
    const svg = s('svg', { viewBox: `${b.x0} ${-b.y1} ${b.x1 - b.x0} ${b.y1 - b.y0}`, class: 'spot-map ' + lay.key, 'aria-hidden': 'true' });
    lay.at.forEach(([x, y], i) => svg.append(s('circle', { cx: x, cy: -y, r: 1, class: 'spot' + (i === active ? ' on' : filled[i] ? ' done' : '') })));
    return h('div', { class: 'spot-map-box ' + lay.key }, svg);
  }

  /** All spots of a layout (one or two triple faces, or two single faces) with every arrow on its own spot. opts: { dia, groups: [group per spot] } */
  function renderSpots(face, layout, arrows, opts = {}) {
    const lay = layoutOf(layout), layoutKey = lay.key, R = Rounds.outerRadius(face), V = R * 1.08, b = spotBounds(lay, 1.12);
    const svg = s('svg', { viewBox: `${b.x0 * R} ${-b.y1 * R} ${(b.x1 - b.x0) * R} ${(b.y1 - b.y0) * R}`, class: 'target spots ' + layoutKey, role: 'img',
      'aria-label': lay.name });
    svg.append(s('rect', { x: b.x0 * R, y: -b.y1 * R, width: (b.x1 - b.x0) * R, height: (b.y1 - b.y0) * R, class: 'target-bg' }));
    svg.zoomLayers = [];
    lay.at.forEach(([x, y], i) => {
      const g = s('g', { transform: `translate(${x * R} ${-y * R})` }, faceGroup(face));
      svg.zoomLayers.push(g.appendChild(arrowDots(arrows.filter(a => a.spot === i), V, opts.dia, false)));
      if (opts.groups && opts.groups[i]) svg.zoomLayers.push(g.appendChild(groupOverlay(opts.groups[i], V)));
      svg.append(g);
    });
    return svg;
  }

  /**
   * Wraps a target picture so that it can be zoomed and moved.
   *   two fingers: pinch to zoom, and the picture follows the fingers
   *   one finger:  moves the picture once it is zoomed in; on the whole picture it scrolls the page as usual
   *   double tap:  zooms in on that point, or back out to the whole picture
   *   mouse:       drag, double-click, pinch on a trackpad (Ctrl + wheel); the buttons do the same without gestures
   * opts: { cls: class of the wrapper, compact: only the "whole picture" button, for small pictures }
   */
  function zoomable(svg, opts = {}) {
    const [x0, y0, w0, h0] = svg.getAttribute('viewBox').split(/\s+/).map(Number);
    const MAX = opts.max || U.clamp(w0 / 2, 4, 40);              // closest view: about 2 cm of the face across the picture
    let k = 1, cx = x0 + w0 / 2, cy = y0 + h0 / 2;   // zoom factor and the centre of the visible part

    const button = (icon, label, cls, fn) => h('button', { type: 'button', class: 'zoom-btn ' + cls, 'aria-label': label, onclick: fn }, Icon(icon));
    // quick taps add up: each one starts from where the running zoom is heading, not from where it happens to be
    const fitBtn = button('fit', 'Show the whole picture', 'fit', () => glide(1));
    const inBtn = button('plus', 'Zoom in', 'in', () => glide((goal || k) * 1.7));
    const outBtn = button('minus', 'Zoom out', 'out', () => glide((goal || k) / 1.7));
    const wrap = h('div', { class: (opts.cls || 'target-wrap') + ' zoom' + (opts.compact ? ' compact' : '') }, svg,
      h('div', { class: 'zoom-btns' }, fitBtn, opts.compact ? null : [inBtn, outBtn]));

    function apply() {
      const w = w0 / k, hh = h0 / k;
      cx = U.clamp(cx, x0 + w / 2, x0 + w0 - w / 2);
      cy = U.clamp(cy, y0 + hh / 2, y0 + h0 - hh / 2);
      svg.setAttribute('viewBox', `${cx - w / 2} ${cy - hh / 2} ${w} ${hh}`);
      for (const layer of svg.zoomLayers || []) layer.zoomTo(k);
      const zoomed = k > 1.001;
      wrap.classList.toggle('zoomed', zoomed);
      fitBtn.disabled = !zoomed; outBtn.disabled = !zoomed; inBtn.disabled = k >= MAX - 0.001;
    }
    /** Zooms to factor nk and keeps the point under the screen position (px, py) where it is. */
    function zoomAt(nk, px, py) {
      const r = svg.getBoundingClientRect();
      const fx = r.width ? U.clamp((px - r.left) / r.width, 0, 1) : 0.5, fy = r.height ? U.clamp((py - r.top) / r.height, 0, 1) : 0.5;
      const sx = cx + (fx - 0.5) * w0 / k, sy = cy + (fy - 0.5) * h0 / k;
      k = U.clamp(nk, 1, MAX);
      cx = sx - (fx - 0.5) * w0 / k; cy = sy - (fy - 0.5) * h0 / k;
      apply();
    }
    function moveBy(dx, dy) {
      const r = svg.getBoundingClientRect();
      if (!r.width || !r.height) return;
      cx -= dx / r.width * w0 / k; cy -= dy / r.height * h0 / k;
      apply();
    }
    /** A short eased zoom for buttons and double taps; (px, py) defaults to the middle of the picture. */
    let gliding = 0, goal = null;                    // goal: the zoom factor a running glide is heading for
    const halt = () => { gliding++; goal = null; };  // a gesture takes over from a running glide
    function glide(target, px, py) {
      const r = svg.getBoundingClientRect(), from = k, to = U.clamp(target, 1, MAX), run = ++gliding, t0 = performance.now();
      if (px == null) { px = r.left + r.width / 2; py = r.top + r.height / 2; }
      goal = to;
      const finish = () => { if (run === gliding) { zoomAt(to, px, py); goal = null; gliding++; } };
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { finish(); return; }
      const step = () => {
        if (run !== gliding) return;
        const t = (performance.now() - t0) / 180;
        if (t >= 1) { finish(); return; }
        zoomAt(from * Math.pow(to / from, 1 - (1 - t) * (1 - t)), px, py);
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
      setTimeout(finish, 240);                       // lands on the goal even where animation frames are held back
    }
    const toggle = (px, py) => glide((goal || k) > 1.001 ? 1 : Math.min(MAX, 3), px, py);
    const onControls = e => !!(e.target.closest && e.target.closest('.zoom-btns'));

    // ---- touch
    let touch = null, tap = null, lastTap = null, lastTouch = 0;
    const at = t => ({ x: t.clientX, y: t.clientY });
    const pair = ts => { const a = at(ts[0]), b = at(ts[1]); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) }; };
    wrap.addEventListener('touchstart', e => {
      lastTouch = Date.now();
      if (onControls(e)) { touch = tap = null; return; }
      halt();
      if (e.touches.length === 2) { touch = { two: true, ...pair(e.touches) }; tap = null; e.preventDefault(); }
      else if (e.touches.length === 1) { const p = at(e.touches[0]); tap = { ...p, t: e.timeStamp, still: true }; touch = k > 1.001 ? { two: false, ...p } : null; }
      else touch = tap = null;
    }, { passive: false });
    wrap.addEventListener('touchmove', e => {
      if (tap && e.touches.length === 1 && Math.hypot(e.touches[0].clientX - tap.x, e.touches[0].clientY - tap.y) > 10) tap.still = false;
      if (!touch) return;
      if (touch.two && e.touches.length >= 2) {
        const n = pair(e.touches);
        if (e.cancelable) e.preventDefault();
        moveBy(n.x - touch.x, n.y - touch.y);
        zoomAt(k * n.d / touch.d, n.x, n.y);
        touch = { two: true, ...n };
      } else if (!touch.two && e.touches.length === 1) {
        const n = at(e.touches[0]);
        if (e.cancelable) e.preventDefault();
        moveBy(n.x - touch.x, n.y - touch.y);
        touch = { two: false, ...n };
      }
    }, { passive: false });
    wrap.addEventListener('touchend', e => {
      lastTouch = Date.now();
      if (e.touches.length === 1) { touch = k > 1.001 ? { two: false, ...at(e.touches[0]) } : null; tap = null; return; }   // one finger of a pinch stays down: carry on moving
      if (e.touches.length) return;
      touch = null;
      if (k < 1.04 && k > 1) glide(1);                // a pinch that ends almost at the whole picture snaps back to it
      if (tap && tap.still && e.timeStamp - tap.t < 300) {
        if (lastTap && e.timeStamp - lastTap.t < 350 && Math.hypot(tap.x - lastTap.x, tap.y - lastTap.y) < 40) {
          if (e.cancelable) e.preventDefault();       // no click or double-click on top of the double tap
          toggle(tap.x, tap.y); lastTap = null;
        } else lastTap = { x: tap.x, y: tap.y, t: e.timeStamp };
      }
      tap = null;
    });
    wrap.addEventListener('touchcancel', () => { touch = tap = null; });

    // ---- mouse and trackpad (a touch also sends mouse events afterwards: those are ignored)
    const fromTouch = () => Date.now() - lastTouch < 800;
    wrap.addEventListener('mousedown', e => {
      if (e.button || fromTouch() || onControls(e) || k <= 1.001) return;
      let last = at(e);
      halt();
      const move = ev => { moveBy(ev.clientX - last.x, ev.clientY - last.y); last = at(ev); };
      const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); wrap.classList.remove('dragging'); };
      window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
      wrap.classList.add('dragging');
      e.preventDefault();
    });
    wrap.addEventListener('dblclick', e => { if (!fromTouch() && !onControls(e)) toggle(e.clientX, e.clientY); });
    wrap.addEventListener('wheel', e => {
      if (!e.ctrlKey) return;                         // a plain wheel keeps scrolling the page
      e.preventDefault(); halt();
      zoomAt(k * Math.exp(-e.deltaY * 0.012), e.clientX, e.clientY);
    }, { passive: false });

    apply();
    return wrap;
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

  return { render, renderSpots, spotMap, plotter, zoomable, viewRadius, markRadius };
})();

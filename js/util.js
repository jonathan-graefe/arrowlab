'use strict';
/* Small DOM, date and number helpers shared by every module. */
const U = (() => {
  const SVGNS = 'http://www.w3.org/2000/svg';

  const TEXT_ATTRS = new Set(['aria-label', 'placeholder', 'title', 'alt', 'label']);
  const tr = v => (typeof v === 'string' ? I18n.t(v) : v);

  /** Text children pass through the language layer unless the element says translate: 'no' (names, notes). */
  function append(el, kids, raw) {
    for (const k of kids.flat(Infinity)) {
      if (k == null || k === false || k === true) continue;
      el.append(k.nodeType ? k : document.createTextNode(String(raw ? k : tr(k))));
    }
    return el;
  }

  /** h('div', {class:'x', onclick: fn}, child, 'text') */
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    const raw = !!props && props.translate === 'no';
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
        else if (k === 'value' || k === 'checked' || k === 'selected' || k === 'disabled') el[k] = v;
        else el.setAttribute(k, v === true ? '' : TEXT_ATTRS.has(k) && !raw ? tr(v) : v);
      }
    }
    return append(el, kids, raw);
  }

  function s(tag, attrs, ...kids) {
    const el = document.createElementNS(SVGNS, tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) { if (v != null && v !== false) el.setAttribute(k, TEXT_ATTRS.has(k) ? tr(v) : v); }
    return append(el, kids, tag !== 'text' && tag !== 'title' && tag !== 'tspan');
  }

  // ---- dates (local time, ISO yyyy-mm-dd strings; weeks start Monday) ----
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = str => { const [y, m, d] = str.split('-').map(Number); return new Date(y, m - 1, d); };
  const today = () => iso(new Date());
  const addDays = (str, n) => { const d = parse(str); d.setDate(d.getDate() + n); return iso(d); };
  const weekday = str => (parse(str).getDay() + 6) % 7;            // 0 = Monday
  const weekStart = str => addDays(str, -weekday(str));
  const dayDiff = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
  const fmtDate = (str, opts) => parse(str).toLocaleDateString(I18n.locale, opts || { day: 'numeric', month: 'short' });
  const fmtDateLong = str => parse(str).toLocaleDateString(I18n.locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const DAYS_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  // ---- numbers ----
  const sum = a => { let t = 0; for (const v of a) t += v; return t; };
  const mean = a => a.length ? sum(a) / a.length : NaN;
  const sd = a => {
    if (a.length < 2) return NaN;
    const m = mean(a);
    return Math.sqrt(sum(a.map(v => (v - m) ** 2)) / (a.length - 1));
  };
  const quantile = (sorted, q) => {
    if (!sorted.length) return NaN;
    const p = (sorted.length - 1) * q, lo = Math.floor(p), hi = Math.ceil(p);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (p - lo);
  };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const fmt = (v, d = 0) => (v == null || !isFinite(v)) ? '–' : v.toLocaleString(I18n.locale, { minimumFractionDigits: d, maximumFractionDigits: d });
  const signed = (v, d = 0) => (v == null || !isFinite(v)) ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '±') + fmt(Math.abs(v), d);
  const pct = (v, d = 0) => (v == null || !isFinite(v)) ? '–' : fmt(v * 100, d) + '%';
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const corr = (xs, ys) => {
    const n = Math.min(xs.length, ys.length);
    if (n < 4) return NaN;
    const mx = mean(xs), my = mean(ys);
    let sxy = 0, sxx = 0, syy = 0;
    for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
    return (sxx && syy) ? sxy / Math.sqrt(sxx * syy) : NaN;
  };

  /** Deterministic RNG (mulberry32) so model numbers and demo data are stable. */
  function rng(seed) {
    let a = seed >>> 0;
    const next = () => {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
    next.normal = () => {
      let u = 0, v = 0;
      while (u === 0) u = next();
      while (v === 0) v = next();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    };
    return next;
  }

  return { h, s, append, iso, parse, today, addDays, weekday, weekStart, dayDiff, fmtDate, fmtDateLong, DAYS, DAYS_LONG,
    sum, mean, sd, quantile, clamp, fmt, signed, pct, uid, corr, rng, pad };
})();

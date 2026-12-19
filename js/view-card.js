'use strict';
/* Scorecard of a scored session: laid out as an A4 page, signed on the screen by archer and scorer,
   and exported as a PDF to share. The layout is written once, against the drawing interface of js/pdf.js,
   and is used for both the preview and the file. */
const CardView = (() => {
  const { h } = U;
  const SIGN_BOX = [1000, 500];        // signatures are stored as pen strokes in a frame of this size

  /** What is printed about the people: the session's own entries, else the profile. */
  function people(s, st) {
    const c = s.card || {}, p = st.profile;
    const own = (k, fallback) => (c[k] != null ? c[k] : (fallback || ''));
    return { archer: own('archer', p.name), club: own('club', p.club), division: own('division', p.division), scorer: own('scorer', ''), sign: c.sign || {} };
  }

  /** The competition from the calendar that this session was shot at, if any. */
  function eventOf(s, st) {
    const m = /^\d{4}-\d{2}-\d{2}:e:(.+)$/.exec(s.planRef || '');
    return (m && (st.plan.events || []).find(e => e.id === m[1])) || null;
  }

  // ---------------------------------------------------------------- layout

  /** Draws the scorecard with the drawing interface g (Pdf.file() or Pdf.preview()). */
  function draw(g, s, st) {
    const T = x => I18n.t(x);
    const who = people(s, st), r = Rounds.ROUNDS[s.roundId], t = Stats.totals(s), face = Stats.faceOf(s), multi = Stats.staged(s);
    const m = Stats.match(s), isTeam = Stats.isTeam(s), event = eventOf(s, st);
    const tracked = !!(m && s.team.them && s.team.them.some(v => v != null));
    const hasX = !face.compoundInner;

    const M = 42, X0 = M, X1 = Pdf.W - M, CW = X1 - X0, BOTTOM = Pdf.H - M - 16;
    const INK = '#111111', MUTED = '#6a6a6a', RULE = '#9c9c9c', SHADE = '#eeeeee';
    const dateText = U.fmtDateLong(s.date) + (s.time ? ` · ${s.time}` : '');
    const title = T(r.name);
    let y = 0, pageNo = 0;

    const caps = (str, x, yy, o) => g.text(String(str).toUpperCase(), x, yy, { size: 7.2, color: MUTED, spacing: 0.7, bold: true, ...(o || {}) });
    const footer = () => {
      g.text(`${T('Created with ArrowLab')} · ${U.fmtDateLong(U.today())}`, X0, Pdf.H - M + 4, { size: 7.5, color: MUTED });
      if (pageNo > 1) g.text(`${T('Page')} ${pageNo}`, X1, Pdf.H - M + 4, { size: 7.5, color: MUTED, align: 'right' });
    };
    const newPage = () => {
      g.page(); pageNo++; y = M;
      footer();
      if (pageNo > 1) {             // continuation pages repeat what the card is about
        g.text(`${title} · ${dateText}${who.archer ? ' · ' + who.archer : ''}`, X0, y + 8, { size: 9.5, bold: true, max: CW });
        y += 16; g.line(X0, y, X1, y, { w: 0.8, color: INK }); y += 14;
      }
    };

    // ---- head
    newPage();
    caps(T('Scorecard'), X0, y + 8, { size: 8, spacing: 1.4 });
    g.text(dateText, X1, y + 8, { size: 9.5, align: 'right' });
    y += 32;
    g.text(title, X0, y, { size: 18, bold: true, max: CW });
    y += 8;
    const under = event ? [event.name, event.place].filter(Boolean).join(' · ') : s.competition ? T('Competition') : !t.complete ? T('Partial round') : '';
    if (under) { y += 9; g.text(under, X0, y, { size: 10.5, color: MUTED, max: CW }); y += 4; }
    y += 6;
    g.line(X0, y, X1, y, { w: 0.8, color: INK });
    y += 16;

    // ---- who and what
    const dist = multi ? Stats.segments(s).map(x => x.distance).join(' / ') + ' m' : `${s.distance} m`;
    const cells = [
      [T('Name'), who.archer], [T('Club'), who.club], [T('Class'), who.division],
      [T('Distance'), dist], [T('Target face'), multi ? T('as listed') : T(face.name)], [T('Arrows'), String(t.n)],
    ];
    if (m) {
      const result = m.result ? T(m.result === 'win' ? 'Won' : m.result === 'loss' ? 'Lost' : 'Tied') + (m.them != null ? ` ${m.us} : ${m.them}` : '')
        + (m.shootOff ? ` · ${T('Shoot-off')} ${m.shootOff.us} : ${m.shootOff.them}` : '') : '';
      cells.push([T(isTeam ? 'Team' : 'Match'), isTeam ? m.members.map(x => x.name).join(', ') : T(r.short)], [T('Opponent'), s.team.opponent || ''], [T('Result'), result]);
    }
    const colW = CW / 3;
    cells.forEach(([label, value], i) => {
      const cx = X0 + (i % 3) * colW, cy = y + Math.floor(i / 3) * 34;
      caps(label, cx, cy);
      g.text(value || '', cx, cy + 14, { size: 11, max: colW - 12 });
      g.line(cx, cy + 19, cx + colW - 12, cy + 19, { w: 0.4, color: RULE });
    });
    y += Math.ceil(cells.length / 3) * 34 + 6;

    // ---- ends: one section per distance; within an end the arrows run from the highest to the lowest
    const sections = [];
    let run = 0, theirs = 0;
    s.ends.forEach((e, i) => {
      if (!e.length) return;
      const sp = Rounds.endSpec(s, i);
      const key = multi ? sp.stage : 0;
      if (!sections.length || sections[sections.length - 1].key !== key) {
        sections.push({ key, title: multi ? `${sp.distance} m · ${T(Rounds.FACES[sp.faceId].short)}` : null, ends: [], sum: 0 });
      }
      const sec = sections[sections.length - 1];
      const sum = U.sum(e.map(a => a.s));
      run += sum; sec.sum += sum;
      if (tracked && s.team.them[i] != null) theirs += s.team.them[i];
      const arrows = [...e].sort((a, b) => (b.s - a.s) || ((b.x ? 1 : 0) - (a.x ? 1 : 0))).map(Rounds.label);
      sec.ends.push({ n: i + 1, arrows, sum, run, them: tracked && s.team.them[i] != null ? theirs : null });
    });
    // an end with more arrows than fit in a row runs over several rows
    for (const sec of sections) {
      sec.cols = Math.min(6, Math.max(...sec.ends.map(e => e.arrows.length)));
      sec.rows = [];
      for (const e of sec.ends) {
        const lines = Math.ceil(e.arrows.length / sec.cols);
        for (let k = 0; k < lines; k++) {
          const last = k === lines - 1;
          sec.rows.push({ n: k ? '' : String(e.n), arrows: e.arrows.slice(k * sec.cols, (k + 1) * sec.cols), sum: last ? String(e.sum) : '', run: last ? String(e.run) : '', them: last && e.them != null ? String(e.them) : '', open: !last });
        }
      }
      sec.two = sec.cols <= 3 && sec.rows.length > 10;        // short ends go in two blocks side by side
      sec.lines = sec.two ? Math.ceil(sec.rows.length / 2) : sec.rows.length;
    }

    const HEAD = 17, GAP = 16, TAIL = 172;                     // table head, gap between blocks, totals and signatures
    const titles = sections.filter(x => x.title).length;
    const lines = U.sum(sections.map(x => x.lines));
    const room = BOTTOM - y - TAIL - sections.length * (HEAD + 12) - titles * 16;
    const rowH = U.clamp(lines ? room / lines : 20, 13.5, 21);
    const fs = rowH < 15 ? 9 : rowH < 17.5 ? 9.8 : 10.5;

    /** One block of rows at x with width w. */
    function block(x, w, rows, cols) {
      const cEnd = Math.max(31, w * 0.09), cSum = w * (tracked ? 0.13 : 0.15), cRun = w * (tracked ? 0.15 : 0.18), cThem = tracked ? w * 0.15 : 0;
      const aw = (w - cEnd - cSum - cRun - cThem) / cols;
      const xs = [x, x + cEnd];
      for (let k = 1; k <= cols; k++) xs.push(x + cEnd + k * aw);
      xs.push(xs[xs.length - 1] + cSum, xs[xs.length - 1] + cSum + cRun);
      if (tracked) xs.push(x + w);
      const hgt = HEAD + rows.length * rowH;
      g.rect(x, y, w, HEAD, { fill: SHADE });
      const mid = k => (xs[k] + xs[k + 1]) / 2;
      const headY = y + HEAD - 5.5;
      caps(T('End'), mid(0), headY, { align: 'center', spacing: 0.3, max: cEnd - 2 });
      for (let k = 0; k < cols; k++) caps(String(k + 1), mid(1 + k), headY, { align: 'center' });
      caps(T('Sum'), mid(1 + cols), headY, { align: 'center', spacing: 0.3, max: cSum - 2 });
      caps(T('Total'), mid(2 + cols), headY, { align: 'center', spacing: 0.3, max: cRun - 2 });
      if (tracked) caps(T('Opponent'), mid(3 + cols), headY, { align: 'center', spacing: 0.2, max: cThem - 2 });
      rows.forEach((row, i) => {
        const ry = y + HEAD + i * rowH, base = ry + rowH / 2 + fs * 0.35;
        if (row.n) g.text(row.n, mid(0), base, { size: fs - 0.5, align: 'center', color: MUTED });
        row.arrows.forEach((a, k) => g.text(a, mid(1 + k), base, { size: fs, align: 'center' }));
        if (row.sum) g.text(row.sum, mid(1 + cols), base, { size: fs, align: 'center' });
        if (row.run) g.text(row.run, mid(2 + cols), base, { size: fs, align: 'center', bold: true });
        if (row.them) g.text(row.them, mid(3 + cols), base, { size: fs, align: 'center' });
        // the rows of one end are not separated by a line
        if (i < rows.length - 1 && !row.open) g.line(x, ry + rowH, x + w, ry + rowH, { w: 0.4, color: RULE });
      });
      g.line(x, y + HEAD, x + w, y + HEAD, { w: 0.6, color: INK });
      xs.slice(1, -1).forEach((vx, k) => g.line(vx, y, vx, y + hgt, { w: k === cols ? 0.8 : 0.4, color: k === cols ? INK : RULE }));
      g.rect(x, y, w, hgt, { stroke: INK, w: 0.8 });
    }

    for (const sec of sections) {
      if (sec.title) {
        if (y + 16 + HEAD + 3 * rowH > BOTTOM) newPage();
        g.text(sec.title, X0, y + 9, { size: 10.5, bold: true });
        if (sections.length > 1) g.text(`${T('Subtotal')} ${sec.sum}`, X1, y + 9, { size: 10, align: 'right' });
        y += 16;
      }
      const rest = sec.rows.slice();
      while (rest.length) {
        let fits = Math.floor((BOTTOM - y - HEAD) / rowH);
        if (fits < 3) { newPage(); fits = Math.floor((BOTTOM - y - HEAD) / rowH); }
        // never break inside an end that runs over several rows
        let take = Math.min(rest.length, sec.two ? fits * 2 : fits);
        while (take < rest.length && take > 1 && rest[take - 1].open) take--;
        const chunk = rest.splice(0, take);
        if (sec.two) {
          const half = Math.ceil(chunk.length / 2), bw = (CW - GAP) / 2;
          block(X0, bw, chunk.slice(0, half), sec.cols);
          if (chunk.length > half) block(X0 + bw + GAP, bw, chunk.slice(half), sec.cols);
          y += HEAD + half * rowH;
        } else {
          block(X0, CW, chunk, sec.cols);
          y += HEAD + chunk.length * rowH;
        }
        if (rest.length) newPage();
      }
      y += 12;
    }

    // ---- totals
    if (y + TAIL - 12 > BOTTOM) newPage();
    const boxes = [[T('Total'), String(t.total), true], hasX ? ['10 + X', String(t.tens)] : ['10', String(t.tens)], hasX ? ['X', String(t.xs)] : ['9', String(t.nines)], [T('Arrow average'), U.fmt(t.avg, 2)]];
    if (m && m.them != null) boxes.push([T('Opponent'), String(m.them)]);
    const bw = CW / boxes.length, bh = 44;
    g.rect(X0, y, CW, bh, { fill: SHADE });
    boxes.forEach(([label, value, big], i) => {
      caps(label, X0 + i * bw + 10, y + 13, { max: bw - 14 });
      g.text(value, X0 + i * bw + 10, y + 35, { size: big ? 21 : 15, bold: true, max: bw - 14 });
      if (i) g.line(X0 + i * bw, y + 6, X0 + i * bw, y + bh - 6, { w: 0.4, color: RULE });
    });
    g.rect(X0, y, CW, bh, { stroke: INK, w: 0.8 });
    y += bh + 16;

    // ---- signatures
    const sw = (CW - GAP) / 2, sh = 96;
    [['archer', T('Archer'), who.archer], ['scorer', T('Scorer'), who.scorer]].forEach(([key, label, name], i) => {
      const sx = X0 + i * (sw + GAP), sig = who.sign[key];
      g.rect(sx, y, sw, sh, { stroke: RULE, w: 0.5 });
      caps(`${T('Signature')} · ${label}`, sx + 8, y + 12);
      if (sig && sig.strokes) g.strokes(sig.strokes, sx + 22, y + 19, sw - 44, sh - 44, { box: SIGN_BOX });
      g.line(sx + 8, y + sh - 21, sx + sw - 8, y + sh - 21, { w: 0.5, color: INK });
      g.text(name || '', sx + 8, y + sh - 9, { size: 9.5, max: sw - 100 });
      if (sig && sig.at) g.text(U.fmtDateLong(sig.at), sx + sw - 8, y + sh - 9, { size: 8, color: MUTED, align: 'right' });
    });
    y += sh;
  }

  // ---------------------------------------------------------------- signing

  const NS = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
  const pointsOf = s => { const p = []; for (let i = 0; i + 1 < s.length; i += 2) p.push(`${s[i]},${s[i + 1]}`); if (p.length === 1) p.push(`${s[0] + 1},${s[1]}`); return p.join(' '); };
  const inkLine = s => svgEl('polyline', { points: pointsOf(s), class: 'ink' });

  /** A signature as a small picture. */
  function signature(strokes) {
    const svg = svgEl('svg', { viewBox: `0 0 ${SIGN_BOX[0]} ${SIGN_BOX[1]}`, class: 'sign-pic', 'aria-hidden': 'true' });
    strokes.forEach(s => svg.append(inkLine(s)));
    return svg;
  }

  /** A pad to sign on with a finger or a pen. onSave gets the strokes. */
  function signSheet(label, onSave) {
    const strokes = [];
    let cur = null, line = null;
    const pad = svgEl('svg', { viewBox: `0 0 ${SIGN_BOX[0]} ${SIGN_BOX[1]}`, class: 'sign-pad', role: 'img' });
    pad.append(svgEl('line', { x1: 60, y1: 390, x2: 940, y2: 390, class: 'sign-guide' }));
    const at = e => { const r = pad.getBoundingClientRect(); return [Math.round(U.clamp((e.clientX - r.left) / r.width, 0, 1) * SIGN_BOX[0]), Math.round(U.clamp((e.clientY - r.top) / r.height, 0, 1) * SIGN_BOX[1])]; };
    const refresh = () => { use.disabled = !strokes.length; clear.disabled = !strokes.length; };
    pad.addEventListener('pointerdown', e => {
      if (e.button > 0) return;
      try { pad.setPointerCapture(e.pointerId); } catch (err) { /* not capturable */ }
      cur = at(e); line = inkLine(cur); pad.append(line); strokes.push(cur);
      e.preventDefault(); refresh();
    });
    pad.addEventListener('pointermove', e => {
      if (!cur) return;
      const [x, y] = at(e), n = cur.length;
      if (Math.hypot(x - cur[n - 2], y - cur[n - 1]) < 5) return;      // skip points that add nothing
      cur.push(x, y); line.setAttribute('points', pointsOf(cur));
    });
    const lift = () => { cur = null; line = null; };
    pad.addEventListener('pointerup', lift);
    pad.addEventListener('pointercancel', lift);
    const clear = UI.btn('Clear', () => { strokes.length = 0; pad.querySelectorAll('.ink').forEach(n => n.remove()); refresh(); }, 'ghost');
    const use = UI.btn('Use this signature', () => { sh.close(); onSave(strokes.map(s => s.slice())); }, 'primary grow');
    const sh = UI.sheet({
      title: label,
      body: [h('p', { class: 'sub' }, 'Sign inside the box with your finger.'), h('div', { class: 'sign-pad-box' }, pad)],
      actions: [clear, use],
    });
    refresh();
  }

  // ---------------------------------------------------------------- export

  const fileName = s => `${I18n.t('Scorecard')}_${s.date}_${Rounds.ROUNDS[s.roundId].short}`.replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') + '.pdf';

  function pdfOf(s, st) {
    const who = people(s, st);
    const g = Pdf.file({ title: `${I18n.t('Scorecard')} · ${I18n.t(Rounds.ROUNDS[s.roundId].name)} · ${s.date}`, author: who.archer, subject: I18n.t('Scorecard') });
    draw(g, s, st);
    return g;
  }
  const sharable = file => !!(navigator.canShare && navigator.share && navigator.canShare({ files: [file] }));

  function save(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: name, style: { display: 'none' } });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 20000);
    UI.toast('Scorecard saved as a PDF in your downloads.');
  }

  async function share(blob, name, title) {
    const file = new File([blob], name, { type: 'application/pdf' });
    try { await navigator.share({ files: [file], title }); }
    catch (err) { if (err && err.name !== 'AbortError') save(blob, name); }   // a cancelled share is not an error
  }

  // ---------------------------------------------------------------- page

  function view(id) {
    const find = () => Store.state.sessions.find(x => x.id === id);
    const s0 = find();
    if (!s0 || s0.kind !== 'score') return h('div', { class: 'page' }, UI.backHeader('Scorecard', null, null, '#/stats'), UI.empty('info', 'Session not found', 'It may have been deleted.'));
    const r = Rounds.ROUNDS[s0.roundId];

    const paper = h('div', { class: 'paper' });
    const drawPaper = () => {
      const g = Pdf.preview();
      draw(g, find(), Store.state);
      paper.replaceChildren(...g.pages.map(p => Target.zoomable(p, { cls: 'paper-sheet', max: 6, full: false })));
    };
    const change = fn => { Store.update(st => { const x = st.sessions.find(y => y.id === id); x.card = x.card || {}; fn(x.card, st); }); drawPaper(); };

    const who = people(s0, Store.state);
    // what is typed here belongs to this scorecard; name, club and class also fill an empty profile, so they are there next time
    const text = (label, key, placeholder, profileKey) => UI.field(label, UI.input({ type: 'text', value: who[key], placeholder: placeholder || '', onchange: e => {
      const v = e.target.value.trim();
      change((c, st) => { c[key] = v; if (profileKey && v && !st.profile[profileKey]) st.profile[profileKey] = v; });
    } }));

    const signBox = (key, label) => {
      const box = h('div', { class: 'sign-box' });
      const set = strokes => { change(c => { c.sign = { ...(c.sign || {}) }; if (strokes) c.sign[key] = { strokes, at: U.today() }; else delete c.sign[key]; }); paint(); };
      const paint = () => {
        const sig = ((find().card || {}).sign || {})[key];
        box.replaceChildren(
          h('div', { class: 'sign-head' }, h('b', null, label), sig ? h('small', null, `Signed · ${U.fmtDate(sig.at)}`) : h('small', null, 'Not signed')),
          h('div', { class: 'sign-area' + (sig ? '' : ' empty') }, sig ? signature(sig.strokes) : null),
          h('div', { class: 'controls' },
            UI.btn(sig ? 'Sign again' : 'Sign', () => signSheet(`${I18n.t('Signature')} · ${I18n.t(label)}`, set), (sig ? 'ghost' : 'primary') + ' small grow'),
            sig ? UI.btn('Remove', () => set(null), 'ghost small danger-text') : null));
      };
      paint();
      return box;
    };

    const exportAs = how => {
      const s = find(), name = fileName(s), blob = pdfOf(s, Store.state).blob();
      if (how === 'share') share(blob, name, `${I18n.t('Scorecard')} · ${I18n.t(r.short)}`); else save(blob, name);
    };
    const canShare = (() => { try { return sharable(new File([''], 'card.pdf', { type: 'application/pdf' })); } catch (e) { return false; } })();

    drawPaper();
    return h('div', { class: 'page' },
      UI.backHeader('Scorecard', `${r.short} · ${U.fmtDateLong(s0.date)}`, null, '#/session/' + id),
      paper,
      h('p', { class: 'field-hint center' }, 'Pinch or double-tap to zoom. The PDF looks exactly like this.'),
      h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', null, 'On the scorecard')),
        text('Name', 'archer', 'First and last name', 'name'),
        h('div', { class: 'grid2' }, text('Club', 'club', '', 'club'), text('Class', 'division', 'e.g. Compound', 'division')),
        text('Scorer', 'scorer', 'Who kept the score')),
      h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', null, 'Signatures'), h('p', { class: 'sub' }, 'Archer and scorer sign on the screen. The signatures are stored with this session on this device.')),
        h('div', { class: 'sign-grid' }, signBox('archer', 'Archer'), signBox('scorer', 'Scorer'))),
      h('div', { class: 'controls' },
        canShare ? h('button', { class: 'btn primary grow with-icon', type: 'button', onclick: () => exportAs('share') }, Icon('share'), 'Share PDF') : null,
        h('button', { class: 'btn ' + (canShare ? 'ghost' : 'primary grow') + ' with-icon', type: 'button', onclick: () => exportAs('save') }, Icon('download'), 'Save PDF')),
      h('p', { class: 'field-hint center' }, canShare ? 'The PDF is made on this device. Nothing is uploaded.' : 'The PDF is made on this device and saved to your downloads. Sharing straight from the app works once it runs from its https address.'));
  }

  return { view, draw, pdfOf, fileName, people };
})();

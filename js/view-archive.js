'use strict';
/* The archive: every round, practice and workout in one list, filtered and grouped by month.
   A scored round unfolds to its group picture and scorecard, so nothing has to be searched for on other screens. */
const ArchiveView = (() => {
  const { h } = U;
  const PAGE = 40;
  const blank = () => ({ kind: 'all', round: '', period: 'all', from: '', to: '', occasion: 'all', complete: false, notes: false, plotted: false, sort: 'new', q: '' });
  // filters, the length of the list and the unfolded rounds stay as they are while the app is open: coming back from a session finds the list as it was left
  let f = blank();
  let limit = PAGE;
  const open = new Set();

  const scoreish = () => f.kind === 'all' || f.kind === 'score';
  /** Filters that only a scored round can pass. */
  const roundsOnly = () => scoreish() && !!(f.round || f.complete || f.plotted || f.sort === 'best' || f.occasion !== 'all');
  /** How many of the filters behind the filter button are set. */
  const extras = () => (f.notes ? 1 : 0) + (scoreish() ? (f.occasion !== 'all' ? 1 : 0) + (f.complete ? 1 : 0) + (f.plotted ? 1 : 0) + (f.sort === 'best' ? 1 : 0) : 0) + (f.sort === 'old' ? 1 : 0);
  const filtered = () => f.kind !== 'all' || !!f.round || f.period !== 'all' || !!f.q.trim() || extras() > 0;

  function entries(st) {
    return [
      ...st.sessions.map(s => (s.kind === 'score' ? { id: s.id, date: s.date, time: s.time || '', kind: 'score', s, t: Stats.totals(s) } : { id: s.id, date: s.date, time: s.time || '', kind: 'practice', s })),
      ...st.strength.map(g => ({ id: g.id, date: g.date, time: 'zz', kind: 'strength', g })),
    ];
  }

  function range() {
    if (f.period === 'custom') return { from: f.from || null, to: f.to || null };
    if (/^y\d{4}$/.test(f.period)) return { from: `${f.period.slice(1)}-01-01`, to: `${f.period.slice(1)}-12-31` };
    return { from: +f.period ? U.addDays(U.today(), -f.period) : null, to: null };
  }

  /** Everything of an entry that the search field looks through, in English and in the language shown. */
  function haystack(x) {
    const both = v => (v ? [v, I18n.t(v)] : []);
    const day = U.fmtDate(x.date, { day: 'numeric', month: 'long', year: 'numeric' });
    if (x.g) return [...both(x.g.title), x.g.scheme, x.g.notes, ...(x.g.entries || []).flatMap(e => both(e.name)), day, x.date].filter(Boolean).join(' ').toLowerCase();
    const s = x.s, r = Rounds.ROUNDS[s.roundId], comp = s.comp && Share.compOf(s.comp);
    return [...both(s.title), ...(r ? [...both(r.name), r.short] : []), s.notes, s.team && s.team.opponent, x.t ? String(x.t.total) : null,
      ...(s.competition ? both('Competition') : []), comp && comp.name, day, x.date].filter(Boolean).join(' ').toLowerCase();
  }

  function hits(all) {
    const { from, to } = range(), strict = roundsOnly(), rounds = scoreish();
    const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
    const out = all.filter(x => {
      if (f.kind !== 'all' && x.kind !== f.kind) return false;
      if ((from && x.date < from) || (to && x.date > to)) return false;
      if (strict && x.kind !== 'score') return false;
      if (f.notes && !(x.s || x.g).notes) return false;
      if (rounds && x.kind === 'score') {
        if (f.round && x.s.roundId !== f.round) return false;
        if (f.occasion === 'comp' && !x.s.competition) return false;
        if (f.occasion === 'training' && x.s.competition) return false;
        if (f.complete && !x.t.complete) return false;
        if (f.plotted && x.t.plotted < 3) return false;
      }
      if (words.length) { const text = haystack(x); if (!words.every(w => text.includes(w))) return false; }
      return true;
    });
    // one format: the higher total is the better round; across formats only the arrow average compares
    if (f.sort === 'best' && rounds) out.sort((a, b) => (f.round ? b.t.total - a.t.total : b.t.avg - a.t.avg) || Stats.byDate(b, a));
    else { out.sort(Stats.byDate); if (f.sort !== 'old') out.reverse(); }
    return out;
  }

  // ---------------------------------------------------------------- one entry

  /** Small group picture for the list. Rounds keyed in without positions, and rounds at several distances, get the icon instead. */
  function thumb(s) {
    if (Stats.staged(s)) return null;
    const arrows = Stats.own(s).filter(a => a.px != null);
    if (arrows.length < 3) return null;
    const face = Stats.faceOf(s), g = Stats.group(arrows);
    const svg = Target.render(face, { arrows, dia: s.arrowDiaMm, zoom: g && g.r95 + g.offset < Rounds.ringWidth(face) * 3 ? 'gold' : 'full' });
    svg.zoomLayers.forEach(layer => layer.zoomTo(0.3));      // marks that can still be seen at this size
    svg.setAttribute('aria-hidden', 'true');
    return h('span', { class: 'arch-thumb' }, svg);
  }

  /** The group picture of each distance, with the two numbers that describe it. */
  function pictures(s) {
    const figs = Stats.segments(s).map(seg => {
      const g = Stats.group(seg.arrows);
      if (!g) return null;
      const svg = Target.render(seg.face, { arrows: seg.arrows, dia: s.arrowDiaMm, group: g, zoom: g.r95 + g.offset < Rounds.ringWidth(seg.face) * 3 ? 'gold' : 'full' });
      return h('figure', null, Target.zoomable(svg, { compact: true }),
        h('figcaption', null, `${seg.distance} m · σ ${U.fmt(g.sigma, 1)} cm · centre ${U.fmt(g.offset, 1)} cm` + (g.offset > g.sigma * 0.25 ? ` towards ${g.clock} o’clock` : '')));
    }).filter(Boolean);
    return figs.length ? h('div', { class: 'arch-pics' + (figs.length > 1 ? ' many' : '') }, figs)
      : h('p', { class: 'muted arch-none' }, 'No arrow positions were recorded for this round, so there is no group picture.');
  }

  function unfolded(x, pb) {
    const s = x.s, t = x.t, r = Rounds.ROUNDS[s.roundId], m = Stats.match(s), face = Stats.faceOf(s);
    const comp = s.comp && Share.compOf(s.comp), where = comp && Share.compPlace(comp);
    const result = !m || !m.result ? null : h('span', { class: 'tag ' + (m.result === 'win' ? 'good' : m.result === 'loss' ? 'bad' : '') },
      (m.result === 'win' ? 'Won' : m.result === 'loss' ? 'Lost' : 'Tied') + (m.them != null ? ` ${m.us} : ${m.them}` : ''));
    return h('div', { class: 'arch-open' },
      h('div', { class: 'arch-facts' },
        s.competition && h('span', { class: 'tag gold' }, 'Competition'), result, pb && h('span', { class: 'tag good' }, 'Personal best'),
        !t.complete && h('span', { class: 'tag' }, 'Partial round'),
        h('small', null, [U.fmtDateLong(s.date) + (s.time ? `, ${s.time}` : ''), r.name,
          face.compoundInner ? `${t.tens} × 10, ${t.nines} × 9` : `${t.tens} × 10, ${t.xs} × X`].join(' · '))),
      comp ? h('p', { class: 'arch-rank' }, Icon('trophy'), h('a', { class: 'link', href: '#/comp/' + comp.id, translate: 'no' }, comp.name || '–'),
        where ? h('span', null, `Place ${where.place} of ${where.of}`, where.division ? h('span', { translate: 'no' }, ` · ${where.division}`) : null) : null) : null,
      s.notes ? h('p', { class: 'notes', translate: 'no' }, s.notes) : null,
      pictures(s),
      ScoreView.scoreTable(s),
      h('div', { class: 'controls even' },
        h('a', { class: 'btn ghost small with-icon', href: '#/session/' + s.id }, Icon('chart'), 'Full analysis'),
        h('a', { class: 'btn ghost small with-icon', href: '#/card/' + s.id }, Icon('edit'), 'Sign & export')));
  }

  function entry(x, ctx) {
    const day = U.fmtDate(x.date, ctx.flat ? { day: 'numeric', month: 'short', year: 'numeric' } : { weekday: 'short', day: 'numeric', month: 'short' });
    if (x.kind === 'strength') {
      const g = x.g;
      return h('div', { class: 'arch-entry' }, h('button', { class: 'list-row', type: 'button', onclick: () => PlanView.strengthSheet(g) },
        h('span', { class: 'list-icon' }, Icon('dumbbell')),
        h('span', { class: 'grow' }, h('b', null, g.title), h('small', null, `${day} · ${g.durationMin || '–'} min`)),
        h('span', { class: 'list-value' }, h('b', null, String(U.sum(g.entries.map(e => e.sets.filter(v => v.done).length)))), h('small', null, 'sets')),
        Icon('next')));
    }
    const s = x.s;
    if (x.kind === 'practice') {
      return h('div', { class: 'arch-entry' }, h('a', { class: 'list-row', href: '#/session/' + s.id },
        h('span', { class: 'list-icon' }, UI.icon((Plans.SHOOT[s.type] || {}).icon || 'bow')),
        h('span', { class: 'grow' }, h('b', null, s.title || 'Practice'), h('small', null, `${day} · ${s.durationMin || '–'} min`)),
        h('span', { class: 'list-value' }, h('b', null, String(s.arrows)), h('small', null, 'arrows')),
        Icon('next')));
    }
    const t = x.t, r = Rounds.ROUNDS[s.roundId], pb = ctx.pb(s), isOpen = open.has(s.id);
    const box = h('div', { class: 'arch-entry' + (isOpen ? ' open' : '') });
    const mark = (icon, label) => h('span', { class: 'arch-mark', role: 'img', 'aria-label': label, title: label }, Icon(icon));
    box.append(h('button', { class: 'list-row', type: 'button', 'aria-expanded': isOpen ? 'true' : 'false',
      onclick: () => { if (open.has(s.id)) open.delete(s.id); else open.add(s.id); box.replaceWith(entry(x, ctx)); } },
      thumb(s) || h('span', { class: 'list-icon' }, Icon(Rounds.teamOf(s) ? 'users' : 'target')),
      h('span', { class: 'grow' },
        h('b', null, r.short, t.complete ? '' : ' (partial)', s.competition && mark('trophy', 'Competition'), pb && mark('medal', 'Personal best')),
        h('small', null, (t.planned && t.complete ? day : `${day} · ${t.n} arrows`) + ` · avg ${U.fmt(t.avg, 2)}`)),
      h('span', { class: 'list-value' }, h('b', null, String(t.total)), h('small', null, `${t.tens} × 10`)),
      Icon('down')));
    if (isOpen) box.append(unfolded(x, pb));
    return box;
  }

  // ---------------------------------------------------------------- the list

  function summary(list) {
    const rounds = list.filter(x => x.kind === 'score');
    const arrows = U.sum(list.map(x => (x.s ? Stats.arrowCount(x.s) : 0)));
    const parts = [list.length === 1 ? '1 entry' : `${U.fmt(list.length)} entries`];
    if (arrows) parts.push(`${U.fmt(arrows)} arrows`);
    // one format only: its best and average complete round (open-ended formats have no round total to compare)
    if (rounds.length && rounds.length === list.length && new Set(rounds.map(x => x.s.roundId)).size === 1 && Rounds.arrowsIn(Rounds.ROUNDS[rounds[0].s.roundId])) {
      const done = rounds.filter(x => x.t.complete).map(x => x.t.total);
      if (done.length) parts.push(`best ${Math.max(...done)}`, `average ${U.fmt(U.mean(done), 1)}`);
    }
    return parts.join(' · ');
  }

  function results(st, all, reset, redraw) {
    const list = hits(all);
    if (!list.length) {
      return [h('div', { class: 'empty' }, h('div', { class: 'empty-icon' }, Icon('search')), h('h3', null, 'Nothing matches these filters'),
        h('p', null, 'Widen the period, pick another round or clear the search.'), UI.btn('Reset filters', reset, 'ghost'))];
    }
    const best = {};
    const ctx = { flat: f.sort === 'best' && scoreish(),
      pb: s => { const r = Rounds.ROUNDS[s.roundId]; if (!r.full) return false; if (!(s.roundId in best)) best[s.roundId] = Stats.best(st, s.roundId); const b = best[s.roundId]; return !!b && b.id === s.id; } };
    const shown = list.slice(0, limit);
    const head = h('div', { class: 'arch-sum' }, h('span', null, summary(list)), filtered() ? h('button', { class: 'link-btn', type: 'button', onclick: reset }, 'Reset filters') : null);
    const cards = [];
    if (ctx.flat) cards.push(h('section', { class: 'card flush' }, shown.map(x => entry(x, ctx))));
    else {
      // the month line counts the whole month, also the part of it that is further down the list
      const months = {};
      for (const x of list) { const m = months[x.date.slice(0, 7)] || (months[x.date.slice(0, 7)] = { n: 0, arrows: 0 }); m.n++; m.arrows += x.s ? Stats.arrowCount(x.s) : 0; }
      let key = null, card = null;
      for (const x of shown) {
        const k = x.date.slice(0, 7);
        if (k !== key) {
          key = k;
          cards.push(h('div', { class: 'arch-month' },
            h('h2', { translate: 'no' }, U.parse(x.date).toLocaleDateString(I18n.locale, { month: 'long', year: 'numeric' })),
            h('small', null, (months[k].n === 1 ? '1 entry' : `${months[k].n} entries`) + (months[k].arrows ? ` · ${U.fmt(months[k].arrows)} arrows` : ''))));
          cards.push(card = h('section', { class: 'card flush' }));
        }
        card.append(entry(x, ctx));
      }
    }
    const more = list.length > shown.length ? h('div', { class: 'arch-more' },
      h('small', { class: 'muted' }, `${shown.length} of ${U.fmt(list.length)} entries shown`),
      UI.btn('Show more', () => { limit += PAGE; redraw(); }, 'ghost block')) : null;
    return [head, ...cards, more];
  }

  // ---------------------------------------------------------------- the page

  function view() {
    const st = Store.state, all = entries(st);
    if (!all.length) {
      return h('div', { class: 'page' }, UI.backHeader('Archive', 'Every round, practice and workout'),
        UI.empty('note', 'Nothing logged yet', 'Every scored round, practice and workout is kept here, with its scorecard and group picture.'));
    }
    const box = h('div', { class: 'arch-results' });
    const filterBtn = h('button', { class: 'icon-btn arch-filter', type: 'button', 'aria-label': 'Filter and sort', onclick: () => moreSheet(draw) }, Icon('filter'));
    const reset = () => { f = blank(); limit = PAGE; App.render(); };
    function draw() {
      box.replaceChildren(...results(st, all, reset, draw).filter(Boolean));
      const n = extras();
      filterBtn.classList.toggle('on', n > 0);
      filterBtn.dataset.count = n || '';
    }

    const shot = new Set(st.sessions.filter(s => s.kind === 'score').map(s => s.roundId));
    const rounds = [{ value: '', label: 'All rounds' }, ...Rounds.MENU.map(m => ({ group: m.group, options: m.ids.filter(id => shot.has(id)).map(id => ({ value: id, label: Rounds.ROUNDS[id].name })) }))
      .filter(m => m.options.length)];
    const years = [...new Set(all.map(x => x.date.slice(0, 4)))].sort().reverse();
    const periods = [{ value: 'all', label: 'All time' }, { value: '30', label: 'Last 30 days' }, { value: '90', label: 'Last 90 days' }, { value: '365', label: 'Last 12 months' },
      ...years.map(y => ({ value: 'y' + y, label: y })), { value: 'custom', label: 'Custom range' }];
    const change = fn => v => { fn(v); limit = PAGE; App.render(); };

    draw();
    return h('div', { class: 'page' },
      UI.backHeader('Archive', 'Every round, practice and workout'),
      UI.seg([{ value: 'all', label: 'All' }, { value: 'score', label: 'Rounds' }, { value: 'practice', label: 'Practice' }, { value: 'strength', label: 'Strength' }],
        f.kind, change(v => { f.kind = v; })),
      h('div', { class: 'arch-two' },
        scoreish() && shot.size ? UI.select(rounds, f.round, change(v => { f.round = v; }), 'Round') : null,
        UI.select(periods, f.period, change(v => { f.period = v; }), 'Period')),
      f.period === 'custom' ? h('div', { class: 'arch-two' },
        UI.field('From', UI.input({ type: 'date', value: f.from, max: U.today(), onchange: e => { f.from = e.target.value; limit = PAGE; draw(); } })),
        UI.field('To', UI.input({ type: 'date', value: f.to, max: U.today(), onchange: e => { f.to = e.target.value; limit = PAGE; draw(); } }))) : null,
      h('div', { class: 'arch-search' },
        h('span', { class: 'arch-search-box' }, Icon('search'),
          UI.input({ type: 'search', value: f.q, placeholder: 'Search notes, titles, scores', 'aria-label': 'Search', enterkeyhint: 'search', autocomplete: 'off',
            oninput: e => { f.q = e.target.value; limit = PAGE; draw(); } })),
        filterBtn),
      box);
  }

  /** The filters that are needed less often, and the order of the list. Every change shows in the list behind the sheet at once. */
  function moreSheet(draw) {
    const set = fn => v => { fn(v); limit = PAGE; draw(); };
    const rounds = scoreish();
    const sh = UI.sheet({
      title: 'Filter and sort',
      body: h('div', { class: 'form-card' },
        UI.field('Sort by', UI.seg([{ value: 'new', label: 'Newest' }, { value: 'old', label: 'Oldest' }, ...(rounds ? [{ value: 'best', label: 'Best score' }] : [])],
          rounds || f.sort !== 'best' ? f.sort : 'new', set(v => { f.sort = v; })),
          rounds ? 'Best score lists scored rounds only. Across different rounds the arrow average decides.' : null),
        rounds ? UI.field('Occasion', UI.seg([{ value: 'all', label: 'All' }, { value: 'comp', label: 'Competitions' }, { value: 'training', label: 'Training rounds' }], f.occasion, set(v => { f.occasion = v; }))) : null,
        rounds ? UI.toggle('Complete rounds only', f.complete, set(v => { f.complete = v; })) : null,
        rounds ? UI.toggle('Only rounds with a group picture', f.plotted, set(v => { f.plotted = v; })) : null,
        UI.toggle('Only entries with notes', f.notes, set(v => { f.notes = v; }))),
      actions: [
        UI.btn('Reset', () => { Object.assign(f, { occasion: 'all', complete: false, notes: false, plotted: false, sort: 'new' }); limit = PAGE; sh.close(); draw(); }, 'ghost'),
        UI.btn(I18n.c('Done', 'sheet'), () => sh.close(), 'primary')],
    });
  }

  return { view };
})();

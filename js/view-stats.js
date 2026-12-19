'use strict';
/* Statistics: scores, grouping, training load and strength. One filter row scopes every chart. The list of all entries is the archive (view-archive.js). */
const StatsView = (() => {
  const { h } = U;
  const f = { round: null, period: 0, tab: 'scores', exercise: null };
  const PERIODS = [{ value: 30, label: '30 d' }, { value: 90, label: '90 d' }, { value: 365, label: '1 y' }, { value: 0, label: 'All' }];
  const C1 = 'var(--series-1)', C2 = 'var(--series-2)';

  const linkWord = r => !isFinite(r) ? null : Math.abs(r) < 0.2 ? 'no clear link' : (Math.abs(r) < 0.4 ? 'weak' : Math.abs(r) < 0.6 ? 'moderate' : 'strong') + (r > 0 ? ' positive link' : ' negative link');

  function view() {
    const st = Store.state;
    const goals = Rounds.goalRounds(st.profile);
    if (!f.round || !Rounds.ROUNDS[f.round]) f.round = goals[st.plan.focus === 'indoor' ? 'indoor' : 'outdoor'];
    // the two goal rounds, plus every other format that has a complete round logged
    const shot = new Set(st.sessions.filter(s => s.kind === 'score').map(s => s.roundId));
    const complete = new Set(st.sessions.filter(s => s.kind === 'score' && Stats.totals(s).complete).map(s => s.roundId));
    if (Stats.countsVegas(st)) st.sessions.forEach(s => { const wa = Stats.waRoundOf(s); if (wa && Stats.totals(s).complete) { shot.add(wa); complete.add(wa); } });
    const choice = Rounds.MENU.filter(m => m.group !== 'Practice').map(m => ({ group: m.group,
      options: m.ids.filter(id => (Rounds.ROUNDS[id].full ? (id === goals.indoor || id === goals.outdoor || id === f.round || shot.has(id)) : complete.has(id))).map(id => ({ value: id, label: Rounds.ROUNDS[id].name })) }))
      .filter(m => m.options.length);
    const from = f.period ? U.addDays(U.today(), -f.period) : null;
    const tabs = { scores, groups, load, strength };
    if (!tabs[f.tab]) f.tab = 'scores';
    const roundScoped = f.tab === 'scores' || f.tab === 'groups';
    return h('div', { class: 'page' },
      UI.header('Statistics', 'Everything is computed from your own logs', h('a', { class: 'btn ghost small with-icon', href: '#/archive' }, Icon('note'), 'Archive')),
      UI.seg([{ value: 'scores', label: 'Scores' }, { value: 'groups', label: 'Groups' }, { value: 'load', label: 'Load' }, { value: 'strength', label: 'Strength' }],
        f.tab, v => { f.tab = v; App.render(); }, 'tabs'),
      h('div', { class: 'filters' },
        roundScoped ? UI.select(choice, f.round, v => { f.round = v; App.render(); }, 'Round') : null,
        UI.seg(PERIODS, f.period, v => { f.period = v; App.render(); })),
      tabs[f.tab](st, from));
  }

  // ---------------------------------------------------------------- scores

  /** Won / lost record and average margin for match rounds. */
  function matchTiles(list) {
    const res = list.map(s => Stats.match(s)).filter(Boolean);
    if (!res.length) return [];
    const won = res.filter(m => m.result === 'win').length, lost = res.filter(m => m.result === 'loss').length;
    const margins = res.filter(m => m.them != null).map(m => m.us - m.them);
    const mine = res.filter(m => m.size > 1 && m.members[0] && m.members[0].n).map(m => m.members[0].avg);
    return [
      won + lost ? UI.tile('Matches won', `${won} of ${won + lost}`, U.pct(won / (won + lost))) : null,
      margins.length ? UI.tile('Average margin', U.signed(U.mean(margins), 1), `points against the opponent · ${margins.length} match${margins.length === 1 ? '' : 'es'}`) : null,
      mine.length ? UI.tile('My arrows', U.fmt(U.mean(mine), 2), 'average arrow in team matches') : null,
    ];
  }

  /** Single-arrow shoot-offs: how the one arrow that counts scores, how close it is, and how often it wins. */
  function shootOffs(st, r, from) {
    const so = Stats.shootOffs(st, r.id, from), A = so.arrows, face = Rounds.FACES[r.face];
    if (!A.length) {
      return UI.empty('target', 'No shoot-offs in this period', 'Every shoot-off arrow is kept with its value, how far it was from the centre and, if you like, whether it won.',
        UI.btn('Note shoot-offs', () => ScoreView.begin({ roundId: r.id }), 'primary'));
    }
    const share = (list, test) => (list.length ? list.filter(test).length / list.length : NaN);
    const ten = a => a.s >= 10, avgOf = list => U.mean(list.map(a => a.s));
    const cm = A.map(a => a.cm).filter(v => v != null).sort((p, q) => p - q);
    const won = A.filter(a => a.outcome === 'win').length, lost = A.filter(a => a.outcome === 'loss').length;
    // the yardstick: every other arrow at this distance on the same face, in the same period
    const usual = Stats.scoredLike(st, r.like, from).filter(s => !Rounds.ROUNDS[s.roundId].shootOff && s.faceId === r.face).flatMap(s => Stats.own(s));
    const uCm = usual.filter(a => a.px != null).map(a => Math.hypot(a.px, a.py));
    const comp = A.filter(a => a.competition), train = A.filter(a => !a.competition);
    const out = [];
    out.push(UI.tiles(
      UI.tile('Shoot-offs', String(A.length), so.sessions.length === 1 ? '1 session' : `${so.sessions.length} sessions`),
      UI.tile('Arrow average', U.fmt(avgOf(A), 2), usual.length ? `${U.signed(avgOf(A) - avgOf(usual), 2)} vs your other arrows at ${r.distance} m` : null),
      UI.tile('10s', U.pct(share(A, ten)), `${A.filter(ten).length} of ${A.length}` + (usual.length ? ` · otherwise ${U.pct(share(usual, ten))}` : '')),
      face.compoundInner ? UI.tile('9 or better', U.pct(share(A, a => a.s >= 9)), `${A.filter(a => a.s >= 9).length} of ${A.length}`)
        : UI.tile('X', U.pct(share(A, a => a.x)), `${A.filter(a => a.x).length} of ${A.length}`),
      cm.length ? UI.tile('From the centre', `${U.fmt(U.mean(cm), 1)} cm`, uCm.length ? `otherwise ${U.fmt(U.mean(uCm), 1)} cm` : `${cm.length} plotted`) : null,
      cm.length ? UI.tile('Closest arrow', `${U.fmt(Math.min(...cm), 1)} cm`, `half of them within ${U.fmt(U.quantile(cm, 0.5), 1)} cm`) : null,
      won + lost ? UI.tile('Shoot-offs won', `${won} of ${won + lost}`, U.pct(won / (won + lost))) : null,
      comp.length && train.length ? UI.tile('In competition', U.fmt(avgOf(comp), 2), `${comp.length} arrows · training ${U.fmt(avgOf(train), 2)}`) : null));

    const plotted = A.filter(a => a.px != null), g = Stats.group(plotted);
    if (plotted.length) {
      out.push(Charts.card('Where shoot-off arrows land', `${plotted.length} plotted arrows` + (g ? ' · cross = centre, ellipse = 2σ' : ''),
        [Target.zoomable(Target.render(face, { arrows: plotted, dia: Gear.dia(st, r.env), group: g, zoom: g && g.r95 + g.offset < Rounds.ringWidth(face) * 3 ? 'gold' : 'full' })),
          g ? UI.rows([['Centre of all arrows', `${U.fmt(g.offset, 1)} cm`, g.offset > g.sigma * 0.25 ? `towards ${g.clock} o’clock` : 'well centred'],
            ['Spread', `σ ${U.fmt(g.sigma, 1)} cm`, `${U.fmt(Stats.mrad(g.sigma, r.distance), 2)} mrad`]]) : null]));
    }

    const per = so.sessions.map(s => { const list = A.filter(a => a.id === s.id), c = list.map(a => a.cm).filter(v => v != null), w = list.filter(a => a.outcome === 'win').length, l = list.filter(a => a.outcome === 'loss').length;
      return { s, n: list.length, avg: avgOf(list), tens: list.filter(ten).length, cm: U.mean(c), won: w + l ? `${w} of ${w + l}` : '–' }; });
    const table = { head: ['Date', 'Arrows', 'Average', '10s', 'From the centre (cm)', 'Won'], rows: per.map(x => [U.fmtDate(x.s.date) + (x.s.competition ? ' · competition' : ''), x.n, U.fmt(x.avg, 2), x.tens, U.fmt(x.cm, 1), x.won]).reverse() };
    if (per.length > 1) {
      out.push(Charts.card('Session by session', 'Average shoot-off arrow',
        Charts.line({ series: [{ name: 'Arrow average', color: C1, points: per.map((x, i) => ({ x: i, y: x.avg })) }], refs: usual.length ? [{ y: avgOf(usual), label: `Other arrows ${U.fmt(avgOf(usual), 2)}` }] : [],
          ticks: Charts.spreadTicks(per.length, i => U.fmtDate(per[i].s.date), 4), tipTitle: i => `${U.fmtDate(per[i].s.date)} · ${per[i].n} arrows`, digits: 2, height: 170 }), table));
    } else out.push(Charts.card('Session by session', null, UI.rows(per.map(x => [U.fmtDate(x.s.date), `avg ${U.fmt(x.avg, 2)}`, `${x.n} arrows · ${x.tens} × 10`])), table));

    const order = Rounds.keypadValues(face).map(v => v.label), dist = {};
    A.forEach(a => { const k = Rounds.label(a); (dist[k] = dist[k] || { n: 0, won: 0, lost: 0 }).n++; if (a.outcome === 'win') dist[k].won++; if (a.outcome === 'loss') dist[k].lost++; });
    out.push(Charts.card('Arrow values', `${A.length} arrows`,
      Charts.hbars(order.filter(k => dist[k]).map(k => ({ label: k, chip: Rounds.ringClass(k === 'X' ? 10 : k === 'M' ? 0 : +k), value: dist[k].n, display: `${dist[k].n} · ${U.pct(dist[k].n / A.length)}` })))));
    if (won + lost >= 2) {
      out.push(Charts.card('What an arrow was worth', 'Shoot-offs with a result, by the value of your arrow',
        UI.rows(order.filter(k => dist[k] && dist[k].won + dist[k].lost).map(k => [h('span', { class: 'chip ' + Rounds.ringClass(k === 'X' ? 10 : k === 'M' ? 0 : +k) }, k), `won ${dist[k].won} of ${dist[k].won + dist[k].lost}`, U.pct(dist[k].won / (dist[k].won + dist[k].lost))]))));
    }
    if (so.matches.length) {
      out.push(Charts.card('Shoot-offs in matches', `Tied matches at ${r.distance} m that went to a shoot-off`,
        UI.rows(so.matches.map(m => [U.fmtDate(m.date, { day: 'numeric', month: 'short', year: 'numeric' }), `${m.us} : ${m.them}`, m.won === true ? 'Won' : m.won === false ? 'Lost' : 'Not recorded']).reverse())));
    }
    return out;
  }

  function scores(st, from) {
    const r = Rounds.ROUNDS[f.round];
    if (r.shootOff) return shootOffs(st, r, from);
    const face = Rounds.FACES[Rounds.stagesOf(r)[0].face], goal = Rounds.goalFor(st.profile, r.id);
    const list = Stats.rounds(st, r.id, from);
    // ends shot on two faces: every session at this distance counts, also practice
    const ap = Stats.arrowProfile(Stats.scoredLike(st, r.id, from));
    const arrowCard = ap ? ScoreView.arrowCard(ap, `${ap.sessions === 1 ? '1 session' : `${ap.sessions} sessions`} on two faces at ${r.distance} m · ${U.fmt(ap.n)} arrows`) : null;
    if (!list.length) {
      return [UI.empty('target', `No ${r.short} rounds in this period`, 'Score a full round and the trend, distribution and fatigue analysis appear here.',
        UI.btn('Score a round', () => ScoreView.begin({ roundId: r.id }), 'primary')), arrowCard];
    }
    const T = list.map(s => Stats.totals(s)), tot = T.map(t => t.total);
    const n = Rounds.arrowsIn(r), outdoor = !face.compoundInner;      // "outdoor" here = the face has an X ring
    const roll = tot.map((_, i) => U.mean(tot.slice(Math.max(0, i - 4), i + 1)));
    const last5 = tot.slice(-5), prev5 = tot.slice(-10, -5);
    const bestIdx = tot.indexOf(Math.max(...tot));
    const chance = goal ? Stats.goalChance(tot.slice(-8), goal) : NaN;
    const dateTicks = Charts.spreadTicks(list.length, i => U.fmtDate(list[i].date), 4);
    const tipDate = i => U.fmtDate(list[i].date, { day: 'numeric', month: 'short', year: '2-digit' }) + (list[i].competition ? ' · competition' : '') + (list[i].from ? ' · Vegas' : '');
    const out = [];
    const fromVegas = list.filter(s => s.from).length;
    if (fromVegas) out.push(h('p', { class: 'field-hint note-line' }, `Includes ${fromVegas} Vegas round${fromVegas === 1 ? '' : 's'}, scored the WA way: X = 10, 10 = 9.`));

    out.push(UI.tiles(
      UI.tile('Rounds', String(list.length)),
      UI.tile('Best', String(tot[bestIdx]), U.fmtDate(list[bestIdx].date)),
      UI.tile('Average', U.fmt(U.mean(tot), 1), tot.length > 1 ? `spread σ ${U.fmt(U.sd(tot), 1)}` : null),
      UI.tile('Last 5 rounds', U.fmt(U.mean(last5), 1), prev5.length >= 3 ? `${U.signed(U.mean(last5) - U.mean(prev5), 1)} vs the 5 before` : null),
      goal ? UI.tile(`To ${goal}`, U.mean(last5) >= goal ? 'Reached' : `${U.fmt(goal - U.mean(last5), 1)} pts`, 'from your last-5 average') : null,
      goal ? UI.tile(`Chance of ${goal}`, isFinite(chance) ? (chance < 0.005 ? '< 1%' : U.pct(chance)) : '–', 'per round, from recent spread') : null,
      UI.tile(outdoor ? '10s per round' : '10s per round', U.fmt(U.mean(T.map(t => t.tens)), 1), U.pct(U.sum(T.map(t => t.tens)) / (n * T.length)) + ' of arrows'),
      outdoor ? UI.tile('X per round', U.fmt(U.mean(T.map(t => t.xs)), 1), U.pct(U.sum(T.map(t => t.xs)) / (n * T.length)) + ' of arrows')
        : UI.tile('9s per round', U.fmt(U.mean(T.map(t => t.nines)), 1), `${U.fmt(U.mean(T.map(t => n - t.tens - t.nines)), 1)} below 9`),
      ...matchTiles(list)));

    out.push(Charts.card('Round scores', goal ? `${r.name} · goal ${goal}` : r.name,
      [Charts.legend([{ name: 'Round score', color: C1 }, { name: '5-round average', color: C2 }]),
        Charts.line({ series: [{ name: 'Round score', color: C1, points: tot.map((y, x) => ({ x, y })) }, { name: '5-round average', color: C2, points: roll.map((y, x) => ({ x, y })), dots: false }],
          refs: goal ? [{ y: goal, label: `Goal ${goal}` }] : [], ticks: dateTicks, tipTitle: tipDate, digits: 1, height: 200 })],
      { head: ['Date', 'Score', '10s', outdoor ? 'X' : '9s', '5-avg'], rows: list.map((s, i) => [U.fmtDate(s.date) + (s.from ? ' · Vegas' : ''), tot[i], T[i].tens, outdoor ? T[i].xs : T[i].nines, U.fmt(roll[i], 1)]).reverse() }));

    out.push(Charts.card('Share of 10s', 'Per round, percent of arrows',
      Charts.line({ series: [{ name: '10s', color: C1, points: T.map((t, x) => ({ x, y: t.tens / t.n * 100 })) }], ticks: dateTicks, tipTitle: tipDate, yFmt: v => U.fmt(v) + '%', height: 160 }),
      { head: ['Date', '10s', 'Share'], rows: list.map((s, i) => [U.fmtDate(s.date), T[i].tens, U.pct(T[i].tens / T[i].n)]).reverse() }));

    const prof = Stats.endProfile(list);
    const arrowAvg = U.sum(tot) / (n * tot.length);
    const halfDiff = U.mean(T.map(t => t.secondHalf - t.firstHalf));
    out.push(Charts.card('Average arrow by end', 'Across all rounds — shows warm-up effects and fatigue',
      [Charts.line({ series: [{ name: 'Arrow average', color: C1, points: prof.map(p => ({ x: p.end, y: p.avg })) }], refs: [{ y: arrowAvg, label: `Overall ${U.fmt(arrowAvg, 2)}` }],
        ticks: Charts.spreadTicks(prof.length, i => String(i + 1), 6).map(k => ({ ...k, x: k.x + 1, anchor: 'middle' })), tipTitle: x => `End ${x}`, digits: 2, height: 170 }),
        UI.rows([
          ['First vs second half', `${U.fmt(U.mean(T.map(t => t.firstHalf)), 1)} / ${U.fmt(U.mean(T.map(t => t.secondHalf)), 1)}`, `${U.signed(halfDiff, 1)} in the second half`],
          ['End-to-end consistency', `σ ${U.fmt(U.mean(T.map(t => t.endSd).filter(isFinite)), 2)} pts`, 'average spread of end scores'],
          ['Best end ever', U.fmt(Math.max(...T.map(t => t.bestEnd).filter(isFinite)))],
        ])],
      { head: ['End', 'Arrow average', 'Rounds'], rows: prof.map(p => [p.end, U.fmt(p.avg, 2), p.n]) }));
    if (arrowCard) out.push(arrowCard);

    const rd = Stats.ringDist(list);
    const order = Rounds.keypadValues(face).map(v => v.label);
    out.push(Charts.card('Arrow values', `${U.fmt(rd.n)} arrows`,
      Charts.hbars(order.filter(k => rd.dist[k]).map(k => ({ label: k, chip: Rounds.ringClass(k === 'X' ? 10 : k === 'M' ? 0 : +k), value: rd.dist[k], display: `${U.fmt(rd.dist[k])} · ${U.pct(rd.dist[k] / rd.n, 1)}` })))));

    if (tot.length >= 4) {
      const bw = r.max >= 700 ? 5 : 3;
      const lo = Math.floor(Math.min(...tot) / bw) * bw, hi = Math.floor(Math.max(...tot) / bw) * bw;
      const bins = [];
      for (let b = lo; b <= hi; b += bw) bins.push({ label: String(b), value: tot.filter(v => v >= b && v < b + bw).length, tip: `${b}–${b + bw - 1}` });
      out.push(Charts.card('Score distribution', `Rounds per ${bw}-point band`,
        Charts.bars({ data: bins, name: 'Rounds', maxTicks: 6 }), { head: ['Band', 'Rounds'], rows: bins.map(b => [b.tip, b.value]) }));
    }

    // context: competition, wind, weekday, ratings
    const ctx = [];
    const comp = list.filter(s => s.competition), train = list.filter(s => !s.competition);
    const avgOf = l => U.mean(l.map(s => Stats.totals(s).total));
    const nRounds = l => `${l.length} round${l.length === 1 ? '' : 's'}`;
    if (comp.length && train.length) {
      ctx.push(['Training', U.fmt(avgOf(train), 1), nRounds(train)]);
      ctx.push(['Competition', U.fmt(avgOf(comp), 1), `${nRounds(comp)} · ${U.signed(avgOf(comp) - avgOf(train), 1)} vs training`]);
    }
    if (r.env === 'outdoor') {
      ScoreView.WIND.forEach((w, i) => { const l = list.filter(s => (s.wind || 0) === i); if (l.length) ctx.push([`Wind: ${w.toLowerCase()}`, U.fmt(avgOf(l), 1), nRounds(l)]); });
    }
    // equipment only becomes a row once rounds were shot with more than one bow or arrow set
    [['arrowsId', Gear.arrows, 'Arrows'], ['bowId', Gear.bow, 'Bow']].forEach(([key, find, word]) => {
      const ids = [...new Set(list.map(s => s[key]).filter(Boolean))];
      if (ids.length > 1) ids.forEach(id => { const l = list.filter(s => s[key] === id), item = find(st, id); ctx.push([`${word}: ${item ? item.name : 'removed'}`, U.fmt(avgOf(l), 1), nRounds(l)]); });
    });
    U.DAYS_LONG.forEach((d, i) => { const l = list.filter(s => U.weekday(s.date) === i); if (l.length >= 2) ctx.push([d, U.fmt(avgOf(l), 1), nRounds(l)]); });
    if (ctx.length) out.push(Charts.card('Average score by situation', null, UI.rows(ctx)));

    const pairs = [];
    const link = (name, pick) => {
      const xs = [], ys = [];
      list.forEach((s, i) => { const v = pick(s); if (v != null && isFinite(v)) { xs.push(v); ys.push(tot[i]); } });
      const c = U.corr(xs, ys);
      if (isFinite(c)) pairs.push([name, `r = ${U.signed(c, 2)}`, `${linkWord(c)} · ${xs.length} rounds`]);
    };
    link('Shot feel', s => s.feel); link('Focus', s => s.focus); link('Effort (RPE)', s => s.rpe);
    link('Arrows in the 7 days before', s => U.sum(st.sessions.filter(o => o.date < s.date && o.date >= U.addDays(s.date, -7)).map(Stats.arrowCount)));
    if (pairs.length) out.push(Charts.card('What goes with a good score', 'Correlation with the round score. A link is a hint, not proof.', UI.rows(pairs)));
    return out;
  }

  // ---------------------------------------------------------------- groups

  function groups(st, from) {
    // shoot-off arrows are part of everything shot at their distance: the groups are those of the round they belong to
    const r = Rounds.ROUNDS[f.round].shootOff ? Rounds.ROUNDS[Rounds.ROUNDS[f.round].like] : Rounds.ROUNDS[f.round];
    if (r.stages) {
      return UI.empty('scope', 'This round has several distances', `Groups in centimetres cannot be pooled across ${r.stages.map(x => x.distance).join(', ')} m. Open a ${r.short} session to see the group at each distance, or pick a single-distance round above.`);
    }
    const face = Rounds.FACES[r.face], goal = Rounds.goalFor(st.profile, r.id);
    const dia = Gear.dia(st, r.env);
    const list = Stats.scoredLike(st, r.id, from).filter(s => Stats.totals(s).plotted >= 6);
    if (!list.length) {
      return UI.empty('scope', 'No plotted arrows in this period', 'Plot your arrows on the target while scoring. Group size, centre, shape and the precision you need for your goal appear here.',
        UI.btn('Score a round', () => ScoreView.begin({ roundId: r.id }), 'primary'));
    }
    const n = Rounds.arrowsIn(r);
    const recent = list.slice(-8);
    const arrows = recent.flatMap(s => Stats.own(s)).filter(a => a.px != null);
    const g = Stats.group(arrows);
    const per = list.map(s => ({ s, g: Stats.group(Stats.own(s)) })).filter(x => x.g && x.g.n >= 12);
    const pool = key => { let num = 0, den = 0; per.forEach(x => { num += x.g[key] ** 2 * (x.g.n - 1); den += x.g.n - 1; }); return den ? Math.sqrt(num / den) : NaN; };
    const sigma = pool('sigma'), sx = pool('sx'), sy = pool('sy');
    const mr = Stats.mrad(sigma, r.distance);
    const need = goal ? Stats.sigmaForAvg(face, goal / n, dia) : NaN, needMr = Stats.mrad(need, r.distance);
    const modelScore = Stats.model(face, sigma, dia).mean * n;
    const ratio = sy / sx;
    const shape = !isFinite(ratio) ? null
      : ratio > 1.2 ? ['Taller than wide', 'Vertical errors dominate. Usual suspects: changing anchor or peep alignment, uneven pressure into the wall, a dropping bow arm, and at 50 m differences in arrow speed.']
      : ratio < 0.83 ? ['Wider than tall', 'Horizontal errors dominate. Usual suspects: bow-hand torque, the bubble not level, pulling sideways through the release, and outdoors the wind.']
      : ['Round group', 'Horizontal and vertical errors are balanced, so precision is limited by how steady the whole shot is rather than by one specific fault.'];
    const lost = per.filter(x => Stats.totals(x.s).complete && Rounds.ROUNDS[x.s.roundId].full && Stats.centredScore(x.s)).map(x => Stats.centredScore(x.s).total - Stats.totals(x.s).total);
    const goals = Rounds.goalRounds(st.profile);
    const other = Rounds.ROUNDS[r.env === 'indoor' ? goals.outdoor : goals.indoor];      // the goal round of the other season
    const otherScore = Stats.model(Rounds.FACES[other.face], mr * other.distance / 10, Gear.dia(st, other.env)).mean * Rounds.arrowsIn(other);
    const out = [];

    out.push(Charts.card('Where your arrows land', `Last ${recent.length} plotted session${recent.length > 1 ? 's' : ''} · ${g ? g.n : 0} arrows · cross = centre, ellipse = 2σ`,
      [Target.zoomable(Target.render(face, { arrows: arrows.map(a => ({ ...a, dim: true })), dia, group: g, zoom: g && g.r95 + g.offset < Rounds.ringWidth(face) * 3 ? 'gold' : 'full' })),
        g ? UI.rows([
          ['Centre of all arrows', `${U.fmt(g.offset, 1)} cm`, g.offset > sigma * 0.2 ? `towards ${g.clock} o’clock — ${U.fmt(Math.abs(g.mx), 1)} cm ${g.mx >= 0 ? 'right' : 'left'}, ${U.fmt(Math.abs(g.my), 1)} cm ${g.my >= 0 ? 'high' : 'low'}` : 'well centred'],
          lost.length ? ['Points lost to off-centre groups', `${U.fmt(U.mean(lost), 1)} per round`, 'what the same groups would have scored if centred'] : null,
        ]) : null]));

    // triple faces: does one spot score or sit differently from the others?
    const spots = Stats.spotProfile(list);
    if (spots) {
      const lay = Rounds.SPOTS[spots.layout], rows = spots.rows.filter(x => x.n);
      const top = Math.max(...rows.map(x => x.avg)), weak = rows.reduce((a, b) => (a.avg <= b.avg ? a : b)), gap = top - weak.avg;
      const where = x => x.plotted < 6 ? 'not enough plotted arrows' : Math.hypot(x.dx, x.dy) < 0.1 ? 'on your centre'
        : [Math.abs(x.dy) >= 0.05 ? `${U.fmt(Math.abs(x.dy), 1)} cm ${x.dy > 0 ? 'high' : 'low'}` : null, Math.abs(x.dx) >= 0.05 ? `${U.fmt(Math.abs(x.dx), 1)} cm ${x.dx > 0 ? 'right' : 'left'}` : null].filter(Boolean).join(', ');
      out.push(Charts.card('Spot by spot', `${lay.name} · ${U.fmt(U.sum(rows.map(x => x.n)))} arrows · position relative to the centre of each session`,
        [UI.rows(rows.map(x => [x.label, `avg ${U.fmt(x.avg, 2)}`, where(x) + (isFinite(x.sigma) ? ` · σ ${U.fmt(x.sigma, 1)} cm` : '')])),
          h('p', { class: 'body-text' }, gap >= 0.03
            ? `The ${weak.label.toLowerCase()} spot is your weakest: ${U.fmt(gap, 2)} points per arrow below your best spot, about ${U.fmt(gap * n / 3, 1)} points over a ${r.short} round.`
            : 'All three spots score alike — no spot is costing you points.')],
        { head: ['Spot', 'Arrows', 'Average', 'Horizontal cm', 'Vertical cm', 'σ cm'], rows: rows.map(x => [x.label, x.n, U.fmt(x.avg, 2), U.signed(x.dx, 2), U.signed(x.dy, 2), U.fmt(x.sigma, 2)]) }));
    }

    out.push(UI.tiles(
      UI.tile('Precision', isFinite(mr) ? `${U.fmt(mr, 2)} mrad` : '–', isFinite(sigma) ? `σ ${U.fmt(sigma, 1)} cm at ${r.distance} m` : 'needs 12+ plotted arrows in a session'),
      goal ? UI.tile(`Needed for ${goal}`, `${U.fmt(needMr, 2)} mrad`, `σ ${U.fmt(need, 1)} cm, centred`) : null,
      UI.tile('Model score', U.fmt(modelScore), 'your precision, perfectly centred'),
      UI.tile(`Same precision on ${other.short}`, U.fmt(otherScore), other.env === 'outdoor' ? 'in calm conditions' : 'model estimate'),
      UI.tile('Width × height', isFinite(sx) ? `${U.fmt(sx, 1)} × ${U.fmt(sy, 1)} cm` : '–', 'σ horizontal × vertical'),
      g ? UI.tile('Half of arrows within', `${U.fmt(g.cep, 1)} cm`, `95% within ${U.fmt(g.r95, 1)} cm of the centre`) : null));

    if (shape) out.push(h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h3', null, `Group shape: ${shape[0]}`), h('p', { class: 'sub' }, `Height is ${U.fmt(ratio * 100)}% of width`)), h('p', { class: 'body-text' }, shape[1])));

    if (per.length > 1) {
      out.push(Charts.card('Precision per session', 'Milliradians — lower is better',
        Charts.line({ series: [{ name: 'Precision', color: C1, points: per.map((x, i) => ({ x: i, y: Stats.mrad(x.g.sigma, x.s.distance) })) }],
          refs: goal ? [{ y: needMr, label: `Needed for ${goal}: ${U.fmt(needMr, 2)}` }] : [], ticks: Charts.spreadTicks(per.length, i => U.fmtDate(per[i].s.date), 4),
          tipTitle: i => `${U.fmtDate(per[i].s.date)} · ${per[i].g.n} arrows`, digits: 2, height: 180 }),
        { head: ['Date', 'mrad', 'σ cm', 'Arrows'], rows: per.map(x => [U.fmtDate(x.s.date), U.fmt(Stats.mrad(x.g.sigma, x.s.distance), 2), U.fmt(x.g.sigma, 2), x.g.n]).reverse() }));
    }

    const drift = Stats.driftProfile(list);
    if (drift.length > 2) {
      out.push(Charts.card('Drift during a round', 'Group centre per end, relative to the session centre (cm)',
        [Charts.legend([{ name: 'Left (−) / right (+)', color: C1 }, { name: 'Low (−) / high (+)', color: C2 }]),
          Charts.line({ series: [{ name: 'Horizontal', color: C1, points: drift.map(d => ({ x: d.end, y: d.x })) }, { name: 'Vertical', color: C2, points: drift.map(d => ({ x: d.end, y: d.y })) }],
            refs: [{ y: 0, label: 'Session centre' }], ticks: Charts.spreadTicks(drift.length, i => String(i + 1), 6).map(k => ({ ...k, x: k.x + 1, anchor: 'middle' })),
            tipTitle: x => `End ${x}`, digits: 2, height: 180 })],
        { head: ['End', 'Horizontal cm', 'Vertical cm'], rows: drift.map(d => [d.end, U.signed(d.x, 2), U.signed(d.y, 2)]) }));
    }

    const curve = [];
    for (let m = 0.35; m <= 0.901; m += 0.05) curve.push({ x: +m.toFixed(2), y: Stats.model(face, m * r.distance / 10, dia).mean * n });
    out.push(Charts.card('What precision is worth', `Expected ${r.short} score for a centred group`,
      [Charts.legend([{ name: 'Model', color: C1 }, isFinite(mr) ? { name: 'You', color: C2 } : null].filter(Boolean)),
        Charts.line({ series: [{ name: 'Model', color: C1, points: curve, dots: false }, isFinite(mr) && mr >= 0.35 && mr <= 0.9 ? { name: 'You', color: C2, points: [{ x: +mr.toFixed(2), y: modelScore }], dotsOnly: true } : { name: 'You', color: C2, points: [] }],
          refs: goal ? [{ y: goal, label: `Goal ${goal}` }] : [], ticks: [0.4, 0.5, 0.6, 0.7, 0.8, 0.9].map(x => ({ x, label: x.toFixed(1) })), tipTitle: x => `${U.fmt(x, 2)} mrad`, digits: 1, height: 190 }),
        h('p', { class: 'field-hint' }, `Precision in mrad (σ of the group ÷ distance). 0.50 mrad is σ ${U.fmt(0.5 * r.distance / 10, 1)} cm at ${r.distance} m.`)],
      { head: ['mrad', `σ cm at ${r.distance} m`, 'Expected score'], rows: curve.map(p => [U.fmt(p.x, 2), U.fmt(p.x * r.distance / 10, 2), U.fmt(p.y, 1)]) }));
    return out;
  }

  // ---------------------------------------------------------------- load

  function load(st, from) {
    if (!st.sessions.length && !st.strength.length) return UI.empty('chart', 'No training logged yet', 'Arrow volume, weekly load and your training calendar appear here.');
    const weeks = Stats.weekly(st, 16);
    const cur = weeks[weeks.length - 1], prev4 = weeks.slice(-5, -1);
    const inP = x => !from || x.date >= from;
    const sess = st.sessions.filter(inP), str = st.strength.filter(inP);
    const arrows = U.sum(sess.map(Stats.arrowCount));
    const minutes = U.sum(sess.map(s => Stats.minutesOf(s, false))) + U.sum(str.map(g => Stats.minutesOf(g, true)));
    const tonnes = U.sum(sess.map(s => Stats.tonnageKg(s, st))) / 1000;
    const ac = Stats.acwr(st), sk = Stats.streaks(st);
    const acText = !isFinite(ac.ratio) ? 'needs 4 weeks of logs' : ac.ratio < 0.8 ? 'below your usual load' : ac.ratio <= 1.3 ? 'steady — the sweet spot' : ac.ratio <= 1.5 ? 'sharp increase' : 'spike — consider easing off';
    const target = Plans.weekProgress(cur.week, st).wp.targets.arrows;
    const weekTicks = Charts.spreadTicks(weeks.length, i => U.fmtDate(weeks[i].week), 4);
    const out = [];

    out.push(UI.tiles(
      UI.tile('Arrows this week', U.fmt(cur.arrows), target ? `plan: ${U.fmt(target)}` : null),
      UI.tile('4-week average', U.fmt(U.mean(prev4.map(w => w.arrows))), 'arrows per week'),
      UI.tile('Arrows in period', U.fmt(arrows), `${sess.length} shooting sessions`),
      UI.tile('Training time', `${U.fmt(minutes / 60, 1)} h`, `${str.length} strength sessions`),
      UI.tile('Draw weight pulled', `${U.fmt(tonnes, 1)} t`, 'peak draw weight × every arrow'),
      UI.tile('Load ratio (7 d : 28 d)', U.fmt(ac.ratio, 2), acText),
      UI.tile('Week streak', `${sk.week} wk`, `best ${sk.bestWeek} · 3+ training days`),
      UI.tile('Training days', String(sk.activeDays), `${sk.thisWeekDays} this week`)));

    out.push(Charts.card('Arrows per week', 'Last 16 weeks, scored and unscored · running week lighter',
      Charts.bars({ data: weeks.map(w => ({ label: U.fmtDate(w.week), value: w.arrows, tip: `Week of ${U.fmtDate(w.week)}` })), ticks: weekTicks, name: 'Arrows', partial: weeks.length - 1 }),
      { head: ['Week of', 'Arrows', 'Sessions', 'Tonnes'], rows: weeks.map(w => [U.fmtDate(w.week), U.fmt(w.arrows), w.shoot, U.fmt(w.tonnageKg / 1000, 2)]).reverse() }));

    out.push(Charts.card('Weekly training load', 'Effort (RPE) × minutes, shooting and strength · running week lighter',
      Charts.bars({ data: weeks.map(w => ({ label: U.fmtDate(w.week), value: Math.round(w.load), tip: `Week of ${U.fmtDate(w.week)}` })), ticks: weekTicks, name: 'Load (AU)', partial: weeks.length - 1 }),
      { head: ['Week of', 'Load', 'Minutes', 'Strength'], rows: weeks.map(w => [U.fmtDate(w.week), U.fmt(w.load), U.fmt(w.minutes), w.strength]).reverse() }));

    out.push(Charts.card('Training calendar', 'Arrows per day, last 26 weeks', Charts.calendar(Stats.dailyArrows(st), 26)));

    const mix = {};
    sess.forEach(s => { const k = s.kind === 'score' ? 'Scoring rounds' : (s.title || 'Practice'); mix[k] = (mix[k] || 0) + Stats.arrowCount(s); });
    const mixRows = Object.entries(mix).sort((a, b) => b[1] - a[1]);
    if (mixRows.length) out.push(Charts.card('Training mix', 'Arrows by session type', Charts.hbars(mixRows.map(([k, v]) => ({ label: k, value: v, display: `${U.fmt(v)} · ${U.pct(v / arrows)}` })), { wide: true })));

    const feel = weeks.map((w, i) => { const l = st.sessions.filter(s => U.weekStart(s.date) === w.week && s.feel); return l.length ? { x: i, y: U.mean(l.map(s => s.feel)) } : null; }).filter(Boolean);
    if (feel.length > 2) out.push(Charts.card('Shot feel', 'Weekly average of your 1–5 rating',
      Charts.line({ series: [{ name: 'Shot feel', color: C1, points: feel }], ticks: weekTicks, tipTitle: i => `Week of ${U.fmtDate(weeks[i].week)}`, yMin: 1, yMax: 5, digits: 1, height: 150 })));
    return out;
  }

  // ---------------------------------------------------------------- strength

  function strength(st, from) {
    const logs = st.strength.filter(g => !from || g.date >= from).sort(Stats.byDate);
    if (!logs.length) return UI.empty('dumbbell', 'No strength sessions in this period', 'Log workouts from the plan and your volume and progression per exercise appear here.',
      UI.btn('Start a workout', () => PlanView.freeWorkoutSheet(), 'primary'));
    const weeks = Stats.weekly(st, 16);
    const span = Math.max(1, U.dayDiff(logs[0].date, U.today()) / 7);
    const sets = U.sum(logs.map(g => U.sum(g.entries.map(e => e.sets.filter(x => x.done).length))));
    const out = [];
    out.push(UI.tiles(
      UI.tile('Sessions', String(logs.length), `${U.fmt(logs.length / span, 1)} per week`),
      UI.tile('Volume lifted', `${U.fmt(U.sum(logs.map(Stats.liftVolume)) / 1000, 1)} t`, 'weight × reps'),
      UI.tile('Sets done', U.fmt(sets)),
      UI.tile('Isometric hold time', `${U.fmt(U.sum(logs.map(Stats.holdSeconds)) / 60)} min`, 'planks and bow-specific holds')));

    out.push(Charts.card('Volume lifted per week', 'Kilograms × repetitions, last 16 weeks · running week lighter',
      Charts.bars({ data: weeks.map(w => ({ label: U.fmtDate(w.week), value: Math.round(w.liftKg), tip: `Week of ${U.fmtDate(w.week)}` })), ticks: Charts.spreadTicks(weeks.length, i => U.fmtDate(weeks[i].week), 4), name: 'kg', partial: weeks.length - 1 }),
      { head: ['Week of', 'kg lifted', 'Sessions'], rows: weeks.map(w => [U.fmtDate(w.week), U.fmt(w.liftKg), w.strength]).reverse() }));

    const exs = {};
    logs.forEach(g => g.entries.forEach(e => { const top = Math.max(0, ...e.sets.filter(x => x.done && x.kg).map(x => x.kg)); if (top > 0) (exs[e.exId] = exs[e.exId] || { name: e.name, pts: [] }).pts.push({ date: g.date, kg: top }); }));
    const ids = Object.keys(exs);
    if (ids.length) {
      if (!exs[f.exercise]) f.exercise = ids[0];
      const ex = exs[f.exercise];
      out.push(Charts.card('Progression', 'Heaviest set per session',
        [UI.select(ids.map(id => ({ value: id, label: exs[id].name })), f.exercise, v => { f.exercise = v; App.render(); }, 'Exercise'),
          Charts.line({ series: [{ name: ex.name, color: C1, points: ex.pts.map((p, x) => ({ x, y: p.kg })) }], ticks: Charts.spreadTicks(ex.pts.length, i => U.fmtDate(ex.pts[i].date), 4),
            tipTitle: i => U.fmtDate(ex.pts[i].date), yFmt: v => U.fmt(v, v % 1 ? 1 : 0) + ' kg', height: 170 })],
        { head: ['Date', 'Top set (kg)'], rows: ex.pts.map(p => [U.fmtDate(p.date), p.kg]).reverse() }));
    }
    const split = {};
    logs.forEach(g => { split[g.title] = (split[g.title] || 0) + 1; });
    out.push(Charts.card('Workout split', 'Sessions per workout', Charts.hbars(Object.entries(split).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: k, value: v, display: String(v) })), { wide: true })));
    return out;
  }

  return { view };
})();

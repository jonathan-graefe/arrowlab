'use strict';
/* Scoring: start a round, plot or key in arrows end by end, finish with ratings; session details. */
const ScoreView = (() => {
  const { h } = U;
  const WIND = ['Calm', 'Light', 'Moderate', 'Strong'];

  const nowTime = () => { const d = new Date(); return `${U.pad(d.getHours())}:${U.pad(d.getMinutes())}`; };

  // ---------------------------------------------------------------- start

  /** Sheet for a new scoring session. preset: { roundId, planRef, competition } */
  function begin(preset = {}) {
    if (Store.state.active) { location.hash = '#/score'; UI.toast('A round is in progress — finish or discard it first.'); return; }
    const st0 = Store.state, p = st0.profile;
    const form = {
      roundId: preset.roundId || Rounds.goalRounds(p)[st0.plan.focus === 'indoor' ? 'indoor' : 'outdoor'],
      date: U.today(), mode: p.entryMode, competition: !!preset.competition,
      distance: 50, faceId: 'wa80_6', perEnd: 6, bowId: null, arrowsId: null,
    };
    const envOf = () => form.roundId === 'free' ? (form.distance <= 25 ? 'indoor' : 'outdoor') : Rounds.ROUNDS[form.roundId].env;
    const picked = {};                                         // equipment chosen by hand stays when the round changes
    const custom = h('div', { class: 'stack' }), gear = h('div', { class: 'stack' });
    const drawGear = () => {
      const use = Gear.inUse(st0, envOf());
      if (!picked.bow) form.bowId = use.bow.id;
      if (!picked.arrows) form.arrowsId = use.arrows.id;
      gear.replaceChildren(...[
        st0.gear.bows.length > 1 ? UI.field('Bow', UI.select(st0.gear.bows.map(b => ({ value: b.id, label: b.name })), form.bowId, v => { form.bowId = v; picked.bow = true; })) : null,
        UI.field('Arrows', UI.select(st0.gear.arrows.map(a => ({ value: a.id, label: `${a.name} · Ø ${U.fmt(Gear.diaOf(a, envOf()), 1)} mm` })), form.arrowsId, v => { form.arrowsId = v; picked.arrows = true; }),
          'The shaft diameter decides line cutters and the size of the arrow marks.'),
      ].filter(Boolean));
    };
    const drawCustom = () => {
      custom.replaceChildren(...(form.roundId !== 'free' ? [] : [
        UI.field('Distance (m)', UI.input({ type: 'number', inputmode: 'decimal', min: 3, max: 90, value: form.distance, oninput: e => { form.distance = +e.target.value || 50; drawGear(); } })),
        UI.field('Target face', UI.select(Object.values(Rounds.FACES).map(f => ({ value: f.id, label: f.name })), form.faceId, v => form.faceId = v)),
        UI.field('Arrows per end', UI.seg([3, 5, 6].map(n => ({ value: n, label: String(n) })), form.perEnd, v => form.perEnd = v)),
      ]));
      drawGear();
    };
    drawCustom();
    const menu = Rounds.MENU.map(m => ({ group: m.group, options: m.ids.map(id => ({ value: id, label: Rounds.ROUNDS[id].name })) }));
    const sh = UI.sheet({
      title: 'New scoring session',
      body: [
        UI.field('Round', UI.select(menu, form.roundId, v => { form.roundId = v; drawCustom(); })),
        custom,
        gear,
        UI.field('Arrow entry', UI.seg([{ value: 'plot', label: 'Plot on target' }, { value: 'keys', label: 'Score keypad' }], form.mode, v => form.mode = v),
          'Plotting gives you grouping statistics. You can switch at any time.'),
        UI.field('Date', UI.input({ type: 'date', value: form.date, max: U.today(), onchange: e => form.date = e.target.value || U.today() })),
        UI.toggle('This is a competition', form.competition, v => form.competition = v),
      ],
      actions: [UI.btn('Start', () => {
        const r = Rounds.ROUNDS[form.roundId];
        const free = form.roundId === 'free';
        const first = free ? { distance: form.distance, face: form.faceId, perEnd: form.perEnd } : Rounds.stagesOf(r)[0];
        const env = envOf();
        Store.update(st => {
          st.active = {
            id: U.uid(), kind: 'score', date: form.date, time: nowTime(), startedAt: Date.now(),
            roundId: form.roundId, env, distance: first.distance, faceId: first.face, perEnd: first.perEnd,
            bowId: form.bowId, arrowsId: form.arrowsId, arrowDiaMm: Gear.diaOf(Gear.arrows(st, form.arrowsId), env),
            competition: form.competition, planRef: preset.planRef || null,
            ends: [[]], cur: 0, mode: form.mode, zoom: 'full',
          };
        });
        sh.close();
        if (location.hash === '#/score') App.render(); else location.hash = '#/score';
      }, 'primary block')],
    });
  }

  // ---------------------------------------------------------------- scoring

  function mutate(fn) { Store.update(st => fn(st.active)); App.render(); }

  const plannedEnds = a => Rounds.endsIn(Rounds.ROUNDS[a.roundId]);

  function addArrow(arrow) {
    const a = Store.state.active;
    if (a.ends[a.cur].length >= Rounds.endSpec(a, a.cur).perEnd) { UI.toast('This end is full — tap “Next end”.', 1800); return; }
    mutate(x => x.ends[x.cur].push(arrow));
    if (navigator.vibrate) navigator.vibrate(12);
  }

  function undo() {
    mutate(x => {
      if (x.ends[x.cur].length) x.ends[x.cur].pop();
      else if (x.cur > 0) { x.ends.splice(x.cur, 1); x.cur--; }
    });
  }

  function nextEnd() {
    const a = Store.state.active, total = plannedEnds(a);
    if (total && a.cur + 1 >= total && a.ends.length >= total) return finish();
    mutate(x => { x.cur++; if (!x.ends[x.cur]) x.ends[x.cur] = []; });
    const now = Rounds.endSpec(a, a.cur), before = Rounds.endSpec(a, a.cur - 1);
    if (now.stage !== before.stage) UI.toast(`Next distance: ${now.distance} m on the ${Rounds.FACES[now.faceId].short} face, ${now.perEnd} arrows per end.`, 5000);
    window.scrollTo({ top: 0 });
  }

  function scoring() {
    const st = Store.state, a = st.active;
    const round = Rounds.ROUNDS[a.roundId];
    const sp = Rounds.endSpec(a, a.cur), face = Rounds.FACES[sp.faceId];      // distance and face can change inside a WA 1440
    const t = Stats.totals(a);
    const total = plannedEnds(a);
    const cur = a.ends[a.cur];
    const full = cur.length >= sp.perEnd;
    const allArrows = Rounds.arrowsIn(round);
    const goal = Rounds.goalFor(st.profile, a.roundId);
    const pace = allArrows && t.n ? t.total / t.n * allArrows : NaN;
    const vsGoal = goal && t.n ? t.total - goal / allArrows * t.n : NaN;
    const lastEnd = total && a.cur + 1 >= total;

    const slots = h('div', { class: 'slots' }, Array.from({ length: sp.perEnd }, (_, i) => cur[i]
      ? h('button', { class: 'chip big ' + Rounds.ringClass(cur[i].s), type: 'button', 'aria-label': `Remove arrow ${i + 1}`, onclick: () => mutate(x => x.ends[x.cur].splice(i, 1)) }, Rounds.label(cur[i]))
      : h('span', { class: 'chip big slot' + (i === cur.length ? ' next' : '') }, '')));

    let entry;
    if (a.mode === 'plot') {
      const arrows = a.ends.flatMap((e, ei) => Rounds.endSpec(a, ei).stage !== sp.stage ? [] : e.map(x => ({ ...x, cur: ei === a.cur, dim: ei !== a.cur })));
      entry = Target.plotter({ face, dia: a.arrowDiaMm, zoom: a.zoom, arrows,
        onCommit: (px, py) => addArrow({ ...Rounds.scoreAt(face, px, py, a.arrowDiaMm), px, py }) });
    } else {
      const vals = Rounds.keypadValues(face);
      entry = h('div', { class: 'keypad cols-' + (vals.length > 6 ? 4 : 3) }, vals.map(v =>
        h('button', { class: 'key chip ' + Rounds.ringClass(v.s), type: 'button', onclick: () => addArrow({ s: v.s, x: v.x }) }, v.label)));
    }

    let running = 0;
    const board = h('table', { class: 'board' },
      h('thead', null, h('tr', null, h('th', null, 'End'), h('th', null, 'Arrows'), h('th', { class: 'num' }, 'End'), h('th', { class: 'num' }, 'Total'))),
      h('tbody', null, a.ends.map((e, i) => {
        const sum = U.sum(e.map(x => x.s)); running += sum;
        return h('tr', { class: i === a.cur ? 'cur' : '', onclick: () => mutate(x => { x.cur = i; }) },
          h('td', null, String(i + 1)), h('td', null, h('div', { class: 'chips' }, e.map(UI.chip))),
          h('td', { class: 'num' }, e.length ? String(sum) : ''), h('td', { class: 'num strong' }, e.length ? String(running) : ''));
      })));

    return h('div', { class: 'page scoring' },
      h('header', { class: 'page-head' },
        h('a', { class: 'icon-btn', href: '#/home', 'aria-label': 'Home — the round stays open' }, '‹'),
        h('div', { class: 'grow' }, h('h1', null, round.short, a.competition && h('span', { class: 'tag gold' }, 'Competition')),
          h('p', { class: 'sub' }, `${sp.distance} m · ${face.short}` + (sp.stages > 1 ? ` · ${sp.stage + 1}/${sp.stages}` : ''))),
        h('div', { class: 'score-total' }, h('b', null, String(t.total)), allArrows ? h('span', null, ` / ${t.n * Rounds.maxValue(face)}`) : null)),
      h('div', { class: 'strip' },
        h('div', null, h('span', null, 'Arrows'), h('b', null, allArrows ? `${t.n}/${allArrows}` : String(t.n))),
        h('div', null, h('span', null, 'Average'), h('b', null, U.fmt(t.avg, 2))),
        h('div', null, h('span', null, 'On pace for'), h('b', null, U.fmt(pace))),
        goal ? h('div', null, h('span', null, `vs ${goal} pace`), h('b', { class: !isFinite(vsGoal) ? '' : vsGoal >= 0 ? 'up' : 'down' }, U.signed(vsGoal, 0))) : null),
      h('div', { class: 'end-head' },
        h('h2', null, total ? `End ${a.cur + 1} of ${total}` : `End ${a.cur + 1}`),
        h('span', { class: 'muted' }, cur.length ? `${U.sum(cur.map(x => x.s))} pts` : 'Tap the target to place an arrow')),
      slots,
      entry,
      h('div', { class: 'controls even' },
        UI.btn('↶ Undo', undo, 'ghost'),
        a.mode === 'plot' ? UI.btn(a.zoom === 'gold' ? 'Full face' : 'Zoom 8–10', () => mutate(x => { x.zoom = x.zoom === 'gold' ? 'full' : 'gold'; }), 'ghost') : null,
        UI.btn(a.mode === 'plot' ? 'Keypad' : 'Plot', () => mutate(x => { x.mode = x.mode === 'plot' ? 'keys' : 'plot'; }), 'ghost')),
      h('button', { class: 'btn primary block', type: 'button', disabled: total ? !full : !cur.length, onclick: nextEnd }, lastEnd ? 'Finish round' : 'Next end ›'),
      h('section', { class: 'card flush' }, board),
      h('div', { class: 'controls' },
        UI.btn(total ? 'Finish early' : 'Finish session', finish, 'ghost grow'),
        UI.btn('Discard', () => UI.confirm('Discard this round?', 'All arrows entered for this round will be deleted.', 'Discard', () => { Store.update(s2 => { s2.active = null; }); App.render(); }, true), 'ghost danger-text')));
  }

  // ---------------------------------------------------------------- finish

  function finish() {
    const a = Store.state.active;
    const t = Stats.totals(a);
    if (!t.n) { UI.toast('No arrows entered yet.'); return; }
    const round = Rounds.ROUNDS[a.roundId];
    const elapsed = a.date === U.today() ? Math.round((Date.now() - a.startedAt) / 60000) : 0;
    // elapsed time is only believable if the round was scored live, not typed in afterwards
    const form = { durationMin: elapsed >= t.n * 0.25 && elapsed <= 300 ? elapsed : Math.round(t.n * 0.7 + 10), extraArrows: t.planned ? 2 * a.perEnd : 0,
      rpe: null, feel: null, focus: null, wind: 0, competition: a.competition, notes: '' };
    const sh = UI.sheet({
      title: t.planned && t.complete ? `${t.total} — round complete` : `${t.total} from ${t.n} arrows`,
      body: [
        !t.complete && t.planned ? h('p', { class: 'note' }, 'The round is not complete. It is saved with its arrows and groups, but does not count as a round score.') : null,
        h('div', { class: 'grid2' },
          UI.field('Duration (min)', UI.input({ type: 'number', inputmode: 'numeric', min: 0, value: form.durationMin, oninput: e => form.durationMin = +e.target.value || 0 })),
          UI.field('Warm-up arrows', UI.input({ type: 'number', inputmode: 'numeric', min: 0, value: form.extraArrows, oninput: e => form.extraArrows = +e.target.value || 0 }))),
        UI.field('Effort (RPE)', UI.rating(10, form.rpe, v => form.rpe = v, 'very easy', 'maximal')),
        UI.field('Shot feel', UI.rating(5, form.feel, v => form.feel = v, 'fighting it', 'effortless')),
        UI.field('Focus', UI.rating(5, form.focus, v => form.focus = v, 'distracted', 'locked in')),
        a.env === 'outdoor' ? UI.field('Wind', UI.seg(WIND.map((w, i) => ({ value: i, label: w })), form.wind, v => form.wind = v)) : null,
        UI.toggle('This was a competition', form.competition, v => form.competition = v),
        UI.field('Notes', h('textarea', { class: 'input', rows: 3, placeholder: 'What worked? What to change next time?', oninput: e => form.notes = e.target.value })),
      ],
      actions: [UI.btn('Save session', () => { sh.close(); save(form); }, 'primary block')],
    });
  }

  function save(form) {
    const before = Rewards.xp(Store.state).total;
    let id;
    Store.update(st => {
      const a = st.active;
      const session = {
        id: a.id, kind: 'score', date: a.date, time: a.time, roundId: a.roundId, env: a.env, distance: a.distance, faceId: a.faceId,
        perEnd: a.perEnd, arrowDiaMm: a.arrowDiaMm, bowId: a.bowId || null, arrowsId: a.arrowsId || null, ends: a.ends.filter(e => e.length),
        drawWeightLbs: (Gear.bow(st, a.bowId) || {}).drawWeightLbs || Gear.drawWeight(st, a.env),
        competition: form.competition, durationMin: form.durationMin, extraArrows: form.extraArrows, rpe: form.rpe, feel: form.feel, focus: form.focus,
        wind: a.env === 'outdoor' ? form.wind : null, notes: form.notes.trim(),
      };
      session.planRef = a.planRef || Plans.openRef(st, a.date, 'shoot');
      st.sessions.push(session);
      st.active = null;
      id = session.id;
    });
    const fresh = Rewards.sync();
    UI.celebrate(fresh, Rewards.xp(Store.state).total - before);
    location.hash = '#/session/' + id;
  }

  // ---------------------------------------------------------------- unscored practice

  /** Log arrows without scores (drills, blank bale, volume). preset: { planRef, title, arrows, minutes, date, type } */
  function logPractice(preset = {}) {
    const types = Object.entries(Plans.SHOOT).filter(([k]) => k !== 'scoring').map(([k, v]) => ({ value: k, label: v.title }));
    types.push({ value: 'other', label: 'Other shooting' });
    const form = { date: preset.date || U.today(), type: preset.type || 'technique', arrows: preset.arrows || 90, durationMin: preset.minutes || 75,
      rpe: null, feel: null, notes: '' };
    const sh = UI.sheet({
      title: preset.title ? `Log: ${preset.title}` : 'Log practice',
      body: [
        h('div', { class: 'grid2' },
          UI.field('Date', UI.input({ type: 'date', value: form.date, max: U.today(), onchange: e => form.date = e.target.value || U.today() })),
          UI.field('Session type', UI.select(types, form.type, v => form.type = v))),
        h('div', { class: 'grid2' },
          UI.field('Arrows shot', UI.input({ type: 'number', inputmode: 'numeric', min: 0, value: form.arrows, oninput: e => form.arrows = +e.target.value || 0 })),
          UI.field('Duration (min)', UI.input({ type: 'number', inputmode: 'numeric', min: 0, value: form.durationMin, oninput: e => form.durationMin = +e.target.value || 0 }))),
        UI.field('Effort (RPE)', UI.rating(10, form.rpe, v => form.rpe = v, 'very easy', 'maximal')),
        UI.field('Shot feel', UI.rating(5, form.feel, v => form.feel = v, 'fighting it', 'effortless')),
        UI.field('Notes', h('textarea', { class: 'input', rows: 3, placeholder: 'Cue of the day, observations…', oninput: e => form.notes = e.target.value })),
      ],
      actions: [UI.btn('Save', () => {
        const before = Rewards.xp(Store.state).total;
        Store.update(st => {
          const label = types.find(x => x.value === form.type);
          st.sessions.push({
            id: U.uid(), kind: 'volume', date: form.date, time: nowTime(), type: form.type, title: label ? label.label : 'Practice',
            arrows: form.arrows, durationMin: form.durationMin, rpe: form.rpe, feel: form.feel, notes: form.notes.trim(),
            drawWeightLbs: Gear.drawWeight(st), env: st.plan.focus === 'indoor' ? 'indoor' : 'outdoor',
            planRef: preset.planRef || Plans.openRef(st, form.date, 'shoot'),
          });
        });
        sh.close();
        UI.celebrate(Rewards.sync(), Rewards.xp(Store.state).total - before);
        App.render();
      }, 'primary block')],
    });
  }

  // ---------------------------------------------------------------- views

  function sessionRow(s) {
    const xp = Rewards.xp(Store.state).perLog[s.id] || 0;
    if (s.kind === 'score') {
      const t = Stats.totals(s), r = Rounds.ROUNDS[s.roundId];
      return h('a', { class: 'list-row', href: '#/session/' + s.id },
        h('span', { class: 'list-icon' }, s.competition ? '🏆' : '🎯'),
        h('span', { class: 'grow' }, h('b', null, r.short, t.complete ? '' : ' (partial)'), h('small', null, `${U.fmtDate(s.date)} · ${t.n} arrows · avg ${U.fmt(t.avg, 2)}`)),
        h('span', { class: 'list-value' }, h('b', null, String(t.total)), h('small', null, `+${xp} XP`)));
    }
    return h('a', { class: 'list-row', href: '#/session/' + s.id },
      h('span', { class: 'list-icon' }, (Plans.SHOOT[s.type] || {}).icon || '🏹'),
      h('span', { class: 'grow' }, h('b', null, s.title || 'Practice'), h('small', null, `${U.fmtDate(s.date)} · ${s.durationMin || '–'} min`)),
      h('span', { class: 'list-value' }, h('b', null, String(s.arrows)), h('small', null, `arrows · +${xp} XP`)));
  }

  function startScreen() {
    const st = Store.state;
    const recent = [...st.sessions].sort(Stats.byDate).reverse().slice(0, 8);
    const quick = id => { const r = Rounds.ROUNDS[id]; return h('button', { class: 'quick', type: 'button', onclick: () => begin({ roundId: id }) },
      h('span', { class: 'quick-icon' }, r.env === 'indoor' ? '🏠' : '🌤️'), h('b', null, r.short),
      h('small', null, `${Rounds.arrowsIn(r)} arrows · ${Rounds.stagesOf(r).map(x => x.distance).join('/')} m`)); };
    const goals = Rounds.goalRounds(st.profile);
    // the two goal rounds, then the other formats shot most recently
    const quickIds = [goals.indoor, goals.outdoor];
    for (const x of [...st.sessions].sort(Stats.byDate).reverse()) {
      if (quickIds.length >= 4) break;
      if (x.kind === 'score' && x.roundId !== 'free' && Rounds.ROUNDS[x.roundId] && !quickIds.includes(x.roundId)) quickIds.push(x.roundId);
    }
    return h('div', { class: 'page' },
      UI.header('Score', 'Plot arrows on the target or key in the values'),
      h('div', { class: 'quick-grid' }, quickIds.map(quick)),
      h('div', { class: 'controls wrap' },
        UI.btn('Other rounds & practice', () => begin({ roundId: 'free' }), 'ghost grow'),
        UI.btn('Log arrows without scoring', () => logPractice(), 'ghost grow')),
      h('section', { class: 'card flush' },
        h('div', { class: 'card-head pad' }, h('h3', null, 'Recent sessions')),
        recent.length ? recent.map(sessionRow) : h('p', { class: 'muted pad' }, 'Nothing logged yet. Start with a round above.')));
  }

  function view() { return Store.state.active ? scoring() : startScreen(); }

  function detail(id) {
    const st = Store.state;
    const s = st.sessions.find(x => x.id === id);
    if (!s) return h('div', { class: 'page' }, UI.backHeader('Session', null, null, '#/stats'), UI.empty('🤷', 'Session not found', 'It may have been deleted.'));
    const xp = Rewards.xp(st).perLog[s.id] || 0;
    const del = UI.btn('Delete session', () => UI.confirm('Delete this session?', 'Its arrows, scores and XP are removed. This cannot be undone.', 'Delete', () => {
      Store.update(x => { x.sessions = x.sessions.filter(y => y.id !== id); });
      history.back();
    }, true), 'ghost danger-text block');
    const bow = Gear.bow(st, s.bowId), arrowSet = Gear.arrows(st, s.arrowsId);
    const info = UI.rows([
      ['Duration', s.durationMin ? `${s.durationMin} min` : '–'],
      ['Effort (RPE)', s.rpe ? `${s.rpe} / 10` : '–'],
      ['Shot feel', s.feel ? `${s.feel} / 5` : '–'],
      s.focus != null ? ['Focus', s.focus ? `${s.focus} / 5` : '–'] : null,
      s.wind != null ? ['Wind', WIND[s.wind]] : null,
      bow ? ['Bow', bow.name, s.drawWeightLbs ? `${U.fmt(s.drawWeightLbs, s.drawWeightLbs % 1 ? 1 : 0)} lbs` : null] : null,
      arrowSet || s.arrowDiaMm ? ['Arrows', arrowSet ? arrowSet.name : '–', s.arrowDiaMm ? `Ø ${U.fmt(s.arrowDiaMm, 1)} mm` : null] : null,
      ['Load', `${U.fmt(Stats.load(s))} AU`, 'effort × minutes'],
      ['Draw weight pulled', `${U.fmt(Stats.tonnageKg(s, st))} kg`],
      ['Reward', `+${xp} XP`],
      s.planRef ? ['Plan', 'Counted for the training plan'] : null,
    ]);
    const notes = s.notes ? h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h3', null, 'Notes')), h('p', { class: 'notes' }, s.notes)) : null;

    if (s.kind !== 'score') {
      return h('div', { class: 'page' },
        UI.backHeader(s.title || 'Practice', U.fmtDateLong(s.date)),
        UI.tiles(UI.tile('Arrows', U.fmt(s.arrows)), UI.tile('Duration', s.durationMin ? `${s.durationMin} min` : '–')),
        h('section', { class: 'card' }, info), notes, del);
    }

    const t = Stats.totals(s), r = Rounds.ROUNDS[s.roundId], face = Stats.faceOf(s);
    const segs = Stats.segments(s), multi = Stats.staged(s);
    const pb = r.full && t.complete ? Stats.best(st, s.roundId) : null;
    const centred = Stats.centredScore(s);
    const hasX = !face.compoundInner;

    const groupCards = segs.map(seg => {
      const g = Stats.group(seg.arrows);
      if (!g) return null;
      return Charts.card(multi ? `Group at ${seg.distance} m` : 'Group', `${g.n} plotted arrows · cross = group centre, ellipse = 2σ`,
        [h('div', { class: 'target-wrap' }, Target.render(seg.face, { arrows: seg.arrows, dia: s.arrowDiaMm, group: g, zoom: g.r95 + g.offset < Rounds.ringWidth(seg.face) * 3 ? 'gold' : 'full' })),
          UI.tiles(
            UI.tile('Precision', `${U.fmt(Stats.mrad(g.sigma, seg.distance), 2)} mrad`, `σ ${U.fmt(g.sigma, 1)} cm at ${seg.distance} m`),
            UI.tile('Centre offset', `${U.fmt(g.offset, 1)} cm`, g.offset > g.sigma * 0.25 ? `towards ${g.clock} o’clock` : 'well centred'),
            UI.tile('Width × height', `${U.fmt(g.sx, 1)} × ${U.fmt(g.sy, 1)}`, 'σ horizontal × vertical, cm'),
            UI.tile('Half of arrows within', `${U.fmt(g.cep, 1)} cm`, `95% within ${U.fmt(g.r95, 1)} cm`),
            centred && !multi ? UI.tile('If centred', String(centred.total), `${U.signed(centred.total - t.total)} vs shot score`) : null,
            UI.tile('Extreme spread', `${U.fmt(g.spread, 1)} cm`, 'widest pair of arrows'))]);
    });

    // multi-distance rounds mix 6- and 3-arrow ends, so their ends are compared by arrow average
    const ends = s.ends.filter(e => e.length).map((e, i) => ({ x: i + 1, y: multi ? U.sum(e.map(a => a.s)) / e.length : U.sum(e.map(a => a.s)) }));
    const endAvg = U.mean(ends.map(e => e.y)), endTop = multi ? 10 : s.perEnd * Rounds.maxValue(face);
    const order = Rounds.keypadValues(face).map(v => v.label);
    return h('div', { class: 'page' },
      UI.backHeader(r.name, U.fmtDateLong(s.date) + (s.time ? ` · ${s.time}` : '')),
      h('section', { class: 'hero' },
        h('div', { class: 'hero-value' }, String(t.total), h('span', null, ` / ${t.max}`)),
        h('div', { class: 'hero-tags' },
          s.competition && h('span', { class: 'tag gold' }, 'Competition'),
          pb && pb.id === s.id && h('span', { class: 'tag good' }, '★ Personal best'),
          !t.complete && h('span', { class: 'tag' }, 'Partial round'))),
      UI.tiles(
        UI.tile('Arrow average', U.fmt(t.avg, 2)),
        UI.tile(hasX ? '10s (incl. X)' : '10s', String(t.tens), U.pct(t.tens / t.n)),
        hasX ? UI.tile(face.xValue ? `X (${face.xValue} points)` : 'X', String(t.xs), U.pct(t.xs / t.n)) : UI.tile('9s', String(t.nines), U.pct(t.nines / t.n)),
        multi ? null : UI.tile('Best / worst end', `${U.fmt(t.bestEnd)} / ${U.fmt(t.worstEnd)}`, `spread σ ${U.fmt(t.endSd, 1)}`),
        multi ? null : UI.tile('First / second half', `${t.firstHalf} / ${t.secondHalf}`, U.signed(t.secondHalf - t.firstHalf) + ' in the second half'),
        ...(multi ? segs.map(seg => UI.tile(`${seg.distance} m`, String(U.sum(seg.arrows.map(a => a.s))), `${seg.arrows.length} arrows · avg ${U.fmt(U.mean(seg.arrows.map(a => a.s)), 2)}`)) : []),
        UI.tile('Arrows incl. warm-up', String(Stats.arrowCount(s)))),
      groupCards,
      ends.length > 1 ? Charts.card(multi ? 'Arrow average by end' : 'End scores', multi ? 'Points per arrow in each end' : `Out of ${endTop} per end`,
        Charts.line({ series: [{ name: multi ? 'Arrow average' : 'End score', color: 'var(--series-1)', points: ends }], refs: [{ y: endAvg, label: `Average ${U.fmt(endAvg, multi ? 2 : 1)}` }],
          ticks: Charts.spreadTicks(ends.length, i => String(i + 1), 6).map(k => ({ ...k, x: k.x + 1 })), tipTitle: x => `End ${x}`, yMax: endTop, digits: multi ? 2 : null, height: 160 }),
        { head: ['End', multi ? 'Arrow average' : 'Score'], rows: ends.map(e => [e.x, multi ? U.fmt(e.y, 2) : e.y]) }) : null,
      Charts.card('Arrow values', `${t.n} arrows`,
        Charts.hbars(order.filter(k => t.dist[k]).map(k => ({ label: k, chip: Rounds.ringClass(k === 'X' ? 10 : k === 'M' ? 0 : +k), value: t.dist[k], display: `${t.dist[k]} · ${U.pct(t.dist[k] / t.n)}` })))),
      h('section', { class: 'card flush' },
        h('div', { class: 'card-head pad' }, h('h3', null, 'Scorecard')),
        (() => { let run = 0; return h('table', { class: 'board' },
          h('tbody', null, s.ends.map((e, i) => { const sum = U.sum(e.map(x => x.s)); run += sum;
            const sp = Rounds.endSpec(s, i);
            return [multi && i === sp.first ? h('tr', { class: 'board-sep' }, h('td', { colspan: 4 }, `${sp.distance} m · ${Rounds.FACES[sp.faceId].short}`)) : null,
              h('tr', null, h('td', null, String(i + 1)), h('td', null, h('div', { class: 'chips' }, e.map(UI.chip))), h('td', { class: 'num' }, String(sum)), h('td', { class: 'num strong' }, String(run)))]; }))); })()),
      h('section', { class: 'card' }, info), notes, del);
  }

  return { view, detail, begin, logPractice, sessionRow, WIND };
})();

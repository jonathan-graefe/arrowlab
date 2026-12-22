'use strict';
/* Scoring: start a round, plot or key in arrows end by end, finish with ratings; session details. */
const ScoreView = (() => {
  const { h } = U;
  const WIND = ['Calm', 'Light', 'Moderate', 'Strong'];
  const PER_END = [3, 5, 6, 9, 10, 12];           // quick choices for free practice; any number up to 24 via "Other"

  const nowTime = () => { const d = new Date(); return `${U.pad(d.getHours())}:${U.pad(d.getMinutes())}`; };

  // ---------------------------------------------------------------- start

  /** Sheet for a new scoring session. preset: { roundId, planRef, competition, comp }. comp: the shared competition this round is shot for. */
  function begin(preset = {}) {
    // the round of a shared competition that is already open is taken up again, not started twice
    const again = preset.comp && openRounds().find(a => a.comp === preset.comp);
    if (again) { resume(again.id); return; }
    const st0 = Store.state, p = st0.profile;
    const form = {
      roundId: preset.roundId || Rounds.goalRounds(p)[st0.plan.focus === 'indoor' ? 'indoor' : 'outdoor'],
      date: U.today(), mode: p.entryMode, competition: !!preset.competition,
      distance: 50, faceId: 'wa80_6', perEnd: 6, bowId: null, arrowsId: null,
      spots: null, faces: 1, mates: [...(p.mates || [])], opponent: '', track: true,
    };
    const free = () => form.roundId === 'free';
    const roundNow = () => Rounds.ROUNDS[form.roundId];
    /** The end as the format has it. */
    const base = () => free() ? { distance: form.distance, face: form.faceId, perEnd: form.perEnd }
      : roundNow().shootOff ? { distance: roundNow().distance, face: roundNow().face, perEnd: 1 } : Rounds.stagesOf(roundNow())[0];
    const teamNow = () => free() ? null : roundNow().team || null;
    /** Can half of each end go to a second face? Not in matches, shoot-offs or rounds at several distances; three-arrow ends double to six. */
    const twoOk = () => { const b = base(), r = roundNow(); return !teamNow() && !r.stages && !r.shootOff && b.perEnd > 1 && (b.perEnd % 2 === 0 || (b.perEnd === 3 && !free())); };
    const facesNow = () => (twoOk() && form.faces === 2 ? 2 : 1);
    /** The end as it will be shot: a round of three-arrow ends on two faces is shot in ends of six. */
    const first = () => { const b = base(); return facesNow() === 2 && b.perEnd === 3 ? { ...b, perEnd: 6 } : b; };
    /** Triple-spot layout this round is normally shot on, or null when a triple makes no sense (not three arrows per face, several distances, teams). */
    const tripleNow = () => {
      const f = first(), team = teamNow();
      return f.perEnd === 3 * facesNow() && !(team && team.size > 1) && !(roundNow() || {}).stages ? Rounds.FACES[f.face].spots || null : null;
    };
    const format = h('div', { class: 'stack' });
    const drawFormat = () => {
      // two faces is a way of training: a competition starts on one face unless chosen otherwise
      if (!picked.faces) form.faces = !preset.competition && (p.facesPref || {})[form.roundId] === 2 ? 2 : 1;
      const triple = tripleNow(), team = teamNow(), two = facesNow() === 2;
      if (!picked.spots) form.spots = triple ? (p.spotPref || {})[first().face] || triple : null;
      if (!triple) form.spots = null;
      format.replaceChildren(...[
        twoOk() ? UI.field('Faces per end', UI.seg([{ value: 1, label: 'One face' }, { value: 2, label: 'Two faces' }], facesNow(), v => { form.faces = v; picked.faces = true; drawFormat(); }),
          two ? `${first().perEnd} arrows per end, ${first().perEnd / 2} on each face. The statistics compare the two faces and every arrow of the end.`
            : 'Choose two faces when half of each end is shot on a second face, for example six arrows on two triple faces.') : null,
        triple ? UI.field('Target face', UI.seg([{ value: 'vertical', label: 'Vertical triple' }, { value: 'triangle', label: 'Triangle' }, { value: 'single', label: 'Single spot' }],
          form.spots, v => { form.spots = v; picked.spots = true; }),
          'On a triple face every arrow is plotted on its own spot, and the statistics compare the spots.') : null,
        team && team.size > 1 ? UI.field(team.size === 2 ? 'Team mate' : 'Team mates', h('div', { class: team.size > 2 ? 'grid2' : '' },
          Array.from({ length: team.size - 1 }, (_, i) => UI.input({ type: 'text', maxlength: 24, value: form.mates[i] || '', placeholder: `Archer ${i + 2}`, oninput: e => { form.mates[i] = e.target.value; } })))) : null,
        team ? UI.field('Opponent', UI.input({ type: 'text', maxlength: 40, value: form.opponent, placeholder: 'Name — optional', oninput: e => { form.opponent = e.target.value; } })) : null,
        team ? UI.toggle('Enter the opponent’s score end by end', form.track, v => { form.track = v; }) : null,
      ].filter(Boolean));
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
        UI.field('Scoring', UI.select(Object.values(Rounds.FACES).map(f => ({ value: f.id, label: f.name })), form.faceId, v => { form.faceId = v; drawFormat(); })),
        UI.field('Arrows per end', h('div', { class: 'stack tight' },
          UI.seg([...PER_END.map(n => ({ value: n, label: String(n) })), { value: 0, label: 'Other' }], PER_END.includes(form.perEnd) ? form.perEnd : 0,
            v => { if (v) form.perEnd = v; else if (PER_END.includes(form.perEnd)) form.perEnd = 8; drawCustom(); }),
          PER_END.includes(form.perEnd) ? null : UI.input({ type: 'number', inputmode: 'numeric', min: 1, max: 24, value: form.perEnd, 'aria-label': 'Arrows per end',
            onchange: e => { form.perEnd = U.clamp(Math.round(+e.target.value) || 6, 1, 24); e.target.value = form.perEnd; drawFormat(); } }))),
      ]));
      drawGear();
      drawFormat();
    };
    drawCustom();
    const menu = Rounds.MENU.map(m => ({ group: m.group, options: m.ids.map(id => ({ value: id, label: Rounds.ROUNDS[id].name })) }));
    const sh = UI.sheet({
      title: 'New scoring session',
      body: [
        UI.field('Round', UI.select(menu, form.roundId, v => { form.roundId = v; picked.faces = false; drawCustom(); })),
        custom,
        format,
        gear,
        UI.field('Arrow entry', UI.seg([{ value: 'plot', label: 'Plot on target' }, { value: 'keys', label: 'Score keypad' }], form.mode, v => form.mode = v),
          'Plotting gives you grouping statistics. You can switch at any time.'),
        UI.field('Date', UI.input({ type: 'date', value: form.date, max: U.today(), onchange: e => form.date = e.target.value || U.today() })),
        UI.toggle('This is a competition', form.competition, v => form.competition = v),
      ],
      actions: [UI.btn('Start', () => {
        const f = first(), env = envOf(), team = teamNow(), triple = tripleNow(), faces = facesNow(), canTwo = twoOk();
        const mates = Array.from({ length: team ? team.size - 1 : 0 }, (_, i) => (form.mates[i] || '').trim() || `Archer ${i + 2}`);
        Store.update(st => {
          if (st.active) st.paused.unshift(st.active);          // a round on screen stays open and waits in the list
          st.active = {
            id: U.uid(), kind: 'score', date: form.date, time: nowTime(), startedAt: Date.now(),
            roundId: form.roundId, env, distance: f.distance, faceId: f.face, perEnd: f.perEnd,
            spots: triple && form.spots !== 'single' ? form.spots : null,
            ...(faces === 2 ? { faces: 2 } : {}), ...(roundNow().shootOff ? { outcomes: [] } : {}),
            team: team ? { members: [st.profile.name || 'Me', ...mates], opponent: form.opponent.trim(), track: form.track, them: [] } : null,
            bowId: form.bowId, arrowsId: form.arrowsId, arrowDiaMm: Gear.diaOf(Gear.arrows(st, form.arrowsId), env),
            competition: form.competition, planRef: preset.planRef || null,
            comp: preset.comp && form.roundId === preset.roundId ? preset.comp : null,
            ends: [[]], cur: 0, sel: null, mode: form.mode, zoom: 'full',
          };
          if (triple) st.profile.spotPref = { ...(st.profile.spotPref || {}), [f.face]: form.spots };
          if (canTwo && !preset.competition) st.profile.facesPref = { ...(st.profile.facesPref || {}), [form.roundId]: faces };
          if (team && team.size > 1) st.profile.mates = form.mates.map(m => (m || '').trim());
        });
        sh.close();
        if (location.hash === '#/score') App.render(); else location.hash = '#/score';
      }, 'primary block')],
    });
  }

  // ---------------------------------------------------------------- open rounds

  /** Every round that is started and not finished, the one on screen first. */
  const openRounds = (st = Store.state) => [st.active, ...(st.paused || [])].filter(Boolean);

  /** Puts the round on screen aside. It stays open and waits in the list on the Score screen. */
  function setAside() { Store.update(st => { if (st.active) { st.paused.unshift(st.active); st.active = null; } }); }

  /** Brings an open round back on screen. */
  function resume(id) {
    Store.update(st => {
      const i = st.paused.findIndex(a => a.id === id);
      if (i < 0) return;
      const [r] = st.paused.splice(i, 1);
      if (st.active) st.paused.unshift(st.active);
      st.active = r;
    });
    if (location.hash === '#/score') { App.render(); window.scrollTo(0, 0); } else location.hash = '#/score';
  }

  /** Shows the list of open rounds, with none of them on screen. */
  function chooseOpen() { setAside(); if (location.hash === '#/score') App.render(); else location.hash = '#/score'; }

  function discard(id) { Store.update(st => { if (st.active && st.active.id === id) st.active = null; st.paused = st.paused.filter(a => a.id !== id); }); }

  /** The list of open rounds: tap one to go on with it. */
  function openCard(st = Store.state) {
    const list = openRounds(st);
    if (!list.length) return null;
    return h('section', { class: 'card flush open-rounds' },
      h('div', { class: 'card-head pad' }, h('h3', null, list.length === 1 ? 'Open round' : 'Open rounds'), h('p', { class: 'sub' }, 'Started and not finished yet. Tap to go on.')),
      list.map(a => {
        const r = Rounds.ROUNDS[a.roundId], t = Stats.totals(a), total = plannedEnds(a);
        return h('div', { class: 'list-row timer-row' },
          h('button', { class: 'row-main', type: 'button', onclick: () => resume(a.id) },
            h('span', { class: 'list-icon' }, Icon(a.competition ? 'trophy' : Rounds.teamOf(a) ? 'users' : 'target')),
            h('span', { class: 'grow' }, h('b', null, r.short, a.competition ? h('span', { class: 'tag gold' }, 'Competition') : null),
              h('small', null, `${U.fmtDate(a.date)} · ${total ? `End ${Math.min(a.cur + 1, total)} of ${total}` : `${t.n} arrows`}`)),
            h('span', { class: 'list-value' }, h('b', null, String(t.total)), total ? h('small', null, `${t.n} arrows`) : null)),
          h('button', { class: 'icon-btn flat', type: 'button', 'aria-label': 'Discard', onclick: () => UI.confirm('Discard this round?', 'All arrows entered for this round will be deleted.', 'Discard',
            () => { discard(a.id); App.render(); }, true) }, Icon('close')));
      }));
  }

  // ---------------------------------------------------------------- scoring

  function mutate(fn) { Store.update(st => fn(st.active)); App.render(); }

  const plannedEnds = a => Rounds.endsFor(a);

  /** On spots (triple faces, two faces) every spot has its slots in the end; in a team match every archer has `each` slots. Otherwise arrows just follow each other. */
  function slotInfo(a, sp) {
    const lay = Rounds.spotsOf(a), team = Rounds.teamOf(a);
    if (lay && sp.perEnd === lay.at.length * lay.per) return { n: sp.perEnd, key: 'spot', per: lay.per, labels: lay.labels, lay };
    if (team && team.size > 1 && a.team) return { n: sp.perEnd, key: 'who', per: team.each, labels: a.team.members };
    return null;
  }

  /** The arrows of an end laid out in their slots, and the slot the next arrow goes to (-1 when the end is full). */
  function slotState(a, cur, info) {
    const filled = Array.from({ length: info.n }, () => null), count = {};
    for (const x of cur) { const g = x[info.key] || 0; count[g] = count[g] || 0; filled[g * info.per + count[g]++] = x; }
    const freeIn = g => { for (let j = 0; j < info.per; j++) if (!filled[g * info.per + j]) return g * info.per + j; return -1; };
    const wanted = a.sel != null && a.sel < info.n ? freeIn(Math.floor(a.sel / info.per)) : -1;
    return { filled, active: wanted >= 0 ? wanted : filled.findIndex(x => !x) };
  }

  function addArrow(arrow) {
    const a = Store.state.active, sp = Rounds.endSpec(a, a.cur);
    if (a.ends[a.cur].length >= sp.perEnd) { UI.toast('This end is full — tap “Next end”.', 1800); return; }
    const info = slotInfo(a, sp);
    if (info) arrow[info.key] = Math.floor(slotState(a, a.ends[a.cur], info).active / info.per);
    mutate(x => { x.ends[x.cur].push(arrow); x.sel = null; });
    if (navigator.vibrate) navigator.vibrate(12);
  }

  function undo() {
    mutate(x => {
      if (x.ends[x.cur].length) x.ends[x.cur].pop();
      else if (x.cur > 0) { x.ends.splice(x.cur, 1); if (x.outcomes) x.outcomes.splice(x.cur, 1); x.cur--; }
    });
  }

  function nextEnd() {
    const a = Store.state.active, total = plannedEnds(a);
    if (total && a.cur + 1 >= total && a.ends.length >= total) return finish();
    mutate(x => { x.cur++; x.sel = null; if (!x.ends[x.cur]) x.ends[x.cur] = []; });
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

    const info = slotInfo(a, sp), slot = info ? slotState(a, cur, info) : null;
    const triple = info && info.key === 'spot';
    // the spot on screen: the one the next arrow goes to, or the last one shot when the end is full
    const spot = !triple ? null : slot.active >= 0 ? Math.floor(slot.active / info.per) : cur.length ? cur[cur.length - 1].spot : 0;
    const so = !!round.shootOff;
    const match = a.team && a.team.track ? { them: U.sum((a.team.them || []).filter(v => v != null)), name: a.team.opponent || 'Opponent', max: sp.perEnd * Rounds.maxValue(face) } : null;

    const slotEl = i => {
      const x = info ? slot.filled[i] : cur[i], next = info ? i === slot.active : i === cur.length;
      const chip = x
        ? h('button', { class: 'chip big ' + Rounds.ringClass(x.s), type: 'button', 'aria-label': `Remove arrow ${i + 1}`,
          onclick: () => mutate(y => { const e = y.ends[y.cur]; e.splice(info ? e.indexOf(x) : i, 1); y.sel = info ? i : null; }) }, Rounds.label(x))
        : info ? h('button', { class: 'chip big slot' + (next ? ' next' : ''), type: 'button', 'aria-label': `${info.labels[Math.floor(i / info.per)]}: enter the next arrow here`,
          onclick: () => mutate(y => { y.sel = i; }) }, '')
          : h('span', { class: 'chip big slot' + (next ? ' next' : '') }, '');
      return info ? h('div', { class: 'slot-cell' + (next ? ' next' : '') }, chip, h('small', { translate: info.key === 'who' ? 'no' : null }, info.labels[Math.floor(i / info.per)])) : chip;
    };
    // two faces: one row of slots for each; otherwise more than six arrows per end wrap onto two or three rows
    const cols = triple && info.lay.faces > 1 ? sp.perEnd / 2 : sp.perEnd <= 6 ? sp.perEnd : Math.ceil(sp.perEnd / Math.ceil(sp.perEnd / 6));
    const slots = h('div', { class: 'slots' + (info ? ' labelled' : ''), style: { gridTemplateColumns: `repeat(${cols}, 1fr)` } }, Array.from({ length: sp.perEnd }, (_, i) => slotEl(i)));

    let entry;
    if (a.mode === 'plot') {
      const arrows = a.ends.flatMap((e, ei) => Rounds.endSpec(a, ei).stage !== sp.stage ? [] : e.filter(x => !triple || x.spot === spot).map(x => ({ ...x, cur: ei === a.cur, dim: ei !== a.cur })));
      entry = Target.plotter({ face, dia: a.arrowDiaMm, zoom: a.zoom, arrows,
        corner: triple ? Target.spotMap(info.lay, spot, info.lay.at.map((_, k) => slot.filled.slice(k * info.per, (k + 1) * info.per).every(Boolean))) : null,
        onCommit: (px, py) => addArrow({ ...Rounds.scoreAt(face, px, py, a.arrowDiaMm), px, py }) });
    } else {
      const vals = Rounds.keypadValues(face);
      entry = h('div', { class: 'keypad cols-' + (vals.length > 6 ? 4 : 3) }, vals.map(v =>
        h('button', { class: 'key chip ' + Rounds.ringClass(v.s), type: 'button', onclick: () => addArrow({ s: v.s, x: v.x }) }, v.label)));
    }

    const cmOf = x => (x && x.px != null ? Math.hypot(x.px, x.py) : null);
    const OUT = { win: 'Won', loss: 'Lost' };
    let running = 0, theirs = 0;
    const board = so ? h('table', { class: 'board' },
      h('thead', null, h('tr', null, h('th', null, 'No.'), h('th', null, 'Arrow'), h('th', { class: 'num' }, 'From the centre'), h('th', { class: 'num' }, 'Result'))),
      h('tbody', null, a.ends.map((e, i) => h('tr', { class: i === a.cur ? 'cur' : '', onclick: () => mutate(x => { x.cur = i; x.sel = null; }) },
        h('td', null, String(i + 1)), h('td', null, h('div', { class: 'chips' }, e.map(UI.chip))),
        h('td', { class: 'num' }, cmOf(e[0]) != null ? `${U.fmt(cmOf(e[0]), 1)} cm` : ''), h('td', { class: 'num' }, OUT[(a.outcomes || [])[i]] || '')))))
      : h('table', { class: 'board' },
      h('thead', null, h('tr', null, h('th', null, 'End'), h('th', null, 'Arrows'), h('th', { class: 'num' }, 'End'), h('th', { class: 'num' }, match ? 'Us' : 'Total'), match ? h('th', { class: 'num' }, 'Them') : null)),
      h('tbody', null, a.ends.map((e, i) => {
        const sum = U.sum(e.map(x => x.s)); running += sum;
        if (match && a.team.them[i] != null) theirs += a.team.them[i];
        return h('tr', { class: i === a.cur ? 'cur' : '', onclick: () => mutate(x => { x.cur = i; x.sel = null; }) },
          h('td', null, String(i + 1)), h('td', { class: 'arrows' }, h('div', { class: 'chips' }, e.map(UI.chip))),
          h('td', { class: 'num' }, e.length ? String(sum) : ''), h('td', { class: 'num strong' }, e.length ? String(running) : ''),
          match ? h('td', { class: 'num' }, a.team.them[i] != null ? String(theirs) : '') : null);
      })));

    return h('div', { class: 'page scoring' },
      h('header', { class: 'page-head' },
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'All rounds — this one stays open', onclick: pause }, Icon('back')),
        h('div', { class: 'grow' }, h('h1', { class: round.short.length > 12 ? 'long' : null }, round.short, a.competition && h('span', { class: 'tag gold' }, 'Competition')),
          h('p', { class: 'sub' }, `${sp.distance} m · ${face.short}` + (sp.stages > 1 ? ` · ${sp.stage + 1}/${sp.stages}` : ''))),
        typeof TimerView !== 'undefined' ? h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Timer for this end', onclick: () => TimerView.forSession(a) }, Icon('timer')) : null,
        h('div', { class: 'score-total' }, h('b', null, String(t.total)), allArrows ? h('span', null, ` / ${t.n * Rounds.maxValue(face)}`) : null)),
      h('div', { class: 'strip' },
        h('div', null, h('span', null, 'Arrows'), h('b', null, allArrows ? `${t.n}/${allArrows}` : String(t.n))),
        h('div', null, h('span', null, 'Average'), h('b', null, U.fmt(t.avg, 2))),
        match ? h('div', null, h('span', null, 'Us : Them'), h('b', null, `${t.total} : ${match.them}`)) : h('div', null, h('span', null, 'On pace for'), h('b', null, U.fmt(pace))),
        goal && !match ? h('div', null, h('span', null, `vs ${goal} pace`), h('b', { class: !isFinite(vsGoal) ? '' : vsGoal >= 0 ? 'up' : 'down' }, U.signed(vsGoal, 0))) : null),
      h('div', { class: 'end-head' },
        h('h2', null, so ? `Shoot-off ${a.cur + 1}` : total ? `End ${a.cur + 1} of ${total}` : `End ${a.cur + 1}`),
        h('span', { class: 'muted' }, triple && slot.active >= 0 ? h('span', null, 'Spot: ', h('b', null, info.labels[spot]))
          : cur.length ? `${U.sum(cur.map(x => x.s))} pts` + (so && cmOf(cur[0]) != null ? ` · ${U.fmt(cmOf(cur[0]), 1)} cm from the centre` : '')
            : a.mode === 'plot' ? 'Tap the target to place an arrow' : 'Key in the arrow values')),
      slots,
      entry,
      h('div', { class: 'controls even' },
        UI.btn('Undo', undo, 'ghost'),
        a.mode === 'plot' ? UI.btn(a.zoom === 'gold' ? 'Full face' : 'Zoom 8–10', () => mutate(x => { x.zoom = x.zoom === 'gold' ? 'full' : 'gold'; }), 'ghost') : null,
        UI.btn(a.mode === 'plot' ? 'Keypad' : 'Plot', () => mutate(x => { x.mode = x.mode === 'plot' ? 'keys' : 'plot'; }), 'ghost')),
      match ? h('label', { class: 'opp-row' }, h('span', null, h('b', { translate: 'no' }, match.name), ' — points in this end'),
        UI.input({ type: 'number', inputmode: 'numeric', min: 0, max: match.max, placeholder: '–', value: a.team.them[a.cur] != null ? a.team.them[a.cur] : '',
          onchange: e => mutate(x => { const v = e.target.value; x.team.them[x.cur] = v === '' ? null : U.clamp(Math.round(+v) || 0, 0, match.max); }) })) : null,
      so ? UI.field('This shoot-off', UI.seg([{ value: 'win', label: 'Won' }, { value: 'loss', label: 'Lost' }, { value: null, label: 'Not recorded' }], (a.outcomes || [])[a.cur] || null,
        v => mutate(x => { x.outcomes = x.outcomes || []; x.outcomes[x.cur] = v; })), 'Optional. The higher arrow wins; if both score the same, the one closer to the centre.') : null,
      h('button', { class: 'btn primary block', type: 'button', disabled: total ? !full : !cur.length, onclick: nextEnd }, lastEnd ? 'Finish round' : so ? 'Next shoot-off' : 'Next end'),
      h('section', { class: 'card flush' }, board),
      h('div', { class: 'controls wrap end-actions' },
        UI.btn(total ? 'Finish early' : 'Finish session', finish, 'ghost grow'),
        UI.btn('Pause', pause, 'ghost grow'),
        UI.btn('Discard', () => UI.confirm('Discard this round?', 'All arrows entered for this round will be deleted.', 'Discard', () => { discard(a.id); App.render(); }, true), 'ghost danger-text grow')));
  }

  /** Leaves the round open and shows the Score screen, where another one can be started. */
  function pause() {
    setAside(); App.render(); window.scrollTo(0, 0);
    UI.toast('The round stays open. Go on with it at any time under Score.');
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
      rpe: null, feel: null, focus: null, wind: 0, competition: a.competition, notes: '', result: null, soUs: null, soThem: null, closest: null };
    // a match: the result follows from the scores when the opponent was tracked to the end; a tie goes to a shoot-off
    const fmt = Rounds.teamOf(a), m = fmt && a.team ? Stats.match({ ...a, ends: a.ends.filter(e => e.length) }) : null;
    const tied = m && m.result === 'tie', soMax = fmt ? fmt.size * Rounds.maxValue(Stats.faceOf(a)) : 0;
    const closest = h('div');
    const drawClosest = () => closest.replaceChildren(...(tied && form.soUs != null && form.soUs === form.soThem
      ? [UI.field('Still level — closest arrow to the centre', UI.seg([{ value: 'us', label: 'Ours' }, { value: 'them', label: 'Theirs' }], form.closest, v => { form.closest = v; }))] : []));
    const num = (key, placeholder) => UI.input({ type: 'number', inputmode: 'numeric', min: 0, max: soMax, placeholder,
      oninput: e => { form[key] = e.target.value === '' ? null : U.clamp(Math.round(+e.target.value) || 0, 0, soMax); drawClosest(); } });
    const matchPart = !m ? [] : [
      m.them != null && !tied ? h('p', { class: 'note' }, m.result === 'win' ? `Match won ${m.us} : ${m.them}.` : `Match lost ${m.us} : ${m.them}.`) : null,
      tied ? h('p', { class: 'note' }, `Level at ${m.us} : ${m.them} — shoot-off: ${fmt.size === 1 ? 'one arrow' : `${fmt.size} arrows, one per archer`}.`) : null,
      tied ? h('div', { class: 'grid2' }, UI.field('Our shoot-off score', num('soUs', '–')), UI.field('Their shoot-off score', num('soThem', '–'))) : null,
      tied ? closest : null,
      m.them == null ? UI.field('Result', UI.seg([{ value: 'win', label: 'Won' }, { value: 'loss', label: 'Lost' }, { value: null, label: 'Not recorded' }], form.result, v => { form.result = v; })) : null,
    ];
    const sh = UI.sheet({
      title: t.planned && t.complete ? `${t.total} — round complete` : `${t.total} from ${t.n} arrows`,
      body: [
        !t.complete && t.planned ? h('p', { class: 'note' }, 'The round is not complete. It is saved with its arrows and groups, but does not count as a round score.') : null,
        ...matchPart,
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
    const a0 = Store.state.active, pb = Stats.best(Store.state, a0.roundId);
    let id;
    Store.update(st => {
      const a = st.active;
      const session = {
        id: a.id, kind: 'score', date: a.date, time: a.time, roundId: a.roundId, env: a.env, distance: a.distance, faceId: a.faceId,
        perEnd: a.perEnd, arrowDiaMm: a.arrowDiaMm, bowId: a.bowId || null, arrowsId: a.arrowsId || null, ends: a.ends.filter(e => e.length),
        spots: a.spots || null,
        ...(a.faces > 1 ? { faces: 2 } : {}),
        ...(a.outcomes ? { outcomes: a.ends.map((e, i) => (e.length ? a.outcomes[i] || null : undefined)).filter(v => v !== undefined) } : {}),
        team: a.team ? { members: a.team.members, opponent: a.team.opponent, them: a.team.track ? a.team.them : [], result: form.result,
          so: form.soUs != null || form.soThem != null ? { us: form.soUs, them: form.soThem, closest: form.closest } : null } : null,
        drawWeightLbs: (Gear.bow(st, a.bowId) || {}).drawWeightLbs || Gear.drawWeight(st, a.env),
        competition: form.competition, durationMin: form.durationMin, extraArrows: form.extraArrows, rpe: form.rpe, feel: form.feel, focus: form.focus,
        wind: a.env === 'outdoor' ? form.wind : null, notes: form.notes.trim(),
      };
      session.planRef = a.planRef || Plans.openRef(st, a.date, 'shoot');
      if (a.comp) session.comp = a.comp;
      st.sessions.push(session);
      st.active = null;
      id = session.id;
    });
    const now = Stats.best(Store.state, a0.roundId);
    if (pb && now && now.id === id && now.total > pb.total) UI.toast(h('span', null, 'New personal best: ', h('b', null, String(now.total))), 5000);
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
        UI.toast('Session saved.');
        App.render();
      }, 'primary block')],
    });
  }

  // ---------------------------------------------------------------- views

  function sessionRow(s) {
    if (s.kind === 'score') {
      const t = Stats.totals(s), r = Rounds.ROUNDS[s.roundId];
      return h('a', { class: 'list-row', href: '#/session/' + s.id },
        h('span', { class: 'list-icon' }, Icon(s.competition ? 'trophy' : Rounds.teamOf(s) ? 'users' : 'target')),
        h('span', { class: 'grow' }, h('b', null, r.short, t.complete ? '' : ' (partial)'), h('small', null, `${U.fmtDate(s.date)} · ${t.n} arrows · avg ${U.fmt(t.avg, 2)}`)),
        h('span', { class: 'list-value' }, h('b', null, String(t.total))));
    }
    return h('a', { class: 'list-row', href: '#/session/' + s.id },
      h('span', { class: 'list-icon' }, UI.icon((Plans.SHOOT[s.type] || {}).icon || 'bow')),
      h('span', { class: 'grow' }, h('b', null, s.title || 'Practice'), h('small', null, `${U.fmtDate(s.date)} · ${s.durationMin || '–'} min`)),
      h('span', { class: 'list-value' }, h('b', null, String(s.arrows)), h('small', null, 'arrows')));
  }

  let recentKind = 'all';   // filter of the recent sessions: all, scored rounds, or practice without scoring
  function startScreen() {
    const st = Store.state;
    const recent = [...st.sessions].sort(Stats.byDate).reverse().filter(x => recentKind === 'all' || (x.kind === 'score') === (recentKind === 'score')).slice(0, 8);
    const quick = id => { const r = Rounds.ROUNDS[id]; return h('button', { class: 'quick', type: 'button', onclick: () => begin({ roundId: id }) },
      h('span', { class: 'quick-icon' }, Icon(r.team ? 'users' : r.env === 'indoor' ? 'indoor' : 'outdoor')), h('b', null, r.short),
      h('small', null, Rounds.arrowsIn(r) ? `${Rounds.arrowsIn(r)} arrows · ${Rounds.stagesOf(r).map(x => x.distance).join('/')} m` : `single arrows · ${r.distance} m`)); };
    const goals = Rounds.goalRounds(st.profile);
    // the two goal rounds, then the other formats shot most recently
    const quickIds = [goals.indoor, goals.outdoor];
    for (const x of [...st.sessions].sort(Stats.byDate).reverse()) {
      if (quickIds.length >= 4) break;
      if (x.kind === 'score' && x.roundId !== 'free' && Rounds.ROUNDS[x.roundId] && !quickIds.includes(x.roundId)) quickIds.push(x.roundId);
    }
    return h('div', { class: 'page' },
      UI.header(I18n.c('Score', 'page'), 'Plot arrows on the target or key in the values'),
      openCard(st),
      st.paused.length ? h('h2', { class: 'section-title' }, 'Start another round') : null,
      h('div', { class: 'quick-grid' }, quickIds.map(quick)),
      h('div', { class: 'controls wrap' },
        UI.btn('Other rounds & practice', () => begin({ roundId: 'free' }), 'ghost grow'),
        UI.btn('Log arrows without scoring', () => logPractice(), 'ghost grow'),
        h('a', { class: 'btn ghost grow with-icon', href: '#/timer' }, Icon('timer'), 'Timer')),
      h('section', { class: 'card flush' },
        h('div', { class: 'card-head pad row-head' }, h('h3', null, 'Recent sessions'), st.sessions.length ? h('a', { class: 'link', href: '#/archive' }, 'Archive') : null),
        st.sessions.length ? h('div', { class: 'pad-x' }, UI.seg([{ value: 'all', label: 'All' }, { value: 'score', label: 'Rounds' }, { value: 'practice', label: 'Practice' }],
          recentKind, v => { recentKind = v; App.render(); })) : null,
        recent.length ? recent.map(sessionRow)
          : h('p', { class: 'muted pad' }, st.sessions.length ? 'Nothing of this kind yet.' : 'Nothing logged yet. Start with a round above.')));
  }

  function view() { return Store.state.active ? scoring() : startScreen(); }

  /** The scorecard of a round: every end with its arrows, the end sum and the running total. */
  function scoreTable(s) {
    if ((Rounds.ROUNDS[s.roundId] || {}).shootOff) {
      const word = { win: 'Won', loss: 'Lost' };
      return h('table', { class: 'board' },
        h('thead', null, h('tr', null, h('th', null, 'No.'), h('th', null, 'Arrow'), h('th', { class: 'num' }, 'From the centre'), h('th', { class: 'num' }, 'Result'))),
        h('tbody', null, s.ends.map((e, i) => h('tr', null, h('td', null, String(i + 1)), h('td', { class: 'arrows' }, h('div', { class: 'chips' }, e.map(UI.chip))),
          h('td', { class: 'num' }, e[0] && e[0].px != null ? `${U.fmt(Math.hypot(e[0].px, e[0].py), 1)} cm` : '–'), h('td', { class: 'num' }, word[(s.outcomes || [])[i]] || '–')))));
    }
    const multi = Stats.staged(s), m = Stats.match(s);
    const tracked = !!(m && s.team.them && s.team.them.some(v => v != null));
    let run = 0, theirs = 0;
    return h('table', { class: 'board' },
      tracked ? h('thead', null, h('tr', null, h('th', null, 'End'), h('th', null, 'Arrows'), h('th', { class: 'num' }, 'End'), h('th', { class: 'num' }, 'Us'), h('th', { class: 'num' }, 'Them'))) : null,
      h('tbody', null, s.ends.map((e, i) => { const sum = U.sum(e.map(x => x.s)); run += sum;
        const sp = Rounds.endSpec(s, i);
        if (tracked && s.team.them[i] != null) theirs += s.team.them[i];
        return [multi && i === sp.first ? h('tr', { class: 'board-sep' }, h('td', { colspan: 4 }, `${sp.distance} m · ${Rounds.FACES[sp.faceId].short}`)) : null,
          h('tr', null, h('td', null, String(i + 1)), h('td', { class: 'arrows' }, h('div', { class: 'chips' }, e.map(UI.chip))), h('td', { class: 'num' }, String(sum)), h('td', { class: 'num strong' }, String(run)),
            tracked ? h('td', { class: 'num' }, s.team.them[i] != null ? String(theirs) : '') : null)]; })));
  }

  /** Ends shot on two faces: how arrow 1 … n of the end scores, and the two faces side by side. ap: Stats.arrowProfile(). */
  function arrowCard(ap, sub) {
    const total = U.sum(ap.rows.map(x => x.n)), all = U.sum(ap.rows.map(x => x.avg * x.n)) / total;
    const [f1, f2] = ap.faces, diff = f2.avg - f1.avg;
    const best = ap.rows.reduce((a, b) => (b.avg > a.avg ? b : a)), weak = ap.rows.reduce((a, b) => (b.avg < a.avg ? b : a));
    const where = x => x.plotted < 6 ? '' : ' · ' + (Math.hypot(x.dx, x.dy) < 0.1 ? 'on your centre'
      : [Math.abs(x.dy) >= 0.05 ? `${U.fmt(Math.abs(x.dy), 1)} cm ${x.dy > 0 ? 'high' : 'low'}` : null, Math.abs(x.dx) >= 0.05 ? `${U.fmt(Math.abs(x.dx), 1)} cm ${x.dx > 0 ? 'right' : 'left'}` : null].filter(Boolean).join(', '));
    const faceRow = (f, from, to) => [`Face ${f.face}: arrows ${from}–${to}`, `avg ${U.fmt(f.avg, 2)}`, `${U.pct(f.tens)} tens` + where(f) + (isFinite(f.sigma) ? ` · σ ${U.fmt(f.sigma, 1)} cm` : '')];
    return Charts.card('Arrow by arrow', sub,
      [Charts.line({ series: [{ name: 'Arrow average', color: 'var(--series-1)', points: ap.rows.map(x => ({ x: x.no, y: x.avg })) }], refs: [{ y: all, label: `Overall ${U.fmt(all, 2)}` }],
        ticks: ap.rows.map(x => ({ x: x.no, label: String(x.no), anchor: 'middle' })), tipTitle: x => `Arrow ${x}`, digits: 2, height: 160 }),
        UI.rows([
          faceRow(f1, 1, ap.per), faceRow(f2, ap.per + 1, ap.perEnd),
          ['Second face against the first', `${U.signed(diff, 2)} per arrow`, `${U.signed(diff * 30, 1)} points over 30 arrows`],
          ['Best and weakest arrow', `${best.no} and ${weak.no}`, `avg ${U.fmt(best.avg, 2)} and ${U.fmt(weak.avg, 2)}`],
        ]),
        h('p', { class: 'field-hint' }, ap.layout.base ? 'Arrow 1 is the first spot of the first face; the spots are numbered in shooting order.'
          : 'The first half of each end is face 1. Within a face the arrows count in the order they were entered.')],
      { head: ['Arrow', 'Spot', 'Arrows', 'Average', '10s', 'Horizontal cm', 'Vertical cm', 'σ cm'],
        rows: ap.rows.map(x => [x.no, x.label, x.n, U.fmt(x.avg, 2), U.pct(x.tens), U.signed(x.dx, 2), U.signed(x.dy, 2), U.fmt(x.sigma, 2)]) });
  }

  function detail(id) {
    const st = Store.state;
    const s = st.sessions.find(x => x.id === id);
    if (!s) return h('div', { class: 'page' }, UI.backHeader('Session', null, null, '#/stats'), UI.empty('info', 'Session not found', 'It may have been deleted.'));
    const del = UI.btn('Delete session', () => UI.confirm('Delete this session?', 'Its arrows and scores are removed. This cannot be undone.', 'Delete', () => {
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
      s.planRef ? ['Plan', 'Counted for the training plan'] : null,
      s.comp && Share.compOf(s.comp) ? ['Ranking', h('a', { class: 'link', href: '#/comp/' + s.comp, translate: 'no' }, Share.compOf(s.comp).name),
        (w => (w ? h('span', null, `Place ${w.place} of ${w.of}`, w.division ? h('span', { translate: 'no' }, ` · ${w.division}`) : null) : null))(Share.compPlace(Share.compOf(s.comp)))] : null,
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

    const m = Stats.match(s), isTeam = Stats.isTeam(s), me = m && isTeam ? m.members[0] : null;
    const lay = Rounds.spotsOf(s), spotRows = Stats.bySpot(s);
    const ap = Stats.arrowProfile([s]);
    const so = r.shootOff ? Stats.shootOffs({ sessions: [s] }, s.roundId) : null;
    const soCm = so ? so.arrows.map(x => x.cm).filter(v => v != null) : [], soWon = so ? so.arrows.filter(x => x.outcome === 'win').length : 0, soLost = so ? so.arrows.filter(x => x.outcome === 'loss').length : 0;
    const spotCard = !spotRows ? null : Charts.card(lay.base ? 'Spot by spot' : 'Face by face', lay.per > 1 ? `${lay.name} · ${lay.per} arrows on each per end` : `${lay.name} · every arrow on its own spot`,
      [h('div', { class: 'spots-view ' + lay.key },
        Target.zoomable(Target.renderSpots(face, lay, Stats.flat(s), { dia: s.arrowDiaMm, groups: spotRows.map(x => x.group) }), { cls: 'spots-pic', compact: true }),
        h('div', { class: 'spots-stats' }, spotRows.map(x => h('div', { class: 'spot-stat' },
          h('b', null, x.label),
          h('span', null, `avg ${U.fmt(x.avg, 2)} · ${x.tens} × 10` + (hasX ? ` · ${x.xs} X` : '')),
          x.group ? h('small', null, `σ ${U.fmt(x.group.sigma, 1)} cm · centre ${U.fmt(x.group.offset, 1)} cm` + (x.group.offset > x.group.sigma * 0.25 ? ` towards ${x.group.clock} o’clock` : '')) : null))))],
      { head: ['Spot', 'Arrows', 'Average', '10s', 'σ (cm)', 'Centre offset (cm)'],
        rows: spotRows.map(x => [x.label, x.n, U.fmt(x.avg, 2), x.tens, x.group ? U.fmt(x.group.sigma, 1) : '–', x.group ? U.fmt(x.group.offset, 1) : '–']) });
    const resultTag = !m || !m.result ? null : h('span', { class: 'tag ' + (m.result === 'win' ? 'good' : m.result === 'loss' ? 'bad' : '') },
      (m.result === 'win' ? 'Won' : m.result === 'loss' ? 'Lost' : 'Tied') + (m.them != null ? ` ${m.us} : ${m.them}` : '') + (m.shootOff ? ` · shoot-off ${m.shootOff.us} : ${m.shootOff.them}` : ''));
    const matchCard = !m ? null : h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h3', null, isTeam ? 'Team' : 'Match')),
      UI.rows([
        ...(isTeam ? m.members.map(x => [h('span', { translate: 'no' }, x.name), String(x.total), `${x.n} arrows · avg ${U.fmt(x.avg, 2)}`]) : []),
        ['Opponent', h('span', { translate: 'no' }, s.team.opponent || '–'), m.them != null ? `${m.them} points` : null],
        m.shootOff ? ['Shoot-off', `${m.shootOff.us} : ${m.shootOff.them}`, m.shootOff.us === m.shootOff.them && m.shootOff.closest ? (m.shootOff.closest === 'us' ? 'our arrow was closer' : 'their arrow was closer') : null] : null,
      ]));

    const groupCards = segs.map(seg => {
      const g = Stats.group(seg.arrows);
      if (!g) return null;
      return Charts.card(multi ? `Group at ${seg.distance} m` : isTeam ? 'Group — my arrows' : 'Group', `${g.n} plotted arrows · cross = group centre, ellipse = 2σ`,
        [Target.zoomable(Target.render(seg.face, { arrows: seg.arrows, dia: s.arrowDiaMm, group: g, zoom: g.r95 + g.offset < Rounds.ringWidth(seg.face) * 3 ? 'gold' : 'full' })),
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
          resultTag,
          pb && pb.id === s.id && h('span', { class: 'tag good' }, 'Personal best'),
          !t.complete && h('span', { class: 'tag' }, 'Partial round'))),
      UI.tiles(
        UI.tile('Arrow average', U.fmt(t.avg, 2)),
        UI.tile(hasX ? '10s (incl. X)' : '10s', String(t.tens), U.pct(t.tens / t.n)),
        hasX ? UI.tile(face.xValue ? `X (${face.xValue} points)` : 'X', String(t.xs), U.pct(t.xs / t.n)) : UI.tile('9s', String(t.nines), U.pct(t.nines / t.n)),
        multi || so ? null : UI.tile('Best / worst end', `${U.fmt(t.bestEnd)} / ${U.fmt(t.worstEnd)}`, `spread σ ${U.fmt(t.endSd, 1)}`),
        multi || so ? null : UI.tile('First / second half', `${t.firstHalf} / ${t.secondHalf}`, U.signed(t.secondHalf - t.firstHalf) + ' in the second half'),
        so && soCm.length ? UI.tile('From the centre', `${U.fmt(U.mean(soCm), 1)} cm`, `closest ${U.fmt(Math.min(...soCm), 1)} cm`) : null,
        so && soWon + soLost ? UI.tile('Shoot-offs won', `${soWon} of ${soWon + soLost}`, U.pct(soWon / (soWon + soLost))) : null,
        ...(multi ? segs.map(seg => UI.tile(`${seg.distance} m`, String(U.sum(seg.arrows.map(a => a.s))), `${seg.arrows.length} arrows · avg ${U.fmt(U.mean(seg.arrows.map(a => a.s)), 2)}`)) : []),
        me ? UI.tile('My arrows', U.fmt(me.avg, 2), `${me.n} arrows · ${me.total} points`) : null,
        Stats.onVegasFace(s) ? UI.tile('WA score', String(Stats.waTotal(s)),
          'X = 10, 10 = 9' + (Stats.waRoundOf(s) && Stats.countsVegas(st) && t.complete ? ` · counts as ${Rounds.ROUNDS[Stats.waRoundOf(s)].short}` : '')) : null,
        UI.tile(isTeam ? 'My arrows incl. warm-up' : 'Arrows incl. warm-up', String(Stats.arrowCount(s)))),
      matchCard,
      groupCards,
      spotCard,
      ap ? arrowCard(ap, `${ap.perEnd} arrows per end on two faces · ${ap.n} arrows`) : null,
      ends.length > 1 ? Charts.card(multi ? 'Arrow average by end' : 'End scores', multi ? 'Points per arrow in each end' : `Out of ${endTop} per end`,
        Charts.line({ series: [{ name: multi ? 'Arrow average' : 'End score', color: 'var(--series-1)', points: ends }], refs: [{ y: endAvg, label: `Average ${U.fmt(endAvg, multi ? 2 : 1)}` }],
          ticks: Charts.spreadTicks(ends.length, i => String(i + 1), 6).map(k => ({ ...k, x: k.x + 1 })), tipTitle: x => `End ${x}`, yMax: endTop, digits: multi ? 2 : null, height: 160 }),
        { head: ['End', multi ? 'Arrow average' : 'Score'], rows: ends.map(e => [e.x, multi ? U.fmt(e.y, 2) : e.y]) }) : null,
      Charts.card('Arrow values', `${t.n} arrows`,
        Charts.hbars(order.filter(k => t.dist[k]).map(k => ({ label: k, chip: Rounds.ringClass(k === 'X' ? 10 : k === 'M' ? 0 : +k), value: t.dist[k], display: `${t.dist[k]} · ${U.pct(t.dist[k] / t.n)}` })))),
      h('section', { class: 'card flush' },
        h('div', { class: 'card-head pad row-head' }, h('h3', null, 'Scorecard'),
          h('a', { class: 'btn ghost small with-icon', href: '#/card/' + s.id }, Icon('edit'), 'Sign & export')),
        scoreTable(s)),
      h('section', { class: 'card' }, info), notes, del);
  }

  return { view, detail, begin, logPractice, sessionRow, scoreTable, arrowCard, openRounds, openCard, resume, chooseOpen, WIND };
})();

'use strict';
/* Training plan: the week at a glance, the competition calendar, session details, plan settings and the strength workout logger. */
const PlanView = (() => {
  const { h } = U;
  let offset = 0;        // weeks relative to the current week

  const statusOf = (item, st) => {
    const by = Plans.doneBy(item, st);
    if (by) return { done: true, log: by === true ? null : by };
    return { done: false, missed: item.date < U.today(), today: item.date === U.today() };
  };

  function itemRow(item, st) {
    const s = statusOf(item, st);
    const meta = item.kind === 'strength' ? `${item.workout.scheme.name} · ${item.minutes} min`
      : item.kind === 'event' ? `${Plans.PRIORITY[item.priority].name} · ${Rounds.ROUNDS[item.roundId].short}` : `${item.arrows} arrows · ${item.minutes} min`;
    return h('button', { class: 'plan-item' + (item.extra ? ' extra' : '') + (s.done ? ' done' : s.today ? ' today' : s.missed ? ' missed' : ''), type: 'button', onclick: () => itemSheet(item) },
      h('span', { class: 'list-icon' }, UI.icon(item.icon)),
      h('span', { class: 'grow' }, h('b', null, item.title), h('small', null, item.extra ? `${meta} · extra` : meta)),
      h('span', { class: 'status' }, s.done ? 'Done' : s.today ? 'Today' : s.missed ? I18n.c('Open', 'status') : ''));
  }

  function itemSheet(item) {
    const st = Store.state;
    const s = statusOf(item, st);
    const actions = [];
    let sh;
    const closeThen = fn => () => { sh.close(); fn(); };
    if (s.done) {
      if (s.log && item.kind !== 'strength') actions.push(UI.btn('Open session', closeThen(() => { location.hash = '#/session/' + s.log.id; }), 'primary grow'));
      if (s.log && item.kind === 'strength') actions.push(UI.btn('Open workout log', closeThen(() => strengthSheet(s.log)), 'primary grow'));
      if (!s.log) actions.push(UI.btn('Untick', closeThen(() => { Store.update(x => { delete x.done[item.ref]; }); App.render(); }), 'ghost grow'));
    } else {
      if (item.kind === 'strength') {
        actions.push(UI.btn('Start workout', closeThen(() => { location.hash = '#/workout/' + item.ref; }), 'primary grow'));
      } else if (item.scored) {
        actions.push(UI.btn('Start scoring', closeThen(() => ScoreView.begin({ roundId: item.roundId, planRef: item.ref, competition: !!item.competition })), 'primary grow'));
        if (item.kind === 'shoot') actions.push(UI.btn('Log without scoring', closeThen(() => ScoreView.logPractice({ planRef: item.ref, title: item.title, arrows: item.arrows, minutes: item.minutes, date: item.date, type: item.type })), 'ghost'));
      } else {
        actions.push(UI.btn('Log as done', closeThen(() => ScoreView.logPractice({ planRef: item.ref, title: item.title, arrows: item.arrows, minutes: item.minutes, date: item.date, type: item.type })), 'primary grow'));
      }
      actions.push(UI.btn('Tick off', closeThen(() => { Store.update(x => { x.done[item.ref] = true; }); App.render(); }), 'ghost'));
    }

    const body = [h('p', { class: 'lead' }, item.focus)];
    if (item.kind === 'shoot') {
      body.push(h('ol', { class: 'blocks' }, item.blocks.map(b => h('li', null,
        h('div', { class: 'block-head' }, h('b', null, b.t), b.n ? h('span', { class: 'tag' }, `${b.n} arrows`) : null),
        h('p', null, b.d)))));
    } else if (item.kind === 'strength') {
      body.push(h('p', { class: 'note' }, h('b', null, item.workout.scheme.name + ': '), item.workout.scheme.text));
      body.push(h('ol', { class: 'blocks' }, item.workout.exercises.map(e => h('li', null,
        h('div', { class: 'block-head' }, h('b', null, e.name), h('span', { class: 'tag' }, targetText(e))),
        h('p', null, e.cue)))));
    } else {
      const e = item.event;
      body.push(UI.rows([
        ['Importance', `${item.priority} · ${Plans.PRIORITY[item.priority].name}`],
        ['Round', Rounds.ROUNDS[item.roundId].name],
        e.place ? ['Place', e.place] : null,
      ]));
      if (e.notes) body.push(h('p', { class: 'notes' }, e.notes));
      body.push(h('p', { class: 'muted' }, 'Score the round in the app — it is marked as a competition and counts separately in your statistics.'));
      actions.push(UI.btn('Edit', closeThen(() => eventSheet(e)), 'ghost'));
    }
    if (item.extra) {
      if (item.extra.note) body.push(h('p', { class: 'notes', translate: 'no' }, item.extra.note));
      actions.push(UI.btn('Edit', closeThen(() => extraSheet(item.extra)), 'ghost'));
    }
    sh = UI.sheet({ title: item.title, body: [h('p', { class: 'sub' }, `${U.fmtDateLong(item.date)} · ${Plans.PHASES[item.phase].name}` + (item.extra ? ' · Extra training' : '')), ...body], actions });
  }

  const targetText = e => `${e.sets} × ${e.sec ? e.sec + ' s' : e.reps}${e.side ? ' per side' : ''}`;

  function settings() {
    const p = { ...Store.state.plan, shootDays: [...Store.state.plan.shootDays], strengthDays: [...Store.state.plan.strengthDays] };
    const cap = Plans.capacity(Store.state), volText = h('p', { class: 'field-hint' });
    const drawVol = () => volText.replaceChildren(...volumeHint(p.volume, cap));
    drawVol();
    const dayPicker = key => {
      const el = h('div', { class: 'days' });
      const draw = () => el.replaceChildren(...U.DAYS.map((d, i) => h('button', {
        type: 'button', class: 'day-btn' + (p[key].includes(i) ? ' on' : ''), 'aria-pressed': p[key].includes(i) ? 'true' : 'false',
        onclick: () => { p[key] = p[key].includes(i) ? p[key].filter(x => x !== i) : [...p[key], i]; draw(); },
      }, d)));
      draw();
      return el;
    };
    const sh = UI.sheet({
      title: 'Plan settings',
      body: [
        UI.field('Season focus', UI.seg([{ value: 'indoor', label: 'Indoor · 18 m' }, { value: 'outdoor', label: 'Outdoor · 50 m' }], p.focus, v => p.focus = v)),
        h('p', { class: 'field-hint' }, 'Used while no main competition is close. From ten weeks before a main (A) competition the plan trains for that competition’s round. Competitions are entered in the calendar on the plan page.'),
        UI.field('Shooting days', dayPicker('shootDays')),
        UI.field('Strength days', dayPicker('strengthDays'), 'Strength on a shooting day goes after shooting.'),
        UI.field('Arrow volume', UI.seg(VOLUMES, p.volume, v => { p.volume = v; drawVol(); }, 'wrap2')),
        volText,
        h('a', { class: 'btn ghost block', href: '#/strength', onclick: () => sh.close() }, 'Strength workouts and exercises'),
      ],
      actions: [UI.btn('Save plan', () => { Store.update(st => { st.plan = p; }); sh.close(); App.render(); }, 'primary block')],
    });
  }

  // ---------------------------------------------------------------- arrow volume

  const VOLUMES = [{ value: 'auto', label: 'Automatic' }, { value: 0.75, label: 'Light' }, { value: 1, label: 'Normal' }, { value: 1.25, label: 'High' }];
  const volumeName = v => (VOLUMES.find(o => o.value === v) || { label: v < 1 ? 'Light' : v > 1 ? 'High' : 'Normal' }).label;
  const lately = cap => (cap.weeks ? `Lately you shot about ${U.fmt(cap.perWeek)} arrows a week.` : 'No arrows were logged in the last weeks.');
  /** What a volume setting means, in sentences. */
  function volumeHint(v, cap) {
    const text = v === 'auto'
      ? ['The plan follows what you really shoot. A normal week asks for about 15 % more than your recent weekly average; load weeks, the peak week and the easy week go on top, and the weeks before a competition get lighter.',
        cap.weeks ? lately(cap) : 'No arrows were logged in the last weeks, so the plan starts light and grows with you.']
      : [v < 1 ? 'A fixed, lighter volume: three quarters of the standard plan.' : v > 1 ? 'A fixed, higher volume: a quarter more than the standard plan.' : 'The standard plan, whatever you shot before.', lately(cap)];
    return text.flatMap(t => [h('span', null, t), ' ']);
  }

  function volumeSheet() {
    const cap = Plans.capacity(Store.state);
    let v = Store.state.plan.volume;
    const hint = h('p', { class: 'note' });
    const draw = () => hint.replaceChildren(...volumeHint(v, cap));
    draw();
    const sh = UI.sheet({
      title: 'Arrow volume',
      body: [UI.seg(VOLUMES, v, x => { v = x; draw(); }, 'wrap2'), hint],
      actions: [UI.btn('Save', () => { Store.update(st => { st.plan.volume = v; }); sh.close(); App.render(); }, 'primary block')],
    });
  }

  /** Under the numbers of the week: where the arrow count comes from, and whether it fits what is really shot. */
  function volumeRow(wp) {
    const v = wp.volume, normal = Math.round(v.plain * v.mult / 10) * 10;
    const off = !v.auto && v.weeks >= 2 && normal > 0 && Math.abs(normal - v.perWeek) / v.perWeek > 0.3;
    return [
      h('button', { class: 'volume-row', type: 'button', onclick: volumeSheet },
        h('span', { class: 'grow' }, h('b', null, 'Arrow volume'),
          h('small', null, v.auto && v.start ? 'Automatic · starting light, no recent arrows logged' : v.weeks ? `${volumeName(Store.state.plan.volume)} · lately about ${U.fmt(v.perWeek)} arrows a week` : volumeName(Store.state.plan.volume))),
        Icon('next')),
      off && !Store.viewing ? h('p', { class: 'note' },
        h('span', null, `The plan asks for about ${U.fmt(normal)} arrows in a normal week. Lately you shot about ${U.fmt(v.perWeek)}.`),
        UI.btn('Fit the plan to my level', () => { Store.update(st => { st.plan.volume = 'auto'; }); App.render(); UI.toast('The arrow volume now follows what you shoot.'); }, 'ghost small')) : null,
    ];
  }

  // ---------------------------------------------------------------- competition calendar

  const inDays = date => { const d = U.dayDiff(U.today(), date); return d === 0 ? 'today' : d === 1 ? 'tomorrow' : d < 14 ? `in ${d} days` : `in ${Math.round(d / 7)} weeks`; };

  /** Add or edit a competition. */
  function eventSheet(ev) {
    const st = Store.state, isNew = !ev;
    const goals = Rounds.goalRounds(st.profile);
    const form = ev ? { ...ev } : { id: U.uid(), name: '', date: '', priority: Plans.eventsOf(st.plan).some(e => e.priority === 'A' && e.date >= U.today()) ? 'B' : 'A',
      roundId: goals[st.plan.focus === 'indoor' ? 'indoor' : 'outdoor'], place: '', notes: '' };
    if (!Rounds.ROUNDS[form.roundId]) form.roundId = Plans.eventRound(form, st).id;
    const explain = h('p', { class: 'note' });
    const drawExplain = () => { explain.replaceChildren(h('b', null, `${form.priority} · ${Plans.PRIORITY[form.priority].name}: `), Plans.PRIORITY[form.priority].text); };
    drawExplain();
    const menu = Rounds.MENU.filter(m => m.group !== 'Practice').map(m => ({ group: m.group, options: m.ids.map(id => ({ value: id, label: Rounds.ROUNDS[id].name })) }));
    const save = () => {
      if (!form.date) { UI.toast('Pick the date of the competition.'); return; }
      form.name = form.name.trim() || 'Competition';
      Store.update(x => { const i = x.plan.events.findIndex(e => e.id === form.id); if (i >= 0) x.plan.events[i] = form; else x.plan.events.push(form); });
      sh.close(); App.render();
    };
    const sh = UI.sheet({
      title: isNew ? 'Add competition' : 'Edit competition',
      body: [
        UI.field('Name', UI.input({ type: 'text', value: form.name, placeholder: 'e.g. Landesmeisterschaft Halle', oninput: e => form.name = e.target.value })),
        h('div', { class: 'grid2' },
          UI.field('Date', UI.input({ type: 'date', value: form.date, onchange: e => form.date = e.target.value })),
          UI.field('Place', UI.input({ type: 'text', value: form.place || '', oninput: e => form.place = e.target.value }))),
        UI.field('Round', UI.select(menu, form.roundId, v => form.roundId = v)),
        UI.field('Importance', UI.seg(['A', 'B', 'C'].map(k => ({ value: k, label: `${k} · ${Plans.PRIORITY[k].name}` })), form.priority, v => { form.priority = v; drawExplain(); }, 'wrap3')),
        explain,
        UI.field('Notes', h('textarea', { class: 'input', rows: 2, placeholder: 'Registration, start time, travel…', oninput: e => form.notes = e.target.value }, form.notes || '')),
      ],
      actions: [
        isNew ? null : UI.btn('Delete', () => { sh.close(); UI.confirm('Delete this competition?', 'It is removed from the calendar and the plan is rebuilt without it. Sessions you scored stay.', 'Delete',
          () => { Store.update(x => { x.plan.events = x.plan.events.filter(e => e.id !== form.id); }); App.render(); }, true); }, 'ghost danger-text'),
        UI.btn(isNew ? 'Add to calendar' : 'Save', save, 'primary grow'),
      ].filter(Boolean),
    });
  }

  // ---------------------------------------------------------------- time off and extra trainings

  const awayName = a => (Plans.AWAY[a.reason] || Plans.AWAY.other).name;
  const awayMode = a => Plans.AWAY_MODE[a.mode] || Plans.AWAY_MODE.none;
  const dayDate = date => U.fmtDate(date, { weekday: 'short', day: 'numeric', month: 'short' });

  /** Add or edit days off the normal rhythm. `date` presets a new entry. */
  function awaySheet(a, date) {
    const st = Store.state, isNew = !a;
    const form = a ? { ...a } : { id: U.uid(), from: date || U.today(), to: date || U.today(), reason: 'vacation', mode: 'none', note: '' };
    const span = () => ({ ...form, to: form.to && form.to >= form.from ? form.to : form.from });
    const modeText = h('p', { class: 'field-hint' }), effect = h('p', { class: 'note' });
    const draw = () => {
      modeText.replaceChildren(h('span', null, awayMode(form).text));
      if (!form.from) { effect.replaceChildren(); return; }
      const e = Plans.awayEffect(span(), st), n = e.shoot + e.strength;
      effect.replaceChildren(...(n
        ? [h('b', null, n === 1 ? `${n} planned session leaves the plan` : `${n} planned sessions leave the plan`), h('span', null, '. '),
          h('span', null, 'The other days of these weeks are planned afresh. To make up for it, add an extra training on a free day.')]
        : [h('span', null, 'No planned session falls into this time.')]));
    };
    const toInput = UI.input({ type: 'date', value: form.to, onchange: e => { form.to = e.target.value; draw(); } });
    const save = () => {
      if (!form.from) { UI.toast('Pick the first day.'); return; }
      const entry = { ...span(), note: (form.note || '').trim() };
      if (U.dayDiff(entry.from, entry.to) > 180) { UI.toast('Time off can be at most 180 days long.'); return; }
      Store.update(x => { const i = x.plan.away.findIndex(y => y.id === entry.id); if (i >= 0) x.plan.away[i] = entry; else x.plan.away.push(entry); });
      sh.close(); App.render();
    };
    const sh = UI.sheet({
      title: isNew ? 'Add time off' : 'Edit time off',
      body: [
        UI.field('Reason', UI.select(Object.entries(Plans.AWAY).map(([value, r]) => ({ value, label: r.name })), form.reason, v => { form.reason = v; })),
        h('div', { class: 'grid2 dates' },
          UI.field('From', UI.input({ type: 'date', value: form.from, onchange: e => { form.from = e.target.value; if (!form.to || form.to < form.from) { form.to = form.from; toInput.value = form.to; } draw(); } })),
          UI.field('To', toInput)),
        UI.field('Training on these days', UI.seg(Object.entries(Plans.AWAY_MODE).map(([value, m]) => ({ value, label: m.name })), form.mode, v => { form.mode = v; draw(); })),
        modeText,
        UI.field('Note', UI.input({ type: 'text', value: form.note || '', placeholder: 'Where to, or what for', oninput: e => form.note = e.target.value })),
        effect,
      ],
      actions: [
        isNew ? null : UI.btn('Delete', () => { sh.close(); Store.update(x => { x.plan.away = x.plan.away.filter(y => y.id !== form.id); }); App.render(); }, 'ghost danger-text'),
        UI.btn(isNew ? 'Add to calendar' : 'Save', save, 'primary grow'),
      ].filter(Boolean),
    });
    draw();
  }

  /** Add or edit an extra training. `date` presets a new entry. */
  function extraSheet(x, date) {
    const st = Store.state, isNew = !x;
    const form = x ? { ...x } : { id: U.uid(), date: date || U.today(), kind: 'shoot', type: Plans.suggestExtra(date || U.today(), st), note: '' };
    const pick = h('div'), preview = h('p', { class: 'note' });
    const drawPreview = () => {
      const item = Plans.extraItem(form, st);
      preview.replaceChildren(...(item ? [h('b', null, item.kind === 'strength' ? `${item.workout.scheme.name} · ${item.minutes} min` : `${item.arrows} arrows · ${item.minutes} min`),
        h('br'), h('span', null, item.focus)] : []));
    };
    const draw = () => {
      // the sessions on offer follow the round the plan trains for in that week
      const indoor = Plans.weekPlan(U.weekStart(form.date || U.today()), st).round.env === 'indoor';
      if (form.kind === 'shoot' && form.type === 'far' && indoor) form.type = 'volume';
      const shoot = Object.entries(Plans.SHOOT).filter(([k]) => !(k === 'far' && indoor)).map(([k, d]) => ({ value: 's:' + k, label: d.title }));
      const strength = Object.values(Plans.workoutsOf(st)).map(w => ({ value: 'k:' + w.id, label: w.title }));
      pick.replaceChildren(UI.field('Session', UI.select([{ group: 'Shooting', options: shoot }, { group: 'Strength', options: strength }], (form.kind === 'strength' ? 'k:' : 's:') + form.type,
        v => { form.kind = v[0] === 'k' ? 'strength' : 'shoot'; form.type = v.slice(2); drawPreview(); })));
      drawPreview();
    };
    const save = () => {
      if (!form.date) { UI.toast('Pick the day.'); return; }
      const entry = { ...form, note: (form.note || '').trim() };
      Store.update(y => { const i = y.plan.extras.findIndex(z => z.id === entry.id); if (i >= 0) y.plan.extras[i] = entry; else y.plan.extras.push(entry); });
      sh.close(); App.render();
    };
    const sh = UI.sheet({
      title: isNew ? 'Add extra training' : 'Edit extra training',
      body: [
        UI.field('Date', UI.input({ type: 'date', value: form.date, onchange: e => { form.date = e.target.value; draw(); } })),
        pick, preview,
        UI.field('Note', UI.input({ type: 'text', value: form.note || '', placeholder: 'e.g. club evening, free afternoon', oninput: e => form.note = e.target.value })),
        h('p', { class: 'field-hint' }, 'An extra training counts for the week once it is done. Left open, it does not hold the week back.'),
      ],
      actions: [
        isNew ? null : UI.btn('Delete', () => { sh.close(); Store.update(y => { y.plan.extras = y.plan.extras.filter(z => z.id !== form.id); }); App.render(); }, 'ghost danger-text'),
        UI.btn(isNew ? 'Add to plan' : 'Save', save, 'primary grow'),
      ].filter(Boolean),
    });
    draw();
  }

  /** What to add to the calendar. `date` presets time off and extra trainings. */
  function addSheet(date) {
    const option = (icon, title, text, fn) => h('button', { class: 'plan-item', type: 'button', onclick: () => { sh.close(); fn(); } },
      h('span', { class: 'list-icon' }, UI.icon(icon)), h('span', { class: 'grow' }, h('b', null, title), h('small', null, text)));
    const sh = UI.sheet({
      title: 'Add to the calendar',
      body: [
        option('plus', 'Extra training', 'An additional session on a day of your choice, when an opportunity comes up.', () => extraSheet(null, date)),
        option('away', 'Time off', 'Vacation, travel, illness: days without training, or with only part of it.', () => awaySheet(null, date)),
        option('trophy', 'Competition', 'Ranked A, B or C. The plan is built around it.', () => eventSheet()),
      ],
    });
  }

  /** Time off as it shows on a day of the week list. */
  const awayChip = a => h('button', { class: 'plan-away', type: 'button', onclick: () => awaySheet(a) },
    Icon('away'), h('span', { class: 'grow' }, h('b', null, awayName(a)), a.note ? h('span', { translate: 'no' }, ` · ${a.note}`) : null),
    h('small', null, awayMode(a).short));

  function awayRow(a) {
    const days = U.dayDiff(a.from, a.to) + 1, today = U.today();
    return h('button', { class: 'list-row', type: 'button', onclick: () => awaySheet(a) },
      h('span', { class: 'list-icon' }, Icon('away')),
      h('span', { class: 'grow' }, h('b', null, h('span', null, awayName(a)), a.note ? h('span', { translate: 'no' }, ` · ${a.note}`) : null),
        h('small', null, `${a.from === a.to ? dayDate(a.from) : `${U.fmtDate(a.from)} – ${U.fmtDate(a.to)}`} · ${days === 1 ? `${days} day` : `${days} days`} · ${awayMode(a).short}`)),
      h('span', { class: 'list-value' }, h('small', null, a.from <= today ? 'now' : inDays(a.from))));
  }

  function extraRow(x, st) {
    const item = Plans.extraItem(x, st);
    return h('button', { class: 'list-row', type: 'button', onclick: () => extraSheet(x) },
      h('span', { class: 'list-icon' }, UI.icon(item ? item.icon : 'plus')),
      h('span', { class: 'grow' }, h('b', null, h('span', null, item ? item.title : 'Extra training'), x.note ? h('span', { translate: 'no' }, ` · ${x.note}`) : null),
        h('small', null, `${dayDate(x.date)} · Extra training`)),
      h('span', { class: 'list-value' }, h('small', null, inDays(x.date))));
  }

  function eventRow(e, st) {
    const past = e.date < U.today();
    const r = Plans.eventRound(e, st);
    const log = st.sessions.find(x => x.planRef === `${e.date}:e:${e.id}`);
    return h('button', { class: 'list-row', type: 'button', onclick: () => eventSheet(e) },
      h('span', { class: 'prio prio-' + e.priority, title: Plans.PRIORITY[e.priority].name }, e.priority),
      h('span', { class: 'grow' }, h('b', null, e.name || 'Competition'),
        h('small', null, `${U.fmtDate(e.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })} · ${r.short}${e.place ? ' · ' + e.place : ''}`)),
      h('span', { class: 'list-value' }, log ? h('b', null, String(Stats.totals(log).total)) : null, h('small', null, past ? (log ? 'scored' : 'no score logged') : inDays(e.date))));
  }

  function calendarCard(st) {
    const all = Plans.eventsOf(st.plan), today = U.today();
    const ahead = all.filter(e => e.date >= today), past = all.filter(e => e.date < today).reverse();
    const count = k => ahead.filter(e => e.priority === k).length;
    // competitions, time off and extra trainings in one list, soonest first
    const rows = [
      ...ahead.map(e => ({ date: e.date, row: () => eventRow(e, st) })),
      ...(st.plan.away || []).filter(a => a.from && a.to >= today).map(a => ({ date: a.from, row: () => awayRow(a) })),
      ...(st.plan.extras || []).filter(x => x.date >= today).map(x => ({ date: x.date, row: () => extraRow(x, st) })),
    ].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    return h('section', { class: 'card flush' },
      h('div', { class: 'card-head pad row-head' },
        h('div', null, h('h3', null, 'Calendar'),
          h('p', { class: 'sub' }, ahead.length ? `${count('A')} main · ${count('B')} important · ${count('C')} training` : 'Competitions, time off and extra trainings — the plan is built around them')),
        UI.btn('+ Add', () => addSheet(), 'ghost small')),
      rows.map(x => x.row()),
      ahead.length && !count('A') ? h('p', { class: 'note pad-x' }, 'No main (A) competition ahead, so the plan runs rolling build blocks. Mark the one that matters most as A and the plan peaks for it.') : null,
      past.length ? h('details', { class: 'table-view pad-x' }, h('summary', null, `Past competitions (${past.length})`), past.map(e => eventRow(e, st))) : null,
      h('div', { class: 'legend-rows pad' }, ['A', 'B', 'C'].map(k => h('div', null, h('span', { class: 'prio prio-' + k }, k), h('span', null, h('b', null, Plans.PRIORITY[k].name + '. '), Plans.PRIORITY[k].text)))));
  }

  /** The coming weeks at a glance: phase, planned arrows and the competitions in each week. */
  function outlookCard(st, thisWeek) {
    const weeks = Array.from({ length: 12 }, (_, i) => Plans.weekPlan(U.addDays(thisWeek, i * 7), st));
    const top = Math.max(1, ...weeks.map(w => w.targets.arrows));
    return h('section', { class: 'card flush' },
      h('div', { class: 'card-head pad' }, h('h3', null, 'Season outlook'), h('p', { class: 'sub' }, 'Next 12 weeks · planned arrows per week · tap a week to open it')),
      weeks.map((w, i) => h('button', { class: 'outlook-row' + (i === offset ? ' on' : ''), type: 'button', onclick: () => { offset = i; App.render(); window.scrollTo(0, 0); } },
        h('span', { class: 'outlook-date' }, U.fmtDate(w.week)),
        h('span', { class: 'grow' },
          h('span', { class: 'outlook-top' }, h('b', null, w.phaseInfo.name), w.wave ? h('small', null, w.wave) : null,
            w.awayDays ? h('small', { class: 'outlook-away' }, w.awayDays === 1 ? `${w.awayDays} day off` : `${w.awayDays} days off`) : null,
            w.events.map(e => h('span', { class: 'prio prio-' + e.priority, title: e.name }, e.priority))),
          h('span', { class: 'outlook-bar' }, h('span', { style: { width: (w.targets.arrows / top * 100).toFixed(1) + '%' } }))),
        h('span', { class: 'outlook-value' }, U.fmt(w.targets.arrows)))));
  }

  function view() {
    const st = Store.state;
    const thisWeek = U.weekStart(U.today());
    const week = U.addDays(thisWeek, offset * 7);
    const p = Plans.weekProgress(week, st), wp = p.wp;
    const t = wp.target;
    const eventText = !t ? null
      : wp.weeksToEvent <= 0 ? `${t.name || 'Competition'} this week`
      : `${t.name || 'Competition'} in ${wp.weeksToEvent} week${wp.weeksToEvent > 1 ? 's' : ''}`;

    const days = [];
    for (let d = 0; d < 7; d++) {
      const date = U.addDays(week, d);
      const items = wp.items.filter(i => i.date === date), away = Plans.awayOn(date, st.plan);
      days.push(h('div', { class: 'plan-day' + (date === U.today() ? ' is-today' : '') + (away ? ' is-away' : '') },
        h('div', { class: 'plan-date' }, h('b', null, U.DAYS[d]), h('small', null, U.fmtDate(date))),
        h('div', { class: 'plan-items' }, away ? awayChip(away) : null, items.length ? items.map(i => itemRow(i, st)) : away ? null : h('div', { class: 'plan-rest' }, 'Rest'))));
    }
    // what gets added from the week list lands in that week: on today, or on its Monday
    const addDate = U.today() >= week && U.today() <= U.addDays(week, 6) ? U.today() : week;

    return h('div', { class: 'page' },
      UI.header('Training plan', `${wp.round.env === 'indoor' ? 'Indoor' : 'Outdoor'} · training for ${wp.round.short}`,
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Plan settings', onclick: settings }, Icon('settings'))),
      h('div', { class: 'week-nav' },
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Previous week', onclick: () => { offset--; App.render(); } }, Icon('back')),
        h('button', { class: 'week-label', type: 'button', onclick: () => { offset = 0; App.render(); } },
          h('b', null, `${U.fmtDate(week)} – ${U.fmtDate(U.addDays(week, 6))}`), h('small', null, offset === 0 ? 'This week' : offset === 1 ? 'Next week' : offset === -1 ? 'Last week' : 'Tap for this week')),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Next week', onclick: () => { offset++; App.render(); } }, Icon('next'))),
      h('section', { class: 'card phase' },
        h('div', { class: 'phase-head' }, h('h3', null, wp.phaseInfo.name), wp.wave && h('span', { class: 'tag' }, wp.wave), eventText && h('span', { class: 'tag gold' }, eventText)),
        h('p', { class: 'sub' }, wp.phaseInfo.text),
        UI.tiles(
          UI.tile('Arrows', `${U.fmt(p.arrows)} / ${U.fmt(p.targets.arrows)}`),
          UI.tile('Sessions', `${p.done} / ${p.planned}`),
          UI.tile('Strength', wp.scheme.name, wp.scheme.text, 'small-value')),
        UI.progress(p.done, p.planned),
        volumeRow(wp)),
      h('section', { class: 'card flush plan-week' }, days,
        h('div', { class: 'plan-week-foot' }, UI.btn('+ Extra training', () => extraSheet(null, addDate), 'ghost small'), UI.btn('+ Time off', () => awaySheet(null, addDate), 'ghost small'))),
      h('section', { class: 'card flush' }, h('a', { class: 'list-row', href: '#/strength' },
        h('span', { class: 'list-icon' }, Icon('dumbbell')),
        h('span', { class: 'grow' }, h('b', null, 'Strength workouts'), h('small', null, 'Choose the exercises, build your own workouts')), Icon('next'))),
      calendarCard(st),
      outlookCard(st, thisWeek));
  }

  // ---------------------------------------------------------------- workout logger

  function lastKg(exId) {
    const logs = [...Store.state.strength].sort(Stats.byDate).reverse();
    for (const g of logs) {
      const e = g.entries.find(x => x.exId === exId);
      const set = e && [...e.sets].reverse().find(x => x.done && x.kg);
      if (set) return set.kg;
    }
    return '';
  }

  function ensureWorkout(ref) {
    const st = Store.state;
    if (st.workout && st.workout.ref === ref) return st.workout;
    let def, date = U.today(), planRef = null;
    if (ref.includes(':')) {
      date = ref.split(':')[0];
      const item = Plans.weekPlan(U.weekStart(date), st).items.find(i => i.ref === ref);
      if (!item || !item.workout) return null;
      def = item.workout; planRef = ref;
      if (date > U.today()) date = U.today();
    } else {
      def = Plans.workout(ref, Plans.weekPlan(U.weekStart(date), st).scheme, st);
      if (!def || !def.exercises.length) return null;
    }
    const w = {
      ref, planRef, workoutId: def.id, title: def.title, date, startedAt: Date.now(), scheme: def.scheme.name,
      entries: def.exercises.map(e => ({
        exId: e.exId, name: e.name, cue: e.cue, muscles: e.muscles, side: !!e.side, load: !!e.load, target: targetText(e),
        sets: Array.from({ length: e.sets }, () => ({ reps: e.reps, sec: e.sec, kg: e.load ? lastKg(e.exId) : null, done: false })),
      })),
    };
    Store.update(x => { x.workout = w; });
    return Store.state.workout;
  }

  function workoutView(ref) {
    const w = ensureWorkout(ref);
    if (!w) return h('div', { class: 'page' }, UI.backHeader('Workout', null, null, '#/plan'), UI.empty('info', 'Workout not found', 'Open it again from the plan.'));
    const touch = fn => Store.update(st => fn(st.workout));
    const counter = h('span', { class: 'muted' });
    const count = () => {
      const all = w.entries.flatMap(e => e.sets);
      counter.textContent = I18n.t(`${all.filter(x => x.done).length} of ${all.length} sets done`);
    };

    const exercise = (e, ei) => {
      const list = h('div', { class: 'sets' });
      const draw = () => list.replaceChildren(
        h('div', { class: 'set head' }, h('span', null, 'Set'), h('span', null, e.sets[0].sec ? 'Seconds' : 'Reps'), h('span', null, e.load ? 'kg' : ''), h('span', null, 'Done')),
        ...e.sets.map((set, si) => {
          const row = h('div', { class: 'set' + (set.done ? ' done' : '') });
          row.append(
            h('span', { class: 'set-no' }, String(si + 1)),
            UI.input({ type: 'number', inputmode: 'numeric', min: 0, value: set.sec != null ? set.sec : set.reps, 'aria-label': 'Amount',
              oninput: ev => touch(x => { const v = +ev.target.value || 0; if (set.sec != null) x.entries[ei].sets[si].sec = v; else x.entries[ei].sets[si].reps = v; }) }),
            e.load ? UI.input({ type: 'number', inputmode: 'decimal', min: 0, step: 0.5, value: set.kg == null ? '' : set.kg, placeholder: 'kg', 'aria-label': 'Weight in kg',
              oninput: ev => touch(x => { x.entries[ei].sets[si].kg = ev.target.value === '' ? null : +ev.target.value; }) }) : h('span'),
            h('button', { class: 'check' + (set.done ? ' on' : ''), type: 'button', 'aria-pressed': set.done ? 'true' : 'false', 'aria-label': 'Set done',
              onclick: () => { touch(x => { const t = x.entries[ei].sets[si]; t.done = !t.done; }); draw(); count(); if (navigator.vibrate) navigator.vibrate(10); } }, Icon('check')));
          return row;
        }),
        h('button', { class: 'btn ghost small', type: 'button', onclick: () => { touch(x => { const sets = x.entries[ei].sets; sets.push({ ...sets[sets.length - 1], done: false }); }); draw(); count(); } }, '+ Add set'));
      draw();
      return h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', null, e.name), h('p', { class: 'sub' }, [e.target, e.muscles].filter(Boolean).join(' · '))),
        h('p', { class: 'cue' }, e.cue), list);
    };

    const finish = () => {
      const done = w.entries.flatMap(e => e.sets).filter(x => x.done).length;
      if (!done) { UI.toast('Tick at least one set first.'); return; }
      const form = { durationMin: U.clamp(Math.round((Date.now() - w.startedAt) / 60000), 5, 180), rpe: null, notes: '' };
      const sh = UI.sheet({
        title: 'Finish workout',
        body: [
          UI.field('Duration (min)', UI.input({ type: 'number', inputmode: 'numeric', min: 0, value: form.durationMin, oninput: e => form.durationMin = +e.target.value || 0 })),
          UI.field('Effort (RPE)', UI.rating(10, form.rpe, v => form.rpe = v, 'very easy', 'maximal')),
          UI.field('Notes', h('textarea', { class: 'input', rows: 2, oninput: e => form.notes = e.target.value })),
        ],
        actions: [UI.btn('Save workout', () => {
          Store.update(st => {
            const x = st.workout;
            st.strength.push({ id: U.uid(), date: x.date, workoutId: x.workoutId, title: x.title, scheme: x.scheme, durationMin: form.durationMin, rpe: form.rpe,
              notes: form.notes.trim(), planRef: x.planRef || Plans.openRef(st, x.date, 'strength'),
              entries: x.entries.map(e => ({ exId: e.exId, name: e.name, sets: e.sets })) });
            st.workout = null;
          });
          sh.close();
          UI.toast('Workout saved.');
          location.hash = '#/plan';
        }, 'primary block')],
      });
    };

    count();
    return h('div', { class: 'page' },
      UI.backHeader(w.title, `${w.scheme} · ${U.fmtDateLong(w.date)}`, null, '#/plan'),
      h('div', { class: 'end-head' }, h('h2', null, 'Exercises'), counter),
      w.entries.map(exercise),
      h('div', { class: 'controls' },
        UI.btn('Finish workout', finish, 'primary grow'),
        UI.btn('Discard', () => UI.confirm('Discard this workout?', 'The sets you ticked are not saved.', 'Discard', () => { Store.update(st => { st.workout = null; }); location.hash = '#/plan'; }, true), 'ghost danger-text')));
  }

  /** Details of a saved strength log. */
  function strengthSheet(log) {
    const sh = UI.sheet({
      title: log.title,
      body: [
        h('p', { class: 'sub' }, `${U.fmtDateLong(log.date)} · ${log.scheme || ''}`),
        UI.rows([['Duration', `${log.durationMin || '–'} min`], ['Effort (RPE)', log.rpe ? `${log.rpe} / 10` : '–'],
          ['Volume lifted', `${U.fmt(Stats.liftVolume(log))} kg`], ['Hold time', `${U.fmt(Stats.holdSeconds(log))} s`]]),
        h('ol', { class: 'blocks' }, log.entries.map(e => {
          const done = e.sets.filter(x => x.done);
          return h('li', null, h('div', { class: 'block-head' }, h('b', null, e.name), h('span', { class: 'tag' }, `${done.length} sets`)),
            h('p', null, done.map(x => x.sec != null ? `${x.sec} s` : `${x.reps}${x.kg ? ' × ' + x.kg + ' kg' : ''}`).join(' · ') || 'No sets ticked'));
        })),
        log.notes ? h('p', { class: 'notes' }, log.notes) : null,
      ],
      actions: [UI.btn('Delete', () => { sh.close(); UI.confirm('Delete this workout?', 'This cannot be undone.', 'Delete', () => { Store.update(st => { st.strength = st.strength.filter(g => g.id !== log.id); }); App.render(); }, true); }, 'ghost danger-text')],
    });
  }

  function freeWorkoutSheet() {
    const sh = UI.sheet({
      title: 'Start a strength workout',
      body: [Object.values(Plans.workoutsOf(Store.state)).filter(w => w.list.length).map(w => h('button', { class: 'plan-item', type: 'button', onclick: () => { sh.close(); location.hash = '#/workout/' + w.id; } },
        h('span', { class: 'list-icon' }, UI.icon(w.icon)), h('span', { class: 'grow' }, h('b', null, w.title), h('small', null, w.focus || `${w.list.length} exercises`)))),
        h('a', { class: 'btn ghost block', href: '#/strength', onclick: () => sh.close() }, 'Change workouts and exercises')],
    });
  }

  return { view, workoutView, strengthSheet, freeWorkoutSheet, targetText, itemSheet, itemRow, settings, eventSheet, awaySheet, extraSheet, addSheet, awayChip, inDays };
})();

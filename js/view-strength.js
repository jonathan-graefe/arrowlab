'use strict';
/* Strength workouts made one's own: change the exercises of the standard workouts, build new workouts,
   add exercises that are not in the library, and choose which workouts the plan takes in turn. */
const StrengthView = (() => {
  const { h } = U;

  const scheme = () => Plans.weekPlan(U.weekStart(U.today()), Store.state).scheme;
  const named = (e, tag = 'b') => h(tag, e.lib === false || !Plans.EX[e.exId || e.id] ? { translate: 'no' } : null, e.name);
  const change = fn => Store.update(st => fn(st.strengthPlan));
  const plain = list => list.map(x => (x.sets || x.n ? { ex: x.ex, ...(x.sets ? { sets: x.sets } : {}), ...(x.n ? { n: x.n } : {}) } : x.ex));

  // ---------------------------------------------------------------- the plan's choice of workouts

  function setInPlan(id, on) {
    const st = Store.state, all = Plans.workoutsOf(st), now = new Set(Plans.rotationOf(st));
    if (on) now.add(id); else now.delete(id);
    const next = Object.keys(all).filter(k => now.has(k));
    if (!next.length) { UI.toast('One workout stays in the plan.'); App.render(); return; }
    change(sp => { sp.rotation = next.join() === 'A,B,C' ? null : next; });
    App.render();
  }

  // ---------------------------------------------------------------- own exercises

  /** Add or edit an exercise of one's own. done(exercise) runs after saving. */
  function exerciseSheet(ex, done) {
    const isNew = !ex;
    const form = ex ? { ...ex } : { id: 'x-' + U.uid(), name: '', muscles: '', sets: 3, reps: 10, sec: null, side: false, load: false, cue: '', area: 'own' };
    let unit = form.sec ? 'sec' : 'reps', amount = form.sec || form.reps || 10;
    const save = () => {
      form.name = form.name.trim();
      if (!form.name) { UI.toast('Give the exercise a name.'); return; }
      form.sets = U.clamp(Math.round(form.sets) || 3, 1, 12);
      amount = U.clamp(Math.round(amount) || 10, 1, 600);
      form.reps = unit === 'reps' ? amount : null; form.sec = unit === 'sec' ? amount : null;
      form.muscles = (form.muscles || '').trim(); form.cue = (form.cue || '').trim();
      change(sp => { const i = sp.exercises.findIndex(e => e.id === form.id); if (i >= 0) sp.exercises[i] = form; else sp.exercises.push(form); });
      sh.close();
      if (done) done(form); else App.render();
    };
    const remove = () => UI.confirm('Delete this exercise?', 'It is taken out of every workout. Workouts you already logged keep it.', 'Delete', () => {
      change(sp => {
        sp.exercises = sp.exercises.filter(e => e.id !== form.id);
        const without = list => list.filter(x => (typeof x === 'string' ? x : x.ex) !== form.id);
        for (const w of sp.own) w.list = without(w.list);
        for (const k of Object.keys(sp.edits)) sp.edits[k].list = without(sp.edits[k].list);
      });
      sh.close(); App.render();
    }, true);
    const sh = UI.sheet({
      title: isNew ? 'New exercise' : 'Edit exercise',
      body: [
        UI.field('Name', UI.input({ type: 'text', maxlength: 60, value: form.name, placeholder: 'e.g. Cable row, kneeling', oninput: e => { form.name = e.target.value; } })),
        UI.field('What it trains', UI.input({ type: 'text', maxlength: 80, value: form.muscles, placeholder: 'e.g. Mid back', oninput: e => { form.muscles = e.target.value; } })),
        UI.field('Counted in', UI.seg([{ value: 'reps', label: 'Repetitions' }, { value: 'sec', label: 'Seconds' }], unit, v => { unit = v; })),
        h('div', { class: 'grid2' },
          UI.field('Sets', UI.input({ type: 'number', inputmode: 'numeric', min: 1, max: 12, value: form.sets, oninput: e => { form.sets = +e.target.value || 0; } })),
          UI.field('Per set', UI.input({ type: 'number', inputmode: 'numeric', min: 1, value: amount, oninput: e => { amount = +e.target.value || 0; } }))),
        UI.field(null, UI.toggle('One side at a time', !!form.side, v => { form.side = v; })),
        UI.field(null, UI.toggle('With a weight, logged in kg', !!form.load, v => { form.load = v; })),
        UI.field('Note', h('textarea', { class: 'input', rows: 2, placeholder: 'What to pay attention to', oninput: e => { form.cue = e.target.value; } }, form.cue || '')),
      ],
      actions: [isNew ? null : UI.btn('Delete', remove, 'ghost danger-text'), UI.btn('Save', save, 'primary grow')],
    });
  }

  // ---------------------------------------------------------------- one workout

  /** Sets and amount of one exercise in one workout. x is the list entry and is changed in place. */
  function amountSheet(x, e, done) {
    const form = { sets: e.sets, n: e.sec || e.reps };
    const sh = UI.sheet({
      title: e.lib ? e.name : h('span', { translate: 'no' }, e.name),
      body: [
        e.muscles ? h('p', { class: 'sub' }, e.lib ? e.muscles : h('span', { translate: 'no' }, e.muscles)) : null,
        e.cue ? h('p', { class: 'cue' }, e.lib ? e.cue : h('span', { translate: 'no' }, e.cue)) : null,
        h('div', { class: 'grid2' },
          UI.field('Sets', UI.input({ type: 'number', inputmode: 'numeric', min: 1, max: 12, value: form.sets, oninput: ev => { form.sets = +ev.target.value || 0; } })),
          UI.field(e.sec ? 'Seconds' : 'Repetitions', UI.input({ type: 'number', inputmode: 'numeric', min: 1, value: form.n, oninput: ev => { form.n = +ev.target.value || 0; } }))),
        h('p', { class: 'field-hint' }, e.lib ? 'Without amounts of your own, sets and repetitions follow the training phase: more repetitions in the base weeks, heavier and fewer later.'
          : 'These amounts apply to this workout only.'),
      ],
      actions: [
        x.sets || x.n ? UI.btn(e.lib ? 'Follow the plan' : 'Standard', () => { delete x.sets; delete x.n; sh.close(); done(); }, 'ghost') : null,
        UI.btn('Use these amounts', () => { x.sets = U.clamp(Math.round(form.sets) || e.sets, 1, 12); x.n = U.clamp(Math.round(form.n) || 1, 1, 600); sh.close(); done(); }, 'primary grow'),
      ],
    });
  }

  /** The exercise library by area, to add one to a workout. taken: ids already in the list. */
  function pickSheet(taken, add) {
    const st = Store.state, own = st.strengthPlan.exercises;
    const row = e => h('button', { type: 'button', class: 'menu-row ex-pick', disabled: taken.has(e.id), onclick: () => { sh.close(); add(e.id); } },
      h('span', { class: 'menu-label' }, h('b', Plans.EX[e.id] ? null : { translate: 'no' }, e.name), h('small', Plans.EX[e.id] ? null : { translate: 'no' }, e.muscles || '')),
      taken.has(e.id) ? Icon('check') : Icon('plus'));
    const groups = Object.entries(Plans.AREAS).map(([key, name]) => {
      const list = key === 'own' ? own : Object.values(Plans.EX).filter(e => e.area === key);
      return list.length ? [h('div', { class: 'menu-group' }, name), list.map(row)] : null;
    });
    const sh = UI.sheet({
      title: 'Add an exercise',
      body: [h('div', { class: 'menu-list' }, groups),
        h('div', { class: 'pad' }, UI.btn('New exercise of your own', () => { sh.close(); exerciseSheet(null, e => add(e.id)); }, 'ghost block'))],
    });
    sh.panel.classList.add('menu-sheet');
  }

  /** Change a workout, or build a new one (id null). */
  function editSheet(id) {
    const st = Store.state, w = id ? Plans.workoutsOf(st)[id] : null, own = !w || w.own, sc = scheme();
    const form = { title: w ? w.title : '', focus: w ? w.focus : '', list: w ? w.list.map(x => ({ ...x })) : [] };
    const box = h('div', { class: 'ex-edit' });
    const move = (i, d) => { const [x] = form.list.splice(i, 1); form.list.splice(i + d, 0, x); draw(); };
    const draw = () => {
      const rows = form.list.map((x, i) => {
        const e = Plans.resolve(x, sc);
        if (!e) return null;
        return h('div', { class: 'ex-row' },
          h('button', { class: 'row-main', type: 'button', onclick: () => amountSheet(x, e, draw) },
            h('span', { class: 'grow' }, named(e), h('small', null, PlanView.targetText(e) + (e.fixed ? ' · fixed' : '')))),
          h('button', { class: 'icon-btn flat', type: 'button', 'aria-label': 'Move up', disabled: i === 0, onclick: () => move(i, -1) }, Icon('up')),
          h('button', { class: 'icon-btn flat', type: 'button', 'aria-label': 'Move down', disabled: i === form.list.length - 1, onclick: () => move(i, 1) }, Icon('down')),
          h('button', { class: 'icon-btn flat', type: 'button', 'aria-label': 'Remove', onclick: () => { form.list.splice(i, 1); draw(); } }, Icon('close')));
      });
      box.replaceChildren(...rows.filter(Boolean), form.list.length ? '' : h('p', { class: 'muted' }, 'No exercises yet.'),
        UI.btn('+ Add exercise', () => pickSheet(new Set(form.list.map(x => x.ex)), exId => { form.list.push({ ex: exId }); draw(); }), 'ghost block'));
    };
    draw();
    const save = () => {
      if (!form.list.length) { UI.toast('Add at least one exercise.'); return; }
      const list = plain(form.list);
      let saved = id;
      change(sp => {
        if (!own) {                        // a standard workout: kept only while it differs from the standard
          if (JSON.stringify(list) === JSON.stringify(Plans.WORKOUTS[id].list)) delete sp.edits[id]; else sp.edits[id] = { list };
        } else {
          const entry = { id: id || 'w-' + U.uid(), title: form.title.trim() || I18n.t('My workout'), focus: (form.focus || '').trim(), list };
          const i = sp.own.findIndex(x => x.id === entry.id);
          if (i >= 0) sp.own[i] = entry; else sp.own.push(entry);
          saved = entry.id;
        }
      });
      sh.close(); App.render();
      if (!id) UI.toast('Workout saved. Switch on “In the plan” to have it planned.', 5000);
      return saved;
    };
    const sh = UI.sheet({
      title: !w ? 'New workout' : own ? 'Edit workout' : w.title,
      body: [
        own ? UI.field('Name', UI.input({ type: 'text', maxlength: 40, value: form.title, placeholder: 'e.g. Home, band only', oninput: e => { form.title = e.target.value; } })) : null,
        own ? UI.field('What it is for', UI.input({ type: 'text', maxlength: 100, value: form.focus || '', oninput: e => { form.focus = e.target.value; } })) : h('p', { class: 'sub' }, w.focus),
        h('p', { class: 'field-hint' }, 'Tap an exercise to set its sets and repetitions. The arrows change the order.'),
        box,
      ],
      actions: [
        w && own ? UI.btn('Delete', () => UI.confirm('Delete this workout?', 'It leaves the plan. Workouts you already logged are kept.', 'Delete', () => {
          change(sp => { sp.own = sp.own.filter(x => x.id !== id); if (sp.rotation) { sp.rotation = sp.rotation.filter(x => x !== id); if (!sp.rotation.length || sp.rotation.join() === 'A,B,C') sp.rotation = null; } });
          sh.close(); App.render();
        }, true), 'ghost danger-text') : null,
        w && !own && w.edited ? UI.btn('Standard', () => { change(sp => { delete sp.edits[id]; }); sh.close(); App.render(); UI.toast('Back to the standard exercises.'); }, 'ghost') : null,
        UI.btn('Save', save, 'primary grow'),
      ],
    });
  }

  // ---------------------------------------------------------------- page

  function view() {
    const st = Store.state, all = Plans.workoutsOf(st), rot = Plans.rotationOf(st), sc = scheme();
    const card = w => {
      const def = Plans.workout(w.id, sc, st);
      return h('section', { class: 'card flush workout-card' },
        h('div', { class: 'card-head pad' },
          h('h3', w.own ? { translate: 'no' } : null, w.title),
          h('p', { class: 'sub' }, `${def.exercises.length === 1 ? '1 exercise' : `${def.exercises.length} exercises`} · about ${def.minutes} min` + (w.own ? ' · your own' : w.edited ? ' · changed' : ''))),
        h('ol', { class: 'ex-list' }, def.exercises.map(e => h('li', null, named(e, 'span'), h('small', null, PlanView.targetText(e))))),
        h('div', { class: 'workout-foot' },
          UI.toggle('In the plan', rot.includes(w.id), v => setInPlan(w.id, v)),
          h('div', { class: 'controls' }, UI.btn('Change', () => editSheet(w.id), 'ghost small'), UI.btn('Start', () => { location.hash = '#/workout/' + w.id; }, 'ghost small'))));
    };
    const own = st.strengthPlan.exercises;
    return h('div', { class: 'page' },
      UI.backHeader('Strength workouts', 'Your exercises, your workouts', null, '#/plan'),
      h('p', { class: 'note' }, 'On your strength days the plan takes the workouts marked “In the plan” in turn. ', h('b', null, sc.name + ': '), sc.text, '.'),
      Object.values(all).map(card),
      UI.btn('+ New workout', () => editSheet(null), 'primary block'),
      h('section', { class: 'card flush' },
        h('div', { class: 'card-head pad row-head' },
          h('div', null, h('h3', null, 'Own exercises'), h('p', { class: 'sub' }, `The library has ${Object.keys(Plans.EX).length} exercises. Add what is missing.`)),
          UI.btn('+ New', () => exerciseSheet(null), 'ghost small')),
        own.map(e => h('button', { class: 'list-row', type: 'button', onclick: () => exerciseSheet(e) },
          h('span', { class: 'list-icon' }, Icon('dumbbell')),
          h('span', { class: 'grow' }, h('b', { translate: 'no' }, e.name), h('small', null, PlanView.targetText(e))), Icon('next'))),
        own.length ? null : h('p', { class: 'muted pad-x' }, 'None yet. An own exercise can be added to any workout.')));
  }

  return { view, editSheet, exerciseSheet };
})();

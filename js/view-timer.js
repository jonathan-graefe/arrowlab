'use strict';
/* Timer: competition clocks and interval programmes.
   A programme is a get-ready time, one or more timed steps, how often they repeat, and whether the
   next repeat starts by itself (intervals) or waits for a tap (ends: arrows are collected in between). */
const TimerView = (() => {
  const { h } = U;
  const tr = s => (typeof I18n !== 'undefined' ? I18n.t(s) : s);

  // step kinds: 'go' = shoot or work (green, amber from `warn` seconds before the end), 'hold' = hold or aim (amber), 'rest' = recover (blue)
  const step = (name, sec, warn = 0, kind = 'go') => ({ name, sec, warn, kind });
  const KINDS = [{ value: 'go', label: 'Shoot / work' }, { value: 'hold', label: 'Hold / aim' }, { value: 'rest', label: 'Rest' }];
  const turn = n => Array.from({ length: n }, () => [step('Archer A shoots', 20), step('Archer B shoots', 20)]).flat();

  // Times follow the World Archery rules; check the rules of your own competition and adjust a copy if they differ.
  const PRESETS = [
    { id: 'wa3', group: 'Competition', name: '3 arrows · 120 s', note: '40 s per arrow: indoor rounds and individual matches', prep: 10, steps: [step('Shoot', 120, 30)], repeat: 0, between: 'tap' },
    { id: 'wa3i', group: 'Competition', name: '3 arrows · 90 s', note: 'International WA rule, 30 s per arrow: indoor rounds and individual matches', prep: 10, steps: [step('Shoot', 90, 30)], repeat: 0, between: 'tap' },
    { id: 'wa6', group: 'Competition', name: '6 arrows · 240 s', note: '40 s per arrow: ends of six outdoors', prep: 10, steps: [step('Shoot', 240, 30)], repeat: 0, between: 'tap' },
    { id: 'wa6i', group: 'Competition', name: '6 arrows · 180 s', note: 'International WA rule, 30 s per arrow: ends of six outdoors', prep: 10, steps: [step('Shoot', 180, 30)], repeat: 0, between: 'tap' },
    { id: 'alt', group: 'Competition', name: 'Alternating · 20 s per arrow', note: 'Finals shot in turn, three arrows each', prep: 10, steps: turn(3), repeat: 0, between: 'tap' },
    { id: 'team', group: 'Competition', name: 'Team · 6 arrows in 120 s', note: 'Three archers, two arrows each', prep: 10, steps: [step('Shoot', 120, 30)], repeat: 0, between: 'tap' },
    { id: 'mixed', group: 'Competition', name: 'Mixed team · 4 arrows in 80 s', note: 'Two archers, two arrows each', prep: 10, steps: [step('Shoot', 80, 30)], repeat: 0, between: 'tap' },
    { id: 'so1', group: 'Competition', name: 'Shoot-off · 1 arrow in 40 s', note: 'Individual shoot-off; a mixed team has 40 s for two arrows', prep: 10, steps: [step('Shoot', 40, 10)], repeat: 1, between: 'tap' },
    { id: 'so3', group: 'Competition', name: 'Team shoot-off · 3 arrows in 60 s', note: 'One arrow per archer', prep: 10, steps: [step('Shoot', 60, 15)], repeat: 1, between: 'tap' },
    { id: 'rhythm', group: 'Training', name: 'Rhythm · one arrow every 30 s', note: 'Twelve arrows at a steady pace; each beep starts a shot', prep: 10, steps: [step('Shoot', 30)], repeat: 12, between: 'auto' },
    { id: 'hold', group: 'Training', name: 'Holding · 10 s hold, 20 s rest', note: 'Draw, settle into the wall and hold; let down at the beep', prep: 10, steps: [step('Draw and hold', 10, 0, 'hold'), step('Rest', 20, 0, 'rest')], repeat: 10, between: 'auto' },
    { id: 'aim', group: 'Training', name: 'Aiming · 20 s aim, 40 s rest', note: 'Hold the dot in the middle without shooting', prep: 10, steps: [step('Aim', 20, 0, 'hold'), step('Rest', 40, 0, 'rest')], repeat: 8, between: 'auto' },
    { id: 'endure', group: 'Training', name: 'Endurance · 6 arrows in 90 s, 60 s rest', note: 'Shooting under time and fatigue', prep: 10, steps: [step('Shoot', 90, 15), step('Rest', 60, 0, 'rest')], repeat: 6, between: 'auto' },
    { id: 'pressure', group: 'Training', name: 'Pressure · 3 arrows in 60 s', note: 'Half the competition time', prep: 10, steps: [step('Shoot', 60, 15)], repeat: 0, between: 'tap' },
  ];

  const cfg = () => Store.state.timers;
  /** Seconds for one end: the international WA rule gives 30 s per arrow, many national rules 40 s. Team ends keep their own time. */
  const endSeconds = (round, perEnd) => (round && round.team && round.team.size > 1 && round.endSec ? round.endSec : perEnd * (cfg().perArrow === 30 ? 30 : 40));
  const all = () => [...PRESETS, ...cfg().own.map(p => ({ ...p, group: 'My timers' }))];
  const find = id => all().find(p => p.id === id) || null;
  const unitOf = p => p.between === 'tap' ? 'End' : 'Round';
  const clock = sec => sec > 300 ? `${Math.floor(sec / 60)}:${U.pad(sec % 60)} min` : `${sec} s`;

  /** One line that says what a programme does. */
  function summary(p) {
    const steps = p.steps.length === 1
      ? clock(p.steps[0].sec) + (p.steps[0].warn ? ` · amber at ${p.steps[0].warn} s` : '')
      : (() => {   // repeated pairs such as A/B/A/B read better folded
        const names = [...new Set(p.steps.map(s => `${tr(s.name)} ${clock(s.sec)}`))];
        return names.length < p.steps.length ? `${names.join(' / ')} × ${p.steps.length / names.length}` : names.join(' → ');
      })();
    return [p.prep ? `${p.prep} s ready` : null, steps, p.repeat ? `${p.repeat} ×` : p.between === 'tap' ? 'until stopped' : 'endless'].filter(Boolean).join(' · ');
  }
  const totalSec = p => p.repeat ? (p.prep || 0) * (p.between === 'tap' ? p.repeat : 1) + p.repeat * U.sum(p.steps.map(s => s.sec)) : 0;

  // ---------------------------------------------------------------- signals

  let audio = null;
  /** n beeps. The audio context is created on the first tap (browsers only allow sound after a user action). */
  function beep(n, freq = 880, len = 0.26, gap = 0.16) {
    if (!cfg().sound) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      const t0 = audio.currentTime + 0.02;
      for (let i = 0; i < n; i++) {
        const osc = audio.createOscillator(), gain = audio.createGain(), t = t0 + i * (len + gap);
        osc.type = 'square'; osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.4, t + 0.01);
        gain.gain.setValueAtTime(0.4, t + len - 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + len);
        osc.connect(gain); gain.connect(audio.destination);
        osc.start(t); osc.stop(t + len + 0.02);
      }
    } catch (e) { /* no sound on this device */ }
  }
  const buzz = pattern => { if (cfg().vibrate && navigator.vibrate) { try { navigator.vibrate(pattern); } catch (e) { /* not allowed */ } } };
  const SIGNALS = {
    ready: () => { beep(2); buzz([120, 120, 120]); },           // two sounds: come to the line
    go: () => { beep(1); buzz(250); },                          // one sound: start
    rest: () => { beep(1, 520); buzz(120); },
    stop: () => { beep(3); buzz([200, 120, 200, 120, 200]); },  // three sounds: time is up
    warn: () => { beep(1, 1320, 0.12); buzz(80); },
    tick: () => beep(1, 1320, 0.07),
  };

  // ---------------------------------------------------------------- runner

  let open = null;                                              // only one timer runs at a time

  /** Full-screen clock for a programme. opts: { rep: first repeat number, pick: offer the programme list } */
  function run(prog, opts = {}) {
    if (open) open.close();
    let phase = 'idle', rep = opts.rep || 1, idx = 0, endsAt = 0, pausedLeft = null, shown = null, warned = false, first = true, lock = null;
    const cur = () => phase === 'prep' ? { name: 'Get ready', sec: prog.prep, kind: 'prep', warn: 0 } : prog.steps[idx];
    const running = () => phase === 'prep' || phase === 'step';
    const signal = (name, quiet) => { if (!quiet) SIGNALS[name](); };

    const count = h('div', { class: 'tr-count' }), label = h('div', { class: 'tr-label' }), digits = h('div', { class: 'tr-digits', role: 'timer' }),
      fill = h('div'), next = h('div', { class: 'tr-next' }), actions = h('div', { class: 'tr-actions' }), title = h('div', { class: 'tr-title' });
    const soundBtn = h('button', { class: 'tr-icon', type: 'button', onclick: () => { Store.update(st => { st.timers.sound = !st.timers.sound; }); drawSound(); } });
    const drawSound = () => { soundBtn.replaceChildren(Icon('bell')); soundBtn.classList.toggle('off', !cfg().sound); soundBtn.setAttribute('aria-label', tr(cfg().sound ? 'Sound is on' : 'Sound is off')); };
    const root = h('div', { class: 'timer-run idle', role: 'dialog', 'aria-modal': 'true' },
      h('div', { class: 'tr-top' }, h('button', { class: 'tr-icon', type: 'button', 'aria-label': 'Close timer', onclick: () => close() }, Icon('close')), title, soundBtn),
      h('div', { class: 'tr-main' }, count, label, digits, h('div', { class: 'tr-bar' }, fill), next),
      actions);

    const awake = async () => { try { if (navigator.wakeLock && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch (e) { /* not available */ } };
    const onVisible = () => { if (document.visibilityState === 'visible' && running()) { awake(); tick(); } };

    function enter(ph, i = 0) {
      phase = ph; idx = i; warned = false; shown = null; pausedLeft = null;
      if (running()) endsAt = Date.now() + cur().sec * 1000;
      draw(); tick();
    }
    function startRep() {
      awake();
      const prep = prog.prep > 0 && (prog.between === 'tap' || first);
      first = false;
      if (prep) { signal('ready'); enter('prep'); } else { signal(prog.steps[0].kind === 'rest' ? 'rest' : 'go'); enter('step', 0); }
    }
    /** The running step is over (or was skipped): on to the next one. */
    function advance(quiet) {
      if (phase === 'prep') { signal('go', quiet); return enter('step', 0); }
      if (phase !== 'step') return;
      if (idx + 1 < prog.steps.length) { signal(prog.steps[idx + 1].kind === 'rest' ? 'rest' : 'go', quiet); return enter('step', idx + 1); }
      if (prog.repeat && rep >= prog.repeat) { signal('stop', quiet); return enter('done'); }
      if (prog.between === 'tap') { signal('stop', quiet); return enter('wait'); }
      rep++; signal(prog.steps[0].kind === 'rest' ? 'rest' : 'go', quiet); enter('step', 0);
    }

    function tick() {
      if (!running() || pausedLeft != null) return;
      let left = endsAt - Date.now(), guard = 0;
      while (left <= 0 && running() && guard++ < 1000) {         // also catches up after the screen was off
        const over = -left;
        advance(over > 1500);
        if (running()) { endsAt -= over; left = endsAt - Date.now(); }
      }
      if (!running()) return;
      const st = cur(), sec = Math.max(0, Math.ceil(left / 1000));
      if (sec !== shown) {
        shown = sec;
        digits.textContent = st.sec > 300 ? `${Math.floor(sec / 60)}:${U.pad(sec % 60)}` : String(sec);
        const warn = st.kind === 'go' && st.warn > 0 && sec <= st.warn;
        root.className = 'timer-run ' + (warn ? 'warn' : st.kind);
        if (warn && !warned) { warned = true; if (cfg().warnBeep) signal('warn'); }
        if (cfg().countdown && sec >= 1 && sec <= 5 && st.sec >= 10) signal('tick');
      }
      fill.style.width = U.clamp(100 * (1 - left / (st.sec * 1000)), 0, 100).toFixed(1) + '%';
    }

    const big = (text, icon, fn, cls = '') => h('button', { class: 'tr-btn ' + cls, type: 'button', onclick: fn }, icon ? Icon(icon) : null, h('span', null, text));
    function draw() {
      const unit = unitOf(prog), of = prog.repeat > 1 ? ` / ${prog.repeat}` : '';
      title.replaceChildren(document.createTextNode(tr(prog.name)));
      count.textContent = prog.repeat === 1 ? '' : `${tr(unit)} ${rep}${of}`;
      if (phase === 'idle') {
        root.className = 'timer-run idle';
        label.textContent = tr(prog.note || '');
        digits.textContent = prog.steps[0].sec > 300 ? `${Math.floor(prog.steps[0].sec / 60)}:${U.pad(prog.steps[0].sec % 60)}` : String(prog.steps[0].sec);
        next.textContent = tr(summary(prog));
        fill.style.width = '0%';
        actions.replaceChildren(
          big('Start', 'play', startRep, 'primary'),
          opts.pick ? big('Other timer', 'timer', () => { close(); pickSheet(opts); }) : big('Adjust', 'settings', () => { close(); edit(prog); }));
      } else if (running()) {
        const st = cur(), after = phase === 'prep' ? prog.steps[0] : prog.steps[idx + 1];
        label.textContent = tr(st.name);
        next.textContent = after ? `${tr('Next')}: ${tr(after.name)} · ${clock(after.sec)}` : '';
        const paused = pausedLeft != null;
        actions.replaceChildren(
          big(paused ? 'Resume' : 'Pause', paused ? 'play' : 'pause', () => {
            if (pausedLeft == null) pausedLeft = endsAt - Date.now(); else { endsAt = Date.now() + pausedLeft; pausedLeft = null; }
            root.classList.toggle('paused', pausedLeft != null); draw(); tick();
          }),
          big(phase === 'step' && idx + 1 >= prog.steps.length && prog.between === 'tap' ? 'All shot' : 'Skip', 'skip', () => { pausedLeft = null; advance(false); }),
          big('Stop', 'stop', () => enter('idle')));
      } else if (phase === 'wait') {
        root.className = 'timer-run stop';
        label.textContent = tr('Time is up');
        digits.textContent = '0';
        fill.style.width = '100%';
        next.textContent = '';
        actions.replaceChildren(big(`Start ${unit.toLowerCase()} ${rep + 1}`, 'play', () => { rep++; startRep(); }, 'primary'), big('Close', 'close', () => close()));
      } else {
        root.className = 'timer-run stop';
        label.textContent = tr('Finished');
        digits.textContent = '0';
        fill.style.width = '100%';
        next.textContent = '';
        actions.replaceChildren(big('Again', 'play', () => { rep = opts.rep || 1; first = true; startRep(); }, 'primary'), big('Close', 'close', () => close()));
        if (lock) { lock.release().catch(() => {}); }
      }
    }

    const iv = setInterval(tick, 100);
    function close() {
      clearInterval(iv);
      document.removeEventListener('visibilitychange', onVisible);
      if (lock) lock.release().catch(() => {});
      root.remove();
      document.body.classList.remove('timer-open');
      open = null;
    }
    document.addEventListener('visibilitychange', onVisible);
    document.body.append(root);
    document.body.classList.add('timer-open');
    open = { close };
    drawSound(); draw();
    return open;
  }

  /** Choose a programme from all of them, then run it. */
  function pickSheet(opts = {}) {
    const groups = {};
    all().forEach(p => { (groups[p.group] = groups[p.group] || []).push(p); });
    const sh = UI.sheet({
      title: 'Choose a timer',
      body: Object.entries(groups).map(([g, list]) => h('div', { class: 'stack tight' }, h('h4', { class: 'list-title' }, g),
        list.map(p => h('button', { class: 'pick-row', type: 'button', onclick: () => {
          sh.close();
          if (opts.remember) Store.update(st => { st.timers.scoring = p.id; });
          run(p, opts);
        } }, h('b', { translate: p.group === 'My timers' ? 'no' : null }, p.name), h('small', null, summary(p)))))),
    });
  }

  /** Clock for the end being shot in a scoring session: the time the round's rules give, or the timer chosen last time. */
  function forSession(a) {
    const sp = Rounds.endSpec(a, a.cur), r = Rounds.ROUNDS[a.roundId] || {};
    const sec = endSeconds(r, sp.perEnd);
    const chosen = cfg().scoring && find(cfg().scoring);
    const prog = chosen || { id: 'round', name: `${sp.perEnd === 1 ? '1 arrow' : `${sp.perEnd} arrows`} · ${sec} s`, note: 'Time for one end of this round', prep: 10, steps: [step('Shoot', sec, sec > 60 ? 30 : Math.round(sec / 4))], repeat: 0, between: 'tap' };
    run(prog, { rep: a.cur + 1, pick: true, remember: true });
  }

  // ---------------------------------------------------------------- editor

  /** Edit one of your own timers, or a copy of a built-in one. */
  function edit(source) {
    const own = cfg().own.some(p => p.id === source.id);
    const form = JSON.parse(JSON.stringify({ id: own ? source.id : U.uid(), name: own ? source.name : source.id === 'new' ? '' : source.name, note: source.note || '', prep: source.prep, steps: source.steps, repeat: source.repeat, between: source.between }));
    const stepsBox = h('div', { class: 'stack tight' }), total = h('p', { class: 'field-hint' });
    const num = (value, fn, max = 3600, label) => UI.input({ type: 'number', inputmode: 'numeric', min: 0, max, value, 'aria-label': label, oninput: e => { fn(U.clamp(Math.round(+e.target.value) || 0, 0, max)); drawTotal(); } });
    const drawTotal = () => { const t = totalSec(form); total.textContent = t ? `${tr('Total')}: ${Math.floor(t / 60)}:${U.pad(t % 60)} min` : tr('Runs until you stop it.'); };
    const drawSteps = () => {
      stepsBox.replaceChildren(...form.steps.map((s, i) => h('div', { class: 'step-row' },
        h('div', { class: 'step-head' },
          UI.input({ type: 'text', maxlength: 30, value: s.name, placeholder: 'Name of the step', 'aria-label': `Step ${i + 1}: name`, oninput: e => { s.name = e.target.value; } }),
          form.steps.length > 1 ? h('button', { class: 'icon-btn flat', type: 'button', 'aria-label': `Remove step ${i + 1}`, onclick: () => { form.steps.splice(i, 1); drawSteps(); } }, Icon('trash')) : null),
        h('div', { class: 'grid3' },
          UI.field('Seconds', num(s.sec, v => { s.sec = Math.max(1, v); })),
          UI.field('Amber from', num(s.warn, v => { s.warn = v; }, 600)),
          UI.field('Colour', UI.select(KINDS, s.kind, v => { s.kind = v; }))))));
      drawTotal();
    };
    drawSteps();
    const sh = UI.sheet({
      title: own ? 'Edit timer' : 'New timer',
      body: [
        UI.field('Name', UI.input({ type: 'text', maxlength: 40, value: form.name, placeholder: 'e.g. Finals practice', oninput: e => { form.name = e.target.value; } })),
        UI.field('Get ready (s)', num(form.prep, v => { form.prep = v; }, 120), 'Two beeps start it, one beep starts the first step. 0 = start at once.'),
        h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Steps'), stepsBox,
          UI.btn('+ Add step', () => { form.steps.push(step(form.steps.length % 2 ? 'Rest' : 'Shoot', 30, 0, form.steps.length % 2 ? 'rest' : 'go')); drawSteps(); }, 'ghost small'),
          h('span', { class: 'field-hint' }, '“Amber from” turns a green step amber for its last seconds, like the 30-second light. 0 = off.')),
        UI.field('Repeats', num(form.repeat, v => { form.repeat = v; }, 200), '0 = until you stop it.'),
        UI.field('After each repeat', UI.seg([{ value: 'tap', label: 'Wait for a tap' }, { value: 'auto', label: 'Continue by itself' }], form.between, v => { form.between = v; drawTotal(); }),
          'Waiting suits ends, where arrows are collected. Continuing suits intervals.'),
        total,
      ],
      actions: [
        own ? UI.btn('Delete', () => UI.confirm('Delete this timer?', 'Built-in timers stay.', 'Delete', () => { Store.update(st => { st.timers.own = st.timers.own.filter(p => p.id !== form.id); }); sh.close(); App.render(); }, true), 'ghost danger-text') : null,
        UI.btn('Save', () => {
          form.name = form.name.trim() || 'My timer';
          form.steps.forEach((s, i) => { s.name = s.name.trim() || `Step ${i + 1}`; s.warn = Math.min(s.warn, s.sec - 1); });
          Store.update(st => { const k = st.timers.own.findIndex(p => p.id === form.id); if (k >= 0) st.timers.own[k] = form; else st.timers.own.push(form); });
          sh.close(); App.render();
        }, 'primary grow'),
      ],
    });
  }

  // ---------------------------------------------------------------- page

  function view() {
    const row = p => h('div', { class: 'list-row timer-row' },
      h('button', { class: 'row-main', type: 'button', onclick: () => run(p) },
        h('span', { class: 'list-icon' }, Icon(p.between === 'tap' ? 'timer' : 'pulse')),
        h('span', { class: 'grow' }, h('b', { translate: p.group === 'My timers' ? 'no' : null }, p.name), h('small', null, summary(p)))),
      h('button', { class: 'icon-btn flat', type: 'button', 'aria-label': p.group === 'My timers' ? 'Edit timer' : 'Adjust a copy of this timer', onclick: () => edit(p) }, Icon(p.group === 'My timers' ? 'edit' : 'settings')));
    const section = (title, list, hint) => !list.length ? null : h('section', { class: 'card flush' },
      h('div', { class: 'card-head pad' }, h('h3', null, title), hint && h('p', { class: 'sub' }, hint)), list.map(row));
    const set = key => v => Store.update(st => { st.timers[key] = v; });
    return h('div', { class: 'page' },
      UI.backHeader('Timer', 'Competition clocks and interval training', UI.btn('New', () => edit({ id: 'new', name: '', prep: 10, steps: [step('Shoot', 30)], repeat: 10, between: 'auto' }), 'primary small'), '#/home'),
      section('My timers', all().filter(p => p.group === 'My timers')),
      section('Competition', PRESETS.filter(p => p.group === 'Competition'), 'Two beeps: to the line. One beep: shoot. Three beeps: time is up.'),
      section('Training', PRESETS.filter(p => p.group === 'Training'), 'Intervals run by themselves; adjust a copy to make your own.'),
      h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', null, 'Time per arrow'), h('p', { class: 'sub' }, 'For the clock offered while scoring and the times in the training plan')),
        UI.seg([{ value: 40, label: '40 s per arrow' }, { value: 30, label: '30 s per arrow' }], cfg().perArrow === 30 ? 30 : 40,
          v => { Store.update(st => { st.timers.perArrow = v; st.timers.scoring = null; }); App.render(); }),
        h('p', { class: 'field-hint' }, cfg().perArrow === 30
          ? 'International WA rule: 90 s for an end of three arrows, 180 s for six. Team and mixed team ends keep their own times.'
          : '120 s for an end of three arrows, 240 s for six. Team and mixed team ends keep their own times.')),
      h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', null, 'Signals')),
        h('div', { class: 'stack tight' },
          UI.toggle('Sound', cfg().sound, set('sound')),
          UI.toggle('Vibration', cfg().vibrate, set('vibrate')),
          UI.toggle('Beep when the amber phase starts', cfg().warnBeep, set('warnBeep')),
          UI.toggle('Count down the last 5 seconds', cfg().countdown, set('countdown'))),
        h('p', { class: 'field-hint' }, 'The screen stays on while a timer runs. If the phone is locked or the app is in the background, the clock keeps the right time but beeps can be late.')));
  }

  return { view, run, edit, forSession, pickSheet, summary, endSeconds, PRESETS };
})();

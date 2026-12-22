'use strict';
/* Home: what is open, today's training and task, the week so far, progress towards the two goals. */
const HomeView = (() => {
  const { h } = U;

  function goalCard(st, roundId) {
    const g = Stats.goalStatus(st, roundId), r = g.round;
    const floor = g.goal - Math.round(r.max * 0.06);            // the bar covers the last 6% of the round below the goal
    const pb = g.pb ? g.pb.total : null;
    const pos = v => U.clamp((v - floor) / (g.goal - floor), 0, 1) * 100;
    const recent = Stats.rounds(st, roundId).slice(-12).map(s => Stats.totals(s).total);
    return h('a', { class: 'card goal-card', href: '#/stats' },
      h('div', { class: 'goal-top' }, h('span', { class: 'tile-label' }, r.short), Charts.spark(recent)),
      h('div', { class: 'goal-value' }, pb != null ? String(pb) : '–', h('span', null, ` / ${g.goal}`)),
      h('div', { class: 'meter', role: 'img', 'aria-label': pb != null ? `Personal best ${pb} of goal ${g.goal}` : 'No round yet' },
        pb != null ? h('div', { class: 'meter-fill' + (pb >= g.goal ? ' full' : ''), style: { width: pos(pb) + '%' } }) : null,
        isFinite(g.avg5) ? h('div', { class: 'meter-mark', style: { left: pos(g.avg5) + '%' }, title: 'Last-5 average' }) : null),
      h('div', { class: 'meter-scale' }, h('span', null, String(floor)), h('span', null, String(g.goal))),
      h('div', { class: 'goal-rows' },
        h('div', null, h('span', null, 'Best'), h('b', null, pb != null ? `${pb} · ${U.fmtDate(g.pb.date)}` : 'no round yet')),
        h('div', null, h('span', null, 'Last-5 average (marker)'), h('b', null, U.fmt(g.avg5, 1))),
        h('div', null, h('span', null, 'Precision now / needed'), h('b', null, `${U.fmt(g.haveMrad, 2)} / ${U.fmt(g.needMrad, 2)} mrad`))));
  }

  /** One small thing for today, with what in the data speaks for it. */
  function taskCard(st) {
    const t = Daily.of(st), late = Daily.lately(st), fixed = !!Store.viewing;
    return h('section', { class: 'card task-card' + (t.done ? ' done' : '') },
      h('div', { class: 'card-head row-head' },
        h('div', null, h('p', { class: 'eyebrow' }, 'Task of the day'), h('h3', null, t.title)),
        h('button', { class: 'check big' + (t.done ? ' on' : ''), type: 'button', disabled: fixed, 'aria-pressed': t.done ? 'true' : 'false', 'aria-label': t.done ? 'Done. Tap to undo' : 'Mark as done',
          onclick: () => { Daily.setDone(t.date, !t.done); if (navigator.vibrate) navigator.vibrate(10); App.render(); } }, Icon('check'))),
      h('p', { class: 'body-text' }, t.text),
      t.why ? h('p', { class: 'task-why' }, t.why) : null,
      h('div', { class: 'task-foot' },
        h('span', { class: 'muted small' }, late.done ? `Done on ${late.done} of the last ${late.days} days` : ''),
        t.done || fixed || t.choices < 2 ? null : h('button', { class: 'link', type: 'button', onclick: () => { Daily.another(t.date); App.render(); } }, 'Another task')));
  }

  function openBanner(st) {
    const open = ScoreView.openRounds(st);
    if (!open.length) return null;
    const one = open.length === 1;
    return h('button', { class: 'banner', type: 'button', onclick: () => (one ? ScoreView.resume(open[0].id) : ScoreView.chooseOpen()) },
      h('b', null, one ? 'Round in progress' : `${open.length} rounds in progress`),
      h('span', null, one ? `${Rounds.ROUNDS[open[0].roundId].short} · ${Stats.totals(open[0]).n} arrows entered — tap to continue` : 'Tap to choose one and continue'));
  }

  function view() {
    const st = Store.state, today = U.today();
    const sk = Stats.streaks(st);
    const p = Plans.weekProgress(U.weekStart(today), st), week = p.wp;
    const todays = week.items.filter(i => i.date === today), away = Plans.awayOn(today, st.plan);
    const upcoming = [...week.items, ...Plans.weekPlan(U.addDays(week.week, 7), st).items].find(i => i.date > today);
    const nextEvent = Plans.eventsOf(st.plan).find(e => e.date >= today);
    const hasData = st.sessions.length || st.strength.length;
    const recent = [...st.sessions].sort(Stats.byDate).reverse().slice(0, 3);
    const goals = Rounds.goalRounds(st.profile);
    const order = st.plan.focus === 'indoor' ? [goals.indoor, goals.outdoor] : [goals.outdoor, goals.indoor];
    const rows = [['Arrows', p.arrows, p.targets.arrows], ['Shooting sessions', p.shoot, p.targets.shoot], ['Strength sessions', p.strength, p.targets.strength]].filter(r => r[2] > 0);

    return h('div', { class: 'page' },
      UI.header(st.profile.name ? `Hi ${st.profile.name}` : 'ArrowLab', U.fmtDateLong(today), Store.viewing ? null : UI.profileLink()),

      openBanner(st),
      st.workout ? h('a', { class: 'banner', href: '#/workout/' + st.workout.ref }, h('b', null, 'Workout in progress'), h('span', null, `${st.workout.title} — tap to continue`)) : null,

      !hasData ? h('section', { class: 'card onboarding' },
        h('h3', null, `Welcome — let’s get you to ${st.profile.goalOutdoor} and ${st.profile.goalIndoor}`),
        h('p', { class: 'sub' }, 'Score your first round, or load a few months of example data to see what the statistics and plans look like. Example data can be removed again with one tap.'),
        h('div', { class: 'controls' },
          UI.btn('Load example data', () => { Demo.load(); App.render(); UI.toast('Example data loaded — remove it under Profile → Data.'); }, 'primary grow'),
          UI.btn('Set up profile', () => { location.hash = '#/me'; }, 'ghost'))) : null,

      h('section', { class: 'card flush' },
        h('div', { class: 'card-head pad row-head' },
          h('div', null, h('h3', null, 'Today'), h('p', { class: 'sub' }, `${week.phaseInfo.name}${week.wave ? ' · ' + week.wave : ''}`)),
          Store.viewing ? null : h('a', { class: 'icon-btn flat', href: '#/timer', 'aria-label': 'Timer' }, Icon('timer'))),
        away ? h('div', { class: 'pad-x' }, PlanView.awayChip(away)) : null,
        todays.length ? todays.map(i => PlanView.itemRow(i, st))
          : h('div', { class: 'plan-rest pad' }, away ? null : 'Rest day. ', upcoming ? `Next: ${upcoming.title} on ${U.DAYS_LONG[U.weekday(upcoming.date)]}.` : ''),
        nextEvent ? h('a', { class: 'next-event', href: '#/plan' }, h('span', { class: 'prio prio-' + nextEvent.priority }, nextEvent.priority),
          h('span', { class: 'grow' }, h('b', null, nextEvent.name || 'Competition'), ` · ${U.fmtDate(nextEvent.date)} · ${PlanView.inDays(nextEvent.date)}`)) : null,
        Store.viewing ? null : h('div', { class: 'home-actions pad' },
          UI.btn('Score a round', () => ScoreView.begin(), 'primary'),
          UI.btn('Log arrows', () => ScoreView.logPractice(), 'ghost'),
          UI.btn('Workout', () => PlanView.freeWorkoutSheet(), 'ghost'))),

      taskCard(st),

      h('a', { class: 'card', href: '#/plan' },
        h('div', { class: 'card-head row-head' },
          h('div', null, h('h3', null, 'This week'), h('p', { class: 'sub' }, !p.planned ? 'Nothing planned' : p.complete ? 'All planned sessions done' : `${p.done} of ${p.planned} planned sessions done`)),
          sk.week > 1 ? h('span', { class: 'streak', title: 'Weeks in a row with 3+ training days' }, h('b', null, String(sk.week)), ' wk in a row') : null),
        h('div', { class: 'quests' }, rows.length ? rows.map(([name, value, target]) => h('div', { class: 'quest' },
          h('div', { class: 'quest-top' }, h('span', null, name), h('b', null, `${U.fmt(value)} / ${U.fmt(target)}`)),
          UI.progress(value, target))) : h('p', { class: 'muted' }, 'No sessions planned this week. Pick your training days in the plan settings.'))),

      h('div', { class: 'goal-grid' }, order.map(id => goalCard(st, id))),

      Store.viewing ? null : ShareView.homeCard(),

      recent.length ? h('section', { class: 'card flush' },
        h('div', { class: 'card-head pad row-head' }, h('h3', null, 'Latest sessions'), h('a', { class: 'link', href: '#/archive' }, 'Archive')),
        recent.map(ScoreView.sessionRow)) : null,

      Store.viewing ? null : MeView.installHint());
  }

  return { view };
})();

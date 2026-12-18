'use strict';
/* Home: today's training, weekly quests, progress towards the two goals, level. */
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

  function view() {
    const st = Store.state, today = U.today();
    const xp = Rewards.xp(st), lv = Rewards.level(xp.total);
    const sk = Stats.streaks(st), q = Rewards.quests(st);
    const week = Plans.weekPlan(U.weekStart(today), st);
    const todays = week.items.filter(i => i.date === today), away = Plans.awayOn(today, st.plan);
    const upcoming = [...week.items, ...Plans.weekPlan(U.addDays(week.week, 7), st).items].find(i => i.date > today);
    const nextEvent = Plans.eventsOf(st.plan).find(e => e.date >= today);
    const hasData = st.sessions.length || st.strength.length;
    const recent = [...st.sessions].sort(Stats.byDate).reverse().slice(0, 3);
    const goals = Rounds.goalRounds(st.profile);
    const order = st.plan.focus === 'indoor' ? [goals.indoor, goals.outdoor] : [goals.outdoor, goals.indoor];

    return h('div', { class: 'page' },
      UI.header(st.profile.name ? `Hi ${st.profile.name}` : 'ArrowLab', U.fmtDateLong(today),
        h('a', { class: 'level-chip', href: '#/me', 'aria-label': `Level ${lv.level}, ${lv.title}` }, `Level ${lv.level}`)),

      st.active ? h('a', { class: 'banner', href: '#/score' }, h('b', null, 'Round in progress'), h('span', null, `${Stats.totals(st.active).n} arrows entered — tap to continue`)) : null,
      st.workout ? h('a', { class: 'banner', href: '#/workout/' + st.workout.ref }, h('b', null, 'Workout in progress'), h('span', null, `${st.workout.title} — tap to continue`)) : null,

      !hasData ? h('section', { class: 'card onboarding' },
        h('h3', null, `Welcome — let’s get you to ${st.profile.goalOutdoor} and ${st.profile.goalIndoor}`),
        h('p', { class: 'sub' }, 'Score your first round, or load a few months of example data to see what the statistics, plans and rewards look like. Example data can be removed again with one tap.'),
        h('div', { class: 'controls' },
          UI.btn('Load example data', () => { Demo.load(); App.render(); UI.toast('Example data loaded — remove it under Me → Data.'); }, 'primary grow'),
          UI.btn('Set up profile', () => { location.hash = '#/me'; }, 'ghost'))) : null,

      h('section', { class: 'card flush' },
        h('div', { class: 'card-head pad' }, h('h3', null, 'Today'), h('p', { class: 'sub' }, `${week.phaseInfo.name}${week.wave ? ' · ' + week.wave : ''}`)),
        away ? h('div', { class: 'pad-x' }, PlanView.awayChip(away)) : null,
        todays.length ? todays.map(i => PlanView.itemRow(i, st))
          : h('div', { class: 'plan-rest pad' }, away ? null : 'Rest day. ', upcoming ? `Next: ${upcoming.title} on ${U.DAYS_LONG[U.weekday(upcoming.date)]}.` : ''),
        nextEvent ? h('a', { class: 'next-event', href: '#/plan' }, h('span', { class: 'prio prio-' + nextEvent.priority }, nextEvent.priority),
          h('span', { class: 'grow' }, h('b', null, nextEvent.name || 'Competition'), ` · ${U.fmtDate(nextEvent.date)} · ${PlanView.inDays(nextEvent.date)}`)) : null,
        h('div', { class: 'home-actions pad' },
          UI.btn('Score a round', () => ScoreView.begin(), 'primary'),
          UI.btn('Log arrows', () => ScoreView.logPractice(), 'ghost'),
          UI.btn('Workout', () => PlanView.freeWorkoutSheet(), 'ghost'),
          h('a', { class: 'btn ghost with-icon', href: '#/timer' }, Icon('timer'), 'Timer'))),

      h('section', { class: 'card' },
        h('div', { class: 'card-head row-head' }, h('div', null, h('h3', null, 'This week'), h('p', { class: 'sub' }, q.complete ? 'All planned sessions done — plan week complete' : `Finish every planned session for +${Rewards.XP.planWeek} XP`)),
          h('span', { class: 'streak', title: 'Weeks in a row with 3+ training days' }, h('b', null, String(sk.week)), ' wk in a row')),
        h('div', { class: 'quests' }, q.list.length ? q.list.map(x => h('div', { class: 'quest' },
          h('div', { class: 'quest-top' }, h('span', null, x.name), h('b', null, `${U.fmt(x.value)} / ${U.fmt(x.target)}`)),
          UI.progress(x.value, x.target))) : h('p', { class: 'muted' }, 'No sessions planned this week. Pick your training days in the plan settings.'))),

      h('div', { class: 'goal-grid' }, order.map(id => goalCard(st, id))),

      Store.viewing ? null : ShareView.homeCard(),

      h('a', { class: 'card level-card', href: '#/me' },
        h('div', { class: 'level-badge' }, String(lv.level)),
        h('div', { class: 'grow' },
          h('div', { class: 'level-top' }, h('b', null, lv.title), h('span', null, `${U.fmt(xp.total)} XP`)),
          UI.progress(lv.into, lv.span, 'gold'),
          h('small', null, `${U.fmt(lv.toNext)} XP to level ${lv.level + 1}`))),

      recent.length ? h('section', { class: 'card flush' },
        h('div', { class: 'card-head pad row-head' }, h('h3', null, 'Latest sessions'), h('a', { class: 'link', href: '#/stats' }, 'Statistics')),
        recent.map(ScoreView.sessionRow)) : null);
  }

  return { view };
})();

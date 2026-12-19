'use strict';
/* Reward system: XP and levels, badges, weekly quests. Derived from the logs, so it
   always matches the data (deleting a session takes its XP with it). */
const Rewards = (() => {

  const TITLES = [[1, 'Rookie'], [3, 'Club Archer'], [5, 'Tournament Shooter'], [8, 'Gold Hunter'], [12, 'X-Ring Regular'],
    [16, 'Podium Contender'], [20, 'Master'], [25, 'Grand Master'], [30, 'Legend']];
  const xpForLevel = L => 150 * L * (L - 1);
  const levelOf = xp => Math.floor((1 + Math.sqrt(1 + 4 * xp / 150)) / 2);

  const XP = { arrow: 1, session: 40, planned: 20, fullRound: 100, pb: 250, strength: 40, set: 2, planWeek: 150, competition: 60 };

  /** XP per log, plus a ledger of where it came from. */
  function xp(state) {
    let total = 0;
    const perLog = {}, ledger = { Arrows: 0, Sessions: 0, 'On plan': 0, 'Full rounds': 0, 'Personal bests': 0, Strength: 0, 'Plan weeks': 0, Competitions: 0 };
    const add = (id, key, v) => { total += v; ledger[key] += v; if (id) perLog[id] = (perLog[id] || 0) + v; };
    const bestSoFar = {};
    for (const s of [...state.sessions].sort(Stats.byDate)) {
      add(s.id, 'Arrows', Stats.arrowCount(s) * XP.arrow);
      add(s.id, 'Sessions', XP.session);
      if (s.planRef) add(s.id, 'On plan', XP.planned);
      if (s.competition) add(s.id, 'Competitions', XP.competition);
      if (s.kind === 'score' && Rounds.ROUNDS[s.roundId] && Rounds.ROUNDS[s.roundId].full) {
        const t = Stats.totals(s);
        if (t.complete) {
          add(s.id, 'Full rounds', XP.fullRound);
          if (bestSoFar[s.roundId] == null || t.total > bestSoFar[s.roundId]) {
            if (bestSoFar[s.roundId] != null) add(s.id, 'Personal bests', XP.pb);
            bestSoFar[s.roundId] = t.total;
          }
        }
      }
    }
    for (const g of state.strength) {
      add(g.id, 'Strength', XP.strength + XP.set * U.sum(g.entries.map(e => e.sets.filter(x => x.done).length)));
      if (g.planRef) add(g.id, 'On plan', XP.planned);
    }
    add(null, 'Plan weeks', XP.planWeek * Object.keys(state.planWeeks || {}).length);
    return { total, perLog, ledger };
  }

  function level(total) {
    const L = Math.max(1, levelOf(total));
    const base = xpForLevel(L), next = xpForLevel(L + 1);
    let title = TITLES[0][1];
    for (const [min, name] of TITLES) if (L >= min) title = name;
    return { level: L, title, into: total - base, span: next - base, toNext: next - total, progress: (total - base) / (next - base) };
  }

  // ---------------------------------------------------------------- badges

  function context(state) {
    const life = Stats.lifetime(state);
    const scored = state.sessions.filter(s => s.kind === 'score');
    const rounds720 = Stats.rounds(state, 'wa720_50'), rounds18 = Stats.rounds(state, 'wa18_60');
    const tot = list => list.map(s => Stats.totals(s));
    const t720 = tot(rounds720), t18 = tot(rounds18);
    const goals = Rounds.goalRounds(state.profile);
    const rOut = Rounds.ROUNDS[goals.outdoor], rIn = Rounds.ROUNDS[goals.indoor];
    const bestOf = id => Math.max(0, ...tot(Stats.rounds(state, id)).map(t => t.total));
    // a perfect end is an end of the usual length: six-arrow ends on two indoor faces count as two ends of three
    const bestEnd = (faceId, n) => Math.max(0, ...scored.filter(s => s.faceId === faceId)
      .flatMap(s => Stats.standard(s).ends.filter(e => e.length === n).map(e => U.sum(e.map(a => a.s)))));
    let bestMrad = Infinity;
    for (const s of scored) bestMrad = Math.min(bestMrad, Stats.bestMrad(s, 30));
    // single-distance rounds only: in a WA 1440 the short distances always score higher than the long ones
    const full = scored.filter(s => Rounds.ROUNDS[s.roundId] && Rounds.ROUNDS[s.roundId].full && !Stats.staged(s) && Stats.totals(s).complete);
    return {
      arrows: life.arrows, tonnes: life.tonnes, strength: life.strength,
      rOut, rIn, bestOut: bestOf(rOut.id), bestIn: bestOf(rIn.id),
      vegas: scored.some(s => s.faceId === 'vegas40') || rIn.face === 'vegas40', bestVegas300: bestOf('vegas300'),
      bestX: Math.max(0, ...t720.map(t => t.xs)),
      end60: bestEnd('wa80_6', 6), end30: bestEnd('wa40_c', 3),
      clean: rounds720.some(s => Stats.flat(s).every(a => a.s >= 9)) ? 1 : 0,
      tens18: Math.max(0, ...t18.map(t => t.tens)),
      strongFinish: full.some(s => { const t = Stats.totals(s); return t.secondHalf - t.firstHalf >= 4; }) ? 1 : 0,
      weekStreak: Stats.streaks(state).bestWeek,
      planWeeks: Object.keys(state.planWeeks || {}).length,
      competitions: state.sessions.filter(s => s.competition).length,
      mrad: bestMrad,
      goalOut: state.profile.goalOutdoor, goalIn: state.profile.goalIndoor,
    };
  }

  function definitions(c) {
    const B = [];
    const add = (id, group, icon, name, desc, value, target, opts = {}) => B.push({ id, group, icon, name, desc, value, target, ...opts });
    [[1000, 'First thousand'], [5000, 'Five thousand'], [10000, 'Ten-thousand club'], [25000, 'Quiver emptier'], [50000, 'Fifty thousand']]
      .forEach(([n, name]) => add('arrows' + n, 'Volume', 'arrows', name, `${U.fmt(n)} arrows shot`, c.arrows, n));
    [[50, 'Pulled a lorry'], [250, 'Freight train'], [1000, 'Kiloton']]
      .forEach(([n, name]) => add('tonnes' + n, 'Volume', 'dumbbell', name, `${n} t of draw weight pulled`, c.tonnes, n, { digits: 1, unit: ' t' }));

    // score badges follow the two goal rounds: a few steps on the way, then the goal itself
    const ladder = (r, best, goal, word) => [...new Set([...(r.ladder || []), goal])].filter(n => n > 0 && n <= r.max).sort((a, b) => a - b)
      .forEach(n => add(`${r.badgeKey || r.id}_${n}`, r.short, n === goal ? 'trophy' : 'target', n === goal ? `Goal reached: ${n}` : `${word} ${n}`,
        `${n} or more in a ${r.short} round`, best, n, { score: true }));
    ladder(c.rOut, c.bestOut, c.goalOut, 'Outdoor');
    ladder(c.rIn, c.bestIn, c.goalIn, 'Indoor');

    add('end60', 'Skill', 'star', 'Perfect end outdoors', 'A 60 at 50 m', c.end60, 60, { score: true });
    add('end30', 'Skill', 'star', 'Perfect end indoors', 'A 30 at 18 m (three inner tens)', c.end30, 30, { score: true });
    add('x30', 'Skill', 'medal', 'X hunter', '30 X in a WA 720', c.bestX, 30, { score: true });
    add('clean', 'Skill', 'target', 'Nothing but gold', 'A WA 720 without a single arrow below 9', c.clean, 1, { flag: true });
    add('tens45', 'Skill', 'target', 'Forty-five tens', '45 inner tens in a WA 18 m round — the pace of a 585', c.tens18, 45, { score: true });
    if (c.vegas) add('vegas300', 'Skill', 'star', 'Clean 300', 'A perfect Vegas 300: thirty arrows in the big 10', c.bestVegas300, 300, { score: true });
    add('finish', 'Skill', 'bolt', 'Strong finish', 'Second half at least 4 points better than the first', c.strongFinish, 1, { flag: true });
    add('mrad60', 'Skill', 'scope', 'Tight group', 'Session precision of 0.60 mrad or better (30+ plotted arrows)', c.mrad, 0.60, { lower: true, digits: 2, unit: ' mrad' });
    add('mrad50', 'Skill', 'crosshair', 'Laser', 'Session precision of 0.50 mrad or better — 700 territory', c.mrad, 0.50, { lower: true, digits: 2, unit: ' mrad' });

    [[4, 'Month of habit'], [8, 'Two months solid'], [12, 'Quarter season'], [26, 'Half a year']]
      .forEach(([n, name]) => add('streak' + n, 'Consistency', 'flame', name, `${n} weeks in a row with 3+ training days`, c.weekStreak, n));
    [[1, 'On plan'], [4, 'Planner'], [12, 'Professional']]
      .forEach(([n, name]) => add('plan' + n, 'Consistency', 'calendar', name, `${n} week${n > 1 ? 's' : ''} with every planned session done`, c.planWeeks, n));
    [[10, 'Strong start'], [25, 'Iron shoulders'], [50, 'Fifty lifts'], [100, 'Hundred lifts']]
      .forEach(([n, name]) => add('strength' + n, 'Strength', 'dumbbell', name, `${n} strength sessions`, c.strength, n));
    [[1, 'On the line'], [5, 'Regular competitor']]
      .forEach(([n, name]) => add('comp' + n, 'Competition', 'stadium', name, `${n} competition${n > 1 ? 's' : ''} logged`, c.competitions, n));
    return B;
  }

  function badges(state) {
    const dates = state.badgeDates || {};
    return definitions(context(state)).map(b => {
      const earned = b.lower ? b.value <= b.target : b.value >= b.target;
      const progress = b.lower ? (isFinite(b.value) ? U.clamp(b.target / b.value, 0, 1) : 0)
        : b.score ? U.clamp((b.value - b.target * 0.9) / (b.target * 0.1), 0, 1)
        : U.clamp(b.value / b.target, 0, 1);
      return { ...b, earned, progress: earned ? 1 : progress, date: dates[b.id] || null };
    });
  }

  /** Records newly finished plan weeks and newly earned badges. Returns what is new, for a toast. */
  function sync() {
    const state = Store.state;
    const fresh = { badges: [], planWeek: false, levelUp: null };
    const before = level(xp(state).total).level;
    const weeks = { ...(state.planWeeks || {}) };
    for (const w of [U.weekStart(U.today()), U.addDays(U.weekStart(U.today()), -7)]) {
      if (!weeks[w] && Plans.weekProgress(w, state).complete) { weeks[w] = true; fresh.planWeek = true; }
    }
    const withWeeks = { ...state, planWeeks: weeks };
    const seen = new Set(state.seenBadges || []);
    const dates = { ...(state.badgeDates || {}) };
    for (const b of badges(withWeeks)) {
      if (b.earned && !seen.has(b.id)) { seen.add(b.id); dates[b.id] = U.today(); fresh.badges.push(b); }
    }
    if (fresh.planWeek || fresh.badges.length) {
      Store.update(st => { st.planWeeks = weeks; st.seenBadges = [...seen]; st.badgeDates = dates; });
    }
    const after = level(xp(Store.state).total);
    if (after.level > before) fresh.levelUp = after;
    return fresh;
  }

  /** The three weekly quests shown on the home screen. */
  function quests(state) {
    const p = Plans.weekProgress(U.weekStart(U.today()), state);
    const t = p.targets;
    return {
      complete: p.complete,
      list: [
        { name: 'Arrows', icon: 'arrows', value: p.arrows, target: t.arrows },
        { name: 'Shooting sessions', icon: 'target', value: p.shoot, target: t.shoot },
        { name: 'Strength sessions', icon: 'dumbbell', value: p.strength, target: t.strength },
      ].filter(q => q.target > 0),
    };
  }

  return { XP, xp, level, badges, sync, quests, xpForLevel };
})();

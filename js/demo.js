'use strict';
/* Example data: about five months of plausible training for an archer closing in on 700 / 585.
   Every generated record carries demo: true so it can be removed again. */
const Demo = (() => {
  const WEEKS = 22;
  const BASE_KG = { row: 18, pulldown: 45, facepull: 15, revfly: 5, squat: 20, rdl: 14, ohp: 10, bowhold: 3 };

  function build(state) {
    const rnd = U.rng(700585);
    const today = U.today(), thisWeek = U.weekStart(today);
    const sessions = [], strength = [];
    let seq = 0;
    const id = () => 'demo-' + (++seq);
    const round6 = v => Math.max(6, Math.round(v / 6) * 6);

    for (let w = WEEKS; w >= 0; w--) {
      const week = U.addDays(thisWeek, -7 * w);
      const prog = (WEEKS - w) / WEEKS;
      const outdoor = w > 10;
      const main = Rounds.ROUNDS[outdoor ? 'wa720_50' : 'wa18_60'];
      const env = outdoor ? 'outdoor' : 'indoor', kit = Gear.inUse(state, env);
      const dia = Gear.dia(state, env), lbs = Gear.drawWeight(state, env);
      // shot precision improves over the season (fatigue, wind and drift come on top of this)
      const baseMrad = outdoor ? 0.69 - 0.11 * (prog / 0.5) : 0.61 - 0.09 * ((prog - 0.5) / 0.5);

      [[1, 'technique'], [3, 'volume'], [5, 'precision'], [6, 'scoring']].forEach(([d, type]) => {
        const date = U.addDays(week, d);
        if (date >= today || rnd() < 0.13) return;
        const form = rnd.normal() * 0.028;                     // form of the day
        const feel = U.clamp(Math.round(3.3 - form * 30 + rnd.normal() * 0.6), 1, 5);
        const focus = U.clamp(Math.round(3.4 - form * 20 + rnd.normal() * 0.8), 1, 5);
        const scored = type === 'scoring' || (type === 'precision' && rnd() < 0.45);
        if (scored) {
          const half = type !== 'scoring';
          const comp = !half && (w === 14 || w === 12 || w === 3);
          // indoors every third short round is a Vegas 300, so the big-10 format has example data too
          const R = Rounds.ROUNDS[half ? (outdoor ? 'half720' : w % 3 === 0 ? 'vegas300' : 'half18') : main.id];
          const face = Rounds.FACES[R.face];
          const wind = outdoor ? Math.min(3, Math.floor(rnd() * rnd() * 4.4)) : null;
          const sig = (baseMrad + form + (comp ? 0.025 : 0)) * R.distance / 10;
          const ox = rnd.normal() * sig * 0.22, oy = rnd.normal() * sig * 0.22;
          // indoor rounds are shot on a triple face; the last spot sits a little low and to one side, for the spot statistics to find
          const spots = !outdoor && R.perEnd === 3 ? face.spots : null;
          const low = spots === 'vertical' ? [0, 0.06, 0.26] : [0.1, 0, 0.2], side = spots === 'triangle' ? [-0.16, 0, 0.12] : [0, 0, 0.05];
          const ends = [];
          for (let e = 0; e < R.ends; e++) {
            const tired = 1 + 0.12 * (e / (R.ends - 1)) ** 2;   // groups open up late in the round
            const cold = e === 0 ? 1.12 : 1;
            const end = [];
            for (let a = 0; a < R.perEnd; a++) {
              const px = ox + (spots ? sig * side[a] : 0) + rnd.normal() * sig * 0.9 * tired * cold * (1 + 0.14 * (wind || 0));
              const py = oy - (spots ? sig * low[a] : 0) - sig * (outdoor ? 0.03 : 0.012) * e + rnd.normal() * sig * 1.1 * tired * cold;   // slow drift low
              const sc = Rounds.scoreAt(face, px, py, dia);
              end.push(spots ? { s: sc.s, x: sc.x, px: +px.toFixed(2), py: +py.toFixed(2), spot: a } : { s: sc.s, x: sc.x, px: +px.toFixed(2), py: +py.toFixed(2) });
            }
            ends.push(end);
          }
          const n = R.ends * R.perEnd;
          sessions.push({ id: id(), demo: true, kind: 'score', date, time: comp ? '10:30' : '18:10', roundId: R.id, env: R.env, distance: R.distance, faceId: R.face,
            perEnd: R.perEnd, spots: spots || null, arrowDiaMm: dia, bowId: kit.bow.id, arrowsId: kit.arrows.id, ends, drawWeightLbs: lbs, competition: comp, durationMin: Math.round(n * 0.75 + 20),
            extraArrows: half ? 42 : 12, rpe: U.clamp(Math.round(5 + n / 40 + rnd.normal()), 3, 9), feel, focus, wind,
            notes: comp ? 'Example competition.' : '', planRef: null });
        } else {
          const arrows = round6((type === 'volume' ? 150 : type === 'technique' ? 90 : 100) * (0.85 + rnd() * 0.3));
          sessions.push({ id: id(), demo: true, kind: 'volume', date, time: '18:00', type, title: Plans.SHOOT[type].title, arrows,
            durationMin: Math.round(arrows * 0.7 + 15), rpe: U.clamp(Math.round(4 + arrows / 60 + rnd.normal()), 3, 9), feel, notes: '',
            drawWeightLbs: lbs, env, planRef: null });
        }
      });

      const scheme = prog < 0.3 ? Plans.SCHEME.endurance : prog < 0.75 ? Plans.SCHEME.max : Plans.SCHEME.maintain;
      [[0, 'A'], [2, w % 2 ? 'B' : 'C']].forEach(([d, wid]) => {
        const date = U.addDays(week, d);
        if (date >= today || rnd() < 0.2) return;
        const def = Plans.workout(wid, scheme);
        strength.push({ id: id(), demo: true, date, workoutId: wid, title: def.title, scheme: scheme.name, durationMin: def.minutes + Math.round(rnd.normal() * 5),
          rpe: U.clamp(Math.round(6 + rnd.normal()), 4, 9), notes: '', planRef: null,
          entries: def.exercises.map(e => ({ exId: e.exId, name: e.name,
            sets: Array.from({ length: e.sets }, () => ({ reps: e.reps, sec: e.sec,
              kg: e.load ? Math.round((BASE_KG[e.exId] || 8) * (1 + 0.25 * prog) * (scheme === Plans.SCHEME.max ? 1.2 : 1) * 2) / 2 : null,
              done: rnd() > 0.06 })) })) });
      });
    }
    // three example competitions, one of each importance, so the calendar and the periodisation have something to show
    const goals = Rounds.goalRounds(state.profile);
    const sat = n => U.addDays(thisWeek, 7 * n + 5);
    const events = [
      { id: 'demo-ev-c', demo: true, name: 'Club indoor evening (example)', date: U.addDays(thisWeek, 7 + 6), priority: 'C', roundId: 'vegas300', place: '', notes: '' },
      { id: 'demo-ev-b', demo: true, name: 'District championship (example)', date: sat(3), priority: 'B', roundId: goals.indoor, place: '', notes: '' },
      { id: 'demo-ev-a', demo: true, name: 'State championship (example)', date: sat(7), priority: 'A', roundId: goals.indoor, place: '', notes: '' },
    ];
    return { sessions, strength, events };
  }

  /** Marks everything currently earned as seen, so loading or removing example data does not fire a wall of toasts. */
  function settle() {
    Store.update(st => { st.seenBadges = []; st.badgeDates = {}; });
    Rewards.sync();
  }

  function load() {
    const data = build(Store.state);
    Store.update(st => {
      st.sessions.push(...data.sessions); st.strength.push(...data.strength);
      if (!st.plan.events.length) st.plan.events.push(...data.events);          // never on top of your own calendar
      // recent example logs count for the current plan, like logs you save yourself
      const from = U.addDays(U.weekStart(U.today()), -7);
      data.sessions.filter(s => s.date >= from).forEach(s => { s.planRef = Plans.openRef(st, s.date, 'shoot'); });
      data.strength.filter(g => g.date >= from).forEach(g => { g.planRef = Plans.openRef(st, g.date, 'strength'); });
    });
    settle();
  }

  function remove() {
    Store.update(st => { st.sessions = st.sessions.filter(s => !s.demo); st.strength = st.strength.filter(g => !g.demo); st.plan.events = st.plan.events.filter(e => !e.demo); });
    settle();
  }

  return { load, remove };
})();

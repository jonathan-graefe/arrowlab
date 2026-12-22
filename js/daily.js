'use strict';
/* Task of the day: one small thing to get done on a training day. It is chosen from what is planned today
   and from what the recent rounds show, so it stays the same all day and changes from day to day. */
const Daily = (() => {
  const f = (v, d = 1) => U.fmt(v, d);

  /** on: the kind of day a task fits ('shoot', 'comp', 'strength', 'rest'). why: what in the data speaks for it, or null. */
  const TASKS = [
    // ---- days with shooting
    { id: 'second', on: ['shoot'], title: 'The second half of the end',
      text: 'Before arrow 4, step back for one breath and start the routine again from the feet up.',
      why: e => (e.halves && e.halves.first - e.halves.second >= 0.08 ? `Arrows 1 to 3 average ${f(e.halves.first, 2)}, arrows 4 to 6 average ${f(e.halves.second, 2)}.` : null) },
    { id: 'last', on: ['shoot'], title: 'The last three ends',
      text: 'Shoot the last three ends in the same rhythm as the first three. Take ten seconds more between arrows if you need them.',
      why: e => (e.fade >= 0.06 ? `In your recent rounds the last ends are ${f(e.fade, 2)} points per arrow below the first ones.` : null) },
    { id: 'leftright', on: ['shoot'], title: 'Left and right',
      text: 'Ten arrows at a vertical tape line. Only left and right counts, the height does not matter.',
      why: e => (e.sx && e.sx > e.sy * 1.2 ? `Your groups are ${f(e.sx * 2)} cm wide and ${f(e.sy * 2)} cm high. The width costs the points.` : null) },
    { id: 'highlow', on: ['shoot'], title: 'High and low',
      text: 'Ten arrows at a horizontal tape line. Only high and low counts, left and right does not matter.',
      why: e => (e.sy && e.sy > e.sx * 1.2 ? `Your groups are ${f(e.sy * 2)} cm high and ${f(e.sx * 2)} cm wide. The height costs the points.` : null) },
    { id: 'centre', on: ['shoot'], title: 'Centre the group first',
      text: 'Shoot six arrows, look at where the middle of the group sits, and correct the sight before you start counting.',
      why: e => (e.offset && e.offset > Math.max(0.3, e.sigma * 0.4) ? `Your last groups sat ${f(e.offset)} cm off the centre, towards ${e.clock} o’clock.` : null) },
    { id: 'clean', on: ['shoot'], title: 'Three clean ends',
      text: c => (c.indoor ? 'Three ends in a row without an 8 or worse. Start counting again after every slip.' : 'Three ends in a row with every arrow in the gold. Start counting again after every slip.'),
      why: e => (e.slips != null && e.slips >= 3 ? `Your last round had ${e.slips} ends with an arrow outside the gold.` : null) },
    { id: 'plot', on: ['shoot'], title: 'Plot two ends',
      text: 'Plot at least two ends on the target today, also in a session without scoring. The group picture tells you more than the sum.',
      why: e => (e.plotShare != null && e.plotShare < 0.5 ? 'Most of your recent sessions have no plotted arrows.' : null) },
    { id: 'letdown', on: ['shoot'], title: 'Two honest let-downs', text: 'Let down at least twice today when a shot does not feel right, instead of forcing it through.' },
    { id: 'cue', on: ['shoot'], title: 'One cue', text: 'Pick one cue before the first arrow, stay with it for the whole session and write it into the notes when you save.' },
    { id: 'timing', on: ['shoot'], title: 'Find your number', text: 'Count the seconds at full draw for one whole end. Find the number of your good shots and repeat it.' },
    { id: 'blank', on: ['shoot'], title: 'Ten arrows at the bale', text: 'Start with ten arrows at the blank bale from five metres, eyes closed. Feel nothing but the release.' },
    { id: 'breath', on: ['shoot'], title: 'The same breath', text: 'One breath pattern for every shot today: in while raising the bow, half out at the anchor.' },
    { id: 'single', on: ['shoot'], title: 'One arrow that counts', text: 'Finish with one single arrow as in a shoot-off: 40 seconds, the full routine, measured from the centre.' },
    { id: 'rate', on: ['shoot'], title: 'Two honest ratings', text: 'Rate shot feel and focus when you save today’s session, and add one sentence on what you would repeat.' },
    // ---- competition day
    { id: 'process', on: ['comp'], title: 'One process goal', text: 'Pick one process goal for today, for example the same breath before every shot, and judge the day by it and not by the score.' },
    { id: 'warmup', on: ['comp'], title: 'The usual warm-up', text: 'Warm up exactly as in training: the same band draws, the same two practice ends. Nothing new today.' },
    // ---- days with strength only
    { id: 'slow', on: ['strength'], title: 'Slow on the way back', text: 'Take three seconds for the way back on every repetition of the first exercise.' },
    { id: 'hold', on: ['strength'], title: 'Five seconds more', text: 'Hold the last set of one holding exercise five seconds longer than planned.' },
    { id: 'cuff', on: ['strength'], title: 'Shoulders first', text: 'Two light sets of external rotations with the band before anything else.' },
    { id: 'bothsides', on: ['strength'], title: 'Both sides', text: 'Do every one-sided exercise today on the side you do not shoot with first.' },
    // ---- rest days
    { id: 'band', on: ['rest'], title: 'Twenty band draws', text: 'Twenty slow draws with the stretch band, ten per side, pulled with the back.' },
    { id: 'visual', on: ['rest', 'comp'], title: 'One end in your head', text: 'Eyes closed, two minutes: shoot one perfect end in real time, shot by shot, with everything you see and feel.' },
    { id: 'gear', on: ['rest'], title: 'Look over the equipment', text: 'String, serving, D-loop and peep, then every arrow: nock, point and vanes. Note what you change under Equipment.' },
    { id: 'mobility', on: ['rest', 'strength'], title: 'Five minutes for the shoulders', text: 'Arm circles, rotations of the upper back and a doorway stretch. Easy, without pain.' },
    { id: 'review', on: ['rest'], title: 'One end to learn from', text: 'Open your last round and find the one end you would shoot differently. Write down how.',
      why: e => (e.last ? `Your last round: ${e.last}.` : null) },
    { id: 'stance', on: ['rest'], title: 'Thirty seconds per leg', text: 'Stand on one leg with your eyes closed, thirty seconds per side. A quiet stance starts at the feet.' },
  ];
  const BY_ID = Object.fromEntries(TASKS.map(t => [t.id, t]));

  /** A steady number between 0 and 1 for a text. */
  function rnd(text) { let h = 2166136261; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; }

  /** What the rounds before `date` show. Only days before today count, so the task does not change during the day. */
  function evidence(state, date) {
    const scored = state.sessions.filter(s => s.kind === 'score' && s.date < date && s.ends && !Rounds.teamOf(s) && !(Rounds.ROUNDS[s.roundId] || {}).shootOff).sort(Stats.byDate);
    const e = {};
    const lastOne = scored[scored.length - 1];
    if (!lastOne) return e;
    const like = scored.filter(s => s.env === lastOne.env).slice(-6);
    // where the groups sit and how they are shaped
    const groups = like.map(Stats.sessionGroup).filter(g => g && g.n >= 12);
    if (groups.length >= 2) {
      const mx = U.mean(groups.map(g => g.mx)), my = U.mean(groups.map(g => g.my));
      e.sx = U.mean(groups.map(g => g.sx)); e.sy = U.mean(groups.map(g => g.sy)); e.sigma = U.mean(groups.map(g => g.sigma));
      e.offset = Math.hypot(mx, my);
      e.clock = Math.round(((Math.atan2(mx, my) * 180 / Math.PI + 360) % 360) / 30) || 12;
    }
    e.plotShare = like.filter(s => Stats.flat(s).some(a => a.px != null)).length / like.length;
    // the first ends against the last ones, in rounds of the same format
    const same = like.filter(s => s.roundId === lastOne.roundId && Stats.totals(s).complete);
    const prof = same.length >= 2 ? Stats.endProfile(same.map(Stats.standard)).filter(p => p.n >= 2) : [];
    if (prof.length >= 6) { const k = Math.floor(prof.length / 3); e.fade = U.mean(prof.slice(0, k).map(p => p.avg)) - U.mean(prof.slice(-k).map(p => p.avg)); }
    // six arrows on two faces: the first three against the last three
    const ap = Stats.arrowProfile(like);
    if (ap && ap.faces && ap.faces[0].n >= 12 && ap.faces[1].n >= 12) e.halves = { first: ap.faces[0].avg, second: ap.faces[1].avg };
    const gold = Rounds.maxValue(Stats.faceOf(lastOne)) - 1;
    e.slips = Stats.standard(lastOne).ends.filter(end => end.some(a => a.s < gold)).length;
    const t = Stats.totals(lastOne), r = Rounds.ROUNDS[lastOne.roundId];
    e.last = `${r ? r.short : ''} · ${t.total} · ${U.fmtDate(lastOne.date)}`;
    return e;
  }

  /** What kind of day it is: a competition, shooting, strength only, or rest. */
  function dayType(state, date) {
    const items = Plans.weekPlan(U.weekStart(date), state).items.filter(i => i.date === date);
    if (items.some(i => i.kind === 'event')) return 'comp';
    if (items.some(i => i.kind === 'shoot') || state.sessions.some(s => s.date === date)) return 'shoot';
    if (items.some(i => i.kind === 'strength') || state.strength.some(g => g.date === date)) return 'strength';
    return 'rest';
  }

  /** The tasks that fit a day with their weight: what the data speaks for comes up more often. */
  function weighed(state, date) {
    const type = dayType(state, date), ev = evidence(state, date);
    return TASKS.filter(t => t.on.includes(type)).map(t => {
      const why = t.why ? t.why(ev) : null;
      return { t, why, score: (why ? 1.5 : 0) + rnd(date + t.id) * 3 };
    });
  }
  const best = list => list.sort((a, b) => b.score - a.score);

  /** The tasks that fit the day, best first. Nothing comes back within four days: the days since the Monday of
      the week before are gone through in order, each with what the three days before it showed. */
  function ranked(state, date) {
    const seen = {};
    let list = [];
    for (let d = U.addDays(U.weekStart(date), -7); d <= date; d = U.addDays(d, 1)) {
      const lately = [1, 2, 3].map(k => seen[U.addDays(d, -k)]);
      list = best(weighed(state, d).map(x => ({ ...x, score: x.score - (lately.includes(x.t.id) ? 4 : 0) })));
      seen[d] = (state.daily[d] || {}).id || list[0].t.id;
    }
    return list;
  }

  /** The task of a day: { date, id, title, text, why, done, type }. */
  function of(state, date = U.today()) {
    const rec = state.daily[date] || {}, list = ranked(state, date);
    const hit = (rec.id && (list.find(x => x.t.id === rec.id) || (BY_ID[rec.id] && { t: BY_ID[rec.id], why: null }))) || list[(rec.skip || 0) % list.length];
    const indoor = Plans.weekPlan(U.weekStart(date), state).round.env === 'indoor';
    return { date, id: hit.t.id, title: hit.t.title, text: typeof hit.t.text === 'function' ? hit.t.text({ indoor }) : hit.t.text, why: hit.why, done: !!rec.done, type: dayType(state, date), choices: list.length };
  }

  const prune = st => { const old = U.addDays(U.today(), -90); for (const d of Object.keys(st.daily)) if (d < old) delete st.daily[d]; };

  function setDone(date, done) {
    const id = of(Store.state, date).id;
    Store.update(st => { st.daily[date] = { ...(st.daily[date] || {}), id, done: !!done }; prune(st); });
  }

  /** Another task for the day: the next one of those that fit. */
  function another(date) {
    const st0 = Store.state, list = ranked(st0, date), now = of(st0, date).id;
    const i = list.findIndex(x => x.t.id === now), next = list[(i + 1) % list.length];
    Store.update(st => { st.daily[date] = { id: next.t.id, done: false }; prune(st); });
  }

  /** On how many of the last `days` days the task was done. */
  function lately(state, days = 7) {
    let done = 0;
    for (let i = 0; i < days; i++) if ((state.daily[U.addDays(U.today(), -i)] || {}).done) done++;
    return { done, days };
  }

  return { TASKS, of, setDone, another, lately };
})();

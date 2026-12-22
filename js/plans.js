'use strict';
/* Training plans. The shooting plan is periodised backwards from the next main (A) competition in the
   competition calendar and makes room for the B and C ones; the strength plan follows the same phases.
   Plans are generated from the settings and the date, so nothing but completion is stored. */
const Plans = (() => {

  const PHASES = {
    general:  { name: 'General preparation',  vol: 0.9, text: 'Build the base: clean technique, shooting endurance and strength.' },
    specific: { name: 'Specific preparation', vol: 1.0, text: 'Turn the base into scores: precision, pressure and regular rounds.' },
    precomp:  { name: 'Pre-competition',      vol: 0.8, text: 'Competition rhythm: simulations and matches, fewer but sharper arrows.' },
    taper:    { name: 'Competition week',     vol: 0.6, text: 'Stay sharp and fresh. Low volume, no changes to equipment or technique.' },
    build:    { name: 'Build cycle',          vol: 1.0, text: 'No main competition ahead: rolling 4-week blocks, three weeks up and one easy week.' },
  };
  /** How much a competition matters, and what the plan does about it. */
  const PRIORITY = {
    A: { name: 'Main goal', icon: 'trophy', text: 'The plan peaks here: three sharper pre-competition weeks, a light competition week and an easy week afterwards.' },
    B: { name: 'Important', icon: 'medal', text: 'A lighter week with a sharpening session before it, but no full taper.' },
    C: { name: 'Training competition', icon: 'flag', text: 'Shot out of full training. It takes the place of one session that week and nothing else changes.' },
  };
  /** Days that leave the normal rhythm: why, and what is still possible on them. */
  const AWAY = {
    vacation: { name: 'Vacation' },
    travel:   { name: 'Travel' },
    work:     { name: 'Work' },
    illness:  { name: 'Illness or injury' },
    other:    { name: 'Other' },
  };
  const AWAY_MODE = {
    none:     { name: 'No training',   short: 'no training',   text: 'Nothing is planned on these days.' },
    strength: { name: 'Strength only', short: 'strength only', text: 'For days without the bow: shooting is dropped, strength sessions stay.' },
    shoot:    { name: 'Shooting only', short: 'shooting only', text: 'Strength sessions are dropped, shooting stays.' },
  };
  const WAVE = [0.9, 1.0, 1.1, 0.7];
  const WAVE_NAME = ['Load week 1', 'Load week 2', 'Peak week', 'Easy week'];

  // Shooting session types per phase and number of shooting days.
  const TEMPLATE = {
    general:  [['technique'], ['technique', 'volume'], ['technique', 'volume', 'precision'], ['technique', 'volume', 'precision', 'scoring'],
               ['technique', 'volume', 'precision', 'technique', 'scoring'], ['technique', 'volume', 'precision', 'technique', 'volume', 'scoring'],
               ['technique', 'volume', 'precision', 'technique', 'volume', 'scoring', 'technique']],
    specific: [['scoring'], ['precision', 'scoring'], ['technique', 'pressure', 'scoring'], ['technique', 'volume', 'pressure', 'scoring'],
               ['technique', 'volume', 'precision', 'pressure', 'scoring'], ['technique', 'volume', 'precision', 'far', 'pressure', 'scoring'],
               ['technique', 'volume', 'precision', 'far', 'pressure', 'scoring', 'technique']],
    precomp:  [['simulation'], ['pressure', 'simulation'], ['technique', 'pressure', 'simulation'], ['technique', 'scoring', 'pressure', 'simulation'],
               ['technique', 'volume', 'scoring', 'pressure', 'simulation'], ['technique', 'volume', 'scoring', 'precision', 'pressure', 'simulation'],
               ['technique', 'volume', 'scoring', 'precision', 'pressure', 'simulation', 'technique']],
    taper:    [['sharpen'], ['technique', 'sharpen'], ['technique', 'simulation', 'sharpen'], ['technique', 'simulation', 'sharpen', 'sharpen']],
  };
  TEMPLATE.build = TEMPLATE.specific;

  const round6 = (v, per) => Math.max(per, Math.round(v / per) * per);

  /** Shooting session library. Each returns its blocks for the given context. */
  const SHOOT = {
    technique: {
      title: 'Technique & shot process', icon: 'crosshair',
      focus: 'One cue, many clean repetitions. Hits do not matter today.',
      blocks: c => [
        { t: 'Warm-up', n: 0, d: '5 min shoulder mobility and band draws, then two controlled let-downs with the bow.' },
        { t: 'Blank bale, 5 m, no face', n: c.n(30), d: 'One cue per end (bow hand, back tension, follow-through). Soft eyes or eyes closed. Every release a surprise.' },
        { t: 'Shot rhythm', n: c.n(24), d: 'Still at the bale. Same rhythm every time: draw – anchor – settle – aim – execute, 5–7 s at full draw. Let down every shot that runs long.' },
        { t: `Bridge to ${c.dist} m`, n: c.n(36), d: 'Process score only: tick each shot that ran exactly as planned, wherever it landed. Aim for 8 ticks out of 10.' },
        { t: 'Wrap-up', n: 0, d: 'Write down the one cue that worked best today.' },
      ],
    },
    volume: {
      title: 'Volume & shooting endurance', icon: 'layers',
      focus: 'Build the capacity to shoot the last end as well as the first.',
      blocks: c => [
        { t: 'Warm-up', n: 12, d: 'Mobility, band, then two easy ends.' },
        { t: `Main sets at ${c.dist} m`, n: c.n(120), d: `Five equal sets with 3 min rest between them, competition rhythm inside each set. End a set early if form breaks down — quality before count.` },
        { t: 'Tired-shot check', n: c.n(18), d: 'Plot these last ends in the app. They show what your shot looks like under fatigue.' },
      ],
    },
    precision: {
      title: 'Precision & aiming', icon: 'scope',
      focus: 'Shrink the group: steadier hold, smaller target, honest feedback.',
      blocks: c => [
        { t: 'Warm-up', n: 12, d: 'Mobility, band, two easy ends.' },
        { t: 'Aim and let down', n: 0, d: '10 reps without shooting: draw, settle, keep the dot in the middle for 10 s, let down under control.' },
        { t: 'Small target', n: c.n(36), d: c.indoor ? 'At 18 m on a 2 cm dot (or count inner tens only). Only dead-centre hits count.' : 'At 50 m on a 40 cm face, or count X-ring hits only on the 80 cm face.' },
        { t: 'Line drill', n: c.n(24), d: 'Shoot at a vertical tape line (only left/right counts), then at a horizontal one (only high/low). Shows which axis costs you points.' },
        { t: 'Plotted groups', n: c.n(30), d: 'Plot every arrow in the app. Watch group size and centre, not the score.' },
      ],
    },
    scoring: {
      title: 'Scoring round', icon: 'card', scored: true,
      focus: 'A full round with your complete routine on every single arrow.',
      blocks: c => [
        { t: 'Warm-up', n: 2 * c.per, d: 'Exactly as at a competition: two practice ends, then stop.' },
        { t: c.roundName, n: c.roundArrows, d: `Official timing (${c.endTime} per end). Plot every arrow in the app.` },
        { t: 'Fix-it ends', n: c.n(24), d: 'A few ends on the one thing the round exposed — the first arrow of an end, timing, the last ends when tired.' },
        { t: 'Review', n: 0, d: 'One thing to keep, one thing to fix. Rate feel and focus when you save.' },
      ],
    },
    simulation: {
      title: 'Competition simulation', icon: 'stadium', scored: true, half: true,
      focus: 'Rehearse the whole competition day: timing, breaks, matches, shoot-off.',
      blocks: c => [
        { t: 'Competition warm-up', n: 2 * c.per, d: 'Two practice ends, no more — as on the day.' },
        { t: `Half round, timed`, n: c.roundArrows / 2, d: `${c.endTime} per end with a running timer. Score it in the app and treat it as real.` },
        { t: 'Match play', n: 45, d: `Three 15-arrow matches (5 ends of 3, 90 s per end) against a fixed opponent score of ${c.indoor ? 147 : 145}. Raise it by one after two wins.` },
        { t: 'Shoot-off', n: 5, d: 'Five single arrows, 40 s each, closest to the centre. Full routine every time.' },
      ],
    },
    pressure: {
      title: 'Pressure games', icon: 'bolt',
      focus: 'Make every arrow matter, so competition feels familiar.',
      blocks: c => [
        { t: 'Warm-up', n: 12, d: 'Mobility, band, two easy ends.' },
        { t: 'Ten ladder', n: c.n(30), d: `+1 for every 10, −1 for every 8 or worse, a 9 changes nothing. Climb to +${c.indoor ? 6 : 8}. Note how many arrows it took.` },
        { t: 'Clean ends', n: c.n(30), d: c.indoor ? 'An end counts only if all three arrows score 9 or better with at least one 10. Collect five.' : 'An end counts only if all six arrows are in the gold. Collect three.' },
        { t: 'Last arrow decides', n: c.n(18), d: `Set the end score you need before each end (${c.indoor ? '29 of 30' : '58 of 60'}). The last arrow decides it. Missed: 10 band pull-aparts.` },
      ],
    },
    far: {
      title: 'Over-distance & wind', icon: 'wind',
      focus: 'Longer flight magnifies every execution error. Afterwards 50 m feels short.',
      blocks: c => [
        { t: 'Warm-up', n: 12, d: 'Mobility, band, two easy ends at 50 m.' },
        { t: '60–70 m', n: c.n(48), d: 'Same shot, longer distance. Watch the vertical spread — it shows your execution.' },
        { t: 'Wind work', n: c.n(24), d: 'If there is wind: shoot pairs, one with aim-off and one with sight clicks, and compare.' },
        { t: 'Back to 50 m', n: c.n(30), d: 'Plot these ends in the app.' },
      ],
    },
    sharpen: {
      title: 'Sharpening', icon: 'feather',
      focus: 'Short and crisp. Leave the range while it feels good.',
      blocks: c => [
        { t: 'Warm-up', n: 2 * c.per, d: 'Competition warm-up.' },
        { t: 'Scored ends', n: c.n(54), d: 'Competition rhythm, full routine. Stop after a good end.' },
        { t: 'Visualise', n: 0, d: '5 min with eyes closed: the first end of the competition, shot by shot, in real time.' },
      ],
    },
  };

  // ---------------------------------------------------------------- strength

  const EX = {
    row:       { name: 'One-arm dumbbell row', muscles: 'Lats, rhomboids, rear shoulder', side: true, load: true, cue: 'Pull the elbow back in line with where the arrow would be and pause at the top. This is the draw-side engine.' },
    pulldown:  { name: 'Lat pull-down or pull-up', muscles: 'Lats, lower traps', load: true, cue: 'Start by pulling the shoulder blades down, then bend the arms.' },
    facepull:  { name: 'Face pull (band or cable)', muscles: 'Rear shoulder, external rotators', load: true, cue: 'Elbows high, pull towards the eyes and rotate the hands back.' },
    revfly:    { name: 'Reverse fly', muscles: 'Rear shoulder, mid traps', load: true, cue: 'Light weight, long arms, squeeze the shoulder blades together.' },
    extrot:    { name: 'External rotation (band)', muscles: 'Rotator cuff', side: true, reps: 15, cue: 'Elbow at your side, slow out and slower back. Light — this is joint insurance, not a strength test.' },
    plank:     { name: 'Front plank', muscles: 'Core', sec: 45, cue: 'Ribs down, glutes tight, breathe calmly.' },
    squat:     { name: 'Goblet squat', muscles: 'Legs, trunk', load: true, cue: 'A strong base makes a quiet stance, especially in wind.' },
    rdl:       { name: 'Single-leg Romanian deadlift', muscles: 'Hips, hamstrings, balance', side: true, load: true, cue: 'Hips square, slow down, stand tall at the top.' },
    pushup:    { name: 'Push-up plus', muscles: 'Chest, serratus', reps: 12, cue: 'At the top push the floor away and spread the shoulder blades. The serratus steadies your bow shoulder.' },
    ohp:       { name: 'Dumbbell overhead press', muscles: 'Shoulders, triceps', load: true, cue: 'Keeps pulling and pushing in balance. No arching.' },
    pallof:    { name: 'Pallof press', muscles: 'Anti-rotation core', side: true, reps: 12, cue: 'Resist the band turning you, as you resist the bow at full draw.' },
    sideplank: { name: 'Side plank', muscles: 'Lateral core', side: true, sec: 30, cue: 'Straight line from head to heel.' },
    banddraw:  { name: 'Band draw and hold', muscles: 'Back tension, isometric', side: true, sec: 20, sets: 4, cue: 'Draw a stretch band to your anchor with the back, hold, slow let-down. Train both sides for balance.' },
    slowdraw:  { name: 'Slow draw reps (band)', muscles: 'Draw muscles, control', side: true, reps: 10, cue: '3 s draw, 3 s hold, 3 s let-down.' },
    bowhold:   { name: 'Bow-arm hold', muscles: 'Bow shoulder, endurance', side: true, sec: 30, sets: 4, load: true, cue: 'Light dumbbell (2–4 kg) held out in your bow-arm position, shoulder low. Keep the thumb on a dot on the wall.' },
    aimhold:   { name: 'Full-draw aiming holds (bow)', muscles: 'Specific holding endurance', sec: 15, sets: 8, cue: 'Arrow nocked, facing the bale: draw, settle, keep the dot in the middle for 15–20 s, let down under control. Never dry-fire.' },
    ytw:       { name: 'Y-T-W raises', muscles: 'Lower and mid traps', reps: 8, cue: 'Bent over or face-down on a bench, thumbs up, very light or no weight.' },
    deadbug:   { name: 'Dead bug', muscles: 'Deep core', reps: 10, cue: 'Lower back stays on the floor while arm and opposite leg reach out.' },
  };

  Object.assign(EX, {
    pullapart: { area: 'cuff', name: 'Band pull-apart', muscles: 'Rear shoulder, mid traps', reps: 15, cue: 'Arms long at shoulder height, pull the band apart to the chest, pause, and return slowly.' },
    seatedrow: { area: 'pull', name: 'Seated row (band or cable)', muscles: 'Mid back, rhomboids', load: true, cue: 'Sit tall, pull to the lower ribs and squeeze the shoulder blades together for a second.' },
    invrow:    { area: 'pull', name: 'Inverted row', muscles: 'Upper back, biceps', reps: 10, cue: 'Under a bar or a sturdy table edge, body straight: pull the chest up and lower slowly.' },
    scappull:  { area: 'pull', name: 'Scapular pull-up', muscles: 'Lower traps, shoulder-blade control', reps: 8, cue: 'Hang with straight arms and lift yourself only by pulling the shoulder blades down. A small movement.' },
    hang:      { area: 'pull', name: 'Dead hang', muscles: 'Grip, shoulders', sec: 30, cue: 'Hang relaxed from a bar with active shoulders. Good for grip and for shoulders that feel compressed after shooting.' },
    wallslide: { area: 'cuff', name: 'Wall slide', muscles: 'Serratus, lower traps, mobility', reps: 10, cue: 'Back and forearms on the wall, slide the arms up without the ribs flaring.' },
    sidelying: { area: 'cuff', name: 'Side-lying external rotation', muscles: 'Rotator cuff', side: true, reps: 12, cue: 'Very light dumbbell, elbow on a folded towel at your side, rotate up slowly and lower more slowly.' },
    scaption:  { area: 'cuff', name: 'Scaption raise', muscles: 'Shoulder stability', reps: 12, cue: 'Light weights, thumbs up, raise the arms in a slight V to shoulder height and no higher.' },
    birddog:   { area: 'core', name: 'Bird dog', muscles: 'Back extensors, trunk control', side: true, reps: 8, cue: 'On hands and knees, reach one arm and the opposite leg long. The hips stay level.' },
    hollow:    { area: 'core', name: 'Hollow hold', muscles: 'Front core', sec: 25, cue: 'Lower back pressed into the floor, shoulders and legs just off it.' },
    backhold:  { area: 'core', name: 'Back extension hold', muscles: 'Back extensors', sec: 20, cue: 'Face down, lift chest and arms a little off the floor and hold. Look at the floor.' },
    suitcase:  { area: 'core', name: 'Suitcase carry', muscles: 'Lateral core, grip', side: true, sec: 30, load: true, cue: 'One heavy weight in one hand, walk tall without leaning. The trunk works as it does when holding the bow.' },
    bridge:    { area: 'legs', name: 'Glute bridge', muscles: 'Glutes, hamstrings', reps: 12, cue: 'Push through the heels, pause at the top with the ribs down.' },
    splitsquat:{ area: 'legs', name: 'Split squat', muscles: 'Legs, balance', side: true, load: true, cue: 'Long step, upright trunk, lower straight down and push up through the front foot.' },
    calf:      { area: 'legs', name: 'Calf raise', muscles: 'Calves, ankle stability', reps: 15, cue: 'Slowly up, pause, slowly down. A steady ankle is part of a steady stance.' },
    balance:   { area: 'legs', name: 'Single-leg stand, eyes closed', muscles: 'Balance, ankle and hip stability', side: true, sec: 30, cue: 'Stand tall on one leg and close your eyes. Stay near something to hold on to.' },
    triceps:   { area: 'push', name: 'Triceps extension (band)', muscles: 'Triceps, bow arm', reps: 12, cue: 'Elbows still, stretch the arms fully and return slowly. A firm bow arm starts here.' },
    wrist:     { area: 'push', name: 'Wrist curl and reverse curl', muscles: 'Forearms, grip', reps: 15, cue: 'Forearm on the thigh, light weight, the full range in both directions.' },
    letdown:   { area: 'bow', name: 'Controlled let-downs (bow)', muscles: 'Draw muscles, control on the way back', reps: 6, cue: 'Arrow nocked, facing the bale: draw, settle for two seconds, then let down as slowly as you can.' },
  });
  /** The areas the exercise library is sorted by. */
  const AREAS = { pull: 'Pulling and upper back', cuff: 'Shoulder care', core: 'Core', legs: 'Legs and balance', push: 'Pushing and arms', bow: 'Bow-specific', own: 'Own exercises' };
  const AREA_OF = { row: 'pull', pulldown: 'pull', facepull: 'cuff', revfly: 'pull', extrot: 'cuff', plank: 'core', squat: 'legs', rdl: 'legs', pushup: 'push', ohp: 'push',
    pallof: 'core', sideplank: 'core', banddraw: 'bow', slowdraw: 'bow', bowhold: 'bow', aimhold: 'bow', ytw: 'cuff', deadbug: 'core' };
  for (const [id, e] of Object.entries(EX)) { e.id = id; e.area = e.area || AREA_OF[id]; }

  const WORKOUTS = {
    A: { id: 'A', title: 'Pull & shoulder blades', icon: 'dumbbell', minutes: 45, list: ['row', 'pulldown', 'facepull', 'revfly', 'extrot', 'plank'],
      focus: 'The back muscles that draw and hold the bow, plus rotator-cuff care.' },
    B: { id: 'B', title: 'Stability, legs & push', icon: 'dumbbell', minutes: 45, list: ['squat', 'rdl', 'pushup', 'ohp', 'pallof', 'sideplank'],
      focus: 'A quiet stance and a balanced shoulder: legs, trunk and the pushing side.' },
    C: { id: 'C', title: 'Bow-specific holds', icon: 'bow', minutes: 35, list: ['banddraw', 'slowdraw', 'bowhold', 'aimhold', 'ytw', 'deadbug'],
      focus: 'Isometric holding endurance in the shooting position.' },
  };

  const SCHEME = {
    endurance: { name: 'Strength endurance', sets: 3, reps: 12, text: '3 × 12–15, 60 s rest, 2–3 reps in reserve' },
    max:       { name: 'Maximal strength',   sets: 4, reps: 6,  text: '4 × 6–8, 2 min rest, heavy with clean form' },
    maintain:  { name: 'Maintenance',        sets: 3, reps: 8,  text: '3 × 8–10, 90 s rest, moderate load' },
    light:     { name: 'Activation',         sets: 2, reps: 8,  text: '2 × 8, light — wake the muscles up, no fatigue' },
  };

  // ---------------------------------------------------------------- generation

  const EPOCH = '2024-01-01'; // a Monday; anchors the 4-week wave
  const weekIndex = week => Math.round(U.dayDiff(EPOCH, week) / 7);

  /** Competitions with a date, soonest first. */
  const eventsOf = plan => (plan.events || []).filter(e => e.date).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  const weeksUntil = (week, date) => Math.floor(U.dayDiff(week, date) / 7);

  /** The competition the plan is peaking for in a given week: the next main (A) one. */
  const target = (week, plan) => eventsOf(plan).find(e => e.priority === 'A' && e.date >= week) || null;

  // ---- days off the rhythm
  const awayOf = plan => (plan.away || []).filter(a => a.from && a.to);
  /** The time off that covers a date, or null. Where two overlap, the one that rules out everything wins. */
  function awayOn(date, plan) {
    const hits = awayOf(plan).filter(a => a.from <= date && date <= a.to);
    return hits.find(a => a.mode === 'none') || hits[0] || null;
  }
  /** Does this time off rule out a session of the given kind ('shoot' or 'strength')? */
  const blocks = (a, kind) => !!a && (a.mode === 'none' || (kind === 'shoot' ? a.mode === 'strength' : a.mode === 'shoot'));
  const WEEK = [0, 1, 2, 3, 4, 5, 6];
  /** Days of a week on which nothing at all is possible. A streak week needs fewer training days for them. */
  const daysOff = (week, plan) => WEEK.filter(d => (awayOn(U.addDays(week, d), plan) || {}).mode === 'none').length;

  function phaseOf(week, plan) {
    const t = target(week, plan);
    if (!t) return 'build';
    const weeks = weeksUntil(week, t.date);
    return weeks <= 0 ? 'taper' : weeks <= 3 ? 'precomp' : weeks <= 9 ? 'specific' : 'general';
  }

  /** The round a competition is shot as; the goal round of the plan's season when none was chosen. */
  function eventRound(e, state) {
    return Rounds.ROUNDS[e.roundId] || Rounds.ROUNDS[Rounds.goalRounds(state.profile)[state.plan.focus === 'indoor' ? 'indoor' : 'outdoor']];
  }

  /** The round a week's shooting is built around: the main competition's format once it is ten weeks out or less, else the goal round of the season set in the plan. */
  function trainRound(week, state) {
    const goals = Rounds.goalRounds(state.profile), t = target(week, state.plan);
    if (t && weeksUntil(week, t.date) <= 9) {
      const r = eventRound(t, state);
      return r.goalable ? r : Rounds.ROUNDS[goals[r.env]];        // multi-distance rounds are prepared with the season's goal round
    }
    return Rounds.ROUNDS[goals[state.plan.focus === 'indoor' ? 'indoor' : 'outdoor']];
  }

  function schemeOf(phase, wave) {
    if (phase === 'general') return SCHEME.endurance;
    if (phase === 'specific') return wave === 3 ? SCHEME.light : SCHEME.max;
    if (phase === 'precomp') return SCHEME.maintain;
    if (phase === 'taper') return SCHEME.light;
    return wave === 3 ? SCHEME.light : wave === 2 ? SCHEME.max : SCHEME.endurance;
  }

  function context(round, mult) {
    const indoor = round.env === 'indoor';
    return {
      indoor, round, dist: round.distance, per: round.perEnd, roundArrows: round.ends * round.perEnd, roundName: round.name,
      endTime: `${round.perEnd * (Store.state.timers.perArrow === 30 ? 30 : 40)} s`,
      n: base => round6(base * mult, 6),
    };
  }

  function shootItem(type, date, round, mult, phase) {
    const c = context(round, mult);
    const key = type === 'far' && c.indoor ? 'volume' : type;
    const def = SHOOT[key];
    const blocks = def.blocks(c);
    const arrows = U.sum(blocks.map(b => b.n));
    return {
      ref: `${date}:s`, date, kind: 'shoot', type: key, title: def.title, icon: def.icon, focus: def.focus, blocks, arrows,
      minutes: Math.round(arrows * 0.7 + 15), phase,
      scored: !!def.scored, roundId: def.scored ? (def.half ? (c.round.half || c.round.id) : c.round.id) : null,
    };
  }

  // ---- the archer's own choice of workouts and exercises (state.strengthPlan)
  const strengthOf = state => (state && state.strengthPlan) || {};
  /** An exercise by id: one of the library, or one of the archer's own. */
  const exOf = (state, id) => EX[id] || (strengthOf(state).exercises || []).find(e => e.id === id) || null;
  /** An entry of a workout list is an exercise id, or { ex, sets, n } with amounts of one's own. */
  const entryOf = x => (typeof x === 'string' ? { ex: x } : { ...x });
  /** Every workout by id: the standard ones with the archer's changes, then the archer's own. */
  function workoutsOf(state) {
    const sp = strengthOf(state), out = {};
    for (const w of Object.values(WORKOUTS)) { const e = (sp.edits || {})[w.id]; out[w.id] = { ...w, list: (e ? e.list : w.list).map(entryOf), edited: !!e }; }
    for (const w of sp.own || []) out[w.id] = { id: w.id, title: w.title || 'My workout', icon: 'dumbbell', focus: w.focus || '', list: (w.list || []).map(entryOf), own: true };
    return out;
  }
  /** The workouts the plan takes in turn. */
  function rotationOf(state) {
    const all = workoutsOf(state);
    const r = (strengthOf(state).rotation || []).filter(id => all[id] && all[id].list.some(x => exOf(state, x.ex)));
    return r.length ? r : ['A', 'B', 'C'];
  }

  /** A workout with sets and repetitions worked out. Library exercises follow the scheme of the training phase unless the list fixes them. */
  /** One entry of a workout list with its exercise, sets and amount worked out; null when the exercise no longer exists. */
  function resolve(entry, scheme, state = Store.state) {
    const x = entryOf(entry), e = exOf(state, x.ex);
    if (!e) return null;
    const lib = !!EX[x.ex];
    const sets = x.sets || (!lib ? e.sets || 3 : e.sets ? Math.max(2, Math.round(e.sets * scheme.sets / 3)) : scheme.sets);
    const n = x.n || (e.sec ? e.sec : lib && e.load ? scheme.reps : e.reps || 10);
    return { exId: x.ex, ...e, sets, reps: e.sec ? null : n, sec: e.sec ? n : null, lib, fixed: !!(x.sets || x.n) };
  }

  function workout(id, scheme, state = Store.state) {
    const w = workoutsOf(state)[id];
    if (!w) return null;
    const exercises = w.list.map(x => resolve(x, scheme, state)).filter(Boolean);
    const secs = U.sum(exercises.map(e => e.sets * (e.sec ? e.sec + 40 : 75) * (e.side ? 1.6 : 1)));
    return { ...w, scheme, exercises, minutes: w.own || w.edited ? Math.max(10, Math.round((secs / 60 + 5) / 5) * 5) : w.minutes };
  }

  function strengthItem(id, date, scheme, phase, state) {
    const w = workout(id, scheme, state);
    if (!w) return null;
    return { ref: `${date}:k`, date, kind: 'strength', type: id, title: w.title, icon: w.icon, focus: w.focus, minutes: w.minutes, phase, workout: w };
  }

  // ---- arrow volume that follows what is really shot
  const GROW = 1.15;            // a normal week asks for this much more than the recent average
  /** Arrows per week before `week` (at the latest: before the current week): the mean of up to four weeks with arrows out of the last eight. */
  function capacity(state, week) {
    const thisWeek = U.weekStart(U.today()), end = week && week < thisWeek ? week : thisWeek, first = U.addDays(end, -56), per = {};
    for (const s of state.sessions) if (s.date >= first && s.date < end) { const w = U.weekStart(s.date); per[w] = (per[w] || 0) + Stats.arrowCount(s); }
    const got = Object.keys(per).sort().reverse().map(w => per[w]).filter(n => n > 0).slice(0, 4);
    return { weeks: got.length, perWeek: got.length ? Math.round(U.sum(got) / got.length) : 0 };
  }
  /** What a plain week of this phase asks for at a volume, with the shooting days of the plan. */
  function plainWeek(state, round, phase, mult = 1) {
    const n = (state.plan.shootDays || []).length;
    if (!n) return 0;
    const table = TEMPLATE[phase], types = table[Math.min(n, table.length) - 1];
    return U.sum(Array.from({ length: n }, (_, i) => shootItem(types[Math.min(i, types.length - 1)], '', round, mult, phase).arrows));
  }
  /** The volume setting as a multiplier on the arrow counts, with what it rests on.
      Automatic: a normal week asks for a little more than the recent weekly average, within sensible bounds;
      the load, peak and easy weeks and the phases still go on top. Without recent arrows the plan starts light. */
  function volumeOf(state, week, round, phase) {
    const v = state.plan.volume, cap = capacity(state, week), plain = plainWeek(state, round, phase);
    if (v !== 'auto') return { auto: false, mult: +v || 1, ...cap, plain };
    if (!cap.weeks || !plain) return { auto: true, mult: 0.75, ...cap, plain, start: true };
    // warm-ups and full rounds do not shrink with the volume, so the multiplier is searched for, not divided out
    const want = cap.perWeek * GROW;
    let lo = 0.3, hi = 2.5;
    for (let i = 0; i < 10; i++) { const mid = (lo + hi) / 2; if (plainWeek(state, round, phase, mid) < want) lo = mid; else hi = mid; }
    return { auto: true, mult: (lo + hi) / 2, ...cap, plain };
  }

  /** Everything planned for the week starting on `week` (a Monday). */
  function weekPlan(week, state) {
    const plan = state.plan;
    const phase = phaseOf(week, plan);
    const wave = ((weekIndex(week) % 4) + 4) % 4;
    const waved = phase === 'general' || phase === 'specific' || phase === 'build';
    const round = trainRound(week, state);
    const volume = volumeOf(state, week, round, phase), vol = volume.mult;
    const t = target(week, plan);
    const end = U.addDays(week, 6);
    const events = eventsOf(plan);
    const here = events.filter(e => e.date >= week && e.date <= end);                 // competitions this week
    const afterMain = events.some(e => e.priority === 'A' && e.date < week && U.dayDiff(e.date, week) <= 7);
    const important = here.some(e => e.priority === 'B');

    let mult = PHASES[phase].vol * (waved ? WAVE[wave] : 1) * vol;
    let note = waved ? WAVE_NAME[wave] : null;
    if (waved && afterMain) { mult = PHASES[phase].vol * 0.7 * vol; note = 'Recovery week'; }
    else if (waved && important) { mult = PHASES[phase].vol * Math.min(WAVE[wave], 0.8) * vol; note = 'Lighter for the competition'; }
    const scheme = waved && (afterMain || important) ? SCHEME.light : schemeOf(phase, wave);
    const items = [];

    // time off comes first: its days leave the rhythm, and the week is planned afresh with the days that remain
    const off = d => awayOn(U.addDays(week, d), plan);
    let shootDays = [...plan.shootDays].sort((a, b) => a - b).filter(d => !blocks(off(d), 'shoot'));
    let strengthDays = [...plan.strengthDays].sort((a, b) => a - b).filter(d => !blocks(off(d), 'strength'));
    const sharpenDays = new Set();
    for (const e of here) {
      const day = U.dayDiff(week, e.date), main = e.priority === 'A', pr = PRIORITY[e.priority] || PRIORITY.C;
      if (main) {                                             // nothing after the main competition, strength only early in the week
        shootDays = shootDays.filter(d => d < day);
        strengthDays = strengthDays.filter(d => d <= day - 3).slice(0, 1);
      } else if (e.priority === 'B') {                        // fresh arms: sharpen before, no strength in the two days before, a day off after
        shootDays = shootDays.filter(d => d !== day && d !== day + 1);
        strengthDays = strengthDays.filter(d => d < day - 2 || d > day);
        const before = shootDays.filter(d => d < day).pop();
        if (before != null && day - before <= 3) sharpenDays.add(before);
      } else {                                                // takes the place of that day's session, or of the one next to it
        const swap = shootDays.includes(day) ? day : shootDays.find(d => d === day + 1) ?? shootDays.find(d => d === day - 1);
        shootDays = shootDays.filter(d => d !== swap);
      }
      items.push({ ref: `${e.date}:e:${e.id}`, date: e.date, kind: 'event', title: e.name || 'Competition', icon: pr.icon, priority: e.priority, event: e,
        focus: main ? 'Trust your shot. Same routine as in training — nothing new today.'
          : e.priority === 'B' ? 'Full competition routine. Treat it as a rehearsal for your main goal and note what the day taught you.'
          : 'A training session with a scoreboard: pick one process goal for today and judge the day by it, not by the score.',
        phase, scored: true, roundId: eventRound(e, state).id, competition: true });
    }

    if (shootDays.length) {
      const table = TEMPLATE[phase];
      const types = table[Math.min(shootDays.length, table.length) - 1];
      // In competition week the last sessions before the event are the sharpening ones.
      const offset = Math.max(0, types.length - shootDays.length);
      shootDays.forEach((d, i) => {
        const type = sharpenDays.has(d) ? 'sharpen' : types[Math.min(i + offset, types.length - 1)];
        items.push(shootItem(type, U.addDays(week, d), round, mult, phase));
      });
    }

    // strength: the standard three in their order, or the archer's own choice of workouts taken in turn across the weeks
    const rot = rotationOf(state), std = rot.join() === 'A,B,C', wi = weekIndex(week), perWeek = strengthDays.length;
    const order = std && phase === 'precomp' ? ['A', 'C', 'B'] : rot;
    strengthDays.forEach((d, i) => {
      const id = !std ? order[(((wi * perWeek + i) % order.length) + order.length) % order.length]
        : perWeek === 1 ? order[((wi % 3) + 3) % 3]
        : perWeek === 2 && i === 1 ? (wi % 2 ? order[2] : order[1])
        : order[i % 3];
      const item = strengthItem(id, U.addDays(week, d), scheme, phase, state);
      if (item) items.push(item);
    });

    // extra trainings: sessions added on top of the rhythm, on any day, time off included
    for (const x of plan.extras || []) {
      if (!x.date || x.date < week || x.date > end) continue;
      const item = x.kind === 'strength' ? strengthItem(x.type, x.date, scheme, phase, state) : (SHOOT[x.type] ? shootItem(x.type, x.date, round, mult, phase) : null);
      if (item) items.push({ ...item, ref: `${x.date}:x:${x.id}`, extra: x });
    }

    const rank = { event: 0, shoot: 1, strength: 2 };
    items.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : rank[a.kind] - rank[b.kind]);
    return {
      week, phase, phaseInfo: PHASES[phase], wave: note, scheme, items, round, events: here, volume,
      away: awayOf(plan).filter(a => a.from <= end && a.to >= week), awayDays: WEEK.filter(d => off(d)).length,
      target: t, weeksToEvent: t ? weeksUntil(week, t.date) : null,
      targets: {
        arrows: U.sum(items.filter(i => i.kind === 'shoot').map(i => i.arrows)),
        shoot: items.filter(i => i.kind !== 'strength').length,
        strength: items.filter(i => i.kind === 'strength').length,
      },
    };
  }

  /** Has this planned item been done? Returns the log that fulfilled it, true for a manual tick, or false. */
  function doneBy(item, state) {
    const log = item.kind === 'strength'
      ? state.strength.find(g => g.planRef === item.ref)
      : state.sessions.find(s => s.planRef === item.ref);
    return log || (state.done[item.ref] ? true : false);
  }

  /** Planned item of the given kind on a date that is still open — used to attach free logs to the plan. */
  function openRef(state, date, kind) {
    const wp = weekPlan(U.weekStart(date), state);
    const item = wp.items.find(i => i.date === date && (i.kind === kind || (kind === 'shoot' && i.kind === 'event')) && !doneBy(i, state));
    return item ? item.ref : null;
  }

  function weekProgress(week, state) {
    const wp = weekPlan(week, state);
    const end = U.addDays(week, 6);
    const inWeek = d => d >= week && d <= end;
    const arrows = U.sum(state.sessions.filter(s => inWeek(s.date)).map(Stats.arrowCount));
    // an extra training counts once it is done; left open, it does not hold the week back
    const counted = wp.items.filter(i => !i.extra || doneBy(i, state));
    const shoot = counted.filter(i => i.kind !== 'strength' && doneBy(i, state)).length;
    const strength = counted.filter(i => i.kind === 'strength' && doneBy(i, state)).length;
    const planned = counted.length;
    const done = counted.filter(i => doneBy(i, state)).length;
    const targets = {
      arrows: U.sum(counted.filter(i => i.kind === 'shoot').map(i => i.arrows)),
      shoot: counted.filter(i => i.kind !== 'strength').length,
      strength: counted.filter(i => i.kind === 'strength').length,
    };
    return { wp, arrows, shoot, strength, planned, done, targets, complete: counted.some(i => !i.extra) && done >= planned };
  }

  /** The session type an extra training on this date would add best: the first one of the phase the week does not have yet. */
  function suggestExtra(date, state) {
    const wp = weekPlan(U.weekStart(date), state);
    const have = new Set(wp.items.filter(i => i.kind === 'shoot').map(i => i.type));
    const table = TEMPLATE[wp.phase], indoor = wp.round.env === 'indoor';
    return table[table.length - 1].map(t => (t === 'far' && indoor ? 'volume' : t)).find(t => !have.has(t)) || 'technique';
  }

  /** The plan item an extra training { date, kind, type } turns into. */
  function extraItem(x, state) {
    if (!x.date) return null;
    return weekPlan(U.weekStart(x.date), { ...state, plan: { ...state.plan, extras: [{ ...x, id: x.id || 'new' }] } }).items.find(i => i.extra) || null;
  }

  /** How many planned sessions a time off takes out of the plan: { shoot, strength }. */
  function awayEffect(entry, state) {
    const others = (state.plan.away || []).filter(a => a.id !== entry.id);
    const without = { ...state, plan: { ...state.plan, away: others, extras: [] } };
    const within = { ...state, plan: { ...state.plan, away: [...others, entry], extras: [] } };
    const count = (st, week, kind) => weekPlan(week, st).items.filter(i => i.kind === kind).length;
    const out = { shoot: 0, strength: 0 };
    for (let w = U.weekStart(entry.from), n = 0; w <= entry.to && n < 60; w = U.addDays(w, 7), n++) {
      out.shoot += count(without, w, 'shoot') - count(within, w, 'shoot');
      out.strength += count(without, w, 'strength') - count(within, w, 'strength');
    }
    return out;
  }

  return { PHASES, PRIORITY, AWAY, AWAY_MODE, SHOOT, EX, AREAS, WORKOUTS, SCHEME, exOf, workoutsOf, rotationOf, resolve, capacity, weekPlan, doneBy, openRef, weekProgress, workout, phaseOf, eventsOf, eventRound, target,
    awayOn, daysOff, suggestExtra, extraItem, awayEffect };
})();

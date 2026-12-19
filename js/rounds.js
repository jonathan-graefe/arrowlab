'use strict';
/* Target faces, rounds and the rule for turning a plotted position into a score.
   All lengths in cm, measured from the face centre; +x = right, +y = high. */
const Rounds = (() => {
  // A WA face of diameter D has 10 rings of width D/20. ring k (1..10) reaches out to (11-k)*w.
  // compoundInner: only the inner ring scores 10 (WA compound indoors). Otherwise the whole 10 ring scores 10
  // and the inner ring is the X — a tie-break, or worth xValue points where a format says so.
  const FACES = {
    wa80_6:  { id: 'wa80_6',  short: '80 cm 6-ring', name: '80 cm · 6-ring (5–X)', dia: 80, minRing: 5, compoundInner: false },
    wa40_c:  { id: 'wa40_c',  short: '40 cm spot', name: '40 cm spot · compound inner 10', dia: 40, minRing: 6, compoundInner: true, spots: 'vertical' },
    vegas40: { id: 'vegas40', short: '40 cm Vegas', name: '40 cm Vegas spot · 6–X, big 10', dia: 40, minRing: 6, compoundInner: false, spots: 'triangle' },
    lanc40:  { id: 'lanc40',  short: '40 cm · X = 11', name: '40 cm spot · X counts 11', dia: 40, minRing: 6, compoundInner: false, xValue: 11, spots: 'vertical' },
    wa60_c:  { id: 'wa60_c',  short: '60 cm spot', name: '60 cm spot · compound inner 10', dia: 60, minRing: 6, compoundInner: true, spots: 'vertical' },
    wa122:   { id: 'wa122',   short: '122 cm', name: '122 cm · full face', dia: 122, minRing: 1, compoundInner: false },
    wa80:    { id: 'wa80',    short: '80 cm', name: '80 cm · full face', dia: 80, minRing: 1, compoundInner: false },
  };

  // Triple-spot faces: where the three spots sit, in units of one spot's outer radius (+y = high), in shooting order.
  // Every arrow is stored with its spot and its position relative to that spot's centre.
  const SPOTS = {
    vertical: { name: 'Vertical triple', labels: ['Top', 'Middle', 'Bottom'], at: [[0, 2.2], [0, 0], [0, -2.2]] },
    triangle: { name: 'Triangle (Vegas)', labels: ['Bottom left', 'Top', 'Bottom right'], at: [[-1.1, -0.95], [0, 0.95], [1.1, -0.95]] },
  };

  // full: counts as a round score (personal bests, round statistics). goalable: can be chosen as the indoor goal round.
  // half: the round the plan uses for half-length scored sessions. ladder: score badges on the way to the goal.
  // stages: rounds shot at several distances, in shooting order.
  // team: a match — `size` archers shoot `each` arrows per end; the opponent's score can be tracked and a tie goes to a shoot-off.
  const ROUNDS = {
    wa18_60: { id: 'wa18_60', name: 'WA 18 m · 60 arrows (inner 10)', short: 'WA 18 m', env: 'indoor', distance: 18, face: 'wa40_c',
      ends: 20, perEnd: 3, max: 600, endSec: 120, full: true, goalable: true, half: 'half18', ladder: [560, 570, 575, 580], badgeKey: 'wa18' },
    vegas300: { id: 'vegas300', name: 'Vegas 300 · 30 arrows (6–X)', short: 'Vegas 300', env: 'indoor', distance: 18, face: 'vegas40',
      ends: 10, perEnd: 3, max: 300, endSec: 120, full: true, goalable: true, ladder: [285, 290, 295, 298], waAs: 'half18' },
    vegas18_60: { id: 'vegas18_60', name: 'Vegas 600 · 60 arrows (6–X)', short: 'Vegas 600', env: 'indoor', distance: 18, face: 'vegas40',
      ends: 20, perEnd: 3, max: 600, endSec: 120, full: true, goalable: true, half: 'vegas300', ladder: [570, 580, 585, 590, 595], waAs: 'wa18_60' },
    vegas900: { id: 'vegas900', name: 'Vegas 900 · 90 arrows (6–X)', short: 'Vegas 900', env: 'indoor', distance: 18, face: 'vegas40',
      ends: 30, perEnd: 3, max: 900, endSec: 120, full: true, goalable: true, half: 'vegas300', ladder: [855, 870, 880, 885, 890] },
    wa25_60: { id: 'wa25_60', name: 'WA 25 m · 60 arrows (inner 10)', short: 'WA 25 m', env: 'indoor', distance: 25, face: 'wa60_c',
      ends: 20, perEnd: 3, max: 600, endSec: 120, full: true, goalable: true, ladder: [560, 570, 575, 580] },
    lanc60: { id: 'lanc60', name: 'Lancaster scoring · 18 m · 60 arrows (X = 11)', short: 'Lancaster', env: 'indoor', distance: 18, face: 'lanc40',
      ends: 20, perEnd: 3, max: 660, endSec: 120, full: true, goalable: true, ladder: [620, 630, 640, 645] },
    half18: { id: 'half18', name: 'Half WA 18 m · 30 arrows', short: '½ 18 m', env: 'indoor', distance: 18, face: 'wa40_c',
      ends: 10, perEnd: 3, max: 300, endSec: 120 },
    match18: { id: 'match18', name: 'Individual match · 18 m · 15 arrows', short: 'Match 18 m', env: 'indoor', distance: 18, face: 'wa40_c',
      ends: 5, perEnd: 3, max: 150, endSec: 120, team: { size: 1, each: 3 } },
    team18: { id: 'team18', name: 'Team match · 18 m · 24 arrows', short: 'Team 18 m', env: 'indoor', distance: 18, face: 'wa40_c',
      ends: 4, perEnd: 6, max: 240, endSec: 120, team: { size: 3, each: 2 } },
    mixed18: { id: 'mixed18', name: 'Mixed team match · 18 m · 16 arrows', short: 'Mixed 18 m', env: 'indoor', distance: 18, face: 'wa40_c',
      ends: 4, perEnd: 4, max: 160, endSec: 80, team: { size: 2, each: 2 } },

    wa720_50: { id: 'wa720_50', name: 'WA 720 · 50 m', short: 'WA 720', env: 'outdoor', distance: 50, face: 'wa80_6',
      ends: 12, perEnd: 6, max: 720, endSec: 240, full: true, goalable: true, half: 'half720', ladder: [650, 670, 680, 690, 695], badgeKey: 'wa720' },
    wa1440_m: { id: 'wa1440_m', name: 'WA 1440 · 90 / 70 / 50 / 30 m', short: 'WA 1440', env: 'outdoor', max: 1440, endSec: 240, full: true,
      stages: [{ distance: 90, face: 'wa122', ends: 6, perEnd: 6 }, { distance: 70, face: 'wa122', ends: 6, perEnd: 6 },
               { distance: 50, face: 'wa80_6', ends: 12, perEnd: 3 }, { distance: 30, face: 'wa80_6', ends: 12, perEnd: 3 }] },
    wa1440_w: { id: 'wa1440_w', name: 'WA 1440 · 70 / 60 / 50 / 30 m', short: 'WA 1440 (70 m)', env: 'outdoor', max: 1440, endSec: 240, full: true,
      stages: [{ distance: 70, face: 'wa122', ends: 6, perEnd: 6 }, { distance: 60, face: 'wa122', ends: 6, perEnd: 6 },
               { distance: 50, face: 'wa80_6', ends: 12, perEnd: 3 }, { distance: 30, face: 'wa80_6', ends: 12, perEnd: 3 }] },
    half720: { id: 'half720', name: 'Half WA 720 · 36 arrows', short: '½ 720', env: 'outdoor', distance: 50, face: 'wa80_6',
      ends: 6, perEnd: 6, max: 360, endSec: 240 },
    match50: { id: 'match50', name: 'Individual match · 50 m · 15 arrows', short: 'Match 50 m', env: 'outdoor', distance: 50, face: 'wa80_6',
      ends: 5, perEnd: 3, max: 150, endSec: 120, team: { size: 1, each: 3 } },
    team50: { id: 'team50', name: 'Team match · 50 m · 24 arrows', short: 'Team 50 m', env: 'outdoor', distance: 50, face: 'wa80_6',
      ends: 4, perEnd: 6, max: 240, endSec: 120, team: { size: 3, each: 2 } },
    mixed50: { id: 'mixed50', name: 'Mixed team match · 50 m · 16 arrows', short: 'Mixed 50 m', env: 'outdoor', distance: 50, face: 'wa80_6',
      ends: 4, perEnd: 4, max: 160, endSec: 80, team: { size: 2, each: 2 } },

    // shootOff: single arrows, each one decided on its own (higher value, then closer to the centre). `like`: the round its arrows are compared with.
    so18: { id: 'so18', name: 'Shoot-off · 18 m · single arrows', short: 'Shoot-off 18 m', env: 'indoor', distance: 18, face: 'wa40_c',
      ends: 0, perEnd: 1, max: 0, shootOff: true, like: 'wa18_60' },
    so50: { id: 'so50', name: 'Shoot-off · 50 m · single arrows', short: 'Shoot-off 50 m', env: 'outdoor', distance: 50, face: 'wa80_6',
      ends: 0, perEnd: 1, max: 0, shootOff: true, like: 'wa720_50' },

    free: { id: 'free', name: 'Free practice — own distance and face', short: 'Practice', env: 'outdoor', distance: 50, face: 'wa80_6',
      ends: 0, perEnd: 6, max: 0 },
  };

  /** Rounds as offered when starting a session. */
  const MENU = [
    { group: 'Indoor', ids: ['wa18_60', 'half18', 'vegas300', 'vegas18_60', 'vegas900', 'wa25_60', 'lanc60'] },
    { group: 'Outdoor', ids: ['wa720_50', 'half720', 'wa1440_m', 'wa1440_w'] },
    { group: 'Matches and teams', ids: ['match18', 'team18', 'mixed18', 'match50', 'team50', 'mixed50'] },
    { group: 'Shoot-off', ids: ['so18', 'so50'] },
    { group: 'Practice', ids: ['free'] },
  ];

  const ringWidth = face => face.dia / 20;
  const outerRadius = face => (11 - face.minRing) * ringWidth(face);
  /** Highest value a single arrow can score on a face. */
  const maxValue = face => face.xValue || 10;

  // ---------------------------------------------------------------- rounds and their distances

  const stagesOf = r => r.stages || (r.ends ? [{ distance: r.distance, face: r.face, ends: r.ends, perEnd: r.perEnd }] : []);
  const arrowsIn = r => stagesOf(r).reduce((n, st) => n + st.ends * st.perEnd, 0);
  const endsIn = r => stagesOf(r).reduce((n, st) => n + st.ends, 0);

  /** Distance, face and arrows per end for end number i (0-based) of a session. `first` is the stage's first end. */
  function endSpec(s, i) {
    const r = ROUNDS[s.roundId];
    if (r && r.stages) {
      let first = 0;
      for (let k = 0; k < r.stages.length; k++) {
        const st = r.stages[k];
        if (i < first + st.ends || k === r.stages.length - 1) return { stage: k, stages: r.stages.length, first, distance: st.distance, faceId: st.face, perEnd: st.perEnd };
        first += st.ends;
      }
    }
    return { stage: 0, stages: 1, first: 0, distance: s.distance, faceId: s.faceId, perEnd: s.perEnd };
  }

  /** Target faces an end is spread over: 1, or 2 when half of each end is shot on a second face. */
  const facesOf = s => (s.faces > 1 ? 2 : 1);
  const twice = (at, dx) => [...at.map(([x, y]) => [x - dx, y]), ...at.map(([x, y]) => [x + dx, y])];
  const LAYOUTS = {
    vertical: { ...SPOTS.vertical, key: 'vertical', base: 'vertical', faces: 1, per: 1 },
    triangle: { ...SPOTS.triangle, key: 'triangle', base: 'triangle', faces: 1, per: 1 },
    vertical2: { key: 'vertical2', base: 'vertical', faces: 2, per: 1, name: 'Two vertical triples', at: twice(SPOTS.vertical.at, 1.25),
      labels: [1, 2].flatMap(k => SPOTS.vertical.labels.map(l => `${k} · ${l}`)) },
    triangle2: { key: 'triangle2', base: 'triangle', faces: 2, per: 1, name: 'Two triangles', at: twice(SPOTS.triangle.at, 2.6),
      labels: [1, 2].flatMap(k => SPOTS.triangle.labels.map(l => `${k} · ${l}`)) },
  };
  /**
   * Where the arrows of an end go when they are told apart: the spots in shooting order (`at`, in units of one spot's outer radius),
   * their `labels`, and `per` = arrows on each spot per end. Every arrow carries the number of its spot.
   *   one triple face:   3 arrows, one per spot
   *   two triple faces:  6 arrows, one per spot, the first three on face 1
   *   two single faces:  half of the end on each
   * null: one face, the arrows of an end are not told apart.
   */
  function spotsOf(s) {
    const faces = facesOf(s), triple = s.spots && SPOTS[s.spots];
    if (triple) return s.perEnd === 3 * faces ? LAYOUTS[s.spots + (faces > 1 ? '2' : '')] : null;
    if (faces > 1 && s.perEnd > 1 && s.perEnd % 2 === 0) {
      return { key: 'faces2', base: null, faces: 2, per: s.perEnd / 2, name: 'Two faces', at: [[-1.15, 0], [1.15, 0]], labels: ['Face 1', 'Face 2'] };
    }
    return null;
  }
  /** Ends a session's round has when it is shot with the session's arrows per end (60 arrows in ends of six: 10 ends). 0: open-ended. */
  function endsFor(s) {
    const r = ROUNDS[s.roundId];
    if (!r) return 0;
    return !r.stages && r.ends && s.perEnd && s.perEnd !== r.perEnd ? Math.ceil(r.ends * r.perEnd / s.perEnd) : endsIn(r);
  }
  /** Match format of a session's round ({ size, each }), or null. */
  const teamOf = s => (ROUNDS[s.roundId] && ROUNDS[s.roundId].team) || null;

  // ---------------------------------------------------------------- goals

  /** The two rounds the goals, the plan and the home screen are built around. */
  function goalRounds(profile) {
    const r = ROUNDS[profile.roundIndoor];
    return { indoor: r && r.goalable && r.env === 'indoor' ? r.id : 'wa18_60', outdoor: 'wa720_50' };
  }
  /** Goal score for a round, or null when it is not one of the two goal rounds. */
  function goalFor(profile, roundId) {
    const g = goalRounds(profile);
    return roundId === g.indoor ? profile.goalIndoor : roundId === g.outdoor ? profile.goalOutdoor : null;
  }

  // ---------------------------------------------------------------- scoring

  /** Scoring zones from the centre outwards: [{v, x, r}] with r = outer radius of the zone. */
  function zones(face) {
    const w = ringWidth(face), z = [];
    if (face.compoundInner) {
      z.push({ v: 10, x: false, r: w / 2 });                 // only the inner ten scores 10
      for (let k = 9; k >= face.minRing; k--) z.push({ v: k, x: false, r: (11 - k) * w });
    } else {
      z.push({ v: maxValue(face), x: true, r: w / 2 });      // X = inner ten
      for (let k = 10; k >= face.minRing; k--) z.push({ v: k, x: false, r: (11 - k) * w });
    }
    return z;
  }

  /** Score of an arrow at (x, y). A shaft touching a line takes the higher value. */
  function scoreAt(face, x, y, arrowDiaMm) {
    const r = Math.hypot(x, y) - (arrowDiaMm || 0) / 20;
    for (const z of zones(face)) if (r <= z.r) return { s: z.v, x: z.x };
    return { s: 0, x: false };
  }

  /** Values offered on the keypad for a face, best first. */
  function keypadValues(face) {
    const vals = face.compoundInner ? [] : [{ s: maxValue(face), x: true, label: 'X' }];
    for (let k = 10; k >= face.minRing; k--) vals.push({ s: k, x: false, label: String(k) });
    vals.push({ s: 0, x: false, label: 'M' });
    return vals;
  }

  const label = a => a.s === 0 ? 'M' : (a.x ? 'X' : String(a.s));
  const ringClass = sc => sc >= 9 ? 'r-gold' : sc >= 7 ? 'r-red' : sc >= 5 ? 'r-blue' : sc >= 3 ? 'r-black' : sc >= 1 ? 'r-white' : 'r-miss';
  const RING_FILL = k => k >= 9 ? '#ffe04a' : k >= 7 ? '#ed3b3b' : k >= 5 ? '#41b6e6' : k >= 3 ? '#1d1d1d' : '#ffffff';

  return { FACES, SPOTS, ROUNDS, MENU, spotsOf, facesOf, endsFor, teamOf, ringWidth, outerRadius, maxValue, stagesOf, arrowsIn, endsIn, endSpec, goalRounds, goalFor,
    zones, scoreAt, keypadValues, label, ringClass, RING_FILL };
})();

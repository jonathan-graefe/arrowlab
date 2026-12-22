'use strict';
/* App state, kept on the device in localStorage. Everything else derives from it. */
const Store = (() => {
  const KEY = 'arrowlab.v1';

  const defaults = () => ({
    v: 1,
    createdAt: U.today(),
    profile: {
      name: '',
      club: '',                   // printed on scorecards
      division: '',               // competition class, printed on scorecards
      goalOutdoor: 700,           // WA 720
      goalIndoor: 585,            // for the indoor goal round below
      roundIndoor: 'wa18_60',     // WA inner-10 scoring, Vegas scoring, ... (see Rounds.ROUNDS, goalable)
      vegasAsWA: true,            // Vegas rounds also count in the WA statistics, scored X = 10 and 10 = 9
      entryMode: 'plot',          // 'plot' | 'keys'
      arrowMarks: 'scale',        // arrow marks on the target: 'scale' (real shaft size) | 'small' | 'large'
      theme: 'auto',              // 'auto' | 'light' | 'dark'
      lang: 'auto',               // 'auto' (the phone's language) | 'en' | 'de'
    },
    gear: gearDefaults({}),
    plan: {
      focus: 'indoor',            // which round the shooting plan is built around
      events: [],                 // competition calendar: { id, name, date, priority: 'A' | 'B' | 'C', roundId, place, notes }
      away: [],                   // days off the normal rhythm: { id, from, to, reason, mode: 'none' | 'strength' | 'shoot', note }
      extras: [],                 // extra trainings on top of the rhythm: { id, date, kind: 'shoot' | 'strength', type, note }
      shootDays: [1, 3, 5, 6],    // 0 = Monday
      strengthDays: [0, 2],
      volume: 'auto',             // arrow counts: 'auto' follows what is really shot, a number is a fixed multiplier
    },
    timers: { own: [], sound: true, vibrate: true, warnBeep: false, countdown: false, scoring: null, perArrow: 40 },   // own timer programmes and signal settings
    sessions: [],                 // scored and unscored shooting sessions
    strength: [],                 // strength / conditioning logs
    done: {},                     // planRef -> true for items ticked off without a log
    active: null,                 // the round that is being scored on screen
    paused: [],                   // other rounds that were started and are not finished yet
    workout: null,                // strength workout in progress
    daily: {},                    // task of the day: date -> { id, done, skip }
    strengthPlan: strengthDefaults(),   // changed and own strength workouts, own exercises (see js/plans.js)
    share: shareDefaults(),       // links to a coach, clubs and competitions (see js/share.js)
  });

  /** coach: my own coach link. athletes: coach links I was given. clubs, comps: rooms I created, joined or watch. */
  function shareDefaults() { return { coach: null, athletes: [], clubs: [], comps: [] }; }

  /** edits: standard workouts with a changed list. own: workouts of one's own. exercises: own exercises. rotation: the workouts the plan takes in turn. */
  function strengthDefaults() { return { edits: {}, own: [], exercises: [], rotation: null }; }

  /** Starting equipment: one bow and an arrow set each for outdoors and indoors. `old` = profile of a backup made before equipment existed. */
  function gearDefaults(old) {
    return {
      bows: [{ id: 'bow-1', name: 'My bow', drawWeightLbs: old.drawWeightLbs || 55, marks: [] }],
      arrows: [
        { id: 'arrows-out', name: 'Outdoor arrows', diaMm: old.arrowDiaOutdoorMm || 5.5 },
        { id: 'arrows-in', name: 'Indoor arrows', diaMm: old.arrowDiaIndoorMm || 9.3 },
      ],
      use: { indoor: { bowId: 'bow-1', arrowsId: 'arrows-in' }, outdoor: { bowId: 'bow-1', arrowsId: 'arrows-out' } },
      log: [],                    // dated notes on what was changed on the equipment
    };
  }

  let state = load();
  const listeners = new Set();

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return defaults();
      return migrate(JSON.parse(raw));
    } catch (e) {
      console.warn('Could not read saved data, starting fresh', e);
      return defaults();
    }
  }

  function migrate(data) {
    const d = defaults();
    const out = { ...d, ...data, profile: { ...d.profile, ...(data.profile || {}) }, plan: { ...d.plan, ...(data.plan || {}) } };
    const g = data.gear;
    if (!g || !Array.isArray(g.bows) || !g.bows.length || !Array.isArray(g.arrows) || !g.arrows.length) out.gear = gearDefaults(data.profile || {});
    else out.gear = { ...d.gear, ...g, use: { ...d.gear.use, ...(g.use || {}) }, log: g.log || [] };
    ['drawWeightLbs', 'arrowDiaOutdoorMm', 'arrowDiaIndoorMm'].forEach(k => delete out.profile[k]);   // live in gear now
    out.timers = { ...d.timers, ...(data.timers || {}) };
    if (!Array.isArray(out.timers.own)) out.timers.own = [];
    if (!Array.isArray(out.plan.events)) out.plan.events = [];
    if (!Array.isArray(out.plan.away)) out.plan.away = [];
    if (!Array.isArray(out.plan.extras)) out.plan.extras = [];
    if (out.plan.eventDate) out.plan.events.push({ id: 'ev-' + out.plan.eventDate, name: out.plan.eventName || 'Competition', date: out.plan.eventDate, priority: 'A', roundId: null });
    delete out.plan.eventName; delete out.plan.eventDate;                                             // the single "next competition" became the calendar
    out.share = { ...shareDefaults(), ...(data.share || {}) };
    for (const k of ['athletes', 'clubs', 'comps']) if (!Array.isArray(out.share[k])) out.share[k] = [];
    for (const k of ['seenBadges', 'badgeDates', 'planWeeks']) delete out[k];                          // the reward system is gone
    if (!Array.isArray(out.paused)) out.paused = [];
    if (!out.daily || typeof out.daily !== 'object') out.daily = {};
    const sp = { ...strengthDefaults(), ...(data.strengthPlan || {}) };
    out.strengthPlan = { edits: sp.edits || {}, own: Array.isArray(sp.own) ? sp.own : [], exercises: Array.isArray(sp.exercises) ? sp.exercises : [], rotation: Array.isArray(sp.rotation) ? sp.rotation : null };
    return out;
  }

  // While someone else's shared data is on screen, `state` is their data, held in memory only; `own` keeps this device's data.
  let own = null, viewing = null, shown = null, onBlocked = null;

  function persist(s) {
    try { localStorage.setItem(KEY, JSON.stringify(s)); }
    catch (e) { console.error('Saving failed', e); }
  }

  function save() {
    if (viewing) {                  // shared data is looked at, never changed: whatever was just altered is put back
      state = JSON.parse(shown);
      if (onBlocked) onBlocked();
      return;
    }
    persist(state);
    listeners.forEach(fn => fn(state));
  }

  /** Changes this device's own data, also while shared data is on screen. quiet: nothing is synchronised because of it. */
  function ownUpdate(fn, quiet) {
    const s = own || state;
    fn(s);
    persist(s);
    if (!own && !quiet) listeners.forEach(f => f(state));
  }

  /** Shows shared data read-only. info says whose it is. Language and appearance stay those of this device. */
  function view(data, info) {
    const mine = own || state, theirs = migrate(data);
    for (const k of ['lang', 'theme', 'entryMode']) theirs.profile[k] = mine.profile[k];
    theirs.active = null; theirs.paused = []; theirs.workout = null; theirs.share = shareDefaults();
    shown = JSON.stringify(theirs);
    own = mine; state = theirs; viewing = info;
  }

  function leave() { if (own) { state = own; own = null; viewing = null; shown = null; } }

  /** Mutate state inside fn, then persist and notify. */
  function update(fn) { fn(state); save(); }

  function exportJSON() {
    return JSON.stringify({ app: 'arrowlab', exportedAt: new Date().toISOString(), data: state }, null, 1);
  }

  function importJSON(text) {
    leave();
    const parsed = JSON.parse(text);
    const data = parsed && parsed.app === 'arrowlab' ? parsed.data : parsed;
    if (!data || !Array.isArray(data.sessions) || !data.profile) throw new Error('This file is not an ArrowLab backup.');
    // links made on this device stay usable: an older backup must not make a coach link impossible to stop
    const mine = state.share, next = migrate(data);
    next.share.coach = mine.coach || next.share.coach;
    for (const k of ['athletes', 'clubs', 'comps']) next.share[k] = [...mine[k], ...next.share[k].filter(x => !mine[k].some(y => y.id === x.id))];
    state = next;
    save();
  }

  function reset() { leave(); state = defaults(); save(); }

  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  return {
    get state() { return state; },
    get ownState() { return own || state; },
    get viewing() { return viewing; },
    update, own: ownUpdate, view, leave, save, exportJSON, importJSON, reset,
    set onBlocked(fn) { onBlocked = fn; },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
})();

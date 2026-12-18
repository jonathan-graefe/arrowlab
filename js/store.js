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
      volume: 1,                  // multiplier on arrow counts
    },
    timers: { own: [], sound: true, vibrate: true, warnBeep: false, countdown: false, scoring: null, perArrow: 40 },   // own timer programmes and signal settings
    sessions: [],                 // scored and unscored shooting sessions
    strength: [],                 // strength / conditioning logs
    done: {},                     // planRef -> true for items ticked off without a log
    active: null,                 // scoring session in progress
    workout: null,                // strength workout in progress
    seenBadges: [],
    badgeDates: {},               // badge id -> date earned
    planWeeks: {},                // week start -> true once every planned session was done
  });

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
    return out;
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { console.error('Saving failed', e); }
    listeners.forEach(fn => fn(state));
  }

  /** Mutate state inside fn, then persist and notify. */
  function update(fn) { fn(state); save(); }

  function exportJSON() {
    return JSON.stringify({ app: 'arrowlab', exportedAt: new Date().toISOString(), data: state }, null, 1);
  }

  function importJSON(text) {
    const parsed = JSON.parse(text);
    const data = parsed && parsed.app === 'arrowlab' ? parsed.data : parsed;
    if (!data || !Array.isArray(data.sessions) || !data.profile) throw new Error('This file is not an ArrowLab backup.');
    state = migrate(data);
    save();
  }

  function reset() { state = defaults(); save(); }

  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  return {
    get state() { return state; },
    update, save, exportJSON, importJSON, reset,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
})();

'use strict';
/* Equipment lookups. Bows (with sight, stabilisers and sight marks), arrow sets and the change log live in state.gear.
   The arrow set chosen for a session gives the shaft diameter for line cutters and for the arrow marks on the target. */
const Gear = (() => {
  const bow = (state, id) => state.gear.bows.find(b => b.id === id) || null;
  const arrows = (state, id) => state.gear.arrows.find(a => a.id === id) || null;

  /** Bow and arrow set a new indoor or outdoor session starts with. */
  function inUse(state, env) {
    const use = state.gear.use[env === 'indoor' ? 'indoor' : 'outdoor'] || {};
    return { bow: bow(state, use.bowId) || state.gear.bows[0], arrows: arrows(state, use.arrowsId) || state.gear.arrows[0] };
  }

  const diaOf = (set, env) => set && set.diaMm > 0 ? set.diaMm : (env === 'indoor' ? 9.3 : 5.5);
  /** Shaft diameter in mm of the arrows in use for an environment. */
  const dia = (state, env) => diaOf(inUse(state, env).arrows, env);
  /** Peak draw weight in lbs of the bow in use (for the season the plan is built around when no environment is given). */
  const drawWeight = (state, env) => { const b = inUse(state, env || state.plan.focus).bow; return b && b.drawWeightLbs > 0 ? b.drawWeightLbs : 0; };

  /** How many logged sessions used a bow or arrow set. */
  const sessionsWith = (state, key, id) => state.sessions.filter(s => s[key] === id).length;

  const bowLine = b => [b.model, b.drawWeightLbs ? `${U.fmt(b.drawWeightLbs, b.drawWeightLbs % 1 ? 1 : 0)} lbs` : null, b.drawLengthIn ? `${b.drawLengthIn}″` : null].filter(Boolean).join(' · ');
  const arrowLine = a => [a.shaft, a.diaMm ? `Ø ${U.fmt(a.diaMm, 1)} mm` : null, a.weightGr ? `${a.weightGr} gr` : null].filter(Boolean).join(' · ');

  return { bow, arrows, inUse, diaOf, dia, drawWeight, sessionsWith, bowLine, arrowLine };
})();

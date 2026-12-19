'use strict';
/* Every number the app shows is computed here from the raw logs. */
const Stats = (() => {
  const { sum, mean, sd, quantile } = U;

  const flat = s => (s.ends ? s.ends.flat() : []);
  /** In a team match only your own arrows count for your training volume, groups and ring statistics. */
  const isTeam = s => { const t = Rounds.teamOf(s); return !!(t && t.size > 1); };
  const mine = a => !a.who;
  const own = s => isTeam(s) ? flat(s).filter(mine) : flat(s);
  const faceOf = s => Rounds.FACES[s.faceId] || Rounds.FACES.wa80_6;
  /** Shot at several distances (WA 1440)? Then group statistics only make sense per distance. */
  const staged = s => !!(Rounds.ROUNDS[s.roundId] && Rounds.ROUNDS[s.roundId].stages);

  /** A session split by distance: one part for ordinary rounds, one per distance for multi-distance rounds. */
  function segments(s) {
    if (!staged(s)) return [{ distance: s.distance, face: faceOf(s), perEnd: s.perEnd, ends: s.ends, arrows: own(s) }];
    const out = [];
    s.ends.forEach((e, i) => {
      const sp = Rounds.endSpec(s, i);
      const seg = out[sp.stage] || (out[sp.stage] = { distance: sp.distance, face: Rounds.FACES[sp.faceId], perEnd: sp.perEnd, ends: [], arrows: [] });
      seg.ends.push(e); seg.arrows.push(...e);
    });
    return out.filter(Boolean);
  }

  /** All arrows shot in a session, scored or not (warm-up and drill arrows included). */
  const arrowCount = s => (s.kind === 'score' ? own(s).length : (s.arrows || 0)) + (s.extraArrows || 0);

  function totals(s) {
    const arrows = flat(s);
    const n = arrows.length;
    const total = sum(arrows.map(a => a.s));
    const dist = {};
    let xs = 0, tens = 0, nines = 0, misses = 0, plotted = 0;
    for (const a of arrows) {
      const key = Rounds.label(a);
      dist[key] = (dist[key] || 0) + 1;
      if (a.x) xs++;
      if (a.s >= 10) tens++;
      if (a.s === 9) nines++;
      if (a.s === 0) misses++;
      if (a.px != null) plotted++;
    }
    const round = Rounds.ROUNDS[s.roundId];
    const planned = round ? Rounds.arrowsIn(round) : 0;
    const fullEnds = s.ends.filter((e, i) => e.length === Rounds.endSpec(s, i).perEnd).map(e => sum(e.map(a => a.s)));
    const half = Math.floor(n / 2);
    return {
      n, total, avg: n ? total / n : NaN, tens, xs, nines, misses, dist, plotted, planned,
      complete: planned ? n >= planned : n > 0,
      max: planned ? round.max : n * Rounds.maxValue(faceOf(s)),
      endTotals: s.ends.filter(e => e.length).map(e => sum(e.map(a => a.s))),
      endSd: sd(fullEnds),
      bestEnd: fullEnds.length ? Math.max(...fullEnds) : NaN,
      worstEnd: fullEnds.length ? Math.min(...fullEnds) : NaN,
      firstHalf: sum(arrows.slice(0, half).map(a => a.s)),
      secondHalf: sum(arrows.slice(half, half * 2).map(a => a.s)),
    };
  }

  // ---------------------------------------------------------------- grouping

  /** Group statistics for plotted arrows [{px, py}] in cm. Returns null below 3 arrows. */
  function group(arrows) {
    const pts = arrows.filter(a => a.px != null);
    const n = pts.length;
    if (n < 3) return null;
    const mx = mean(pts.map(a => a.px)), my = mean(pts.map(a => a.py));
    let sxx = 0, syy = 0, sxy = 0;
    const radii = [];
    for (const a of pts) {
      const dx = a.px - mx, dy = a.py - my;
      sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
      radii.push(Math.hypot(dx, dy));
    }
    sxx /= n - 1; syy /= n - 1; sxy /= n - 1;
    radii.sort((a, b) => a - b);
    let spread = NaN;
    if (n <= 400) {
      spread = 0;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const d = Math.hypot(pts[i].px - pts[j].px, pts[i].py - pts[j].py);
        if (d > spread) spread = d;
      }
    }
    const tr = sxx + syy, det = sxx * syy - sxy * sxy;
    const disc = Math.sqrt(Math.max(0, tr * tr / 4 - det));
    const deg = (Math.atan2(mx, my) * 180 / Math.PI + 360) % 360;       // 0 = high, clockwise
    return {
      n, mx, my, sx: Math.sqrt(sxx), sy: Math.sqrt(syy), sxy,
      sigma: Math.sqrt((sxx + syy) / 2),                                 // circular-equivalent sigma
      meanRadius: mean(radii), cep: quantile(radii, 0.5), r95: quantile(radii, 0.95), spread,
      offset: Math.hypot(mx, my), clock: (Math.round(deg / 30) || 12),
      ellipse: { a: Math.sqrt(tr / 2 + disc), b: Math.sqrt(Math.max(0, tr / 2 - disc)), angle: 0.5 * Math.atan2(2 * sxy, sxx - syy) },
    };
  }

  /** Angular precision in milliradians: comparable between 18 m and 50 m. */
  const mrad = (sigmaCm, distanceM) => sigmaCm / distanceM * 10;

  /** Group of a whole session; null for multi-distance rounds, whose arrows cannot be pooled in centimetres. */
  const sessionGroup = s => staged(s) ? null : group(own(s));

  /** Best angular precision reached in a session, from any distance with at least `minArrows` plotted arrows. */
  function bestMrad(s, minArrows) {
    let best = Infinity;
    for (const seg of segments(s)) {
      const g = group(seg.arrows);
      if (g && g.n >= minArrows) best = Math.min(best, mrad(g.sigma, seg.distance));
    }
    return best;
  }

  /** What the same arrows would have scored with the group centred on the middle (per distance). */
  function centredScore(s) {
    if (isTeam(s)) return null;
    let total = 0, n = 0, any = false;
    for (const seg of segments(s)) {
      const g = group(seg.arrows);
      if (g) any = true;
      for (const a of seg.arrows) {
        total += g && a.px != null ? Rounds.scoreAt(seg.face, a.px - g.mx, a.py - g.my, s.arrowDiaMm).s : a.s; n++;
      }
    }
    return any ? { total, n } : null;
  }

  /** Precision over several sessions: per-session sigma pooled (so sight changes between days do not count). */
  function pooledSigma(sessions) {
    let num = 0, den = 0;
    for (const s of sessions) {
      const g = sessionGroup(s);
      if (!g || g.n < 12) continue;
      num += g.sigma * g.sigma * (g.n - 1); den += g.n - 1;
    }
    return den ? Math.sqrt(num / den) : NaN;
  }

  // ---------------------------------------------------------------- triple spots

  const spotRow = (label, arrows) => {
    const n = arrows.length, g = group(arrows);
    return { label, n, avg: n ? sum(arrows.map(a => a.s)) / n : NaN, tens: arrows.filter(a => a.s >= 10).length, xs: arrows.filter(a => a.x).length, group: g };
  };

  /** One session on a triple face, spot by spot: [{ label, n, avg, tens, xs, group }] or null. */
  function bySpot(s) {
    const lay = Rounds.spotsOf(s);
    if (!lay) return null;
    const arrows = flat(s);
    if (!arrows.some(a => a.spot != null)) return null;
    return lay.labels.map((label, k) => spotRow(label, arrows.filter(a => a.spot === k)));
  }

  /** Spots over several sessions. Each arrow is taken relative to its own session's group centre, so sight changes between
      days drop out and what is left is how each spot differs from the others: [{ label, n, avg, dx, dy, sigma }] or null. */
  function spotProfile(sessions) {
    const acc = {};
    for (const s of sessions) {
      const lay = Rounds.spotsOf(s);
      if (!lay || !lay.base) continue;
      const g = sessionGroup(s), tri = Rounds.SPOTS[lay.base];
      const a = acc[lay.base] = acc[lay.base] || { lay: tri, n: 0, rows: tri.labels.map(label => ({ label, s: [], x: [], y: [] })) };
      for (const arrow of flat(s)) {
        if (arrow.spot == null) continue;
        const row = a.rows[arrow.spot % 3];           // on two triple faces spots 3 to 5 are top, middle, bottom of the second face
        row.s.push(arrow.s); a.n++;
        if (g && g.n >= 12 && arrow.px != null) { row.x.push(arrow.px - g.mx); row.y.push(arrow.py - g.my); }
      }
    }
    const top = Object.keys(acc).sort((p, q) => acc[q].n - acc[p].n)[0];       // the layout shot most
    if (!top || acc[top].n < 9) return null;
    return { layout: top, rows: acc[top].rows.map(r => {
      const dx = mean(r.x), dy = mean(r.y);
      return { label: r.label, n: r.s.length, avg: mean(r.s), plotted: r.x.length, dx, dy,
        sigma: r.x.length > 2 ? Math.sqrt((sum(r.x.map(v => (v - dx) ** 2)) + sum(r.y.map(v => (v - dy) ** 2))) / (2 * (r.x.length - 1))) : NaN };
    }) };
  }

  // ---------------------------------------------------------------- ends on two faces

  /** The arrows of one end with their number in shooting order (from 0) and the face they were shot on (0 or 1).
      Where spots tell the arrows apart the spot gives the number, otherwise the order of entry. */
  function numbered(s, e) {
    const lay = Rounds.spotsOf(s);
    if (!lay) return e.map((a, no) => ({ a, no, face: 0 }));
    const seen = {}, perFace = lay.at.length / lay.faces;
    return e.map(a => { const sp = a.spot || 0; seen[sp] = seen[sp] || 0; return { a, no: sp * lay.per + seen[sp]++, face: Math.floor(sp / perFace) }; }).sort((p, q) => p.no - q.no);
  }

  /** A round shot in longer ends on two faces (six arrows on two triple faces), cut back into the ends of its format,
      so that it compares end by end with rounds shot the usual way. Every other session comes back as it is. */
  function standard(s) {
    const r = Rounds.ROUNDS[s.roundId], lay = Rounds.spotsOf(s);
    if (!r || r.stages || !r.perEnd || !s.perEnd || s.perEnd === r.perEnd || s.perEnd % r.perEnd || !lay || lay.faces < 2) return s;
    const ends = [];
    for (const e of s.ends) {
      const list = numbered(s, e);
      for (let j = 0; j < s.perEnd / r.perEnd; j++) {
        const part = list.filter(x => Math.floor(x.no / r.perEnd) === j).map(x => { const a = { ...x.a }; if (lay.base) a.spot %= 3; else delete a.spot; return a; });
        if (part.length) ends.push(part);
      }
    }
    return { ...s, perEnd: r.perEnd, faces: 1, shotAs: s.perEnd, ends };
  }

  /** Arrow by arrow over sessions shot on two faces: how arrow 1 … n of the end scores, and where it lands relative to the
      session's own centre. Sessions of the layout shot most are taken. Returns
      { perEnd, per, layout, sessions, n, rows: [{ no, face, label, n, avg, tens, plotted, dx, dy, sigma }], faces: [the same per face] } or null. */
  function arrowProfile(sessions) {
    const kinds = {};
    for (const s of sessions) {
      const lay = Rounds.spotsOf(s);
      if (!lay || lay.faces < 2) continue;
      const k = kinds[`${lay.key}:${s.perEnd}`] = kinds[`${lay.key}:${s.perEnd}`] || { lay, perEnd: s.perEnd, list: [], n: 0 };
      k.list.push(s); k.n += flat(s).length;
    }
    const top = Object.values(kinds).sort((p, q) => q.n - p.n)[0];
    if (!top || top.n < top.perEnd * 2) return null;
    const cell = () => ({ s: [], x: [], y: [] });
    const rows = Array.from({ length: top.perEnd }, cell), faces = [cell(), cell()];
    for (const s of top.list) {
      const g = sessionGroup(s), centred = g && g.n >= 12;
      for (const e of s.ends) for (const { a, no, face } of numbered(s, e)) {
        if (!rows[no]) continue;
        for (const c of [rows[no], faces[face]]) { c.s.push(a.s); if (centred && a.px != null) { c.x.push(a.px - g.mx); c.y.push(a.py - g.my); } }
      }
    }
    const out = (c, extra) => {
      const dx = mean(c.x), dy = mean(c.y), n = c.s.length;
      return { ...extra, n, avg: mean(c.s), tens: n ? c.s.filter(v => v >= 10).length / n : NaN, plotted: c.x.length, dx, dy,
        sigma: c.x.length > 2 ? Math.sqrt((sum(c.x.map(v => (v - dx) ** 2)) + sum(c.y.map(v => (v - dy) ** 2))) / (2 * (c.x.length - 1))) : NaN };
    };
    const per = top.perEnd / 2;
    return { perEnd: top.perEnd, per, layout: top.lay, sessions: top.list.length, n: top.n,
      rows: rows.map((c, no) => out(c, { no: no + 1, face: Math.floor(no / per) + 1, label: top.lay.labels[Math.floor(no / top.lay.per)] })),
      faces: faces.map((c, k) => out(c, { face: k + 1 })) };
  }

  // ---------------------------------------------------------------- shoot-offs

  /** Every single-arrow shoot-off of a format, oldest first, and the shoot-offs that decided tied matches at that distance:
      { arrows: [{ s, x, px, py, cm (from the centre), outcome, date, competition, id }], sessions, matches: [{ date, id, us, them, won }] }. */
  function shootOffs(state, roundId, from) {
    const r = Rounds.ROUNDS[roundId];
    const sessions = state.sessions.filter(s => s.kind === 'score' && s.roundId === roundId && (!from || s.date >= from) && flat(s).length).sort(byDate);
    const arrows = sessions.flatMap(s => s.ends.flatMap((e, i) => e.map(a => ({ ...a, cm: a.px != null ? Math.hypot(a.px, a.py) : null,
      outcome: (s.outcomes || [])[i] || null, date: s.date, competition: !!s.competition, id: s.id }))));
    const matches = state.sessions.filter(s => s.kind === 'score' && s.distance === r.distance && (!from || s.date >= from)).sort(byDate)
      .map(s => ({ s, m: match(s) })).filter(x => x.m && x.m.shootOff)
      .map(x => ({ date: x.s.date, id: x.s.id, us: x.m.shootOff.us, them: x.m.shootOff.them, won: x.m.result === 'win' ? true : x.m.result === 'loss' ? false : null }));
    return { arrows, sessions, matches };
  }

  // ---------------------------------------------------------------- matches

  /** Result of a match session: { us, them, result: 'win' | 'loss' | 'tie' | null, shootOff, members: [{ name, n, total, avg }] } or null. */
  function match(s) {
    const fmt = Rounds.teamOf(s);
    if (!fmt || !s.team) return null;
    const arrows = flat(s), t = s.team;
    const us = sum(arrows.map(a => a.s));
    const theirs = (t.them || []).filter(v => v != null);
    const them = theirs.length && theirs.length >= s.ends.filter(e => e.length).length ? sum(theirs) : null;
    let result = t.result || null, shootOff = null;
    if (them != null && s.ends.length >= Rounds.endsFor(s)) {
      result = us > them ? 'win' : us < them ? 'loss' : 'tie';
      const so = t.so;
      if (result === 'tie' && so && so.us != null && so.them != null) {
        shootOff = so;
        result = so.us > so.them ? 'win' : so.us < so.them ? 'loss' : so.closest === 'us' ? 'win' : so.closest === 'them' ? 'loss' : 'tie';
      }
    }
    const members = (t.members || []).map((name, k) => {
      const list = arrows.filter(a => (a.who || 0) === k);
      return { name, n: list.length, total: sum(list.map(a => a.s)), avg: list.length ? sum(list.map(a => a.s)) / list.length : NaN };
    });
    return { us, them, result, shootOff, members, size: fmt.size };
  }

  // ---------------------------------------------------------------- score model

  function normCdf(z) {
    const t = 1 / (1 + 0.2316419 * Math.abs(z));
    const d = 0.3989423 * Math.exp(-z * z / 2);
    const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
    return z > 0 ? 1 - p : p;
  }

  /** Expected arrow value for a centred, circular group of the given sigma (Rayleigh model). */
  function model(face, sigmaCm, arrowDiaMm) {
    const a = (arrowDiaMm || 0) / 20;
    let prev = 0, m = 0, m2 = 0, pTen = 0;
    for (const z of Rounds.zones(face)) {
      const p = 1 - Math.exp(-((z.r + a) ** 2) / (2 * sigmaCm * sigmaCm));
      const dp = p - prev;
      m += z.v * dp; m2 += z.v * z.v * dp;
      if (z.v === 10) pTen += dp;
      prev = p;
    }
    return { mean: m, variance: m2 - m * m, pTen };
  }

  /** Group sigma (cm) needed to average `avg` points per arrow. */
  function sigmaForAvg(face, avg, arrowDiaMm) {
    let lo = 0.01, hi = 80;
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (model(face, mid, arrowDiaMm).mean > avg) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  /** Chance of reaching `goal` on a given day, from the spread of recent round totals. */
  function goalChance(roundTotals, goal) {
    if (roundTotals.length < 3) return NaN;
    const spread = Math.max(sd(roundTotals) || 0, 1.5);
    return 1 - normCdf((goal - 0.5 - mean(roundTotals)) / spread);
  }

  // ---------------------------------------------------------------- selections

  const byDate = (a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.time || '') < (b.time || '') ? -1 : 1;

  // ---- Vegas rounds scored the WA compound way: the X is the inner 10, the rest of the big 10 counts 9
  const waValue = a => (a.x ? 10 : Math.min(a.s, 9));
  const onVegasFace = s => s.kind === 'score' && s.faceId === 'vegas40';
  const waTotal = s => sum(flat(s).map(waValue));
  /** The WA round a Vegas session stands for (Vegas 600 → WA 18 m, Vegas 300 → half round), or null. */
  const waRoundOf = s => (onVegasFace(s) && Rounds.ROUNDS[s.roundId] && Rounds.ROUNDS[s.roundId].waAs) || null;
  /** The same session as a WA round; `from` names the round it was shot as. */
  const waEquivalent = s => ({ ...s, roundId: waRoundOf(s) || s.roundId, faceId: 'wa40_c', from: s.roundId,
    ends: s.ends.map(e => e.map(a => ({ ...a, s: waValue(a), x: false }))) });
  const countsVegas = state => state.profile.vegasAsWA !== false;

  /** Complete scored rounds of one round type, oldest first. With the profile option on, Vegas rounds join their WA counterpart. */
  function rounds(state, roundId, from) {
    const list = state.sessions.filter(s => s.kind === 'score' && s.roundId === roundId && (!from || s.date >= from) && totals(s).complete).map(standard);
    if (countsVegas(state)) {
      for (const s of state.sessions) {
        if (waRoundOf(s) === roundId && (!from || s.date >= from) && totals(s).complete) list.push(waEquivalent(s));
      }
    }
    return list.sort(byDate);
  }

  /** Every scored session shot at the same distance as a round, whatever the format (other rounds, half rounds, matches, practice):
      the group in centimetres does not depend on how the face is scored. */
  function scoredLike(state, roundId, from) {
    const r = Rounds.ROUNDS[roundId];
    return state.sessions
      .filter(s => s.kind === 'score' && !staged(s) && r.distance && s.distance === r.distance && (!from || s.date >= from) && flat(s).length)
      .sort(byDate);
  }

  function best(state, roundId) {
    let pb = null;
    for (const s of rounds(state, roundId)) {
      const t = totals(s);
      if (!pb || t.total > pb.total || (t.total === pb.total && t.xs > pb.xs)) pb = { total: t.total, xs: t.xs, tens: t.tens, date: s.date, id: s.id };
    }
    return pb;
  }

  /** Headline numbers for a goal card. */
  function goalStatus(state, roundId) {
    const r = Rounds.ROUNDS[roundId], face = Rounds.FACES[r.face];
    const goal = Rounds.goalFor(state.profile, roundId);
    const dia = Gear.dia(state, r.env);
    const list = rounds(state, roundId);
    const tot = list.map(s => totals(s).total);
    const last5 = tot.slice(-5);
    const arrows = Rounds.arrowsIn(r);
    const needSigma = sigmaForAvg(face, goal / arrows, dia);
    const haveSigma = pooledSigma(scoredLike(state, roundId).slice(-5));
    return {
      round: r, goal, count: list.length, pb: best(state, roundId),
      last: tot.length ? tot[tot.length - 1] : NaN,
      avg5: mean(last5),
      chance: goalChance(tot.slice(-8), goal),
      needSigma, needMrad: mrad(needSigma, r.distance),
      haveSigma, haveMrad: mrad(haveSigma, r.distance),
      modelScore: isFinite(haveSigma) ? model(face, haveSigma, dia).mean * arrows : NaN,
    };
  }

  // ---------------------------------------------------------------- patterns inside a round

  /** Average arrow value per end number across rounds (a fatigue / warm-up curve). */
  function endProfile(sessions) {
    const acc = [];
    for (const s of sessions) s.ends.forEach((e, i) => {
      if (e.length !== Rounds.endSpec(s, i).perEnd) return;
      (acc[i] = acc[i] || []).push(sum(e.map(a => a.s)) / e.length);
    });
    return acc.map((v, i) => ({ end: i + 1, avg: mean(v), n: v.length }));
  }

  /** Where the group sits per end number, relative to that session's own centre (drift inside a round). */
  function driftProfile(sessions) {
    const acc = [];
    for (const s of sessions) {
      const g = sessionGroup(s);
      if (!g || g.n < 12) continue;
      standard(s).ends.forEach((e, i) => {
        const pts = e.filter(a => a.px != null && (!isTeam(s) || mine(a)));
        if (!pts.length) return;
        const slot = (acc[i] = acc[i] || { x: [], y: [] });
        slot.x.push(mean(pts.map(a => a.px)) - g.mx);
        slot.y.push(mean(pts.map(a => a.py)) - g.my);
      });
    }
    return acc.map((v, i) => ({ end: i + 1, x: mean(v.x), y: mean(v.y) }));
  }

  function ringDist(sessions) {
    const dist = {}; let n = 0;
    for (const s of sessions) for (const a of own(s)) { const k = Rounds.label(a); dist[k] = (dist[k] || 0) + 1; n++; }
    return { dist, n };
  }

  // ---------------------------------------------------------------- load

  /** Session load in arbitrary units: perceived exertion x minutes (Foster's session-RPE). */
  function load(s, isStrength) {
    const minutes = s.durationMin || (isStrength ? 45 : Math.round(arrowCount(s) * 0.7));
    return (s.rpe || 5) * minutes;
  }
  const minutesOf = (s, isStrength) => s.durationMin || (isStrength ? 45 : Math.round(arrowCount(s) * 0.7));

  /** Kilograms pulled: every arrow is one draw of the bow's peak weight. */
  const tonnageKg = (s, state) => arrowCount(s) * (s.drawWeightLbs || Gear.drawWeight(state, s.env) || 0) * 0.45359;

  /** Volume lifted in a strength log (kg x reps). */
  const liftVolume = log => sum(log.entries.flatMap(e => e.sets.filter(x => x.done).map(x => (x.kg || 0) * (x.reps || 0))));
  const holdSeconds = log => sum(log.entries.flatMap(e => e.sets.filter(x => x.done).map(x => x.sec || 0)));

  /** One row per week, oldest first. */
  function weekly(state, nWeeks, end) {
    const lastWeek = U.weekStart(end || U.today());
    const rows = [], index = {};
    for (let i = nWeeks - 1; i >= 0; i--) {
      const week = U.addDays(lastWeek, -7 * i);
      const row = { week, arrows: 0, shoot: 0, strength: 0, load: 0, minutes: 0, tonnageKg: 0, liftKg: 0, days: new Set() };
      rows.push(row); index[week] = row;
    }
    for (const s of state.sessions) {
      const row = index[U.weekStart(s.date)];
      if (!row) continue;
      row.arrows += arrowCount(s); row.shoot++; row.load += load(s, false); row.minutes += minutesOf(s, false);
      row.tonnageKg += tonnageKg(s, state); row.days.add(s.date);
    }
    for (const g of state.strength) {
      const row = index[U.weekStart(g.date)];
      if (!row) continue;
      row.strength++; row.load += load(g, true); row.minutes += minutesOf(g, true); row.liftKg += liftVolume(g); row.days.add(g.date);
    }
    return rows;
  }

  /** date -> arrows shot that day. */
  function dailyArrows(state) {
    const map = {};
    for (const s of state.sessions) map[s.date] = (map[s.date] || 0) + arrowCount(s);
    return map;
  }

  /** Acute:chronic workload ratio — this week's load against the 4-week average. */
  function acwr(state) {
    const t = U.today(), from7 = U.addDays(t, -6), from28 = U.addDays(t, -27);
    let acute = 0, chronic = 0;
    const add = (date, l) => { if (date >= from28 && date <= t) { chronic += l; if (date >= from7) acute += l; } };
    state.sessions.forEach(s => add(s.date, load(s, false)));
    state.strength.forEach(g => add(g.date, load(g, true)));
    return { acute, chronic: chronic / 4, ratio: chronic ? acute / (chronic / 4) : NaN };
  }

  function streaks(state) {
    const days = new Set([...state.sessions.map(s => s.date), ...state.strength.map(g => g.date)]);
    const t = U.today();
    let day = 0, cursor = days.has(t) ? t : U.addDays(t, -1);
    while (days.has(cursor)) { day++; cursor = U.addDays(cursor, -1); }
    const perWeek = {};
    days.forEach(d => { const w = U.weekStart(d); perWeek[w] = (perWeek[w] || 0) + 1; });
    const thisWeek = U.weekStart(t);
    // A week counts with three training days. Time off lowers that by one day for every two days off, and a week
    // that needs none is skipped: it neither counts nor breaks the run.
    const need = c => Math.max(0, 3 - Math.floor(Plans.daysOff(c, state.plan) / 2));
    const counts = c => (perWeek[c] || 0) >= need(c);
    const weeks = Object.keys(perWeek).sort();
    let week = 0, bestWeek = 0, run = 0;
    if (weeks.length) {
      // the week in progress adds to the run once it counts, and never breaks it
      for (let c = need(thisWeek) && counts(thisWeek) ? thisWeek : U.addDays(thisWeek, -7); c >= weeks[0]; c = U.addDays(c, -7)) {
        if (!need(c)) continue;
        if (!counts(c)) break;
        week++;
      }
      for (let c = weeks[0]; c <= thisWeek; c = U.addDays(c, 7)) {
        if (!need(c)) continue;
        if (counts(c)) { run++; bestWeek = Math.max(bestWeek, run); } else run = 0;
      }
    }
    return { day, week, bestWeek, activeDays: days.size, thisWeekDays: perWeek[thisWeek] || 0, need: need(thisWeek) };
  }

  function lifetime(state) {
    let arrows = 0, minutes = 0, kg = 0;
    for (const s of state.sessions) { arrows += arrowCount(s); minutes += minutesOf(s, false); kg += tonnageKg(s, state); }
    for (const g of state.strength) minutes += minutesOf(g, true);
    return { arrows, minutes, tonnes: kg / 1000, shoot: state.sessions.length, strength: state.strength.length };
  }

  return { flat, own, isTeam, bySpot, spotProfile, numbered, standard, arrowProfile, shootOffs, match, faceOf, staged, segments, sessionGroup, bestMrad, arrowCount, totals, group, mrad, centredScore, pooledSigma, normCdf, model, sigmaForAvg, goalChance,
    rounds, scoredLike, best, goalStatus, endProfile, driftProfile, ringDist, load, minutesOf, tonnageKg, liftVolume, holdSeconds,
    weekly, dailyArrows, acwr, streaks, lifetime, byDate, waTotal, waRoundOf, waEquivalent, countsVegas, onVegasFace };
})();

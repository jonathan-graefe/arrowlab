'use strict';
/* Sharing by link: a coach link, clubs and competitions.

   Each of them is a "room" on the share service (server/worker.js). Whoever writes into a room has a slot of
   their own there, so nobody ever overwrites anyone else and nothing has to be merged. Everything is encrypted
   on this device with the room's key before it leaves; the key travels only inside the link (after the #, which
   browsers never send to a server). What this device has created, joined or opened is kept in state.share. */
const Share = (() => {
  const MAX_COACH = 880000;       // the service takes 900 000 characters per slot
  const enc = new TextEncoder(), dec = new TextDecoder();

  // ---------------------------------------------------------------- bytes and encryption

  const b64 = bytes => {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const unb64 = str => {
    const s = atob(str.replace(/-/g, '+').replace(/_/g, '/')), out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  };
  const random = n => b64(crypto.getRandomValues(new Uint8Array(n)));
  /** Encryption needs a secure page: the app's https address, or localhost. */
  const available = () => !!(window.crypto && crypto.subtle && window.isSecureContext !== false);

  async function through(bytes, stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()); }
  const keys = new Map();
  const keyOf = k => { if (!keys.has(k)) keys.set(k, crypto.subtle.importKey('raw', unb64(k), 'AES-GCM', false, ['encrypt', 'decrypt'])); return keys.get(k); };

  /** value -> text only the holders of the key can read: [1 byte: packed?][12 bytes iv][AES-GCM]. */
  async function seal(key, value) {
    let bytes = enc.encode(JSON.stringify(value)), packed = 0;
    if (bytes.length > 300 && window.CompressionStream) {
      try { bytes = await through(bytes, new CompressionStream('deflate-raw')); packed = 1; } catch (e) { /* sent unpacked */ }
    }
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(key), bytes));
    const out = new Uint8Array(13 + body.length);
    out[0] = packed; out.set(iv, 1); out.set(body, 13);
    return b64(out);
  }
  async function open(key, text) {
    const raw = unb64(text);
    let bytes = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.subarray(1, 13) }, await keyOf(key), raw.subarray(13)));
    if (raw[0] === 1) bytes = await through(bytes, new DecompressionStream('deflate-raw'));
    return JSON.parse(dec.decode(bytes));
  }

  // ---------------------------------------------------------------- the service

  let transport = null;           // tests put an in-page service here instead of the network
  const base = () => ((typeof CONFIG !== 'undefined' && CONFIG.shareUrl) || '').replace(/\/+$/, '');
  const configured = () => !!(transport || base());
  const ready = () => configured() && available();
  const problem = (code, status) => { const e = new Error(code); e.code = code; e.status = status; return e; };

  async function call(method, path, opts = {}) {
    const headers = {};
    let body;
    if (opts.body !== undefined) { headers['content-type'] = 'application/json'; body = JSON.stringify(opts.body); }
    if (opts.text !== undefined) { headers['content-type'] = 'text/plain'; body = opts.text; }
    if (opts.token) headers.authorization = 'Bearer ' + opts.token;
    if (opts.join) headers['x-join'] = opts.join;
    if (opts.admin) headers['x-admin'] = opts.admin;
    let res;
    try { res = transport ? await transport(new Request('https://share.invalid' + path, { method, headers, body })) : await fetch(base() + path, { method, headers, body }); }
    catch (e) { throw problem('offline'); }
    let data = null;
    try { data = await res.json(); } catch (e) { /* no body */ }
    if (!res.ok) throw problem((data && data.error) || 'http', res.status);
    return data;
  }

  /** What to tell the user when the service says no. */
  function message(err) {
    const code = err && err.code;
    return code === 'offline' ? 'No connection. Try again when you are online.'
      : code === 'gone' ? 'This link no longer exists.'
      : code === 'bad_key' || code === 'wrong_kind' ? 'This link is incomplete or damaged.'
      : code === 'closed' ? 'This competition is closed.'
      : code === 'room_full' || code === 'full' ? 'There is no room left here.'
      : code === 'too_large' ? 'That is too much data to share.'
      : code === 'forbidden' || code === 'not_invited' ? 'This link does not allow that.'
      : code === 'empty' ? 'Nothing has been shared under this link yet.'
      : 'Sharing did not work. Try again later.';
  }

  // ---------------------------------------------------------------- rooms and links

  /** open: people who get the link with the join part may add a slot of their own. */
  async function createRoom(kind, meta, days, open_) {
    const ref = { id: random(12), key: random(32), admin: random(24), join: open_ ? random(18) : null };
    await call('POST', '/r', { body: { id: ref.id, kind, admin: ref.admin, join: ref.join || undefined, meta: await seal(ref.key, meta), days } });
    return ref;
  }

  async function readRoom(ref, since) {
    const r = await call('GET', `/r/${ref.id}${since ? '?since=' + since : ''}`);
    if (r.same) return { same: true, now: r.now };
    let meta;
    try { meta = await open(ref.key, r.meta); } catch (e) { throw problem('bad_key'); }
    const slots = [];
    for (const s of r.slots) {
      try { slots.push({ id: s.id, t: s.t, value: await open(ref.key, s.data) }); } catch (e) { /* written with another key: not for us */ }
    }
    return { now: r.now, kind: r.kind, closed: r.closed, expires: r.expires, ids: r.ids, meta, slots };
  }

  const writeSlot = async (ref, slot, token, value, how = {}) => call('PUT', `/r/${ref.id}/s/${slot}`, { text: await seal(ref.key, value), token, join: how.join, admin: how.admin });

  const home = () => location.origin + location.pathname;
  /** invite: with the join part, so the receiver can take part and not only look. */
  const link = (kind, ref, invite) => `${home()}#/${kind}/${ref.id}.${ref.key}${invite && ref.join ? '.' + ref.join : ''}`;
  /** The part of a link after #/<kind>/, or a whole pasted link. */
  function parse(text) {
    const m = /(?:#\/(coach|club|comp)\/)?([A-Za-z0-9_-]{8,64})\.([A-Za-z0-9_-]{20,64})(?:\.([A-Za-z0-9_-]{16,64}))?\s*$/.exec(String(text || '').trim());
    return m ? { kind: m[1] || null, id: m[2], key: m[3], join: m[4] || null } : null;
  }

  // ---------------------------------------------------------------- what this device knows

  const reg = () => Store.ownState.share;
  /** Changes the registry. It is bookkeeping, so by default nothing is synchronised because of it. */
  const put = (fn, quiet = true) => Store.own(s => fn(s.share), quiet);
  const clubOf = id => reg().clubs.find(c => c.id === id);
  const compOf = id => reg().comps.find(c => c.id === id);

  // ---------------------------------------------------------------- coach link: my side

  const SCOPE = { positions: true, notes: true, strength: true, plan: true, gear: true };
  const COACH_SLOT = 'training';           // a coach room has this one slot
  const status = { coach: null };          // { state: 'ok' | 'offline' | 'error', error }

  /** The part of my data a coach gets. positionsFrom: arrow positions only for sessions since that date. */
  function coachData(st, scope, positionsFrom) {
    const light = a => { const o = { s: a.s }; if (a.x) o.x = a.x; if (a.spot != null) o.spot = a.spot; if (a.who != null) o.who = a.who; return o; };
    const placed = a => { const o = light(a); if (a.px != null) { o.px = Math.round(a.px * 100) / 100; o.py = Math.round(a.py * 100) / 100; } return o; };
    const bare = (x, keys) => { const c = { ...x }; if (!scope.notes) keys.forEach(k => delete c[k]); return c; };
    const sessions = st.sessions.map(s => {
      const c = bare(s, ['notes', 'rpe', 'feel', 'focus']);
      delete c.card; delete c.comp;        // signatures and competition links stay here
      const pos = scope.positions && (!positionsFrom || s.date >= positionsFrom);
      if (Array.isArray(s.ends)) c.ends = s.ends.map(e => e.map(pos ? placed : light));
      return c;
    });
    const p = { ...st.profile };
    ['lang', 'theme', 'entryMode', 'mates', 'spotPref'].forEach(k => delete p[k]);
    const plan = scope.plan
      ? { ...st.plan, events: st.plan.events.map(e => bare(e, ['notes'])), extras: st.plan.extras.map(x => bare(x, ['note'])),
        away: st.plan.away.map(a => (scope.notes ? a : { ...a, reason: 'other', note: '' })) }
      : { focus: st.plan.focus, shootDays: st.plan.shootDays, strengthDays: st.plan.strengthDays, volume: st.plan.volume, events: [], away: [], extras: [] };
    return {
      createdAt: st.createdAt, profile: p, sessions, plan,
      strength: scope.strength ? st.strength.map(g => bare(g, ['notes', 'rpe', 'feel'])) : [],
      gear: scope.gear ? st.gear : undefined,
      done: scope.plan ? st.done : {}, daily: scope.plan ? st.daily : {}, strengthPlan: scope.plan ? st.strengthPlan : undefined,
    };
  }
  const hash = str => { let h = 5381; for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0; return (h >>> 0).toString(36) + '.' + str.length; };

  let pushing = false;
  /** Uploads my shared data if it changed. Returns true when the service has the current state. */
  async function coachPush(force) {
    const c = reg().coach;
    if (!c || pushing || !ready()) return false;
    const st = Store.ownState, scope = { ...SCOPE, ...c.scope };
    let data = coachData(st, scope);
    const sig = hash(JSON.stringify(data));
    if (!force && sig === c.hash) { status.coach = { state: 'ok' }; return true; }
    pushing = true;
    try {
      const wrap = d => ({ v: 1, name: st.profile.name || '', at: Date.now(), data: d });
      // a long history can outgrow the service: older group pictures go first, then all of them
      let trimmed = null, text = await seal(c.key, wrap(data));
      if (text.length > MAX_COACH) { data = coachData(st, scope, U.addDays(U.today(), -365)); text = await seal(c.key, wrap(data)); trimmed = 'old'; }
      if (text.length > MAX_COACH) { data = coachData(st, { ...scope, positions: false }); text = await seal(c.key, wrap(data)); trimmed = 'all'; }
      await call('PUT', `/r/${c.id}/s/${COACH_SLOT}`, { text, token: c.token, admin: c.admin });
      put(s => { if (s.coach && s.coach.id === c.id) Object.assign(s.coach, { hash: sig, pushedAt: Date.now(), trimmed, size: text.length }); });
      status.coach = { state: 'ok' };
      return true;
    } catch (e) {
      status.coach = { state: e.code === 'offline' ? 'offline' : 'error', error: e };
      return false;
    } finally { pushing = false; }
  }

  async function coachCreate(scope) {
    const ref = await createRoom('coach', { v: 1 }, 400, false);
    put(s => { s.coach = { ...ref, token: random(24), scope: { ...SCOPE, ...scope }, createdAt: Date.now(), hash: null, pushedAt: null }; });
    if (await coachPush(true)) return;
    // the first copy did not arrive: no half-made link is kept
    const err = (status.coach && status.coach.error) || problem('http');
    call('DELETE', `/r/${ref.id}`, { admin: ref.admin }).catch(() => {});
    put(s => { s.coach = null; });
    status.coach = null;
    throw err;
  }
  async function coachScope(scope) { put(s => { s.coach.scope = { ...SCOPE, ...scope }; }); return coachPush(true); }
  /** Deletes what the service holds; the link stops working at once. */
  async function coachStop() {
    const c = reg().coach;
    if (!c) return;
    try { await call('DELETE', `/r/${c.id}`, { admin: c.admin }); } catch (e) { if (e.code !== 'gone') throw e; }
    put(s => { s.coach = null; });
    status.coach = null;
  }

  // ---------------------------------------------------------------- coach link: the coach's side

  /** Fetches an athlete's shared data and puts it on screen read-only. */
  async function coachOpen(ref) {
    const room = await readRoom(ref, 0);
    if (room.kind !== 'coach') throw problem('wrong_kind');
    const slot = room.slots.find(s => s.id === COACH_SLOT);
    if (!slot || !slot.value || !slot.value.data) throw problem('empty');
    const p = slot.value, entry = { id: ref.id, key: ref.key, name: p.name || '', at: p.at, openedAt: Date.now() };
    put(s => { const i = s.athletes.findIndex(a => a.id === ref.id); if (i >= 0) s.athletes[i] = entry; else s.athletes.push(entry); });
    Store.view(p.data, { kind: 'coach', id: ref.id, key: ref.key, name: p.name || '', at: p.at });
  }
  const athleteForget = id => put(s => { s.athletes = s.athletes.filter(a => a.id !== id); });

  /** Before everything on this device is erased: takes back what it put online, as far as the service can be reached. */
  async function withdrawAll() {
    if (!ready()) return;
    const s = reg(), jobs = [];
    if (s.coach) jobs.push(call('DELETE', `/r/${s.coach.id}`, { admin: s.coach.admin }));
    for (const c of s.clubs) if (!c.gone && !c.out) jobs.push(call('DELETE', `/r/${c.id}/s/${c.slot}`, { token: c.token }));
    await Promise.allSettled(jobs);
  }

  // ---------------------------------------------------------------- clubs

  const clubValue = c => ({ v: 1, name: c.mine.name, items: c.mine.items, posts: c.mine.posts });
  /** Keeps a member's slot small: dates that are over and old announcements go. */
  function tidy(mine) {
    const old = U.addDays(U.today(), -14), longAgo = Date.now() - 120 * 86400000;
    mine.items = mine.items.filter(i => i.weekly || i.date >= old).slice(-60);
    mine.posts = mine.posts.filter(p => p.at >= longAgo).slice(-20);
  }

  async function clubCreate(name, myName) {
    const ref = await createRoom('club', { v: 1, name, by: myName, at: Date.now() }, 400, true);
    const c = { ...ref, slot: random(9), token: random(24), name, seen: 0, t: 0, members: {}, mine: { name: myName, items: [], posts: [] } };
    await writeSlot(c, c.slot, c.token, clubValue(c), { join: c.join });
    put(s => { s.clubs.push(c); });
    await clubRefresh(c.id).catch(() => {});
    return c.id;
  }
  /** What an invitation leads to, before joining: { name, members }. */
  async function clubPeek(ref) {
    const room = await readRoom(ref, 0);
    if (room.kind !== 'club') throw problem('wrong_kind');
    return { name: room.meta.name || '', members: room.slots.length };
  }
  async function clubJoin(ref, myName) {
    const info = await clubPeek(ref);
    if (!ref.join) throw problem('not_invited');
    const c = { id: ref.id, key: ref.key, join: ref.join, admin: null, slot: random(9), token: random(24), name: info.name, seen: 0, t: 0, members: {}, mine: { name: myName, items: [], posts: [] } };
    await writeSlot(c, c.slot, c.token, clubValue(c), { join: c.join });
    put(s => { if (!s.clubs.some(x => x.id === c.id)) s.clubs.push(c); });
    await clubRefresh(c.id).catch(() => {});
    return c.id;
  }
  async function clubRefresh(id) {
    const c = clubOf(id);
    if (!c) return;
    let room;
    try { room = await readRoom(c, 0); }
    catch (e) { if (e.code === 'gone') put(s => { const x = s.clubs.find(y => y.id === id); if (x) x.gone = true; }); throw e; }
    const members = {};
    for (const s of room.slots) members[s.id] = { name: s.value.name || '', items: s.value.items || [], posts: s.value.posts || [], t: s.t };
    put(s => {
      const x = s.clubs.find(y => y.id === id);
      if (!x) return;
      // my own entries are the ones on this device: an upload may still be waiting
      if (members[x.slot] && x.dirty) members[x.slot] = { ...x.mine, t: members[x.slot].t };
      Object.assign(x, { members, t: room.now, name: room.meta.name || x.name, gone: false, out: !members[x.slot] && !x.dirty });
    });
  }
  /** Changes my dates and announcements in a club and uploads them. Stays marked as unsent when offline. */
  async function clubSave(id, fn) {
    put(s => { const x = s.clubs.find(y => y.id === id); fn(x.mine); tidy(x.mine); x.dirty = true; x.members[x.slot] = { ...x.mine, t: (x.members[x.slot] || {}).t || 0 }; });
    return clubUpload(id);
  }
  async function clubUpload(id) {
    const c = clubOf(id);
    if (!c || !c.dirty || c.gone || c.out) return;
    try { await writeSlot(c, c.slot, c.token, clubValue(c)); }
    catch (e) {
      // removed from the club in the meantime: nothing more to send
      if (e.code === 'not_invited' || e.code === 'gone') put(s => { const x = s.clubs.find(y => y.id === id); if (x) { x.dirty = false; x[e.code === 'gone' ? 'gone' : 'out'] = true; } });
      throw e;
    }
    put(s => { const x = s.clubs.find(y => y.id === id); if (x) x.dirty = false; });
  }
  const clubSeen = id => put(s => { const x = s.clubs.find(y => y.id === id); if (x) x.seen = x.t; });
  /** Members other than me whose entries changed since I last looked. */
  const clubNews = c => Object.entries(c.members || {}).filter(([slot, m]) => slot !== c.slot && m.t > (c.seen || 0)).length;
  const forgetClub = id => put(s => { s.clubs = s.clubs.filter(x => x.id !== id); });
  async function clubLeave(id) {
    const c = clubOf(id);
    if (c && !c.gone && !c.out) { try { await call('DELETE', `/r/${c.id}/s/${c.slot}`, { token: c.token }); } catch (e) { if (e.code !== 'gone') throw e; } }
    forgetClub(id);
  }
  async function clubDelete(id) {
    const c = clubOf(id);
    try { await call('DELETE', `/r/${c.id}`, { admin: c.admin }); } catch (e) { if (e.code !== 'gone') throw e; }
    forgetClub(id);
  }
  async function clubKick(id, slot) {
    const c = clubOf(id);
    await call('DELETE', `/r/${c.id}/s/${slot}`, { admin: c.admin });
    put(s => { const x = s.clubs.find(y => y.id === id); if (x) delete x.members[slot]; });
  }

  /** The next day a date falls on: weekly ones repeat on their weekday. */
  function nextDay(item, today) {
    if (!item.weekly || item.date >= today) return item.date;
    return U.addDays(today, (U.weekday(item.date) - U.weekday(today) + 7) % 7);
  }
  /** All dates of a club from today on, soonest first. */
  function clubDates(c, today = U.today()) {
    const out = [];
    for (const [slot, m] of Object.entries(c.members || {})) for (const i of m.items || []) {
      const day = nextDay(i, today);
      if (day >= today) out.push({ ...i, day, by: m.name, slot, own: slot === c.slot });
    }
    return out.sort((a, b) => (a.day + (a.time || '')).localeCompare(b.day + (b.time || '')));
  }
  /** All announcements of a club, newest first. */
  function clubPosts(c) {
    const out = [];
    for (const [slot, m] of Object.entries(c.members || {})) for (const p of m.posts || []) out.push({ ...p, by: m.name, slot, own: slot === c.slot });
    return out.sort((a, b) => b.at - a.at);
  }

  // ---------------------------------------------------------------- competitions

  async function compCreate(meta) {
    const ref = await createRoom('comp', { v: 1, ...meta, at: Date.now() }, 60, true);
    put(s => { s.comps.push({ ...ref, ...meta, slot: null, token: null, joined: false, who: null, rows: {}, t: 0, closed: false }); });
    return ref.id;
  }

  /** Takes over what the service says about a competition. full: the answer holds every entry. Returns true when something changed. */
  function compApply(id, room, full) {
    const c = compOf(id);
    if (!c) return false;
    const rows = full ? {} : { ...c.rows };
    for (const s of room.slots) rows[s.id] = { ...s.value, t: s.t };
    for (const slot of Object.keys(rows)) if (!room.ids.includes(slot)) delete rows[slot];
    const m = room.meta, same = JSON.stringify(rows) === JSON.stringify(c.rows) && c.closed === room.closed && c.name === m.name && !c.gone;
    if (same) return false;
    put(s => {
      const x = s.comps.find(y => y.id === id);
      if (!x) return;
      Object.assign(x, { t: room.now, rows, closed: room.closed, expires: room.expires, name: m.name, date: m.date, roundId: m.roundId, place: m.place || '', by: m.by || '', gone: false });
      if (x.joined && !rows[x.slot]) { x.joined = false; x.slot = null; x.token = null; x.pushed = null; }     // the organiser removed my entry
    });
    return true;
  }
  // ---- results kept on this device: a copy of the board that no longer depends on the link
  /** The board as it stands, as a copy of its own. */
  const copyOf = (c, auto) => ({ at: Date.now(), t: c.t || 0, closed: !!c.closed, slot: c.slot || null, rows: JSON.parse(JSON.stringify(c.rows || {})), ...(auto ? { auto: true } : {}) });
  /** The link has stopped working: what this device last saw of the board stays, unless a copy was saved before. */
  const lost = x => { x.gone = true; if (!x.kept && Object.keys(x.rows || {}).length) x.kept = copyOf(x, true); };
  /** The saved results of a competition, or null: { at, t (how current the board was), closed, slot (my line), rows, auto }. */
  const compSaved = c => (c && c.kept) || (c && c.gone && Object.keys(c.rows || {}).length ? copyOf(c, true) : null);
  /** Has the ranking moved on since it was saved? */
  const compSavedOld = c => !!(c && c.kept && !c.gone && JSON.stringify(c.kept.rows) !== JSON.stringify(c.rows || {}));
  /** Saves the ranking with every archer's ends on this device. Fetches the whole board first where the service can be reached;
      returns false when it could not and the copy is what this device saw last. */
  async function compKeep(id) {
    let current = false;
    if (ready() && compOf(id) && !compOf(id).gone) { try { await compRefresh(id, true); current = true; } catch (e) { /* the copy is taken from what is here */ } }
    put(s => { const x = s.comps.find(y => y.id === id); if (x) x.kept = copyOf(x); });
    return current;
  }
  const compUnkeep = id => put(s => { const x = s.comps.find(y => y.id === id); if (x) delete x.kept; });

  const looked = {};              // competition id -> the service's time when this device last asked (not stored)
  /** When the board was last confirmed to be current. */
  const checked = id => looked[id] || (compOf(id) || {}).t || 0;
  /** Asks the service how a competition stands. Returns true when the board changed. */
  async function compRefresh(id, full) {
    const c = compOf(id);
    if (!c) return false;
    const since = full || !looked[id] ? 0 : Math.max(0, looked[id] - 3000);      // a little overlap, so nothing slips through
    try {
      const room = await readRoom(c, since);
      looked[id] = room.now;
      return room.same ? false : compApply(id, room, !since);
    }
    catch (e) { if (e.code === 'gone' && !c.gone) { put(s => { const x = s.comps.find(y => y.id === id); if (x) lost(x); }); return true; } throw e; }
  }
  /** Adds a competition someone sent a link to (or adds the right to join to one already known). */
  async function compOpen(ref) {
    const room = await readRoom(ref, 0);
    if (room.kind !== 'comp') throw problem('wrong_kind');
    put(s => {
      const x = s.comps.find(y => y.id === ref.id);
      if (x) { if (ref.join && !x.join) x.join = ref.join; }
      else s.comps.push({ id: ref.id, key: ref.key, join: ref.join, admin: null, slot: null, token: null, joined: false, who: null, rows: {}, t: 0, closed: false });
    });
    looked[ref.id] = room.now;
    compApply(ref.id, room, true);
    return ref.id;
  }

  /** My line on the board as it stands: from the round I am shooting, else from the saved one. */
  function compEntry(c, st) {
    const live = [st.active, ...(st.paused || [])].find(a => a && a.comp === c.id) || null;
    const s = live || [...st.sessions].reverse().find(x => x.comp === c.id);
    const base = { v: 1, name: c.who.name, club: c.who.club || '', division: c.who.division || '' };
    if (!s) return { ...base, n: 0, total: 0, a: 0, b: 0, ends: [], rows: [], done: false };
    const ends = Stats.standard(s).ends.filter(e => e.length), t = Stats.totals({ ...s, ends }), inner = !!Stats.faceOf(s).compoundInner;
    return { ...base, n: t.n, total: t.total, a: t.tens, b: inner ? t.nines : t.xs,
      ends: ends.map(e => U.sum(e.map(x => x.s))), rows: ends.map(e => [...e].sort((x, y) => (y.s - x.s) || ((y.x ? 1 : 0) - (x.x ? 1 : 0))).map(Rounds.label).join(' ')), done: !live };
  }
  async function compJoin(id, who) {
    const c = compOf(id);
    if (!c.join && !c.admin) throw problem('not_invited');
    const slot = random(9), token = random(24), mine = { ...c, who };
    const entry = compEntry(mine, Store.ownState);
    await writeSlot(c, slot, token, entry, { join: c.join, admin: c.admin });
    put(s => { const x = s.comps.find(y => y.id === id); Object.assign(x, { slot, token, who, joined: true, pushed: JSON.stringify(entry) }); x.rows = { ...x.rows, [slot]: { ...entry, t: Date.now() } }; });
  }
  /** Sends my entry wherever it changed. Returns false while something is still unsent. */
  async function compPush() {
    let sent = true;
    for (const c of reg().comps) {
      if (!c.joined || c.closed || c.gone) continue;
      const entry = compEntry(c, Store.ownState), sig = JSON.stringify(entry);
      if (sig === c.pushed) continue;
      try {
        await writeSlot(c, c.slot, c.token, entry);
        put(s => { const x = s.comps.find(y => y.id === c.id); if (x) { x.pushed = sig; x.rows = { ...x.rows, [x.slot]: { ...entry, t: Date.now() } }; } });
      } catch (e) {
        if (e.code === 'closed' || e.code === 'gone') put(s => { const x = s.comps.find(y => y.id === c.id); if (x) { if (e.code === 'gone') lost(x); else x.closed = true; } });
        else sent = false;
      }
    }
    return sent;
  }
  async function compClose(id, closed) {
    const c = compOf(id);
    await call('PATCH', `/r/${c.id}`, { body: { closed }, admin: c.admin });
    put(s => { const x = s.comps.find(y => y.id === id); if (x) x.closed = closed; });
  }
  async function compKick(id, slot) {
    const c = compOf(id);
    await call('DELETE', `/r/${c.id}/s/${slot}`, { admin: c.admin });
    put(s => { const x = s.comps.find(y => y.id === id); if (x) { const rows = { ...x.rows }; delete rows[slot]; x.rows = rows; if (x.slot === slot) { x.joined = false; x.slot = null; x.token = null; } } });
  }
  const forgetComp = id => put(s => { s.comps = s.comps.filter(x => x.id !== id); });
  /** Takes my entry off the board; the competition stays in my list. */
  async function compLeave(id) {
    const c = compOf(id);
    if (c.joined) { try { await call('DELETE', `/r/${c.id}/s/${c.slot}`, { token: c.token }); } catch (e) { if (e.code !== 'gone') throw e; } }
    put(s => { const x = s.comps.find(y => y.id === id); if (x) { const rows = { ...x.rows }; delete rows[x.slot]; Object.assign(x, { rows, joined: false, slot: null, token: null, pushed: null }); } });
    Store.own(s => { s.sessions.forEach(x => { if (x.comp === id) delete x.comp; }); for (const a of [s.active, ...(s.paused || [])]) if (a && a.comp === id) delete a.comp; }, true);
  }
  async function compDelete(id) {
    const c = compOf(id);
    try { await call('DELETE', `/r/${c.id}`, { admin: c.admin }); } catch (e) { if (e.code !== 'gone') throw e; }
    if (c.kept) put(s => { const x = s.comps.find(y => y.id === id); if (x) x.gone = true; });      // results saved before stay on this device
    else forgetComp(id);
  }
  /** Makes a saved round my entry in a competition. */
  const compUse = (id, sessionId) => Store.own(s => { s.sessions.forEach(x => { if (x.comp === id) delete x.comp; }); const x = s.sessions.find(y => y.id === sessionId); if (x) x.comp = id; });

  const classKey = d => String(d || '').trim().toLowerCase();
  /** The classes that appear in a competition: [{ key, name }]. */
  function classes(c) {
    const seen = new Map();
    for (const r of Object.values(c.rows || {})) { const k = classKey(r.division); if (k && !seen.has(k)) seen.set(k, String(r.division).trim()); }
    return [...seen].map(([key, name]) => ({ key, name })).sort((a, b) => a.name.localeCompare(b.name));
  }
  /** The board: by total, then 10s, then Xs (or 9s on inner-10 faces). Equal lines share a place; who has not shot yet comes last without one. */
  function ranking(c, division) {
    const rows = Object.entries(c.rows || {}).map(([slot, r]) => ({ slot, ...r, own: slot === c.slot })).filter(r => !division || classKey(r.division) === division);
    rows.sort((x, y) => (y.n > 0) - (x.n > 0) || y.total - x.total || y.a - x.a || y.b - x.b || String(x.name).localeCompare(String(y.name)));
    let place = 0;
    rows.forEach((r, i) => {
      const p = rows[i - 1];
      if (!p || p.total !== r.total || p.a !== r.a || p.b !== r.b) place = i + 1;
      r.place = r.n > 0 ? place : null;
    });
    return rows;
  }

  /** Where my line stands in a competition, in my own class when there are several: { place, of, division } or null.
      Read from the ranking as long as the link works, afterwards from the results saved here. */
  function compPlace(c) {
    const saved = compSaved(c);
    let B = c.gone && saved ? { rows: saved.rows, slot: saved.slot } : c;
    // while the link works my own line is taken from this device: the last arrows may not have been sent yet
    if (!c.gone && c.joined && c.who && (c.rows || {})[c.slot]) B = { slot: c.slot, rows: { ...c.rows, [c.slot]: { ...c.rows[c.slot], ...compEntry(c, Store.ownState) } } };
    const mine = B.slot && (B.rows || {})[B.slot];
    if (!mine || !mine.n) return null;
    const several = classes(B).length > 1 && classKey(mine.division);
    const rows = ranking(B, several ? classKey(mine.division) : ''), own = rows.find(r => r.own);
    return own && own.place ? { place: own.place, of: rows.filter(r => r.n > 0).length, division: several ? String(mine.division).trim() : '' } : null;
  }

  // ---------------------------------------------------------------- keeping things in step

  let timer = null, watch = null, onNews = () => {};
  function schedule(ms = 2500) { clearTimeout(timer); timer = setTimeout(sync, ms); }
  /** Sends whatever changed on this device: my board entry first (others are waiting for it), then clubs, then the coach link. */
  async function sync() {
    if (!ready() || Store.viewing) return;
    let sent = await compPush();
    for (const c of reg().clubs) if (c.dirty) { try { await clubUpload(c.id); } catch (e) { sent = false; } }
    if (reg().coach && !await coachPush() && status.coach && status.coach.state === 'offline') sent = false;
    if (!sent) schedule(30000);            // offline or the service hiccuped: try again in a while
  }

  /** Follows a competition while its page is open and on screen. Slows down when nothing has happened for a while. */
  function follow(id, every, onChange) {
    unfollow();
    const mine = watch = { id, timer: null, quiet: 0 };
    const tick = async () => {
      if (watch !== mine) return;
      if (document.visibilityState === 'visible') {
        try { if (await compRefresh(id)) { mine.quiet = 0; onChange(); } else { mine.quiet++; onChange(true); } } catch (e) { /* next round */ }
      }
      if (watch === mine) mine.timer = setTimeout(tick, mine.quiet > 60 ? Math.max(every, 60000) : every);
    };
    mine.timer = setTimeout(tick, every);
  }
  function unfollow() { if (watch) clearTimeout(watch.timer); watch = null; }
  const following = () => (watch ? watch.id : null);

  /** Once per start of the app: what is new in my clubs, and how competitions around today stand. */
  async function lookAround() {
    if (!ready()) return;
    const today = U.today();
    let news = false;
    for (const c of reg().clubs) { if (c.gone) continue; try { const before = clubNews(c); await clubRefresh(c.id); if (clubNews(clubOf(c.id)) !== before) news = true; } catch (e) { /* later */ } }
    for (const c of reg().comps) { if (c.gone || !c.date || Math.abs(U.dayDiff(today, c.date)) > 2) continue; try { if (await compRefresh(c.id, true)) news = true; } catch (e) { /* later */ } }
    if (news) onNews();
  }

  function start(news) {
    onNews = news || onNews;
    Store.subscribe(() => schedule());
    window.addEventListener('online', () => schedule(500));
    schedule(1500);
    setTimeout(lookAround, 2500);
  }

  return {
    available, configured, ready, message, link, parse, seal, open, status, SCOPE,
    coachCreate, coachScope, coachPush, coachStop, coachOpen, coachData, athleteForget, withdrawAll,
    clubOf, clubCreate, clubPeek, clubJoin, clubRefresh, clubSave, clubSeen, clubNews, clubLeave, clubDelete, clubKick, clubDates, clubPosts, forgetClub,
    compOf, compCreate, compOpen, compRefresh, checked, compEntry, compJoin, compPush, compClose, compKick, compLeave, compDelete, compUse, forgetComp, compKeep, compUnkeep, compSaved, compSavedOld, compPlace, classes, ranking,
    sync, schedule, follow, unfollow, following, start,
    set transport(fn) { transport = fn; },
  };
})();

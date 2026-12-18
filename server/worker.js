/* ArrowLab share service.

   A small store for "rooms": a coach link, a club, a competition. A room holds one encrypted note about itself
   (meta) and any number of slots, one per person who writes into it. Everything readable is encrypted in the
   app with a key that travels only inside the link, so this service sees room ids, sizes and times, never
   names, dates or scores. Its job is to check tokens, sizes and lifetimes.

   Runs as a Cloudflare Worker with a D1 database bound under the variable name DB.

     GET    /                      is the service there?
     POST   /r                     create a room             { id, kind, admin, join, meta, days }
     GET    /r/<room>?since=<ms>   read a room: its meta, all slot ids, and the slots changed since then
                                   (answers { same: true } when nothing changed, which costs almost nothing)
     PATCH  /r/<room>              change a room (admin)     { meta, closed, days }
     DELETE /r/<room>              delete a room (admin)
     PUT    /r/<room>/s/<slot>     write one's own slot      body: the encrypted text     Authorization: Bearer <slot token>
     DELETE /r/<room>/s/<slot>     remove a slot (its owner, or the admin)

   A new slot needs the room's join secret (header X-Join) or the admin token (header X-Admin). Later writes
   need the token the slot was created with. Tokens are stored as hashes only. */

const DAY = 86400000;
const KINDS = {
  coach: { slots: 4, bytes: 900000, days: 400, sliding: true },     // one athlete's shared training data
  club: { slots: 200, bytes: 24000, days: 400, sliding: true },     // dates and announcements, one slot per member
  comp: { slots: 400, bytes: 12000, days: 120, sliding: false },    // one slot per archer in a competition
};
const MAX_ROOMS = 5000, MAX_BYTES = 350e6, META_BYTES = 4000;      // the free database holds 500 MB
const ID = /^[A-Za-z0-9_-]{8,64}$/, TOKEN = /^[A-Za-z0-9_-]{16,128}$/;

// Web pages that may use this service: the app itself, and a copy of it running on the developer's own computer.
const ORIGINS = ['https://jonathan-graefe.github.io'];
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const cors = request => {
  const origin = (request && request.headers.get('origin')) || '';
  return {
    'access-control-allow-origin': ORIGINS.includes(origin) || LOCAL.test(origin) ? origin : ORIGINS[0],
    'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'access-control-allow-headers': 'authorization,content-type,x-join,x-admin',
    'access-control-max-age': '86400',
    'cache-control': 'no-store',
    vary: 'origin',
  };
};
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
const fail = (status, error) => json(status, { error });

async function sha(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}
const bearer = request => (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');

/** The request body as an object, or a Response saying why not. */
async function body(request, max) {
  const text = await request.text();
  if (text.length > max) return fail(413, 'too_large');
  try { const value = JSON.parse(text); if (value && typeof value === 'object') return value; } catch (e) { /* falls through */ }
  return fail(400, 'bad_json');
}

async function handle(request, store) {
  const url = new URL(request.url), parts = url.pathname.split('/').filter(Boolean), method = request.method, now = Date.now();
  if (method === 'OPTIONS') return new Response(null, { status: 204 });
  if (!parts.length) return json(200, { ok: true, service: 'arrowlab-share', v: 1 });
  if (parts[0] !== 'r') return fail(404, 'not_found');

  // ---- create a room
  if (parts.length === 1) {
    if (method !== 'POST') return fail(405, 'method');
    const b = await body(request, META_BYTES + 2000);
    if (b instanceof Response) return b;
    const kind = KINDS[b.kind];
    if (!kind || !ID.test(b.id || '') || !TOKEN.test(b.admin || '') || (b.join && !TOKEN.test(b.join))) return fail(400, 'bad_request');
    if (typeof b.meta !== 'string' || b.meta.length > META_BYTES) return fail(400, 'bad_meta');
    await store.purge(now);
    if (await store.room(b.id)) return fail(409, 'exists');
    if (await store.countRooms() >= MAX_ROOMS || await store.bytes() >= MAX_BYTES) return fail(507, 'full');
    const days = Math.min(kind.days, Math.max(1, Math.round(+b.days) || kind.days));
    const expires = now + days * DAY;
    await store.addRoom({ id: b.id, kind: b.kind, admin: await sha(b.admin), joinh: b.join ? await sha(b.join) : '', meta: b.meta, closed: 0, days, created: now, expires, changed: now });
    return json(201, { ok: true, expires });
  }

  const id = parts[1];
  if (!ID.test(id)) return fail(400, 'bad_request');
  let room = await store.room(id);
  if (room && room.expires < now) { await store.dropRoom(id); room = null; }
  if (!room) return fail(404, 'gone');
  const kind = KINDS[room.kind];
  const isAdmin = async () => { const t = request.headers.get('x-admin') || bearer(request); return TOKEN.test(t) && (await sha(t)) === room.admin; };

  // ---- the room itself
  if (parts.length === 2) {
    if (method === 'GET') {
      const since = +url.searchParams.get('since') || 0;
      if (since && room.changed <= since) return json(200, { now, same: true });       // the usual answer to a poll
      return json(200, { now, kind: room.kind, meta: room.meta, closed: !!room.closed, expires: room.expires, ids: await store.slotIds(id), slots: await store.slotsSince(id, since) });
    }
    if (method !== 'PATCH' && method !== 'DELETE') return fail(405, 'method');
    if (!await isAdmin()) return fail(403, 'forbidden');
    if (method === 'DELETE') { await store.dropRoom(id); return json(200, { ok: true }); }
    const b = await body(request, META_BYTES + 2000);
    if (b instanceof Response) return b;
    const next = { meta: room.meta, closed: room.closed, days: room.days, expires: room.expires, changed: now };
    if (typeof b.meta === 'string') { if (b.meta.length > META_BYTES) return fail(400, 'bad_meta'); next.meta = b.meta; }
    if (typeof b.closed === 'boolean') next.closed = b.closed ? 1 : 0;
    if (b.days) { next.days = Math.min(kind.days, Math.max(1, Math.round(+b.days) || room.days)); next.expires = now + next.days * DAY; }
    await store.setRoom(id, next);
    return json(200, { ok: true, expires: next.expires, closed: !!next.closed });
  }

  // ---- one slot
  if (parts.length !== 4 || parts[2] !== 's' || !ID.test(parts[3])) return fail(404, 'not_found');
  const slotId = parts[3], token = bearer(request);
  const have = await store.slot(id, slotId);
  const owner = !!have && TOKEN.test(token) && (await sha(token)) === have.token;

  if (method === 'DELETE') {
    if (!have) return json(200, { ok: true });
    if (!owner && !await isAdmin()) return fail(403, 'forbidden');
    await store.dropSlot(id, slotId, now);
    return json(200, { ok: true });
  }
  if (method !== 'PUT') return fail(405, 'method');
  const data = await request.text();        // taken as it is: nothing in it is parsed here
  if (!data) return fail(400, 'bad_request');
  if (data.length > kind.bytes) return fail(413, 'too_large');
  const admin = await isAdmin();
  if (room.closed && !admin) return fail(403, 'closed');
  let tokenHash;
  if (have) {
    if (!owner && !admin) return fail(403, 'forbidden');
    tokenHash = have.token;
  } else {
    if (!TOKEN.test(token)) return fail(401, 'no_token');
    const join = request.headers.get('x-join') || '';
    const invited = !!room.joinh && TOKEN.test(join) && (await sha(join)) === room.joinh;
    if (!invited && !admin) return fail(403, 'not_invited');
    if ((await store.slotIds(id)).length >= kind.slots) return fail(507, 'room_full');
    tokenHash = await sha(token);
  }
  // a room that is in use stays alive: with every write its lifetime starts again
  await store.putSlot(id, slotId, tokenHash, data, now, kind.sliding ? now + room.days * DAY : room.expires);
  return json(200, { ok: true, t: now });
}

// ---------------------------------------------------------------- storage: Cloudflare D1

function d1(db) {
  const q = (sql, ...args) => db.prepare(sql).bind(...args);
  return {
    init: () => db.batch([
      db.prepare('CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, kind TEXT NOT NULL, admin TEXT NOT NULL, joinh TEXT NOT NULL, meta TEXT NOT NULL, closed INTEGER NOT NULL, days INTEGER NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL, changed INTEGER NOT NULL)'),
      db.prepare('CREATE TABLE IF NOT EXISTS slots (room TEXT NOT NULL, id TEXT NOT NULL, token TEXT NOT NULL, data TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (room, id))'),
      db.prepare('CREATE INDEX IF NOT EXISTS slots_room_t ON slots (room, t)'),
      db.prepare('CREATE INDEX IF NOT EXISTS rooms_expires ON rooms (expires)'),
    ]),
    room: id => q('SELECT id, kind, admin, joinh, meta, closed, days, created, expires, changed FROM rooms WHERE id = ?', id).first(),
    countRooms: async () => (await q('SELECT COUNT(*) AS n FROM rooms').first()).n,
    bytes: async () => (await q('SELECT COALESCE(SUM(LENGTH(data)), 0) AS n FROM slots').first()).n,
    addRoom: r => q('INSERT INTO rooms (id, kind, admin, joinh, meta, closed, days, created, expires, changed) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', r.id, r.kind, r.admin, r.joinh, r.meta, r.closed, r.days, r.created, r.expires, r.changed).run(),
    setRoom: (id, r) => q('UPDATE rooms SET meta = ?, closed = ?, days = ?, expires = ?, changed = ? WHERE id = ?', r.meta, r.closed, r.days, r.expires, r.changed, id).run(),
    dropRoom: id => db.batch([q('DELETE FROM slots WHERE room = ?', id), q('DELETE FROM rooms WHERE id = ?', id)]),
    purge: now => db.batch([q('DELETE FROM slots WHERE room IN (SELECT id FROM rooms WHERE expires < ?)', now), q('DELETE FROM rooms WHERE expires < ?', now)]),
    slotIds: async room => (await q('SELECT id FROM slots WHERE room = ? ORDER BY id', room).all()).results.map(r => r.id),
    slotsSince: async (room, since) => (await q('SELECT id, data, t FROM slots WHERE room = ? AND t > ? ORDER BY t', room, since).all()).results,
    slot: (room, id) => q('SELECT token FROM slots WHERE room = ? AND id = ?', room, id).first(),
    putSlot: (room, id, token, data, t, expires) => db.batch([
      q('INSERT INTO slots (room, id, token, data, t) VALUES (?, ?, ?, ?, ?) ON CONFLICT (room, id) DO UPDATE SET data = excluded.data, t = excluded.t', room, id, token, data, t),
      q('UPDATE rooms SET changed = ?, expires = ? WHERE id = ?', t, expires, room)]),
    dropSlot: (room, id, t) => db.batch([q('DELETE FROM slots WHERE room = ? AND id = ?', room, id), q('UPDATE rooms SET changed = ? WHERE id = ?', t, room)]),
  };
}

// ---------------------------------------------------------------- storage: memory, for tests without a database

function memory() {
  const rooms = new Map(), slots = new Map();           // slots: room id -> Map(slot id -> { token, data, t })
  const of = room => slots.get(room) || new Map();
  return {
    init: async () => {},
    room: async id => (rooms.has(id) ? { ...rooms.get(id) } : null),
    countRooms: async () => rooms.size,
    bytes: async () => { let n = 0; for (const m of slots.values()) for (const s of m.values()) n += s.data.length; return n; },
    addRoom: async r => { rooms.set(r.id, { ...r }); slots.set(r.id, new Map()); },
    setRoom: async (id, r) => { Object.assign(rooms.get(id), r); },
    dropRoom: async id => { rooms.delete(id); slots.delete(id); },
    purge: async now => { for (const [id, r] of rooms) if (r.expires < now) { rooms.delete(id); slots.delete(id); } },
    slotIds: async room => [...of(room).keys()].sort(),
    slotsSince: async (room, since) => [...of(room)].filter(([, s]) => s.t > since).map(([id, s]) => ({ id, data: s.data, t: s.t })).sort((a, b) => a.t - b.t),
    slot: async (room, id) => (of(room).has(id) ? { token: of(room).get(id).token } : null),
    putSlot: async (room, id, token, data, t, expires) => { of(room).set(id, { token, data, t }); Object.assign(rooms.get(room), { changed: t, expires }); },
    dropSlot: async (room, id, t) => { of(room).delete(id); rooms.get(room).changed = t; },
  };
}

// ---------------------------------------------------------------- entry

let ready = null, mem = null;

async function answer(request, env) {
  try {
    let store;
    if (env && env.DB) {
      store = d1(env.DB);
      if (!ready) ready = store.init().catch(err => { ready = null; throw err; });   // tables are made on first use
      await ready;
    } else if (env && env.MEMORY) {
      store = mem || (mem = memory());
    } else {
      return json(500, { error: 'no_database', hint: 'Bind a D1 database to this Worker under the variable name DB.' });
    }
    return await handle(request, store);
  } catch (err) {
    return json(500, { error: 'server', detail: String((err && err.message) || err) });
  }
}

export default {
  async fetch(request, env) {
    const res = await answer(request, env);
    for (const [k, v] of Object.entries(cors(request))) res.headers.set(k, v);
    return res;
  },
};

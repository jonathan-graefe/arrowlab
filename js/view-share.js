'use strict';
/* Sharing screens: the hub (#/share), the coach view, club pages (#/club/…) and competition pages (#/comp/…).
   A link somebody sent arrives as #/<kind>/<id>.<key>[.<join>]; once it is known on this device the address
   shortens to #/<kind>/<id> and the key stays in the registry (state.share). */
const ShareView = (() => {
  const { h } = U;
  const own = () => Store.ownState;
  const say = err => { console.warn(err); UI.toast(Share.message(err)); };
  const clock = ms => new Date(ms).toLocaleTimeString(I18n.locale, { hour: '2-digit', minute: '2-digit' });
  const when = ms => (ms ? `${U.fmtDate(U.iso(new Date(ms)))}, ${clock(ms)}` : '–');
  const onPage = (kind, id) => location.hash.startsWith(`#/${kind}/${id}`);
  /** Changes the address without a new history entry and draws the page. */
  function go(hash) { history.replaceState(history.state, '', hash); App.render(); window.scrollTo(0, 0); }
  /** A button action that talks to the service: the button waits, errors are said. */
  const run = (fn, after) => async e => {
    const b = e && e.currentTarget;
    if (b) b.disabled = true;
    try { await fn(); if (after) after(); } catch (err) { say(err); } finally { if (b) b.disabled = false; }
  };
  const section = (title, sub, ...kids) => h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h3', null, title), sub ? h('p', { class: 'sub' }, sub) : null), kids);
  const note = text => h('p', { class: 'note' }, text);
  const waiting = (title, text, back) => h('div', { class: 'page' }, UI.backHeader(title, null, null, back || '#/share'), h('p', { class: 'note center' }, text));
  const failed = (title, err, retry) => h('div', { class: 'page' }, UI.backHeader(title, null, null, '#/share'),
    UI.empty('warning', 'This link could not be opened', Share.message(err), retry ? UI.btn('Try again', retry, 'primary') : null));
  const offNote = () => (!Share.available() ? note('Sharing by link works in the installed app and at its https address, not over plain Wi-Fi.')
    : !Share.configured() ? note('Sharing by link is not connected yet: the small storage service behind it still has to be set up once.') : null);

  const loads = {};               // what a page is waiting for: key -> 'busy' | { error }
  const fresh = {};               // when a room was last fetched for its page
  const stale = key => !fresh[key] || Date.now() - fresh[key] > 20000;

  // ---------------------------------------------------------------- links to hand on

  /** entries: [{ label, text, url }] */
  function linkSheet(title, entries) {
    const copy = async url => {
      try { await navigator.clipboard.writeText(url); UI.toast('Link copied.'); }
      catch (e) { UI.toast('Copying did not work. Mark the link and copy it by hand.'); }
    };
    const send = async (label, url) => { try { await navigator.share({ title: I18n.t(label), url }); } catch (e) { if (!e || e.name !== 'AbortError') copy(url); } };
    UI.sheet({
      title,
      body: entries.map(en => h('div', { class: 'link-box' },
        entries.length > 1 ? h('b', null, en.label) : null,
        h('p', { class: 'sub' }, en.text),
        UI.input({ type: 'text', readonly: true, value: en.url, 'aria-label': en.label, onfocus: e => e.target.select() }),
        h('div', { class: 'controls' },
          navigator.share ? h('button', { class: 'btn primary grow with-icon', type: 'button', onclick: () => send(en.label, en.url) }, Icon('share'), 'Send') : null,
          UI.btn('Copy', () => copy(en.url), navigator.share ? 'ghost' : 'primary grow')))),
    });
  }

  // ---------------------------------------------------------------- hub

  function scopeText(scope) {
    const s = { ...Share.SCOPE, ...scope };
    return ['Scores', s.positions && 'Group pictures', s.notes && 'Notes', s.strength && 'Strength', s.plan && 'Plan', s.gear && 'Equipment'].filter(Boolean).join(' · ');
  }

  function scopeSheet(current) {
    const scope = { ...Share.SCOPE, ...(current || {}) };
    const opt = (label, key, hint) => UI.field(null, UI.toggle(label, scope[key], v => { scope[key] = v; }), hint);
    const sh = UI.sheet({
      title: current ? 'What your coach sees' : 'Create coach link',
      body: [
        h('p', { class: 'sub' }, 'Scores, rounds and statistics are always included.'),
        opt('Arrow positions', 'positions', 'For group pictures and precision statistics.'),
        opt('Notes and ratings', 'notes', 'Your comments, how sessions felt, and the reasons for time off.'),
        opt('Strength training', 'strength'),
        opt('Training plan and calendar', 'plan'),
        opt('Equipment and sight marks', 'gear'),
        h('p', { class: 'field-hint' }, 'Anyone who has the link can read this. Signatures on scorecards are never shared.'),
      ],
      actions: [UI.btn(current ? 'Save' : 'Create link', run(async () => {
        if (current) await Share.coachScope(scope); else await Share.coachCreate(scope);
        sh.close(); App.render();
        if (!current) coachLink();
      }), 'primary block')],
    });
  }

  const coachLink = () => linkSheet('Coach link', [{ label: 'Coach link',
    text: 'Send this link to your coach. It always shows your current data, read-only. Whoever has the link can read it, so pass it on only to people you trust.', url: Share.link('coach', own().share.coach) }]);

  function coachCard(s, ok) {
    const c = s.coach, now = Share.status.coach;
    if (!c) return section('My coach', 'One permanent link that shows your coach your current training.',
      h('p', { class: 'body-text' }, 'Your coach opens the link in any browser and sees your scores, statistics, sessions and plan, read-only and without an account. After every change the app sends a fresh encrypted copy.'),
      h('button', { class: 'btn primary block', type: 'button', disabled: !ok, onclick: () => scopeSheet(null) }, 'Create coach link'));
    const state = now && now.state === 'offline' ? 'Waiting for a connection' : now && now.state === 'error' ? Share.message(now.error) : !c.pushedAt ? 'Not sent yet' : `Up to date · ${when(c.pushedAt)}`;
    return section('My coach', 'Your coach sees your current training under one permanent link.',
      UI.rows([['Status', state], ['Shared', scopeText(c.scope)],
        c.trimmed ? ['Left out', c.trimmed === 'old' ? 'Group pictures older than a year, to save space' : 'Group pictures, to save space'] : null]),
      h('div', { class: 'controls wrap' },
        h('button', { class: 'btn primary grow with-icon', type: 'button', onclick: coachLink }, Icon('share'), 'Send link'),
        UI.btn('What is shared', () => scopeSheet(c.scope), 'ghost grow')),
      UI.btn('Stop sharing', () => UI.confirm('Stop sharing with your coach?', 'The stored copy is deleted and the link stops working at once. A new link can be created at any time.', 'Stop sharing',
        run(() => Share.coachStop(), () => { App.render(); UI.toast('Sharing stopped. The link no longer works.'); }), true), 'ghost block danger-text'));
  }

  /** A sheet to paste a link into: to join a competition or a club, or to add an athlete. */
  function pasteSheet(title, text) {
    const input = UI.input({ type: 'text', placeholder: 'Paste the link here', 'aria-label': 'Link', autocomplete: 'off', autocapitalize: 'off', spellcheck: false });
    const open_ = () => {
      const r = Share.parse(input.value);
      if (!r || !r.kind) { UI.toast('This is not an ArrowLab link.'); return; }
      sh.close();
      location.hash = `#/${r.kind}/${r.id}.${r.key}${r.join ? '.' + r.join : ''}`;
    };
    const paste = navigator.clipboard && navigator.clipboard.readText ? UI.btn('Paste', async () => {
      try { input.value = (await navigator.clipboard.readText()).trim(); } catch (e) { UI.toast('Pasting did not work. Hold the field and choose Paste.'); }
    }, 'ghost') : null;
    const sh = UI.sheet({
      title,
      body: [h('p', { class: 'body-text' }, text), h('div', { class: 'controls' }, h('div', { class: 'grow' }, input), paste),
        h('p', { class: 'field-hint' }, 'On Android a link tapped in a message opens in the installed app by itself. On the iPhone it opens in Safari: copy the link there and paste it here.')],
      actions: [UI.btn('Open', open_, 'primary block')],
    });
  }
  const actions = (...kids) => h('div', { class: 'controls wrap pad' }, kids);
  const act = (label, fn, cls, off) => h('button', { class: 'btn grow ' + cls, type: 'button', disabled: !!off, onclick: fn }, label);

  function athletesCard(s, ok) {
    return h('section', { class: 'card flush' },
      h('div', { class: 'card-head pad' }, h('h3', null, 'My athletes'), h('p', { class: 'sub' }, 'For coaches: the training of the athletes who sent you their coach link')),
      [...s.athletes].sort((a, b) => (b.openedAt || 0) - (a.openedAt || 0)).map(a => h('div', { class: 'list-row timer-row' },
        h('button', { class: 'row-main', type: 'button', onclick: () => { location.hash = `#/coach/${a.id}.${a.key}`; } },
          h('span', { class: 'list-icon' }, Icon('user')),
          h('span', { class: 'grow' }, h('b', { translate: 'no' }, a.name || I18n.t('Athlete')), h('small', null, `Data from ${when(a.at)}`))),
        h('button', { class: 'icon-btn flat', type: 'button', 'aria-label': 'Remove', onclick: () => UI.confirm('Remove this athlete?', 'The link is removed from this device. Nothing changes for the athlete.', 'Remove', () => { Share.athleteForget(a.id); App.render(); }) }, Icon('close')))),
      s.athletes.length ? null : h('p', { class: 'muted pad-x' }, 'No athlete yet. Your athlete creates a coach link under Together → My coach and sends it to you.'),
      actions(act('Add an athlete', () => pasteSheet('Add an athlete', 'Paste the coach link your athlete sent you. It always shows the current training, read-only.'), 'ghost', !ok)));
  }

  const dayText = d => U.fmtDate(d.day, { weekday: 'short', day: 'numeric', month: 'short' }) + (d.time ? `, ${d.time}` : '');

  function clubsCard(s, ok) {
    return h('section', { class: 'card flush' },
      h('div', { class: 'card-head pad' }, h('h3', null, 'Clubs'), h('p', { class: 'sub' }, 'Training times, competition dates and announcements for the whole group')),
      s.clubs.map(c => {
        const next = Share.clubDates(c)[0], news = Share.clubNews(c);
        return h('a', { class: 'list-row', href: '#/club/' + c.id },
          h('span', { class: 'list-icon' }, Icon('users')),
          h('span', { class: 'grow' }, h('b', { translate: 'no' }, c.name), h('small', null, c.gone ? 'No longer exists' : next ? h('span', null, h('span', { translate: 'no' }, next.title), ` · ${dayText(next)}`) : 'No dates yet')),
          news ? h('span', { class: 'news-dot', title: 'New' }) : null, Icon('next'));
      }),
      s.clubs.length ? null : h('p', { class: 'muted pad-x' }, 'No club yet. Create one and send the invitation to the others, or join with the invitation a member sent you.'),
      actions(act('New club', clubCreateSheet, s.clubs.length ? 'ghost' : 'primary', !ok),
        act('Join with a link', () => pasteSheet('Join a club', 'Paste the invitation link a member of the club sent you.'), 'ghost', !ok)));
  }

  const roundOf = c => Rounds.ROUNDS[c.roundId] || null;
  const compSub = c => `${c.date ? U.fmtDate(c.date, { day: 'numeric', month: 'short', year: 'numeric' }) : ''}${roundOf(c) ? ' · ' + roundOf(c).short : ''}`;

  function compsCard(s, ok) {
    return h('section', { class: 'card flush' },
      h('div', { class: 'card-head pad' }, h('h3', null, 'Competitions'), h('p', { class: 'sub' }, 'Everyone scores on their own phone, and the ranking follows live')),
      [...s.comps].sort((a, b) => String(b.date).localeCompare(String(a.date))).map(c => h('a', { class: 'list-row', href: '#/comp/' + c.id },
        h('span', { class: 'list-icon' }, Icon('trophy')),
        h('span', { class: 'grow' }, h('b', { translate: 'no' }, c.name || '–'), h('small', null, compSub(c))),
        h('span', { class: 'list-value' }, h('small', null, c.gone ? (Share.compSaved(c) ? 'saved results' : 'deleted') : c.closed ? 'closed' : c.joined ? 'taking part' : c.admin ? 'organiser' : 'watching')), Icon('next'))),
      s.comps.length ? null : h('p', { class: 'muted pad-x' }, 'No competition yet. Create one and send the link to the others, or join with the link the organiser sent you.'),
      actions(act('New competition', compCreateSheet, s.comps.length ? 'ghost' : 'primary', !ok),
        act('Join with a link', () => pasteSheet('Join a competition', 'Paste the link of the competition. You can take part or just follow the ranking.'), 'ghost', !ok)));
  }

  function hub() {
    Share.unfollow();
    const s = own().share, ok = Share.ready();
    return h('div', { class: 'page' },
      UI.header('Together', 'Competitions, clubs, coach and athletes', UI.profileLink()),
      offNote(),
      compsCard(s, ok), clubsCard(s, ok), coachCard(s, ok), athletesCard(s, ok),
      h('details', { class: 'card how' }, h('summary', null, 'How sharing works'),
        h('p', { class: 'body-text' }, 'Whatever you share is encrypted on your phone before it is sent. The key is part of the link, so only people who have the link can read it. The storage service cannot.'),
        h('p', { class: 'body-text' }, 'There are no accounts. Whoever has a link can open it, so pass links on only to people you trust. Clubs are kept as long as they are used; a competition stays online for 60 days.')));
  }

  // ---------------------------------------------------------------- coach view

  /** The bar that stays on top while somebody else's data is shown. */
  let barEl = null;
  function bar() {
    const v = Store.viewing;
    document.body.classList.toggle('viewing', !!v);
    if (!v) { if (barEl) { barEl.remove(); barEl = null; } return; }
    const node = h('div', { class: 'viewbar', role: 'status' },
      h('span', { class: 'grow' }, h('b', { translate: 'no' }, v.name || I18n.t('Athlete')), h('small', null, `Coach view · ${when(v.at)}`)),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Refresh', onclick: run(() => Share.coachOpen({ id: v.id, key: v.key }), () => { App.render(); UI.toast('Up to date.'); }) }, Icon('refresh')),
      UI.btn('Close', () => { Store.leave(); go('#/share'); }, 'ghost small'));
    if (barEl) barEl.replaceWith(node); else document.body.prepend(node);
    barEl = node;
  }

  function coachPage(arg) {
    const ref = Share.parse(arg);
    if (!ref) return failed('Coach view', { code: 'bad_key' });
    if ((own().share.coach || {}).id === ref.id) { setTimeout(() => { go('#/share'); UI.toast('This is your own coach link.'); }, 0); return waiting('Coach view', ''); }
    if (!Share.ready()) return h('div', { class: 'page' }, UI.backHeader('Coach view', null, null, '#/share'), offNote());
    const key = 'coach:' + ref.id;
    if (!loads[key]) {
      loads[key] = 'busy';
      Share.coachOpen(ref).then(() => { delete loads[key]; go('#/stats'); }, err => { loads[key] = { error: err }; if (onPage('coach', ref.id)) App.render(); });
    }
    if (loads[key].error) { const err = loads[key].error; return failed('Coach view', err, () => { delete loads[key]; App.render(); }); }
    return waiting('Coach view', 'Fetching the shared data …');
  }

  // ---------------------------------------------------------------- clubs

  const KIND = { training: { name: 'Training', icon: 'target' }, competition: { name: 'Competition', icon: 'trophy' }, other: { name: 'Other', icon: 'calendar' } };
  const ROUND_MENU = () => Rounds.MENU.slice(0, 2).map(m => ({ group: m.group, options: m.ids.map(id => ({ value: id, label: Rounds.ROUNDS[id].name })) }));

  function clubCreateSheet() {
    const form = { name: own().profile.club || '', me: own().profile.name || '' };
    const sh = UI.sheet({
      title: 'New club',
      body: [
        UI.field('Name of the club or group', UI.input({ type: 'text', maxlength: 60, value: form.name, oninput: e => { form.name = e.target.value; } })),
        UI.field('Your name', UI.input({ type: 'text', maxlength: 40, value: form.me, oninput: e => { form.me = e.target.value; } }), 'Shown to the other members next to what you post.'),
        h('p', { class: 'field-hint' }, 'You get an invitation link for the other members. Everyone who joins can add dates and announcements.'),
      ],
      actions: [UI.btn('Create club', run(async () => {
        if (!form.name.trim() || !form.me.trim()) { UI.toast('Enter the club name and your name.'); return; }
        const id = await Share.clubCreate(form.name.trim(), form.me.trim());
        fresh['club:' + id] = Date.now();
        sh.close(); location.hash = '#/club/' + id;
        setTimeout(() => clubInviteSheet(Share.clubOf(id)), 300);
      }), 'primary block')],
    });
  }

  const clubInviteSheet = c => linkSheet('Invite members', [{ label: 'Invitation to the club',
    text: 'Everyone who opens this link can join, read the dates and announcements, and add their own.', url: Share.link('club', c, true) }]);

  /** Somebody sent an invitation to a club this device is not in yet. */
  function clubInvite(ref) {
    if (!Share.ready()) return h('div', { class: 'page' }, UI.backHeader('Club invitation', null, null, '#/share'), offNote());
    const key = 'peek:' + ref.id;
    if (loads[key] && loads[key].at && Date.now() - loads[key].at > 15000) delete loads[key];      // looked up a while ago: ask again
    if (!loads[key]) {
      loads[key] = 'busy';
      Share.clubPeek(ref).then(info => { loads[key] = { info, at: Date.now() }; if (onPage('club', ref.id)) App.render(); }, err => { loads[key] = { error: err }; if (onPage('club', ref.id)) App.render(); });
    }
    if (loads[key] === 'busy') return waiting('Club invitation', 'Looking up the club …');
    if (loads[key].error) { const err = loads[key].error; return failed('Club invitation', err, () => { delete loads[key]; App.render(); }); }
    const info = loads[key].info, form = { me: own().profile.name || '' };
    return h('div', { class: 'page' },
      UI.backHeader('Club invitation', null, null, '#/share'),
      h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', { translate: 'no' }, info.name), h('p', { class: 'sub' }, info.members === 1 ? `${info.members} member` : `${info.members} members`)),
        ref.join ? [
          UI.field('Your name', UI.input({ type: 'text', maxlength: 40, value: form.me, oninput: e => { form.me = e.target.value; } }), 'Shown to the other members next to what you post.'),
          UI.btn('Join', run(async () => {
            if (!form.me.trim()) { UI.toast('Enter your name.'); return; }
            const id = await Share.clubJoin(ref, form.me.trim());
            delete loads[key]; fresh['club:' + id] = Date.now(); go('#/club/' + id);
          }), 'primary block'),
        ] : note('This link only shows that the club exists. Ask a member for the invitation link to join.')));
  }

  function clubDateSheet(c, item) {
    const st = Store.state, mine = item.own;
    const added = item.kind === 'competition' ? st.plan.events.some(e => e.club === item.id) : st.plan.extras.some(x => x.club === item.id && x.date === item.day);
    const add = () => {
      Store.update(s => {
        if (item.kind === 'competition') s.plan.events.push({ id: U.uid(), name: item.title, date: item.day, priority: 'B', roundId: item.roundId || null, place: item.place || '', notes: item.note || '', club: item.id });
        else s.plan.extras.push({ id: U.uid(), date: item.day, kind: 'shoot', type: Plans.suggestExtra(item.day, s), note: item.title, club: item.id });
      });
      sh.close(); App.render();
      UI.toast(item.kind === 'competition' ? 'Added to your competition calendar. Set its importance in the plan.' : 'Added to your plan as an extra training.');
    };
    const sh = UI.sheet({
      title: h('span', { translate: 'no' }, item.title),
      body: [
        UI.rows([
          ['When', `${U.fmtDateLong(item.day)}${item.time ? ', ' + item.time : ''}`, item.weekly ? 'every week' : null],
          item.place ? ['Where', h('span', { translate: 'no' }, item.place)] : null,
          item.kind === 'competition' && Rounds.ROUNDS[item.roundId] ? ['Round', Rounds.ROUNDS[item.roundId].short] : null,
          ['Kind', KIND[item.kind] ? KIND[item.kind].name : 'Other'],
          ['From', h('span', { translate: 'no' }, item.by)],
        ]),
        item.note ? h('p', { class: 'notes', translate: 'no' }, item.note) : null,
      ],
      actions: [
        mine ? UI.btn('Delete', run(() => Share.clubSave(c.id, m => { m.items = m.items.filter(i => i.id !== item.id); }), () => { sh.close(); App.render(); }), 'ghost danger-text') : null,
        mine ? UI.btn('Edit', () => { sh.close(); clubDateEdit(c, item); }, 'ghost') : null,
        item.kind === 'other' || c.out ? null
          : added ? h('span', { class: 'muted grow center' }, item.kind === 'competition' ? 'In your calendar' : 'In your plan')
          : UI.btn(item.kind === 'competition' ? 'Add to my calendar' : 'Add to my plan', add, 'primary grow'),
      ].filter(Boolean),
    });
  }

  function clubDateEdit(c, item) {
    const isNew = !item;
    const form = item ? { id: item.id, kind: item.kind, title: item.title, date: item.date, time: item.time || '', weekly: !!item.weekly, place: item.place || '', note: item.note || '', roundId: item.roundId || '' }
      : { id: U.uid(), kind: 'training', title: '', date: U.today(), time: '', weekly: false, place: '', note: '', roundId: '' };
    const extra = h('div', { class: 'stack' });
    const draw = () => extra.replaceChildren(...[
      form.kind === 'competition' ? UI.field('Round', UI.select([{ value: '', label: 'Not set' }, ...ROUND_MENU()], form.roundId, v => { form.roundId = v; }))
        : UI.field(null, UI.toggle('Every week on this weekday', form.weekly, v => { form.weekly = v; })),
    ]);
    const sh = UI.sheet({
      title: isNew ? 'New date' : 'Edit date',
      body: [
        UI.field('Kind', UI.seg(Object.entries(KIND).map(([value, k]) => ({ value, label: k.name })), form.kind, v => { form.kind = v; if (v === 'competition') form.weekly = false; draw(); })),
        UI.field('Title', UI.input({ type: 'text', maxlength: 60, value: form.title, placeholder: 'e.g. Club training, indoor league', oninput: e => { form.title = e.target.value; } })),
        h('div', { class: 'grid2 dates' },
          UI.field('Date', UI.input({ type: 'date', value: form.date, onchange: e => { form.date = e.target.value; } })),
          UI.field('Time', UI.input({ type: 'time', value: form.time, onchange: e => { form.time = e.target.value; } }))),
        extra,
        UI.field('Place', UI.input({ type: 'text', maxlength: 60, value: form.place, oninput: e => { form.place = e.target.value; } })),
        UI.field('Note', UI.input({ type: 'text', maxlength: 200, value: form.note, oninput: e => { form.note = e.target.value; } })),
      ],
      actions: [UI.btn(isNew ? 'Share with the club' : 'Save', run(async () => {
        if (!form.title.trim() || !form.date) { UI.toast('Enter a title and a date.'); return; }
        const entry = { id: form.id, kind: form.kind, title: form.title.trim(), date: form.date, time: form.time, weekly: form.kind !== 'competition' && form.weekly, place: form.place.trim(), note: form.note.trim(),
          roundId: form.kind === 'competition' ? form.roundId || null : null, at: Date.now() };
        sh.close();
        try { await Share.clubSave(c.id, m => { const i = m.items.findIndex(x => x.id === entry.id); if (i >= 0) m.items[i] = entry; else m.items.push(entry); }); }
        catch (err) { if (err.code === 'offline') UI.toast('Saved here. It is sent to the club when you are online again.'); else throw err; }
        finally { App.render(); }
      }), 'primary block')],
    });
    draw();
  }

  function clubPostSheet(c) {
    const form = { text: '' };
    const sh = UI.sheet({
      title: 'New announcement',
      body: [h('textarea', { class: 'input', rows: 5, maxlength: 500, placeholder: 'What should everyone know?', 'aria-label': 'Announcement', oninput: e => { form.text = e.target.value; } }),
        h('p', { class: 'field-hint' }, 'All members see it under your name. You can delete it again.')],
      actions: [UI.btn('Post', run(async () => {
        if (!form.text.trim()) return;
        sh.close();
        try { await Share.clubSave(c.id, m => { m.posts.push({ id: U.uid(), text: form.text.trim(), at: Date.now() }); }); }
        catch (err) { if (err.code === 'offline') UI.toast('Saved here. It is sent to the club when you are online again.'); else throw err; }
        finally { App.render(); }
      }), 'primary block')],
    });
  }

  function clubPage(arg) {
    Share.unfollow();
    const ref = Share.parse(arg), id = ref ? ref.id : arg, c = Share.clubOf(id);
    if (!c) return ref ? clubInvite(ref) : failed('Club', { code: 'gone' });
    if (ref) { setTimeout(() => { if (onPage('club', id)) go('#/club/' + id); }, 0); }       // the key is stored now: tidy the address
    const key = 'club:' + id, back = () => { location.hash = '#/share'; };
    const forget = () => { Share.forgetClub(id); back(); };
    if (Share.ready() && !c.gone && stale(key)) {
      fresh[key] = Date.now();
      Share.clubRefresh(id).then(() => { if (onPage('club', id)) App.render(); }, err => { if (err.code === 'gone' && onPage('club', id)) App.render(); });
    }
    if (c.t > (c.seen || 0)) Share.clubSeen(id);
    const head = right => UI.backHeader(h('span', { translate: 'no' }, c.name), null, right, '#/share');
    if (c.gone) return h('div', { class: 'page' }, head(), UI.empty('info', 'This club no longer exists', 'It was deleted or has not been used for a long time.', UI.btn('Remove from my list', forget, 'primary')));

    const members = Object.entries(c.members || {}), dates = Share.clubDates(c), posts = Share.clubPosts(c);
    const page = h('div', { class: 'page' },
      UI.backHeader(h('span', { translate: 'no' }, c.name), members.length === 1 ? `${members.length} member` : `${members.length} members`,
        c.join ? h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Invite members', onclick: () => clubInviteSheet(c) }, Icon('share')) : null, '#/share'),
      offNote(),
      c.out ? h('p', { class: 'note' }, h('span', null, 'You are no longer a member of this club. '), h('button', { class: 'link-btn', type: 'button', onclick: forget }, 'Remove from my list')) : null,
      c.dirty ? note('Your last change is sent when you are online again.') : null,

      h('section', { class: 'card flush' },
        h('div', { class: 'card-head pad row-head' }, h('h3', null, 'Announcements'), c.out ? null : UI.btn('+ New', () => clubPostSheet(c), 'ghost small')),
        posts.slice(0, 12).map(p => h('div', { class: 'post' },
          h('p', { translate: 'no' }, p.text),
          h('div', { class: 'post-foot' }, h('small', null, h('span', { translate: 'no' }, p.by), ` · ${when(p.at)}`),
            p.own ? h('button', { class: 'link-btn', type: 'button', onclick: run(() => Share.clubSave(id, m => { m.posts = m.posts.filter(x => x.id !== p.id); }), () => App.render()) }, 'Delete') : null))),
        posts.length ? null : h('p', { class: 'muted pad-x' }, 'Nothing announced yet.')),

      h('section', { class: 'card flush' },
        h('div', { class: 'card-head pad row-head' }, h('div', null, h('h3', null, 'Dates'), h('p', { class: 'sub' }, 'Training times and competitions of the club')), c.out ? null : UI.btn('+ Add', () => clubDateEdit(c), 'ghost small')),
        dates.map(d => h('button', { class: 'list-row', type: 'button', onclick: () => clubDateSheet(c, d) },
          h('span', { class: 'list-icon' }, Icon((KIND[d.kind] || KIND.other).icon)),
          h('span', { class: 'grow' }, h('b', { translate: 'no' }, d.title),
            h('small', null, h('span', null, dayText(d)), d.weekly ? [' · ', h('span', null, 'weekly')] : null, d.place ? h('span', { translate: 'no' }, ` · ${d.place}`) : null)),
          h('span', { class: 'list-value' }, h('small', { translate: 'no' }, d.by)))),
        dates.length ? null : h('p', { class: 'muted pad-x' }, 'No dates yet. Add the training times of your club or the next competition.')),

      section('Members', null,
        h('div', { class: 'members' }, members.sort((a, b) => String(a[1].name).localeCompare(String(b[1].name))).map(([slot, m]) =>
          h(c.admin && slot !== c.slot ? 'button' : 'span', { class: 'member' + (slot === c.slot ? ' me' : ''), type: c.admin && slot !== c.slot ? 'button' : null, translate: 'no',
            onclick: c.admin && slot !== c.slot ? () => UI.confirm('Remove this member?', 'Their dates and announcements disappear from the club. With the invitation link they could join again.', 'Remove',
              run(() => Share.clubKick(id, slot), () => App.render()), true) : null }, m.name || '–'))),
        c.admin ? h('p', { class: 'field-hint' }, 'You created this club. Tap a name to remove a member.') : null),

      h('div', { class: 'controls wrap' },
        UI.btn('Leave club', () => UI.confirm('Leave this club?', 'Your dates and announcements are removed from the club.', 'Leave', run(() => Share.clubLeave(id), back), true), 'ghost grow danger-text'),
        c.admin ? UI.btn('Delete club', () => UI.confirm('Delete this club for everyone?', 'All dates and announcements are deleted and the invitation link stops working. This cannot be undone.', 'Delete', run(() => Share.clubDelete(id), back), true), 'ghost grow danger-text') : null));
    return page;
  }

  // ---------------------------------------------------------------- competitions

  function compCreateSheet() {
    const p = own().profile;
    const form = { name: '', date: U.today(), roundId: Rounds.goalRounds(p)[own().plan.focus === 'indoor' ? 'indoor' : 'outdoor'], place: '' };
    const sh = UI.sheet({
      title: 'New competition',
      body: [
        UI.field('Name', UI.input({ type: 'text', maxlength: 60, value: form.name, placeholder: 'e.g. Club championship', oninput: e => { form.name = e.target.value; } })),
        UI.field('Round', UI.select(ROUND_MENU(), form.roundId, v => { form.roundId = v; })),
        h('div', { class: 'grid2 dates' },
          UI.field('Date', UI.input({ type: 'date', value: form.date, onchange: e => { form.date = e.target.value; } })),
          UI.field('Place', UI.input({ type: 'text', maxlength: 60, value: form.place, oninput: e => { form.place = e.target.value; } }))),
        h('p', { class: 'field-hint' }, 'You get a link for the archers and one for spectators. Everyone scores on their own phone and the ranking fills in by itself. The competition stays online for 60 days.'),
      ],
      actions: [UI.btn('Create competition', run(async () => {
        if (!form.name.trim() || !form.date) { UI.toast('Enter a name and a date.'); return; }
        const id = await Share.compCreate({ name: form.name.trim(), date: form.date, roundId: form.roundId, place: form.place.trim(), by: p.name || '' });
        sh.close(); location.hash = '#/comp/' + id;
        setTimeout(() => compInviteSheet(Share.compOf(id)), 300);
      }), 'primary block')],
    });
  }

  const compInviteSheet = c => linkSheet('Invite', [
    c.join ? { label: 'For archers', text: 'Whoever opens this link can take part and enter a score.', url: Share.link('comp', c, true) } : null,
    { label: 'For spectators', text: 'This link only shows the ranking.', url: Share.link('comp', c, false) },
  ].filter(Boolean));

  function compJoinSheet(c) {
    const p = own().profile, form = { name: p.name || '', club: p.club || '', division: p.division || '' };
    const sh = UI.sheet({
      title: 'Take part',
      body: [
        UI.field('Name', UI.input({ type: 'text', maxlength: 40, value: form.name, placeholder: 'First and last name', oninput: e => { form.name = e.target.value; } })),
        h('div', { class: 'grid2' },
          UI.field('Club', UI.input({ type: 'text', maxlength: 40, value: form.club, oninput: e => { form.club = e.target.value; } })),
          UI.field('Class', UI.input({ type: 'text', maxlength: 30, value: form.division, placeholder: 'e.g. Compound', oninput: e => { form.division = e.target.value; } }))),
        h('p', { class: 'field-hint' }, 'Everyone who has the link sees your name, club, class and score. Archers of the same class are ranked together, so spell it like the others do.'),
      ],
      actions: [UI.btn('Join', run(async () => {
        if (!form.name.trim()) { UI.toast('Enter your name.'); return; }
        await Share.compJoin(c.id, { name: form.name.trim(), club: form.club.trim(), division: form.division.trim() });
        sh.close(); App.render();
      }), 'primary block')],
    });
  }

  /** Saved rounds that could be the entry: the competition's round, shot on its day or the days next to it. */
  const candidates = c => own().sessions.filter(s => s.kind === 'score' && s.roundId === c.roundId && c.date && Math.abs(U.dayDiff(s.date, c.date)) <= 1).sort(Stats.byDate).reverse();

  function compUseSheet(c) {
    const sh = UI.sheet({
      title: 'Use a saved round',
      body: candidates(c).map(s => h('button', { class: 'plan-item', type: 'button', onclick: () => { Share.compUse(c.id, s.id); Share.schedule(0); sh.close(); App.render(); } },
        h('span', { class: 'list-icon' }, Icon('card')),
        h('span', { class: 'grow' }, h('b', null, `${Stats.totals(s).total}`), h('small', null, `${U.fmtDateLong(s.date)}${s.time ? ' · ' + s.time : ''}`)))),
    });
  }

  function compEntrySheet(c, row, labels, fixed) {
    let total = 0;
    const sh = UI.sheet({
      title: h('span', { translate: 'no' }, row.name || '–'),
      body: [
        h('p', { class: 'sub' }, [row.club, row.division].filter(Boolean).map(x => h('span', { translate: 'no' }, x)).reduce((acc, x) => (acc.length ? [...acc, ' · ', x] : [x]), [])),
        UI.tiles(UI.tile('Total', String(row.total)), UI.tile(labels[0], String(row.a)), UI.tile(labels[1], String(row.b)), UI.tile('Arrows', String(row.n))),
        row.rows && row.rows.length ? h('table', { class: 'board' },
          h('thead', null, h('tr', null, h('th', null, 'End'), h('th', null, 'Arrows'), h('th', { class: 'num' }, 'Sum'), h('th', { class: 'num' }, 'Total'))),
          h('tbody', null, row.rows.map((r, i) => { total += row.ends[i]; return h('tr', null, h('td', null, String(i + 1)), h('td', { translate: 'no' }, r), h('td', { class: 'num' }, String(row.ends[i])), h('td', { class: 'num' }, h('b', null, String(total)))); })))
          : h('p', { class: 'muted' }, 'No arrows yet.'),
      ],
      actions: c.admin && !fixed ? [UI.btn('Remove from the competition', () => UI.confirm('Remove this entry?', 'The archer disappears from the ranking. With the link for archers they could join again.', 'Remove',
        run(() => Share.compKick(c.id, row.slot), () => { sh.close(); App.render(); }), true), 'ghost block danger-text')] : null,
    });
  }

  let shownClass = {};            // competition id -> class the board is filtered to
  let stamp = null;               // the "as of" text of the board on screen
  let showSaved = {};             // competition id -> the saved copy is on screen instead of the live ranking
  const stampText = ms => `${new Date(ms).toLocaleDateString(I18n.locale, { day: 'numeric', month: 'short', year: 'numeric' })}, ${clock(ms)}`;

  function compPage(arg) {
    const ref = Share.parse(arg), id = ref ? ref.id : arg;
    let c = Share.compOf(id);
    // a link somebody sent: learn the competition, or the right to take part in one already known
    if (ref && (!c || (ref.join && !c.join))) {
      if (!Share.ready()) return h('div', { class: 'page' }, UI.backHeader('Competition', null, null, '#/share'), offNote());
      const key = 'comp:' + id;
      if (!loads[key]) {
        loads[key] = 'busy';
        Share.compOpen(ref).then(() => { delete loads[key]; fresh[key] = Date.now(); if (onPage('comp', id)) go('#/comp/' + id); }, err => { loads[key] = { error: err }; if (onPage('comp', id)) App.render(); });
      }
      if (loads[key].error) { const err = loads[key].error; return failed('Competition', err, () => { delete loads[key]; App.render(); }); }
      return waiting('Competition', 'Looking up the competition …');
    }
    if (!c) return failed('Competition', { code: 'gone' });
    if (ref) { setTimeout(() => { if (onPage('comp', id)) go('#/comp/' + id); }, 0); }

    const st = own(), round = roundOf(c), today = U.today(), back = () => { location.hash = '#/share'; };
    const live = !c.closed && c.date && Math.abs(U.dayDiff(today, c.date)) <= 1;
    const asOf = () => `${live ? 'live' : 'as of'} ${clock(Share.checked(id) || Date.now())}`;
    /** unchanged: only the time of the last look moves on */
    const redraw = unchanged => {
      if (!onPage('comp', id)) return;
      if (unchanged) { if (stamp) stamp.textContent = I18n.t(asOf()); } else App.render();
    };
    if (Share.ready() && !c.gone) {
      const key = 'comp:' + id;
      if (stale(key)) { fresh[key] = Date.now(); Share.compRefresh(id, true).then(changed => redraw(!changed), () => {}); }
      if (Share.following() !== id) Share.follow(id, live ? 10000 : 60000, redraw);
    }
    const saved = Share.compSaved(c);
    if (c.gone && !saved) return h('div', { class: 'page' }, UI.backHeader(h('span', { translate: 'no' }, c.name || '–'), null, null, '#/share'),
      UI.empty('info', 'This competition no longer exists', 'It was deleted, or its 60 days are over.', UI.btn('Remove from my list', () => { Share.forgetComp(id); back(); }, 'primary')));
    // fixed: the copy saved on this device is on screen, not the ranking of the service
    const fixed = !!saved && (c.gone || !!showSaved[id]), B = fixed ? { rows: saved.rows, slot: saved.slot } : c;

    const inner = round && Rounds.FACES[Rounds.stagesOf(round)[0].face].compoundInner;
    const labels = inner ? ['10', '9'] : ['10+X', 'X'], of = round ? Rounds.arrowsIn(round) : 0;
    const cls = Share.classes(B), pick = cls.some(k => k.key === shownClass[id]) ? shownClass[id] : '';
    const rows = Share.ranking(B, pick), all = Object.keys(B.rows || {}).length;
    const mine = c.joined ? c.rows[c.slot] : null, scoring = ScoreView.openRounds(st).find(a => a.comp === id), linked = st.sessions.some(s => s.comp === id);

    const keep = async e => {
      const b = e && e.currentTarget;
      if (b) b.disabled = true;
      const current = await Share.compKeep(id);
      delete showSaved[id];
      if (onPage('comp', id)) App.render();
      UI.toast(current ? 'Results saved on this device.' : 'Saved what this device saw last. The service could not be reached.', current ? 2500 : 5000);
    };
    const people = n => (n === 1 ? '1 archer' : `${n} archers`);
    const savedCard = c.gone ? null
      : fixed ? null
      : !c.kept ? (all ? section('Keep the results', c.expires ? `The link works until about ${U.fmtDate(U.iso(new Date(c.expires)), { day: 'numeric', month: 'long', year: 'numeric' })}. Save the ranking with everyone’s ends on this device and it stays readable after that.`
          : 'Save the ranking with everyone’s ends on this device and it stays readable when the link has expired.',
        UI.btn('Save results on this device', keep, 'ghost block')) : null)
      : section('Saved results', `${people(Object.keys(c.kept.rows).length)} · saved ${stampText(c.kept.at)}`,
        h('p', { class: 'field-hint' }, Share.compSavedOld(c) ? 'The ranking has changed since you saved it.' : 'This copy stays on this device when the link has expired.'),
        Share.compSavedOld(c) ? UI.btn('Save again', keep, 'primary block') : null,
        Share.compSavedOld(c) ? UI.btn('Show the saved results', () => { showSaved[id] = true; App.render(); window.scrollTo({ top: 0 }); }, 'ghost block') : null,
        UI.btn('Delete the saved copy', () => UI.confirm('Delete the saved results?', 'Only the copy on this device is deleted. The ranking stays online as long as the link works.', 'Delete', () => { Share.compUnkeep(id); App.render(); }, true), 'ghost block danger-text'));
    const fixedNote = !fixed ? null : c.gone
      ? note(saved.auto ? `This link no longer works. These are the results as this device saw them last, ${stampText(saved.t || saved.at)}.`
        : `This link no longer works. These are the results you saved, ${stampText(saved.at)}.`)
      : h('div', { class: 'note' }, h('p', null, `These are the results you saved, ${stampText(saved.at)}. The live ranking has changed since.`),
        UI.btn('Back to the live ranking', () => { delete showSaved[id]; App.render(); }, 'ghost small'));

    const entryCard = fixed ? null : c.joined ? section('Your entry', null,
      UI.rows([['Archer', h('span', { translate: 'no' }, [c.who.name, c.who.division].filter(Boolean).join(' · '))],
        ['Status', !mine || !mine.n ? 'Not started' : scoring ? `Shooting · ${mine.n} of ${of} arrows` : 'Finished', mine && mine.n ? String(mine.total) : null]]),
      scoring ? UI.btn('Continue scoring', () => ScoreView.resume(scoring.id), 'primary block')
        : c.closed ? null
        : linked ? null
        : [UI.btn('Start scoring', () => ScoreView.begin({ roundId: c.roundId, competition: true, comp: id }), 'primary block'),
          candidates(c).length ? UI.btn('Use a saved round', () => compUseSheet(c), 'ghost block') : null],
      UI.btn('Withdraw', () => UI.confirm('Withdraw from this competition?', 'Your entry disappears from the ranking. Your own session stays in your log.', 'Withdraw', run(() => Share.compLeave(id), () => App.render()), true), 'ghost block danger-text'))
      : c.closed ? null
      : (c.join || c.admin) ? section('Take part', 'Enter your name and class, then score on this phone as usual. Your line in the ranking follows every arrow.',
        UI.btn('Take part', () => compJoinSheet(c), 'primary block'))
      : note('You are watching this competition. To take part, open the link for archers.');

    return h('div', { class: 'page' },
      UI.backHeader(h('span', { translate: 'no' }, c.name || '–'), `${compSub(c)}`,
        c.gone ? null : h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Invite', onclick: () => compInviteSheet(c) }, Icon('share')), '#/share'),
      c.gone ? null : offNote(),
      c.place ? h('p', { class: 'muted small place', translate: 'no' }, c.place) : null,
      fixedNote,
      c.closed && !fixed ? note('This competition is closed. The ranking is final.') : null,
      entryCard,

      h('section', { class: 'card flush' },
        h('div', { class: 'card-head pad' }, h('h3', null, 'Ranking'),
          h('p', { class: 'sub' }, h('span', null, people(all)), ' · ', fixed ? h('span', null, 'saved on this device') : stamp = h('span', null, asOf()))),
        cls.length > 1 ? h('div', { class: 'pad-x' }, UI.seg([{ value: '', label: 'All' }, ...cls.map(k => ({ value: k.key, label: k.name }))], pick, v => { shownClass[id] = v; App.render(); }, 'scroll')) : null,
        rows.length ? h('table', { class: 'board rank' },
          h('thead', null, h('tr', null, h('th', { class: 'num' }, '#'), h('th', null, 'Archer'), h('th', { class: 'num col-n' }, 'Arrows'), h('th', { class: 'num' }, labels[0]), h('th', { class: 'num' }, labels[1]), h('th', { class: 'num col-total' }, 'Total'))),
          h('tbody', null, rows.map(r => h('tr', { class: (r.own ? 'own' : '') + (r.n ? '' : ' idle'), onclick: () => compEntrySheet(c, r, labels, fixed) },
            h('td', { class: 'num' }, r.place ? String(r.place) : '–'),
            h('td', { translate: 'no' }, h('b', null, r.name || '–'), h('small', null, [r.club, cls.length > 1 && !pick ? r.division : ''].filter(Boolean).join(' · '))),
            h('td', { class: 'num col-n' }, r.done && r.n ? Icon('check') : of ? `${r.n}/${of}` : String(r.n)),
            h('td', { class: 'num' }, String(r.a)), h('td', { class: 'num' }, String(r.b)),
            h('td', { class: 'num' }, h('b', null, String(r.total)))))))
          : h('p', { class: 'muted pad-x' }, 'Nobody has joined yet.'),
        rows.length ? h('p', { class: 'field-hint pad-x' }, `Ranked by total, then ${labels[0]}, then ${labels[1]}. Tap a line for the ends.`) : null),

      savedCard,
      c.gone ? UI.btn('Remove from my list', () => UI.confirm('Remove this competition from your list?', 'The saved results are deleted from this device. This cannot be undone.', 'Remove', () => { Share.forgetComp(id); back(); }, true), 'ghost block danger-text')
      : fixed ? null
      : c.admin ? section('Organiser', 'You created this competition.',
        h('div', { class: 'controls wrap' },
          UI.btn(c.closed ? 'Reopen' : 'Close competition', () => (c.closed ? run(() => Share.compClose(id, false), () => App.render())()
            : UI.confirm('Close this competition?', 'Nobody can change a score any more and the ranking is final. You can reopen it.', 'Close', run(() => Share.compClose(id, true), () => App.render()))), 'ghost grow'),
          UI.btn('Delete', () => UI.confirm('Delete this competition for everyone?', ['The ranking and all entries are deleted and the links stop working. Everyone keeps their own session in their log.', c.kept ? ' ' : null, c.kept ? 'The results you saved stay on this device.' : null], 'Delete', run(() => Share.compDelete(id), () => (c.kept ? App.render() : back())), true), 'ghost grow danger-text')),
        h('p', { class: 'field-hint' }, 'Tap a line in the ranking to remove an entry.'))
        : UI.btn('Remove from my list', () => UI.confirm('Remove this competition from your list?', [c.joined ? 'Your entry stays in the ranking. Use Withdraw to take it off.' : 'You can open it again with its link.', c.kept ? ' ' : null, c.kept ? 'The saved results are deleted from this device.' : null], 'Remove', () => { Share.forgetComp(id); back(); }), 'ghost block'));
  }

  // ---------------------------------------------------------------- pieces for other screens

  /** Home: the next club dates, news, and competitions around today. Nothing when there is nothing. */
  function homeCard() {
    const s = own().share, today = U.today();
    const rows = [];
    for (const c of s.clubs) {
      if (c.gone) continue;
      const next = Share.clubDates(c, today)[0], news = Share.clubNews(c), post = Share.clubPosts(c)[0];
      rows.push(h('a', { class: 'list-row', href: '#/club/' + c.id },
        h('span', { class: 'list-icon' }, Icon('users')),
        h('span', { class: 'grow' }, h('b', { translate: 'no' }, c.name),
          h('small', null, news && post ? h('span', { translate: 'no' }, `${post.by}: ${post.text.slice(0, 60)}`) : next ? h('span', null, h('span', { translate: 'no' }, next.title), ` · ${dayText(next)}`) : 'No dates yet')),
        news ? h('span', { class: 'news-dot', title: 'New' }) : null));
    }
    for (const c of s.comps) {
      if (c.gone || !c.date || U.dayDiff(c.date, today) > 1 || U.dayDiff(today, c.date) > 14) continue;
      rows.push(h('a', { class: 'list-row', href: '#/comp/' + c.id },
        h('span', { class: 'list-icon' }, Icon('trophy')),
        h('span', { class: 'grow' }, h('b', { translate: 'no' }, c.name || '–'), h('small', null, compSub(c))),
        h('span', { class: 'list-value' }, h('small', null, c.closed ? 'closed' : c.date === today ? 'today' : c.joined ? 'taking part' : ''))));
    }
    return rows.length ? h('section', { class: 'card flush' }, h('div', { class: 'card-head pad' }, h('h3', null, 'Club and competitions')), rows) : null;
  }

  function open(name, arg) { return name === 'coach' ? coachPage(arg) : name === 'club' ? clubPage(arg) : compPage(arg); }

  return { hub, open, bar, homeCard };
})();

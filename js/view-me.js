'use strict';
/* Me: level and badges, goals and profile, equipment summary, backup and data management. */
const MeView = (() => {
  const { h } = U;

  function badgeSheet(b) {
    const val = b.flag ? (b.earned ? 'Done' : 'Not yet') : !isFinite(b.value) ? '–' : `${U.fmt(b.value, b.digits || 0)}${b.unit || ''}`;
    UI.sheet({
      title: b.name,
      body: [
        h('p', { class: 'lead' }, b.desc),
        UI.rows([
          ['Status', b.earned ? `Earned${b.date ? ' on ' + U.fmtDateLong(b.date) : ''}` : 'Locked'],
          b.flag ? null : [b.lower ? 'Your best' : 'Now', val],
          b.flag ? null : ['Target', `${U.fmt(b.target, b.digits || 0)}${b.unit || ''}`],
        ]),
        b.earned ? null : UI.progress(b.progress, 1),
      ],
    });
  }

  function badgeGrid(list) {
    const groups = {};
    list.forEach(b => (groups[b.group] = groups[b.group] || []).push(b));
    return Object.entries(groups).map(([name, items]) => h('div', { class: 'badge-group' },
      h('h4', null, name, h('span', { class: 'muted' }, ` ${items.filter(b => b.earned).length}/${items.length}`)),
      h('div', { class: 'badge-grid' }, items.map(b => h('button', { class: 'badge' + (b.earned ? ' earned' : ''), type: 'button', onclick: () => badgeSheet(b) },
        h('span', { class: 'badge-icon' }, UI.icon(b.icon)), h('span', { class: 'badge-name' }, b.name),
        b.earned ? h('span', { class: 'badge-state' }, 'Earned') : UI.progress(b.progress, 1, 'thin'))))));
  }

  function applyTheme() {
    const t = Store.state.profile.theme;
    if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  }

  function download(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = h('a', { href: url, download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function view() {
    const st = Store.state, p = st.profile;
    const xp = Rewards.xp(st), lv = Rewards.level(xp.total);
    const badges = Rewards.badges(st);
    const life = Stats.lifetime(st);
    const set = (key, num) => e => Store.update(s => { s.profile[key] = num ? (+e.target.value || 0) : e.target.value; });
    const numField = (label, key, step, hint) => UI.field(label, UI.input({ type: 'number', inputmode: 'decimal', step, min: 0, value: p[key], onchange: set(key, true) }), hint);
    const demoCount = st.sessions.filter(s => s.demo).length + st.strength.filter(g => g.demo).length;
    const indoorRound = Rounds.ROUNDS[Rounds.goalRounds(p).indoor];
    const indoorChoices = Object.values(Rounds.ROUNDS).filter(r => r.goalable && r.env === 'indoor').map(r => ({ value: r.id, label: r.name }));
    const setIndoorRound = id => {
      Store.update(s => {
        const next = Rounds.ROUNDS[id], memo = s.profile.goalMemo = s.profile.goalMemo || {};
        memo[indoorRound.id] = s.profile.goalIndoor;                 // each round remembers its own goal
        s.profile.goalIndoor = memo[id] || Math.round(s.profile.goalIndoor / indoorRound.max * next.max);   // first time: the same level on the new scale
        s.profile.roundIndoor = id;
      });
      Rewards.sync(); App.render();
    };
    const gearRow = env => { const u = Gear.inUse(st, env); return [env === 'indoor' ? 'Indoor' : 'Outdoor', u.bow.name, `${u.arrows.name} · Ø ${U.fmt(Gear.diaOf(u.arrows, env), 1)} mm`]; };
    const ledger = Object.entries(xp.ledger).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    const file = h('input', { type: 'file', accept: 'application/json,.json', style: { display: 'none' }, onchange: async e => {
      const f = e.target.files[0];
      if (!f) return;
      try { Store.importJSON(await f.text()); I18n.set(Store.state.profile.lang); applyTheme(); App.render(); UI.toast('Backup restored.'); }
      catch (err) { UI.toast('Could not read this file: ' + err.message, 6000); }
      e.target.value = '';
    } });

    return h('div', { class: 'page' },
      UI.header('Me', 'Rewards, profile and data'),

      h('section', { class: 'card level-hero' },
        h('div', { class: 'level-badge big' }, String(lv.level)),
        h('h2', null, lv.title),
        h('p', { class: 'sub' }, `${U.fmt(xp.total)} XP · ${U.fmt(lv.toNext)} XP to level ${lv.level + 1}`),
        UI.progress(lv.into, lv.span, 'gold'),
        UI.tiles(
          UI.tile('Arrows', U.fmt(life.arrows)),
          UI.tile('Training time', `${U.fmt(life.minutes / 60)} h`),
          UI.tile('Pulled', `${U.fmt(life.tonnes, 1)} t`),
          UI.tile('Badges', `${badges.filter(b => b.earned).length} / ${badges.length}`))),

      ledger.length ? Charts.card('Where your XP comes from', `1 XP per arrow · ${Rewards.XP.session} per session · ${Rewards.XP.fullRound} per full round · ${Rewards.XP.pb} per personal best · ${Rewards.XP.planWeek} per completed plan week`,
        Charts.hbars(ledger.map(([k, v]) => ({ label: k, value: v, display: U.fmt(v) })), { wide: true, color: 'var(--gold)' })) : null,

      h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h3', null, 'Badges'), h('p', { class: 'sub' }, 'Tap a badge to see what it takes')), badgeGrid(badges)),

      h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', null, 'Profile & goals')),
        UI.field('Name', UI.input({ type: 'text', value: p.name, placeholder: 'Your name', onchange: set('name') })),
        h('div', { class: 'grid2' },
          UI.field('Club', UI.input({ type: 'text', value: p.club || '', onchange: set('club') })),
          UI.field('Class', UI.input({ type: 'text', value: p.division || '', placeholder: 'e.g. Compound', onchange: set('division') }))),
        h('p', { class: 'field-hint' }, 'Name, club and class are printed on your scorecards.'),
        UI.field('Indoor goal round', UI.select(indoorChoices, indoorRound.id, setIndoorRound),
          'WA scoring counts only the inner 10 for compound; Vegas scoring counts the whole 10 ring and X as tie-break. Home, plan and badges follow this round.'),
        UI.field(null, UI.toggle('Count Vegas rounds in the WA statistics', p.vegasAsWA !== false, v => { Store.update(s => { s.profile.vegasAsWA = v; }); Rewards.sync(); App.render(); }),
          'A Vegas round is also scored the WA way — X = 10, 10 = 9 — and joins the WA rounds: Vegas 600 counts as WA 18 m, Vegas 300 as a half round.'),
        h('div', { class: 'grid2' },
          numField(`Goal ${indoorRound.short}`, 'goalIndoor', 1, `out of ${indoorRound.max}`),
          numField('Goal WA 720', 'goalOutdoor', 1, 'out of 720')),
        UI.field('Default arrow entry', UI.seg([{ value: 'plot', label: 'Plot on target' }, { value: 'keys', label: 'Score keypad' }], p.entryMode, v => Store.update(s => { s.profile.entryMode = v; }))),
        UI.field('Language', UI.seg([{ value: 'auto', label: 'Automatic' }, { value: 'en', label: 'English' }, { value: 'de', label: 'Deutsch' }], p.lang || 'auto',
          v => { Store.update(s => { s.profile.lang = v; }); I18n.set(v); App.render(); }), 'Automatic follows the language of your phone.'),
        UI.field('Appearance', UI.seg([{ value: 'auto', label: 'System' }, { value: 'light', label: I18n.c('Light', 'theme') }, { value: 'dark', label: 'Dark' }], p.theme, v => { Store.update(s => { s.profile.theme = v; }); applyTheme(); })),
        UI.btn('Training plan settings', () => PlanView.settings(), 'ghost block')),

      h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', null, 'Equipment'), h('p', { class: 'sub' }, 'Bow, sight and scope, sight marks, stabilisers, arrows — and a log of every change')),
        UI.rows([gearRow('indoor'), gearRow('outdoor'),
          ['Sight marks', String(U.sum(st.gear.bows.map(b => (b.marks || []).length)))],
          ['Change log', `${st.gear.log.length} note${st.gear.log.length === 1 ? '' : 's'}`]]),
        UI.btn('Open equipment', () => { location.hash = '#/gear'; }, 'primary block')),

      ShareView.meCard(),

      h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', null, 'Data'), h('p', { class: 'sub' }, 'Your data is stored on this device. Only what you share by link leaves it, encrypted. Export a backup now and then — clearing the browser data would delete it.')),
        file,
        h('div', { class: 'controls wrap' },
          UI.btn('Export backup', () => download(`arrowlab-backup-${U.today()}.json`, Store.exportJSON()), 'ghost grow'),
          UI.btn('Import backup', () => file.click(), 'ghost grow')),
        h('div', { class: 'controls wrap' },
          demoCount ? UI.btn(`Remove example data (${demoCount})`, () => { Demo.remove(); App.render(); UI.toast('Example data removed.'); }, 'ghost grow')
            : UI.btn('Load example data', () => { Demo.load(); App.render(); UI.toast('Example data loaded.'); }, 'ghost grow'),
          UI.btn('Erase everything', () => UI.confirm('Erase all data?', 'All sessions, workouts, settings and rewards on this device are deleted. A coach link stops working and your club entries are removed. This cannot be undone.', 'Erase',
            async () => { await Share.withdrawAll(); Store.reset(); applyTheme(); App.render(); }, true), 'ghost danger-text'))),

      h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', null, 'About the plans and numbers')),
        h('p', { class: 'body-text' }, 'The training plans are general templates built from common archery coaching practice and the strength and strength-endurance focus of the IAT archery project. They do not replace a coach or physiotherapist. Stop any exercise that hurts, and build up load gradually.'),
        h('p', { class: 'body-text' }, 'Precision is the spread of your plotted arrows as an angle (milliradians), so 18 m and 50 m are comparable. Model scores assume a round, centred, normally distributed group and calm air.'),
        h('p', { class: 'muted small' }, 'ArrowLab prototype 0.3')));
  }

  return { view, applyTheme };
})();

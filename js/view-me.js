'use strict';
/* Profile and settings: goals and profile, app settings, the ways to equipment and plan, installing the app, backup and data. */
const MeView = (() => {
  const { h } = U;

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

  // ---------------------------------------------------------------- installing

  /** Opened from its own icon (installed), not in a browser tab. */
  const installed = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const onApple = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let offer = null;               // the browser's own install dialog, where it has one (Android, desktop Chrome and Edge)
  const redraw = () => { if (typeof App !== 'undefined' && /^#\/(home|me)?$/.test(location.hash || '#/')) App.render(); };
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; redraw(); });
  window.addEventListener('appinstalled', () => { offer = null; redraw(); });

  const WHY = 'Installed, ArrowLab opens from its own icon, works without a connection, and the phone keeps its data. In a browser tab, a phone may clear the data of pages that were not opened for a while.';

  /** How to install on this device. */
  function installSteps() {
    if (onApple()) return [
      h('p', { class: 'body-text' }, 'On the iPhone and iPad the app is installed from Safari:'),
      h('ol', { class: 'steps' },
        h('li', null, 'Open this page in Safari.'),
        h('li', null, 'Tap the Share button, the square with the arrow.'),
        h('li', null, 'Choose “Add to Home Screen” and confirm.')),
      h('p', { class: 'note' }, 'The installed app starts empty. If you already entered something here, export a backup first and import it in the app under Profile → Data.'),
    ];
    if (offer) return [
      h('p', { class: 'body-text' }, 'This device can install the app directly.'),
      UI.btn('Install', async () => { const e = offer; offer = null; try { await e.prompt(); } catch (err) { /* dialog was closed */ } redraw(); }, 'primary block'),
    ];
    return [
      h('p', { class: 'body-text' }, 'Open the menu of your browser and choose “Install app” or “Add to Home screen”.'),
      h('p', { class: 'note' }, 'On Android this works in Chrome. On the iPhone and iPad use Safari: Share button, then “Add to Home Screen”.'),
    ];
  }

  function installCard() {
    if (installed()) return null;
    return h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h3', null, 'Install the app'), h('p', { class: 'sub' }, 'You are using ArrowLab in a browser tab')),
      h('p', { class: 'body-text' }, WHY),
      installSteps());
  }

  /** Home: a short pointer to installing, until it is done or put away. */
  function installHint() {
    const st = Store.state;
    if (installed() || st.profile.installHint === false) return null;
    const how = () => UI.sheet({ title: 'Install the app', body: [h('p', { class: 'body-text' }, WHY), installSteps()] });
    return h('section', { class: 'card hint-card' },
      h('div', { class: 'card-head' }, h('h3', null, 'Install ArrowLab on this device'), h('p', { class: 'sub' }, 'It then opens like an app, and your data is kept safe.')),
      h('div', { class: 'controls' },
        UI.btn('How it works', how, 'ghost grow'),
        UI.btn('Not now', () => { Store.update(s => { s.profile.installHint = false; }); App.render(); }, 'ghost')));
  }

  /** Whether the phone promised to keep the data. Filled in when the browser has answered. */
  function protection() {
    const el = h('span', null, '…');
    const say = text => { el.textContent = I18n.t(text); };
    if (!navigator.storage || !navigator.storage.persisted) say(installed() ? 'Kept with the installed app' : 'Not known in this browser');
    else navigator.storage.persisted().then(ok => say(ok ? 'Protected: the device does not clear it by itself' : installed() ? 'Kept with the installed app' : 'Not protected: install the app'), () => say('Not known in this browser'));
    return el;
  }

  // ---------------------------------------------------------------- page

  const linkRow = (icon, title, text, href, onclick) => h(href ? 'a' : 'button', { class: 'list-row', ...(href ? { href } : { type: 'button', onclick }) },
    h('span', { class: 'list-icon' }, UI.icon(icon)), h('span', { class: 'grow' }, h('b', null, title), h('small', null, text)), Icon('next'));

  function view() {
    const st = Store.state, p = st.profile;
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
      App.render();
    };
    const u = Gear.inUse(st, st.plan.focus === 'indoor' ? 'indoor' : 'outdoor');
    const days = (n, kind) => `${n} ${kind} ${n === 1 ? 'day' : 'days'}`;
    const own = (st.strengthPlan.own || []).length;
    const stale = st.sessions.length >= 10 && (!p.lastBackup || U.dayDiff(p.lastBackup, U.today()) > 30);
    const file = h('input', { type: 'file', accept: 'application/json,.json', style: { display: 'none' }, onchange: async e => {
      const f = e.target.files[0];
      if (!f) return;
      try { Store.importJSON(await f.text()); I18n.set(Store.state.profile.lang); applyTheme(); App.render(); UI.toast('Backup restored.'); }
      catch (err) { UI.toast('Could not read this file: ' + err.message, 6000); }
      e.target.value = '';
    } });

    return h('div', { class: 'page' },
      UI.backHeader('Profile and settings', null, null, '#/home'),

      h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', null, 'Profile and goals')),
        UI.field('Name', UI.input({ type: 'text', value: p.name, placeholder: 'Your name', onchange: set('name') })),
        h('div', { class: 'grid2' },
          UI.field('Club', UI.input({ type: 'text', value: p.club || '', onchange: set('club') })),
          UI.field('Class', UI.input({ type: 'text', value: p.division || '', placeholder: 'e.g. Compound', onchange: set('division') }))),
        h('p', { class: 'field-hint' }, 'Name, club and class are printed on your scorecards.'),
        h('div', { class: 'grid2' },
          numField(`Goal ${indoorRound.short}`, 'goalIndoor', 1, `out of ${indoorRound.max}`),
          numField('Goal WA 720', 'goalOutdoor', 1, 'out of 720')),
        UI.field('Indoor goal round', UI.select(indoorChoices, indoorRound.id, setIndoorRound),
          'WA scoring counts only the inner 10 for compound; Vegas scoring counts the whole 10 ring and X as tie-break. Home and plan follow this round.'),
        UI.field(null, UI.toggle('Count Vegas rounds in the WA statistics', p.vegasAsWA !== false, v => { Store.update(s => { s.profile.vegasAsWA = v; }); App.render(); }),
          'A Vegas round is also scored the WA way — X = 10, 10 = 9 — and joins the WA rounds: Vegas 600 counts as WA 18 m, Vegas 300 as a half round.')),

      h('section', { class: 'card flush' },
        h('div', { class: 'card-head pad' }, h('h3', null, 'Training')),
        linkRow('bow', 'Equipment', h('span', { translate: 'no' }, `${u.bow.name} · ${u.arrows.name}`), '#/gear'),
        linkRow('calendar', 'Training plan', `${days(st.plan.shootDays.length, 'shooting')} · ${days(st.plan.strengthDays.length, 'strength')}`, null, () => PlanView.settings()),
        linkRow('dumbbell', 'Strength workouts', own ? `${Plans.rotationOf(st).length} in the plan · ${own} of your own` : `${Plans.rotationOf(st).length} in the plan`, '#/strength'),
        linkRow('timer', 'Timer', 'Competition timing and your own programmes', '#/timer'),
        linkRow('layers', 'Archive', `${U.fmt(life.shoot)} sessions · ${U.fmt(life.arrows)} arrows · ${U.fmt(life.minutes / 60)} h`, '#/archive')),

      h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', null, 'App')),
        UI.field('Default arrow entry', UI.seg([{ value: 'plot', label: 'Plot on target' }, { value: 'keys', label: 'Score keypad' }], p.entryMode, v => Store.update(s => { s.profile.entryMode = v; }))),
        UI.field('Language', UI.seg([{ value: 'auto', label: 'Automatic' }, { value: 'en', label: 'English' }, { value: 'de', label: 'Deutsch' }], p.lang || 'auto',
          v => { Store.update(s => { s.profile.lang = v; }); I18n.set(v); App.render(); }), 'Automatic follows the language of your phone.'),
        UI.field('Appearance', UI.seg([{ value: 'auto', label: 'System' }, { value: 'light', label: I18n.c('Light', 'theme') }, { value: 'dark', label: 'Dark' }], p.theme, v => { Store.update(s => { s.profile.theme = v; }); applyTheme(); }))),

      installCard(),

      h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', null, 'Your data'), h('p', { class: 'sub' }, 'Everything is saved on this device as you enter it. Nothing leaves it except what you share by link, and that is encrypted.')),
        UI.rows([
          ['Saved', `${U.fmt(st.sessions.length)} sessions · ${U.fmt(st.strength.length)} workouts`],
          ['On this device', protection()],
          ['Last backup', p.lastBackup ? U.fmtDateLong(p.lastBackup) : 'never'],
        ]),
        stale ? h('p', { class: 'note' }, 'A backup file protects your training log if the phone is lost or its browser data is cleared. Yours is missing or older than a month.') : null,
        file,
        h('div', { class: 'controls wrap' },
          UI.btn('Export backup', () => { download(`arrowlab-backup-${U.today()}.json`, Store.exportJSON()); Store.update(s => { s.profile.lastBackup = U.today(); }); App.render(); }, 'primary grow'),
          UI.btn('Import backup', () => file.click(), 'ghost grow')),
        h('div', { class: 'controls wrap' },
          demoCount ? UI.btn(`Remove example data (${demoCount})`, () => { Demo.remove(); App.render(); UI.toast('Example data removed.'); }, 'ghost grow')
            : UI.btn('Load example data', () => { Demo.load(); App.render(); UI.toast('Example data loaded.'); }, 'ghost grow'),
          UI.btn('Erase everything', () => UI.confirm('Erase all data?', 'All sessions, workouts and settings on this device are deleted. A coach link stops working and your club entries are removed. This cannot be undone.', 'Erase',
            async () => { await Share.withdrawAll(); Store.reset(); applyTheme(); App.render(); }, true), 'ghost danger-text'))),

      h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', null, 'About the plans and numbers')),
        h('p', { class: 'body-text' }, 'The training plans are general templates built from common archery coaching practice and the strength and strength-endurance focus of the IAT archery project. They do not replace a coach or physiotherapist. Stop any exercise that hurts, and build up load gradually.'),
        h('p', { class: 'body-text' }, 'Precision is the spread of your plotted arrows as an angle (milliradians), so 18 m and 50 m are comparable. Model scores assume a round, centred, normally distributed group and calm air.'),
        h('p', { class: 'muted small' }, 'ArrowLab prototype 0.4')));
  }

  return { view, applyTheme, installHint };
})();

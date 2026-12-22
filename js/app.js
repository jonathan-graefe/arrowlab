'use strict';
/* Router and app shell. Views are plain functions returning DOM; App.render() redraws the current one. */
const App = (() => {
  const routes = { home: HomeView.view, plan: PlanView.view, score: ScoreView.view, stats: StatsView.view, me: MeView.view };
  const TABS = new Set(['home', 'plan', 'score', 'stats', 'share']);
  // while a coach looks at an athlete's shared data, only the screens that show things are open
  const VIEWABLE = new Set(['home', 'plan', 'stats', 'archive', 'session', 'card', 'gear', 'coach']);
  const SHARING = new Set(['share', 'coach', 'club', 'comp']);
  const main = document.getElementById('app');
  const nav = document.getElementById('nav');

  function route() {
    const parts = location.hash.replace(/^#\/?/, '').split('/');
    return { name: parts[0] || 'home', arg: decodeURIComponent(parts.slice(1).join('/')) };
  }

  /** A dot on the Together tab while a club has news. */
  function mark() {
    const news = !Store.viewing && Store.ownState.share.clubs.some(c => !c.gone && Share.clubNews(c));
    nav.querySelector('a[data-tab="share"]').classList.toggle('has-news', !!news);
  }

  let lastNotice = 0;
  function readOnly() {
    if (Date.now() - lastNotice < 3000) return;
    lastNotice = Date.now();
    UI.toast('The coach view is read-only. Close it to work with your own data.');
  }

  function render() {
    let { name, arg } = route();
    if (Store.viewing && !VIEWABLE.has(name)) {
      if (SHARING.has(name)) Store.leave();               // back to one's own clubs and competitions
      else { history.replaceState(history.state, '', '#/stats'); name = 'stats'; arg = ''; readOnly(); }
    }
    if (name !== 'comp') Share.unfollow();
    let node;
    try {
      node = name === 'session' ? ScoreView.detail(arg)
        : name === 'share' ? ShareView.hub()
        : SHARING.has(name) ? ShareView.open(name, arg)
        : name === 'card' ? CardView.view(arg)
        : name === 'archive' ? ArchiveView.view()
        : name === 'workout' ? PlanView.workoutView(arg)
        : name === 'strength' ? StrengthView.view()
        : name === 'gear' ? GearView.view(arg)
        : name === 'timer' ? TimerView.view()
        : (routes[name] || routes.home)();
    } catch (err) {
      console.error(err);
      node = U.h('div', { class: 'page' }, UI.empty('warning', 'Something went wrong on this screen', String(err && err.message || err),
        UI.btn('Back to home', () => { location.hash = '#/home'; }, 'primary')));
    }
    main.replaceChildren(node);
    ShareView.bar();
    // while a round is being scored the bottom bar makes room for the target
    document.body.classList.toggle('focus-mode', (name === 'score' && !!Store.state.active) || name === 'workout');
    // profile, equipment and timer belong to no tab: they are reached from a screen and lead back to it
    const tab = TABS.has(name) ? name : name === 'session' || name === 'card' || name === 'archive' ? 'stats' : name === 'workout' || name === 'strength' ? 'plan'
      : SHARING.has(name) ? 'share' : name === 'me' || name === 'gear' || name === 'timer' ? '' : 'home';
    mark();
    nav.querySelectorAll('a').forEach(a => {
      const on = a.dataset.tab === tab;
      a.classList.toggle('on', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }

  // A new screen starts at the top. Going back returns to where the screen was scrolled to, so a long list is not lost
  // by looking at one of its entries. Each history entry carries a mark; a mark seen before means "been here".
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  const scrolled = new Map();
  let marks = 0, here = null;
  function arrive() {
    const seen = history.state && history.state.mark;
    here = seen || `${Date.now()}.${++marks}`;
    if (!seen) history.replaceState({ mark: here }, '');
    return scrolled.get(here) || 0;
  }
  window.addEventListener('hashchange', () => {
    if (here) scrolled.set(here, window.scrollY);
    render();
    window.scrollTo(0, arrive());
  });
  I18n.set(Store.state.profile.lang);
  MeView.applyTheme();
  Store.onBlocked = readOnly;
  render();
  arrive();
  // sharing: sends what changed, and redraws when a club or competition has news
  Share.start(() => { const n = route().name; if (!Store.viewing && (n === 'home' || n === 'share')) render(); else mark(); });

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(err => console.warn('Offline mode unavailable', err));
  }
  // installed on the phone: ask the browser never to evict the training log to free up space
  if (navigator.storage && navigator.storage.persist && window.matchMedia('(display-mode: standalone)').matches) {
    navigator.storage.persist().catch(() => {});
  }

  return { render };
})();

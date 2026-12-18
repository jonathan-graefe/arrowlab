'use strict';
/* Router and app shell. Views are plain functions returning DOM; App.render() redraws the current one. */
const App = (() => {
  const routes = { home: HomeView.view, plan: PlanView.view, score: ScoreView.view, stats: StatsView.view, me: MeView.view };
  const main = document.getElementById('app');
  const nav = document.getElementById('nav');

  function route() {
    const parts = location.hash.replace(/^#\/?/, '').split('/');
    return { name: parts[0] || 'home', arg: decodeURIComponent(parts.slice(1).join('/')) };
  }

  function render() {
    const { name, arg } = route();
    let node;
    try {
      node = name === 'session' ? ScoreView.detail(arg)
        : name === 'card' ? CardView.view(arg)
        : name === 'workout' ? PlanView.workoutView(arg)
        : name === 'gear' ? GearView.view(arg)
        : name === 'timer' ? TimerView.view()
        : (routes[name] || routes.home)();
    } catch (err) {
      console.error(err);
      node = U.h('div', { class: 'page' }, UI.empty('warning', 'Something went wrong on this screen', String(err && err.message || err),
        UI.btn('Back to home', () => { location.hash = '#/home'; }, 'primary')));
    }
    main.replaceChildren(node);
    // while a round is being scored the bottom bar makes room for the target
    document.body.classList.toggle('focus-mode', (name === 'score' && !!Store.state.active) || name === 'workout');
    const tab = routes[name] ? name : name === 'session' || name === 'card' ? 'stats' : name === 'workout' ? 'plan' : name === 'gear' ? 'me' : 'home';
    nav.querySelectorAll('a').forEach(a => {
      const on = a.dataset.tab === tab;
      a.classList.toggle('on', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }

  window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
  I18n.set(Store.state.profile.lang);
  MeView.applyTheme();
  Rewards.sync();
  render();

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(err => console.warn('Offline mode unavailable', err));
  }
  // installed on the phone: ask the browser never to evict the training log to free up space
  if (navigator.storage && navigator.storage.persist && window.matchMedia('(display-mode: standalone)').matches) {
    navigator.storage.persist().catch(() => {});
  }

  return { render };
})();

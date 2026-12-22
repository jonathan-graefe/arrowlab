/* Offline support: network first (so updates arrive immediately); the cached copy when offline or when the network is too slow. */
const CACHE = 'arrowlab-v12';
const PATIENCE_MS = 2500;
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
  'js/i18n.js', 'js/lang-de.js', 'js/lang-de-plan.js', 'js/lang-de-stats.js', 'js/lang-de-share.js', 'js/lang-de-more.js', 'js/util.js', 'js/icons.js', 'js/rounds.js', 'js/store.js', 'js/gear.js', 'js/stats.js', 'js/plans.js', 'js/daily.js', 'js/charts.js', 'js/target.js', 'js/ui.js',
  'js/config.js', 'js/share.js', 'js/demo.js', 'js/pdf.js', 'js/view-score.js', 'js/view-card.js', 'js/view-plan.js', 'js/view-strength.js', 'js/view-stats.js', 'js/view-archive.js', 'js/view-home.js', 'js/view-gear.js', 'js/view-me.js', 'js/view-timer.js', 'js/view-share.js', 'js/app.js',
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const cached = () => caches.match(req, { ignoreSearch: true }).then(hit => hit || (req.mode === 'navigate' ? caches.match('index.html') : undefined));
  const fresh = fetch(req);
  // keep the cached copy current, also when the answer arrives after the page was already served from the cache
  event.waitUntil(fresh.then(res => {
    if (!res.ok) return;
    const copy = res.clone();
    return caches.open(CACHE).then(cache => cache.put(req, copy));
  }).catch(() => {}));
  event.respondWith(new Promise(resolve => {
    let settled = false;
    const done = res => { if (!settled) { settled = true; resolve(res); } };
    // weak signal at the range: do not wait for the network longer than PATIENCE_MS if a cached copy exists
    const timer = setTimeout(() => cached().then(hit => { if (hit) done(hit); }), PATIENCE_MS);
    fresh.then(res => { clearTimeout(timer); done(res); },
               () => { clearTimeout(timer); cached().then(hit => done(hit || Response.error())); });
  }));
});

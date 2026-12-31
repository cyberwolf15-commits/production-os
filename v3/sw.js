// Production OS v3 — офлайн-кэш оболочки приложения.
// Стратегия «сначала сеть»: всегда свежая версия, кэш — только когда нет интернета.
const CACHE = 'pos-v3-shell-1';
const SHELL = [
  './', './index.html', './css/app.css', './manifest.webmanifest', './icons/icon-192.png',
  './js/bootstrap.js', './js/constants.js', './js/icons.js', './js/integrations.js', './js/shoots.js', './js/calls.js', './js/devcenter.js', './js/v3.js', './js/vendor/morphdom.min.js', './js/state.js', './js/sync.js', './js/ui-core.js',
  './js/tasks-timer.js', './js/projects-clients.js', './js/finance.js', './js/models.js', './js/misc-actions.js',
  './js/render-dashboard-today.js', './js/render-projects.js', './js/render-calendar-diary-clients.js',
  './js/render-estimates-archive.js', './js/render-equipment-ai.js', './js/render-inbox-settings.js',
  './js/render-nav-app.js', './js/palette.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Firebase, Google и прочие внешние запросы не трогаем
  if (url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok && url.pathname.startsWith(new URL(self.registration.scope).pathname)) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((r) => r || caches.match('./index.html')))
  );
});

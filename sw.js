const CACHE = 'remember-shell-v1';
const FILES = ['./', './index.html', './planner-extras.js', './manifest.webmanifest', './icon.svg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('remember-shell-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin || !u.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  const name = u.pathname.split('/').pop();
  if (e.request.mode !== 'navigate' && !['planner-extras.js','manifest.webmanifest','icon.svg','index.html'].includes(name)) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request.mode === 'navigate' ? './index.html' : e.request, copy)); } return r; }).catch(() => caches.match(e.request.mode === 'navigate' ? './index.html' : e.request)));
});

/* Mahala, the installed site's helper (Dec 2026). It makes the pages open when the signal drops, and nothing else.
   Rules it keeps:
   - Pages, scripts and styles always come fresh from the network when there is one. The kept copy is used only when
     the network fails, or takes longer than WAIT on a page that was opened before.
   - Pictures and fonts are shown from the kept copy at once and refreshed behind, so a changed picture shows next visit.
   - It keeps no one's data: sign-in, the member database, the forms and the sheets are on other addresses and are never
     touched here. Letters (letter/), films, sound and the 3D models are never kept either.
   Change KEEP when the rules change, so old copies are cleared. */
const KEEP = 'mahala-v2';
const WAIT = 8000;
const FIRST = ['offline.html', 'me.html', 'site.js', 'shell.js', 'assets/app/icon-192.png?v=2'];
const FRESH = /\.(?:html|js|mjs|css|json|webmanifest)$/i;
const STILL = /\.(?:png|jpe?g|webp|avif|gif|svg|ico|woff2?)$/i;
const NEVER = /\.(?:mp4|webm|mov|m4v|mp3|m4a|ogg|wav|glb|gltf|bin|hdr|ktx2|wasm|pdf|zip)$/i;
const BASE = new URL('./', self.location).pathname;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(KEEP)
    .then((c) => Promise.all(FIRST.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => { }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.indexOf('mahala-') === 0 && k !== KEEP).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function keep(req, res) {
  if (res && (res.ok || res.type === 'opaque') && res.status !== 206) {
    const copy = res.clone();
    caches.open(KEEP).then((c) => c.put(req, copy)).catch(() => { });
  }
  return res;
}
function kept(req) {
  return caches.match(req).then((r) => r || caches.match(req, { ignoreSearch: true }));
}
// Fresh first. The kept copy answers only when the network fails, or is slower than WAIT.
function fresh(req, page) {
  const net = fetch(req).then((res) => keep(req, res));
  const back = () => kept(req).then((r) => r || (page ? caches.match('offline.html') : undefined));
  const slow = new Promise((ok) => setTimeout(ok, WAIT)).then(() => kept(req));
  return Promise.race([net.catch(() => undefined), slow]).then((r) => r || net.catch(back)).then((r) => r || Response.error());
}
// Kept copy at once, refreshed behind.
function still(req) {
  return kept(req).then((r) => {
    const net = fetch(req).then((res) => keep(req, res));
    if (r) { net.catch(() => { }); return r; }
    return net;
  });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    const path = url.pathname;
    if (path.indexOf(BASE) !== 0 || NEVER.test(path)) return;
    const rel = path.slice(BASE.length);
    if (/^(?:letter|seed\/model)\//.test(rel)) return;
    if (req.mode === 'navigate') { e.respondWith(fresh(req, true)); return; }
    if (STILL.test(path)) { e.respondWith(still(req)); return; }
    if (FRESH.test(path)) { e.respondWith(fresh(req, false)); return; }
    return;
  }
  // The typefaces, and the versioned 3D and accounts libraries: the same file for ever under one address.
  if (url.hostname === 'fonts.gstatic.com' || (url.hostname === 'cdn.jsdelivr.net' && /@\d/.test(url.pathname))) { e.respondWith(still(req)); return; }
  if (url.hostname === 'fonts.googleapis.com') { e.respondWith(fresh(req, false)); return; }
});

// ------------------------------------------------------------------ phone notifications
// The push function (Mahala OS platform/supabase/functions/push) sends { title, body, url, tag }. A tap opens that
// page of the site, in a Mahala window already open when there is one.
self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch (err) { m = { body: e.data ? e.data.text() : '' }; }
  const title = String(m.title || 'Mahala').slice(0, 80);
  e.waitUntil(self.registration.showNotification(title, {
    body: String(m.body || '').slice(0, 240),
    icon: 'assets/app/icon-192.png?v=2',
    badge: 'assets/app/badge-96.png?v=2',
    tag: String(m.tag || 'mahala'),
    renotify: !!m.tag,
    data: { url: String(m.url || 'me.html') }
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  let to;
  try { to = new URL(e.notification.data && e.notification.data.url || 'me.html', self.registration.scope); } catch (err) { to = new URL('me.html', self.registration.scope); }
  if (to.origin !== self.location.origin) to = new URL('me.html', self.registration.scope);
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const open = list.find((c) => new URL(c.url).origin === self.location.origin && 'navigate' in c);
    if (open) return open.navigate(to.href).then((c) => (c || open).focus()).catch(() => self.clients.openWindow(to.href));
    return self.clients.openWindow(to.href);
  }));
});

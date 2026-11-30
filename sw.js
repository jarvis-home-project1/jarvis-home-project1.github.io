/* JARVIS · serviceworker. De bouw vult BUILD_ID in (wordt anders zodra de app verandert, zodat toestellen de update zien). */
'use strict';
const BUILD = 'df30aa24f4';
const CACHE = 'jarvis-' + BUILD;
const abs = f => new URL(f, self.location).href;
const INDEX = abs('index.html');
// De Firebase-bibliotheken (vaste, genummerde adressen) worden na het eerste gebruik bewaard, zodat delen ook na een koude start zonder internet kan starten.
const LIB = 'jarvis-lib-v1', LIBPREFIX = 'https://www.gstatic.com/firebasejs/';
const SHELL = ['index.html', 'manifest.json', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'].map(abs);

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u =>
  fetch(new Request(u, { cache: 'reload' })).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return c.put(u, r); }))))));

self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('jarvis-') && k !== CACHE && k !== LIB).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));

// De nieuwe versie wacht tot de gebruiker op "Vernieuwen" tikt.
self.addEventListener('message', e => { if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting(); });

const netFirst = async () => {
  const cache = await caches.open(CACHE);
  try {
    const res = await Promise.race([fetch(INDEX, { cache: 'no-cache' }), new Promise((_, no) => setTimeout(() => no(new Error('time-out')), 4000))]);
    if (res && res.ok) { cache.put(INDEX, res.clone()); return res; }
    throw new Error('status ' + (res && res.status));
  } catch (err) {
    const hit = await cache.match(INDEX); if (hit) return hit;
    return new Response('JARVIS kan nu niet laden en heeft nog geen bewaarde kopie. Zet internet aan en probeer het opnieuw.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
};

const libFetch = async req => {
  const c = await caches.open(LIB), hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res && res.ok && res.status === 200) c.put(req, res.clone());
  return res;
};

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;                                  // nooit schrijfverzoeken aanraken
  if (req.url.startsWith(LIBPREFIX)) { e.respondWith(libFetch(req)); return; }   // alleen de vaste Firebase-bibliotheken, niets anders van buiten
  if (new URL(req.url).origin !== self.location.origin) return;      // nooit andere domeinen (bv. Firebase) bewaren of onderscheppen
  if (req.mode === 'navigate') { e.respondWith(netFirst()); return; }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req)));
});

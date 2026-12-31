// Offline copy of the whole app. VERSION is written by `npm run build`, from the file contents.
const VERSION = '5fc537c4b4';
const APP = 'app-' + VERSION, ENGINE = 'engine-17.1';
const APP_FILES = ['./', 'style.css', 'app.js', 'core.js', 'board.js', 'engine.js', 'chess.js', 'openings.js', 'evals.js', 'manifest.webmanifest', 'fonts/geist.woff2', 'icons/icon-192.png', 'icons/apple-touch-icon.png'];
const ENGINE_FILES = ['engine/stockfish.js', 'engine/stockfish.wasm'];
const fresh = f => new Request(f, { cache: 'reload' });

self.addEventListener('install', e => e.waitUntil((async () => {
  await (await caches.open(APP)).addAll(APP_FILES.map(fresh));
  const engine = await caches.open(ENGINE); // 7 MB, so app updates keep it
  for (const f of ENGINE_FILES) if (!await engine.match(f)) await engine.add(fresh(f));
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (/^(app|engine)-/.test(k) && k != APP && k != ENGINE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('message', e => { if (e.data == 'activate') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method != 'GET' || url.origin != location.origin || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const key = e.request.mode == 'navigate' ? new URL('./', self.registration.scope).href : e.request;
    for (const name of [APP, ENGINE]) { const hit = await (await caches.open(name)).match(key, { ignoreSearch: true }); if (hit) return hit; }
    return fetch(e.request);
  })());
});

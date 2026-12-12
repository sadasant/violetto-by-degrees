// Installed only when someone chooses a run. Save the page and the one runtime the browser
// actually uses. Never intercept weights, traces, user requests or another site on this origin.
const scope = self.registration.scope;
const files = new Set([
  '', 'section.js', 'section.css', 'lens.js', 'world.js', 'geology.js', 'relief.js', 'strata.js', 'survey.js', 'cuts.json',
  'classic.html', 'quarry.js', 'explore.js', 'volume.js', 'terrain.js', 'etch.js', 'quarry.css',
  'signs.js', 'inference.js', 'assemble.js',
  'assets/NothingYouCouldDo.woff2', 'questions.json', 'routes.json', 'bank/index.json',
]);
const runtime = new Set(['runtime/wllama.js', 'runtime/wllama.wasm', 'runtime/compat.wasm']);
const cache = caches.open(`violetto-page-v2:${scope}`);

// Take over from v1 before a returning explorer asks for its cached, unmetered runtime.
self.oninstall = (e) => e.waitUntil(cache
  .then((c) => c.addAll([...files, 'runtime/wllama.js'].map((name) => scope + name)))
  .then(() => self.skipWaiting()));
self.onactivate = (e) => e.waitUntil(Promise.all([self.clients.claim(), caches.delete(`violetto-page-v1:${scope}`)]));
self.onfetch = (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(scope)) return;
  const name = e.request.url.slice(scope.length);
  const file = name === 'index.html' || name === 'quarry.html' ? '' : name;
  if (!files.has(file) && !runtime.has(file)) return;
  e.respondWith((async () => {
    const store = await cache, key = scope + file;
    // The runtime is pinned to wllama 4.0.0. Change the cache version when changing it.
    if (runtime.has(file)) {
      const saved = await store.match(key);
      if (saved) return saved;
    }
    let response;
    try {
      response = await fetch(e.request);
    } catch (error) {
      const saved = await store.match(key);
      if (saved) return saved;
      throw error;
    }
    if (response.ok) await store.put(key, response.clone()).catch(() => {});
    return response;
  })());
};

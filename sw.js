// Service Worker: ビルド時に列挙したアプリ資産だけを事前キャッシュする。
// 入力コード・解析結果・検索語は扱わない（それらはネットワークにもキャッシュにも流れない）。
const VERSION = '758c5e19dde5d5b5';
const ASSETS = ["./","./app.js","./core/analyze.js","./core/detect.js","./core/dict-api.js","./core/explain.js","./core/html.js","./core/identifiers.js","./core/lang-java.js","./core/lang-javascript.js","./core/lang-python.js","./core/limits.js","./core/project.js","./core/simple.js","./core/zip.js","./icons/icon-180.png","./icons/icon-192.png","./icons/icon-512.png","./index.html","./licenses/LICENSE-app.txt","./licenses/LICENSE-fflate.txt","./licenses/LICENSE-tree-sitter-java.txt","./licenses/LICENSE-tree-sitter-javascript.txt","./licenses/LICENSE-tree-sitter-python.txt","./licenses/LICENSE-web-tree-sitter.txt","./licenses/THIRD_PARTY_LICENSES.md","./manifest.webmanifest","./styles.css","./vendor/fflate.js","./vendor/tree-sitter-java.wasm","./vendor/tree-sitter-javascript.wasm","./vendor/tree-sitter-python.wasm","./vendor/web-tree-sitter.js","./vendor/web-tree-sitter.wasm","./worker.js"];
const CACHE = 'yomeru-' + VERSION;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('yomeru-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = (await cache.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? await cache.match('./index.html') : null);
    if (hit) return hit;
    return fetch(req);
  })());
});

self.addEventListener('message', (e) => {
  if (e.data === 'version' && e.source) e.source.postMessage({ swVersion: VERSION, assets: ASSETS.length });
});

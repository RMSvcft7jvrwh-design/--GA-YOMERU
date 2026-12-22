const CACHE='code-yomeru-g3-v1';
const ASSETS=['./','./index.html','./style.css','./app.mjs','./worker.mjs','./java-rules.mjs','./language.mjs','./multi-rules.mjs','./phrases.mjs','./manifest.webmanifest','./icon.svg','./vendor/web-tree-sitter.js','./vendor/web-tree-sitter.wasm','./vendor/tree-sitter-java.wasm','./vendor/tree-sitter-javascript.wasm','./vendor/tree-sitter-python.wasm'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('code-yomeru-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;e.respondWith(caches.open(CACHE).then(async c=>{const saved=await c.match(e.request);return saved||fetch(e.request)}))});

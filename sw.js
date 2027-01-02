const C = "game-tracker-v103";
const A = ["./", "./index.html", "./styles.css?v=60", "./app.js?v=89", "./vendor/xlsx.full.min.js?v=1", "./manifest.webmanifest?v=5", "./icon.svg?v=4", "./icon-192.png?v=4"];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(C).then(cache => cache.addAll(A)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith("game-tracker-") && key !== C).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).then(response => {
      if (response.ok) { const copy = response.clone(); caches.open(C).then(cache => cache.put("./index.html", copy)); }
      return response;
    }).catch(async () => (await caches.match("./index.html")) || Response.error()));
    return;
  }
  event.respondWith(caches.match(request).then(async cached => {
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok) { const copy = response.clone(); await caches.open(C).then(cache => cache.put(request, copy)); }
      return response;
    } catch { return Response.error(); }
  }));
});
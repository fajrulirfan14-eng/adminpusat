// Service worker TTN Pusat — network-first (selalu coba versi terbaru), cache cuma jadi cadangan offline.
const CACHE = "ttn-pusat-v1";
const CDN_HOSTS = ["cdnjs.cloudflare.com", "cdn.jsdelivr.net", "fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  const sameOrigin = url.origin === self.location.origin;
  const isFirebaseJs = url.hostname === "www.gstatic.com" && url.pathname.startsWith("/firebasejs/");
  const isCdn = CDN_HOSTS.includes(url.hostname) || isFirebaseJs;
  if (!sameOrigin && !isCdn) return; // Firestore/Storage/Auth dll tidak disentuh

  if (isCdn) {
    // file CDN berversi → cache dulu, update di belakang
    e.respondWith(
      caches.open(CACHE).then(async cache => {
        const cached = await cache.match(req);
        const fetching = fetch(req).then(res => {
          if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone());
          return res;
        }).catch(() => cached);
        return cached || fetching;
      })
    );
    return;
  }

  // file sendiri → network-first, offline pakai cache
  e.respondWith(
    fetch(req).then(res => {
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
      }
      return res;
    }).catch(() => caches.match(req).then(r => r || caches.match("/index.html")))
  );
});

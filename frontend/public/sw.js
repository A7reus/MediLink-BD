/* MediLink BD service worker — offline shell for the static demo.
 * Pages: network first, fall back to cache (then to the patient home).
 * Static assets (_next/static, icons, illustrations, maps, fonts): cache first.
 * All demo data lives in localStorage, so cached pages keep working offline. */
const VERSION = "medilink-v1";
const PRECACHE = ["/patient/", "/pharmacy/", "/institution/", "/manifest.webmanifest", "/icons/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const isAsset = (url) =>
  url.pathname.startsWith("/_next/static/") || /\.(png|svg|woff2?|webmanifest|css|js)$/.test(url.pathname);

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Cross-origin requests are never intercepted or cached. This deliberately covers map
  // tiles (tile.openstreetmap.org or NEXT_PUBLIC_MAP_TILE_URL): tile-provider policy forbids
  // bulk/offline caching, so tiles only ever use the browser's normal HTTP cache.
  if (url.origin !== self.location.origin) return;

  if (isAsset(url)) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) caches.open(VERSION).then((c) => c.put(req, res.clone()));
            return res;
          }),
      ),
    );
    return;
  }

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) caches.open(VERSION).then((c) => c.put(url.pathname, res.clone()));
          return res;
        })
        .catch(() =>
          caches.match(url.pathname).then((hit) => hit || caches.match("/patient/")),
        ),
    );
  }
});

// Service worker — installable POS.
// Network-first for the app HTML so redeploys appear on the next open
// (no cache-clearing). Cache-first for static assets. Supabase always live.
const CACHE = "pos-shell-v27";
const SHELL = [
  "./",
  "./index.html",
  "./app.css?v=3",
  "./app.js?v=6",
  "./core.js?v=2",
  "./config.js?v=8",
  "./manifest.json",
  "./fonts/inter-400.ttf",
  "./fonts/inter-700.ttf",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./vendor/supabase-2.110.8.js"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);

  // Cache API only supports GET. Never interfere with writes or cross-origin
  // requests; those need their own freshness, retry, and security semantics.
  if (req.method !== "GET" || url.origin !== self.location.origin) return;

  // Never cache Supabase / API / auth / storage calls — always fresh.
  if (url.hostname.includes("supabase") || url.pathname.includes("/rest/") ||
      url.pathname.includes("/auth/") || url.pathname.includes("/storage/")) {
    return; // default network
  }

  const isHTML = req.mode === "navigate" ||
    (req.headers.get("accept") || "").includes("text/html");
  const needsFreshCopy = isHTML ||
    url.pathname.endsWith("/config.js") ||
    url.pathname.endsWith("/manifest.json");

  if (needsFreshCopy) {
    // Network-first: fresh app/config on every open; cached fallback offline.
    const cacheKey = isHTML ? "./index.html" : req;
    e.respondWith(
      fetch(req).then((res) => {
        if (!res.ok) return res;
        if (isHTML && !(res.headers.get("content-type") || "").toLowerCase().includes("text/html")) {
          return res;
        }
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(cacheKey, copy));
        return res;
      }).catch(() => caches.match(cacheKey))
    );
    return;
  }

  // Cache-first for static assets; fetch and cache on first miss.
  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (!res.ok) return res;
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy));
      return res;
    }))
  );
});

// EduPort Progressive Web App — Service Worker
// Caches static app shell routes and assets for fast loading and offline roadmap access.
// Never caches Supabase auth tokens or private storage signed URLs.

const CACHE_NAME = "eduport-shell-v3";
const PRECACHE_URLS = [
  "/",
  "/dashboard",
  "/roadmap",
  "/resources",
  "/portfolio",
  "/certificates",
  "/profile",
  "/skills",
  "/favicon.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(PRECACHE_URLS.map((url) => cache.add(url)));
    }),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) =>
      Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name)),
      ),
    ),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);

  // Never intercept cross-origin requests (Supabase, OAuth, external links)
  if (url.origin !== self.origin) return;

  // Never cache server API calls
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/_server")) {
    return;
  }

  // Static assets (/assets/, icons) — stale-while-revalidate
  if (url.pathname.startsWith("/assets/") || url.pathname.endsWith(".svg") || url.pathname.endsWith(".png")) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(event.request).then((cached) => {
          const networkFetch = fetch(event.request)
            .then((response) => {
              if (response.ok) cache.put(event.request, response.clone());
              return response;
            })
            .catch(() => cached);
          return cached || networkFetch;
        }),
      ),
    );
    return;
  }

  // App shell HTML routes — network-first with offline cache fallback
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok && PRECACHE_URLS.includes(url.pathname)) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() =>
        caches.match(event.request).then((cached) => cached || caches.match("/dashboard")),
      ),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAIT") {
    self.skipWaiting();
  }
});

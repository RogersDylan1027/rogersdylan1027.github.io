/* My Dashboard · Service Worker · Version 0.11.4 · Jobs Supabase Navigation · 2026-10-17 */
const CACHE_NAME = "my-dashboard-v0.11.4";
const BASE_PATH = "/Projects/Dashboard/";
const CORE_ASSETS = [
  BASE_PATH,
  BASE_PATH + "index.html",
  BASE_PATH + "login.html",
  BASE_PATH + "dashboard-config.js",
  BASE_PATH + "dashboard-entry.js",
  BASE_PATH + "dashboard-auth.js",
  BASE_PATH + "dashboard-pwa.js",
  BASE_PATH + "dashboard-account-access.js",
  BASE_PATH + "dashboard-pi.js",
  BASE_PATH + "raspberry-pi.svg",
  BASE_PATH + "projects.json",
  BASE_PATH + "manifest.webmanifest",
  BASE_PATH + "logo-app.png",
  BASE_PATH + "logo-dashboard.png",
  BASE_PATH + "logo-professional.png",
  BASE_PATH + "Documents/privacy.html",
  BASE_PATH + "Documents/tos.html",
  BASE_PATH + "Reviews/"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  let url;
  try { url = new URL(request.url); } catch { return; }
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE_PATH)) return;

  // NHL Overview replay, Playoff Odds, drafts, prospects, organizations and blackout days are published independently of the app version.
  // Prefer current data online; keep the last good data for offline use.
  const nhlData = BASE_PATH + "NHL-Analytics/data/";
  if (request.mode !== "navigate" && url.pathname.startsWith(nhlData) &&
      /^(blackouts|future\/games|organizations\/index|draft\/(index|[0-9]{4})|prospects\/index|replay\/(index|season-[0-9]{8})|playoff-odds\/(index|history-cases|season-[0-9]{8}))\.json$/.test(url.pathname.slice(nhlData.length))) {
    event.respondWith((async () => {
      let response;
      try { response = await fetch(request, { cache: "no-cache" }); } catch { /* offline */ }
      if (response?.ok) {
        try {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
        } catch { /* return live data even if storage fails */ }
        return response;
      }
      if (response && response.status < 500) return response;
      return (await caches.match(request)) || response || Response.error();
    })());
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then(response => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
          return response;
        })
        .catch(async () => (await caches.match(request)) || (await caches.match(BASE_PATH + "index.html")))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(cached => {
      const network = fetch(request)
        .then(response => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});

self.addEventListener("push", event => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; }
  catch { payload = { body: event.data ? event.data.text() : "You have a new Dashboard notification." }; }

  const title = payload.title || "My Dashboard";
  const options = {
    body: payload.body || "You have a new Dashboard notification.",
    icon: BASE_PATH + "logo-app.png?v=0.11.4",
    badge: BASE_PATH + "logo-app.png?v=0.11.4",
    tag: payload.tag || "my-dashboard-notification",
    data: { url: payload.url || BASE_PATH }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = event.notification?.data?.url || BASE_PATH;
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(windowClients => {
      for (const client of windowClients) {
        if ("focus" in client && client.url.includes(BASE_PATH)) {
          client.navigate(target);
          return client.focus();
        }
      }
      return clients.openWindow ? clients.openWindow(target) : undefined;
    })
  );
});

const SHELL_CACHE = "routemind-shell-v1";
const ROUTE_CACHE = "routemind-approved-route-v1";
const SHELL_ASSETS = ["/", "/manifest.webmanifest", "/favicon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => ![SHELL_CACHE, ROUTE_CACHE].includes(key)).map((key) => caches.delete(key)))),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const copy = response.clone();
        caches.open(SHELL_CACHE).then((cache) => cache.put("/", copy));
        return response;
      })
      .catch(() => caches.match("/").then((response) => response || new Response("RouteMind is offline", { status: 503 }))),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type !== "CACHE_APPROVED_PLAN") return;
  const response = new Response(JSON.stringify(event.data.plan), { headers: { "content-type": "application/json" } });
  event.waitUntil(caches.open(ROUTE_CACHE).then((cache) => cache.put("/offline/approved-plan.json", response)));
});

// Netz zuerst, Cache nur als Rückfall (offline). So kommt jede neue Version sofort an.
const CACHE = "gpu-web-1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(r, { cache: "no-cache" });
      if (res.ok) (await caches.open(CACHE)).put(r, res.clone());
      return res;
    } catch {
      return (await caches.match(r)) || (await caches.match("./")) || Response.error();
    }
  })());
});

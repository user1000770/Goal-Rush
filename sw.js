/* Rumble Royale service worker: load once, then run with no internet.
   Bump VERSION whenever you publish a new index.html so players get the update. */
const VERSION = "rr-v1";
const PAGE = ["./", "./index.html"];
const EXTRA = [
  "https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js",
  "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js",
  "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js",
  "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js",
];
const CACHEABLE_HOSTS = ["www.gstatic.com", "cdn.jsdelivr.net"];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(VERSION).then(async (c) => {
      await c.addAll(PAGE);
      // optional online-feature scripts: best effort, never fail the install
      await Promise.all(EXTRA.map((u) => c.add(new Request(u, { mode: "cors" })).catch(() => {})));
    }).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url);
  const same = u.origin === location.origin;
  if (!same && !CACHEABLE_HOSTS.includes(u.hostname)) return; // game servers / auth: always live
  e.respondWith(
    caches.open(VERSION).then(async (c) => {
      const hit = await c.match(r, { ignoreSearch: r.mode === "navigate" });
      const net = fetch(r)
        .then((res) => {
          if (res && (res.ok || res.type === "opaque")) c.put(r, res.clone());
          return res;
        })
        .catch(() => null);
      if (hit) {
        e.waitUntil(net); // refresh in the background when online
        return hit;
      }
      const res = await net;
      if (res) return res;
      if (r.mode === "navigate") return (await c.match("./index.html")) || (await c.match("./")) || Response.error();
      return Response.error();
    }),
  );
});

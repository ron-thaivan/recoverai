/* RecoverAI offline support.
   Network first: when online you always get the latest files, and a copy is kept.
   The kept copy is used only when the network fails, so the home-screen app still opens offline.
   It caches this site's own files only and never sends anything anywhere. */
var CACHE = "recoverai-v1";

self.addEventListener("install", function () { self.skipWaiting(); });

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function sameOrigin(u) { try { return new URL(u, self.location.href).origin === self.location.origin; } catch (x) { return false; } }

/* the page sends the files it loaded before this worker took over, so the first visit is kept too */
self.addEventListener("message", function (e) {
  var urls = ((e.data && e.data.cache) || []).filter(sameOrigin);
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(urls.map(function (u) {
      return fetch(u, { cache: "no-cache" }).then(function (r) { if (r.status === 200) return c.put(u, r); }).catch(function () {});
    }));
  }));
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET" || !sameOrigin(req.url)) return;
  e.respondWith(fetch(req).then(function (res) {
    if (res.status === 200 && res.type === "basic") { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
    return res;
  }).catch(function () {
    var nav = req.mode === "navigate";
    return caches.match(req, { ignoreSearch: nav }).then(function (hit) {
      return hit || (nav ? caches.match("demo.html", { ignoreSearch: true }) : null);
    }).then(function (hit) { return hit || Response.error(); });
  }));
});

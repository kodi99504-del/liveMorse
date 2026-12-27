const version = "ditlive-3";
self.oninstall = (e) =>
  e.waitUntil(
    caches
      .open(version)
      .then((cache) =>
        cache.addAll([
          "./",
          "index.html",
          "app.js?v=3",
          "decoder.js?v=3",
          "processor.js?v=3",
          "style.css",
          "manifest.webmanifest",
          "192.png",
          "512.png",
        ]),
      ),
  );
self.onactivate = (e) => e.waitUntil(self.clients.claim());
self.onfetch = (e) =>
  e.respondWith(
    caches
      .open(version)
      .then(
        async (cache) => (await cache.match(e.request)) || fetch(e.request),
      ),
  );

const version = "ditlive-2";
self.oninstall = (e) =>
  e.waitUntil(
    caches
      .open(version)
      .then((cache) =>
        cache.addAll([
          "./",
          "index.html",
          "app.js?v=2",
          "decoder.js",
          "processor.js",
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

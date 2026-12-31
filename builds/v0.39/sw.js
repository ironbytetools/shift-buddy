var VERSION = "0.39";
var CACHE = "shift-hub-v" + VERSION;
var ASSETS = [
  "./",
  "index.html",
  "dash.html",
  "manifest.webmanifest",
  "dash.webmanifest",
  "js/version.js",
  "js/model.js",
  "js/loadmap.js",
  "js/flow.js",
  "js/materials.js",
  "js/projections.js",
  "js/pace.js",
  "js/logs.js",
  "js/schedule.js",
  "js/records.js",
  "js/migrate.js",
  "js/trends.js",
  "js/notes.js",
  "js/db.js",
  "js/snapshot.js",
  "js/link.js",
  "js/qr.js",
  "js/laptop.js",
  "js/phone-link.js",
  "js/awake.js",
  "js/dock.js",
  "js/dock-view.js",
  "js/dock-edit.js",
  "js/dash-server.js",
  "js/dash.js",
  "js/app.js",
  "vendor/qrcode-generator-1.4.4/qrcode.js",
  "vendor/jsqr-1.4.0/jsQR.js",
  "css/gridiron-mobile-proposal.css",
  "css/app.css",
  "css/dash.css",
  "vendor/gridiron-1.0.1/tokens.css",
  "vendor/gridiron-1.0.1/components.css",
  "vendor/gridiron-1.0.1/fonts.css",
  "vendor/gridiron-1.0.1/panels.js",
  "vendor/gridiron-1.0.1/charts.js",
  "vendor/gridiron-1.0.1/icons.svg",
  "vendor/gridiron-1.0.1/fonts/ibm-plex-sans-latin-400-normal.woff2",
  "vendor/gridiron-1.0.1/fonts/ibm-plex-sans-latin-600-normal.woff2",
  "vendor/gridiron-1.0.1/fonts/ibm-plex-mono-latin-400-normal.woff2",
  "vendor/gridiron-1.0.1/fonts/ibm-plex-mono-latin-600-normal.woff2",
  "icons/phosphor-proposal.svg",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "icons/apple-touch-icon.png"
];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(ASSETS.map(function (u) { return new Request(u, { cache: "reload" }); }));
  }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf("shift-hub-v") === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("message", function (e) {
  if (e.data && e.data.type === "skip-waiting") self.skipWaiting();
  if (e.data && e.data.type === "version" && e.ports && e.ports[0]) e.ports[0].postMessage({ version: VERSION });
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf("/api/") === 0) return;
  if (req.mode === "navigate") {
    e.respondWith(caches.open(CACHE).then(function (c) {
      var page = url.pathname.slice(url.pathname.lastIndexOf("/") + 1) === "dash.html" ? "dash.html" : "index.html";
      return c.match(page).then(function (hit) { return hit || fetch(req); });
    }));
    return;
  }
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(req, { ignoreSearch: true }).then(function (hit) { return hit || fetch(req); });
  }));
});

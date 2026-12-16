# Hosting and update flow

Decision: GitHub Pages under ironbytetools, deployed by a GitHub Action from the newest `builds/vX.Y` folder. The service worker uses a cache-first shell with one cache per app version. A new version installs in the background and waits. The app shows an Update banner (never on the Count screen) and switches only when you tap it, after pending writes finish.

Why: an update can't interrupt counting. A failed download leaves the old version running. Data lives in IndexedDB, which updates never touch, and schema changes run as migrations at startup.

## Revised in v0.7
The version lives in sw.js itself, registration uses updateViaCache "none", the app checks for updates on start, on return to the foreground and every 30 minutes, and a waiting update shows as a button in the app bar on every screen, plus a banner off the Count screen.

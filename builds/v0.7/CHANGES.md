# v0.7 (2026-12-16)

Update flow fixes (bug-fix release).

- sw.js now carries the version itself, so every release changes sw.js bytes. Before, sw.js was the same in every release and only the version file it imports changed. Browsers that don't byte-check imported scripts could miss an update. A test now checks that the two versions match.
- The service worker registers with updateViaCache "none", so GitHub Pages' 10-minute cache can't hide an update.
- The app checks for updates when it starts, every time it comes back to the foreground, and every 30 minutes while open. iOS usually resumes a home-screen app instead of reloading it, so the old once-per-load check rarely ran.
- When an update is waiting, the app bar shows an "Update to vX" button on every screen, Count included. The version badge comes back after the update.
- Settings → About → Updates has a "Check now" button that reports what it found.

Tests: 41 unit and 58 browser checks pass. An update from v0.5 to v0.7 is picked up by a plain relaunch with data in place.

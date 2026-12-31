# Tests

- `npm test`: unit tests (Node 20+, needs `fake-indexeddb`).
- `npm run lint`: token check on app code plus Gridiron lint.py on the vendor copy.
- `npm run e2e`: serve a copy of `src/` on port 8765, then run with `SERVE_DIR=<that copy>` and `CHROME=<chrome path>`. The run edits the copy's version.js to test the update flow, then puts it back.
- `browser/phone-settings-e2e.js`: serves `src/` itself. Set `OLD_DIR=<an older build>` to run it as an upgrade from that build.
- `laptop-server.test.js`: starts the real laptop server (needs `python3` and `openssl`, skipped without them).
- `browser/server-e2e.js`: serve `src/` on port 8765; ports 8788 and 8789 must be free. Needs `certutil` (libnss3-tools).
- `fixtures/prototype-localstorage.json`: produced by `browser/generate-prototype-fixture.js`, which drives the real prototype in Chrome. Lot numbers are made up.
- `fixtures/prototype-old-live.json`: hand-built oldest prototype format (numeric lot, no lotLabel, segments without from).
- `fixtures/prototype-export-snippet.json`: file saved by the prototype export snippet.
- `fixtures/sample-backup-24-shifts.json`: 24 synthetic shifts for Trends, made by `fixtures/make-sample-backup.js`.
- `browser/flow-upgrade-e2e.js`: serves v0.37 and then `src/` itself. Updates with a shift running, then ends it and starts the next one offline.

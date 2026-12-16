# Build status

**Current version:** v0.3 (2026-12-16)  ·  **App name:** Shift Buddy  ·  **Schema:** v1  ·  **Hosted:** https://ironbytetools.github.io/shift-buddy/ (repo ironbytetools/shift-buddy)

## What works (v0.1 to v0.3)
- Hub shell: app bar with version badge and settings, bottom tab bar (Counter, Trends, Notes), dark Gridiron theme at spacious density.
- Trailer Counter: full port of the prototype (count, lots, checks, log, setup, past shifts, CSV).
- Never overwrite: past-shift delete became Archive with Restore. Discard saves the shift to the archive.
- Storage: IndexedDB plus an instant localStorage mirror; a persistent-storage request, with its status shown in settings.
- Backup: one JSON file through the share sheet, CSV export, a reminder banner after 7 days or after new shifts. Import merges and replaces nothing.
- Prototype data: import of a prototype export file (paste-in snippet in prototype-export.md), raw dumps and the oldest prototype format.
- Offline and updates: service worker caches the whole app, fonts and icons included. Updates wait for your tap.

## Test results
- Unit: 23/23 pass. Browser (headless Chrome, iPhone SE size, offline mode): 34/34 pass. Upgrade v0.1 to v0.2 with data: pass. Gridiron MANIFEST.sha256: all OK. Gridiron lint.py: 0 problems. App token lint: 0 literals.
- Live site checked 2026-12-16 in headless Chrome: v0.3 loads, the service worker installs, and the app reopens and keeps counting offline.
- Not yet tested on a real iPhone. See notes.md.

## Known gaps
- The published Gridiron reference page serves older copies of tokens.css and components.css than the zip. Worth republishing it from the zip.
- Gridiron's lint.py checks the design-system copy only. App code is checked by tests/lint-tokens.py.
- Trends and Handoff Notes are placeholders.

## Open action items
1. **You:** paste the export snippet into the prototype, save the JSON, and import it under Settings (gear icon).
2. **You:** accept or edit the Gridiron phone-layout proposal (gridiron-proposal-mobile.md).
3. **You:** install from Safari (Share, then Add to Home Screen), then run one shift in airplane mode on the iPhone and report anything off.
4. **You:** pick the next build from roadmap.md.

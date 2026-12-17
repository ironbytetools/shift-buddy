# Build status

**Current version:** v0.10 (2026-12-16)  ·  **App name:** Shift Buddy  ·  **Schema:** v3  ·  **Hosted:** https://ironbytetools.github.io/shift-buddy/ (repo ironbytetools/shift-buddy)

## What works (v0.1 to v0.5)
- Hub shell: app bar with version badge and settings, bottom tab bar (Counter, Trends, Notes), dark Gridiron theme at spacious density.
- Trailer Counter: full port of the prototype (count, lots, checks, log, setup, past shifts, CSV).
- Never overwrite: past-shift delete became Archive with Restore. Discard saves the shift to the archive.
- Storage: IndexedDB plus an instant localStorage mirror; a persistent-storage request, with its status shown in settings.
- Backup: one JSON file through the share sheet, CSV export, a reminder banner after 7 days or after new shifts. Import merges and replaces nothing.
- Trends (v0.4): range filter, four charts with table views, best and worst shifts, checklist completion, lots run.
- Handoff Notes (v0.5): equipment status, issues and what's left, with an automatic status snapshot. Drafts autosave, the newest unread note opens first, notes archive and restore, and notes are included in backup and import.
- Prototype data: import of a prototype export file (paste-in snippet in prototype-export.md), raw dumps and the oldest prototype format.
- Lot entry (v0.8): lots are typed on the number pad, one at a time, with Add; unstarted lots can be removed (undo puts them back). Lot edit, next-lot prompt and Setup use the number pad. Letters still work through "Edit the whole list as text".
- Trailer map and edits (v0.9): tap a trailer in Log to see a 2-across map, front to back. Edit or remove finished trailers in the shift in progress or in saved shifts. Removed trailers are kept and can be restored; every edit keeps the old version. Count screen labels read "Current Lot" and "Tap to edit".
- Compact trailer view and materials (v0.10): the pallet map is now a small inline strip of lot blocks in the Log row, with Edit and Remove under it. Setup has a Materials list (name, unit, minimum, where kept) with add, edit, archive and restore, included in backups.
- Offline and updates: service worker caches the whole app, fonts and icons included. Updates wait for your tap.

## Test results
- Unit: 51/51 pass. Browser (headless Chrome, iPhone SE size, offline mode): 42 core + 8 Trends + 14 Notes + 31 trailer and materials checks pass (v0.10). Upgrade v0.9 to v0.10 with saved data passes (IndexedDB 1 to 2, schema v3).
- Live site checked 2026-12-16 in headless Chrome: v0.3 loads, the service worker installs, and the app reopens and keeps counting offline.
- Brad installed v0.4 on his iPhone on 2026-12-16 and it worked. An airplane-mode shift on the phone is still pending.

## Known gaps
- The published Gridiron reference page serves older copies of tokens.css and components.css than the zip. Worth republishing it from the zip.
- Gridiron's lint.py checks the design-system copy only. App code is checked by tests/lint-tokens.py.
- Notes stay on this phone. Sharing them (copy as text, or a file) is on the roadmap.
- Gridiron finding: dark chart slots 1 and 2 fail the lightness-band check in the dataviz validator (too light on the raised surface). Trends uses one series per chart, so nothing relies on telling those two apart. Proposed for Gridiron 1.1.

## Open action items
1. **You:** accept or edit the Gridiron phone-layout proposal (gridiron-proposal-mobile.md).
2. **You:** install from Safari (Share, then Add to Home Screen), then run one shift in airplane mode on the iPhone and report anything off.
3. **You:** check that the trailer strip's load order matches the dock (pallets 1 and 2 side by side at the front).
4. **You:** send the pallet weight chart photo for Trailer Projections.
5. **You:** talk through inventory counts and order suggestions before they get built. The materials list is ready for them.

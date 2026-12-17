# Build status

**Current version:** v0.13 (2026-12-16)  ·  **App name:** Shift Buddy  ·  **Schema:** v4  ·  **Hosted:** https://ironbytetools.github.io/shift-buddy/ (repo ironbytetools/shift-buddy)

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
- Home and Shift Tools (v0.11): a Home tab with the date, shift status, Start or Continue, Shift log and Previous shift; Start opens Shift Tools.
- Start of shift (v0.12): Start shift runs inventory (skippable) with order suggestions and a copyable order list, then asks whether a trailer is already partly loaded and carries it into the counter without counting those pallets toward the shift.
- Gridiron pass (v0.13): Log, Past shifts and Materials are phone data tables with column headers and mono numbers; status shows as Gridiron badges (Loading, Unfinished, Edited, Removed, Now, Next, Done); Home and shift details use key/value panels; Setup uses form sections with an action bar; start of shift uses Gridiron steps and banners; a status strip shows save, online and backup state (hidden on Count).
- Offline and updates: service worker caches the whole app, fonts and icons included. Updates wait for your tap.

## Test results
- Unit: 55/55 pass. Browser (headless Chrome, iPhone SE size, offline mode): 43 core + 8 Trends + 14 Notes + 40 trailer, materials and Home + 20 start-of-shift checks pass (v0.13). No schema change in v0.13.
- Live site checked 2026-12-16 in headless Chrome: v0.3 loads, the service worker installs, and the app reopens and keeps counting offline.
- Brad installed v0.4 on his iPhone on 2026-12-16 and it worked. An airplane-mode shift on the phone is still pending.

## Known gaps
- The published Gridiron reference page serves older copies of tokens.css and components.css than the zip. Worth republishing it from the zip.
- Gridiron's lint.py checks the design-system copy only. App code is checked by tests/lint-tokens.py.
- Notes stay on this phone. Sharing them (copy as text, or a file) is on the roadmap.
- Gridiron finding: dark chart slots 1 and 2 fail the lightness-band check in the dataviz validator (too light on the raised surface). Trends uses one series per chart, so nothing relies on telling those two apart. Proposed for Gridiron 1.1.

## Open action items
1. **You:** accept or edit the Gridiron phone-layout proposal (gridiron-proposal-mobile.md), now including the v0.13 phone table, key/value and status strip patterns.
2. **You:** install from Safari (Share, then Add to Home Screen), then run one shift in airplane mode on the iPhone and report anything off.
3. **You:** send the pallet weight chart photo for Trailer Projections.
4. **You:** try Start shift on the phone: inventory, order list, loaded-trailer check.

# Build status

**Current version:** v0.21 (2026-12-18)  ·  **App name:** Shift Buddy  ·  **Schema:** v4  ·  **Hosted:** https://ironbytetools.github.io/shift-buddy/ (repo ironbytetools/shift-buddy)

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
- Trailer projections (v0.14): enter the weight chart once (bags and pounds per pallet; kept on the phone and in backups, never in the code). Shows the open trailer projected full from the lot list, weight per lot, and one bill of lading per lot per trailer (date, lot, trailer, pallets, bags, total weight) with Copy. Finished trailers this shift list their bills too. Log trailer boxes show pallet numbers; each lot gets its own color from the 8 Gridiron chart colors, with a text legend. Count panel reads "Current Trailer" and shows "Next: N" when a next trailer number is set in the trailer edit dialog.
- Launcher layout (v0.15): Home is a launcher with the shift status, Start or Continue shift, and tiles in groups (Shift: Count, Lots, Checks, Log; Tools: Inventory, Projections, Notes; Records: Trends, Previous shift; Admin: Setup, Settings). Each tool opens full screen with its own title. The bottom tab bar and the Counter sub-tabs are gone. A bottom dock holds Home, plus Count while a shift is running.
- 6-trailer projections (v0.16): Projections shows the trailer loading now plus the next 5, filled from the lot list in order with lots spilling across trailers (pallets per lot and per trailer from Setup). Each trailer opens to one bill of lading per lot (date, lot, trailer, pallets, bags, weight) with Copy. Past the end of the lot list, rows show "Next lot" until the lot is entered. Trailer numbers follow Next trailer # when set, then +1.
- v0.17: the weight chart is built in (30 bags, 1,653.75 lbs per pallet, Brad's chart; he asked for it in the code), so Projections needs no setup; Settings shows it with a 1-to-20 check and an optional override with reset. Finishing a trailer (full or Done trailer) asks for the next trailer # unless one was set, with Skip; when the lot runs out on the same pallet, the lot question comes first. Backup reminders switch in Settings (hides the banner and the backup status). Version shows only in Settings; the Update button and banner show only on Home and in Settings.
- v0.18: Count shows the trailer graphic (2 x 10 boxes, pallet numbers, lot colors, next box outlined, lot legend) in place of the progress bar. Home has a half-moon gauge of pallets against the shift goal (Setup, default 4 trailers = 80) with percent and a "to goal" or "Goal met" badge.
- v0.19: Pace tool (goal gauge; On pace or Behind badge comparing this shift's pallets per hour with the last 20 saved shifts; load-time bar per full trailer with an average line and +/- time; the next 6 trailers drawn as pallet graphics). Inventory Management tool (Take inventory, on-hand vs minimum bars with Low badges and a minimum line, order banner, materials list moved from Setup, count history). Home shows this shift's last 5 trailer load-time bars. Trends has pallets per shift vs goal (bars, goal line, shifts that hit goal). Settings has a storage meter.
- v0.20: Pace shift outlook (shift end from start + shift length, default 12 h; projected pallets at shift end; clock time the goal is reached or the rate needed; open trailer ahead or behind your average) and pallets by clock hour with a goal-pace line (js/pace.js). Trailer-done checklist popup after every finished trailer (paperwork in, dock disconnected, trailer unlocked; skippable, nothing saved), after the lot and next-trailer questions. Handoff notes add a pace line and low stock from the latest count. Inventory Management lists order list history with Copy. Setup has shift length.
- v0.21: Full-screen fix for the installed iPhone app. iOS 26 standalone reports innerHeight short by about the status bar height; fitShell() in app.js sets --app-h to the screen height when installed and the gap is under 15% of the viewport (keyboard open or Safari: unchanged), and .m-shell uses height:var(--app-h,auto). No data changes.
- Offline and updates: service worker caches the whole app, fonts and icons included. Updates wait for your tap.

## Test results
- Unit: 59/59 pass. Browser (headless Chrome, iPhone SE size, offline mode): 43 core + 8 Trends + 14 Notes + 53 trailer, materials, launcher and projections + 20 start-of-shift + 24 prompt, backup, graphic and gauge + 26 prompt + 24 Pace and inventory checks pass (v0.20); unit 68. No schema change. Upgrade from v0.19 with a shift in progress kept every pallet and the materials list.
- Live site checked 2026-12-16 in headless Chrome: v0.3 loads, the service worker installs, and the app reopens and keeps counting offline.
- Brad installed v0.4 on his iPhone on 2026-12-16 and it worked. An airplane-mode shift on the phone is still pending.

## Known gaps
- The published Gridiron reference page serves older copies of tokens.css and components.css than the zip. Worth republishing it from the zip.
- Gridiron's lint.py checks the design-system copy only. App code is checked by tests/lint-tokens.py.
- Notes stay on this phone. Sharing them (copy as text, or a file) is on the roadmap.
- Lot colors: Brad asked for 10; Gridiron 1.0.1 has 8 chart slots, so lots rotate through 8. Two more slots proposed for 1.1.
- Gridiron finding: dark chart slots 1 and 2 fail the lightness-band check in the dataviz validator (too light on the raised surface). Trends uses one series per chart, so nothing relies on telling those two apart. Proposed for Gridiron 1.1.

## Open action items
1. **You:** accept or edit the Gridiron phone-layout proposal (gridiron-proposal-mobile.md), now including the v0.13 phone table, key/value and status strip patterns.
2. **You:** install from Safari (Share, then Add to Home Screen), then run one shift in airplane mode on the iPhone and report anything off.
3. **You:** check the 6-trailer projection against a real shift, and spot-check the built-in weight chart (30 bags, 1,653.75 lbs per pallet) and enter it once under Shift tools, Trailer projections.
4. **You:** try Start shift on the phone: inventory, order list, loaded-trailer check.

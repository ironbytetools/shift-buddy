# Shift Buddy: spec (project folder: Warehouse Shift Hub)

## What it is
A phone web app (PWA) with three tools on one local database: Trailer Counter, Trends and Handoff notes. Hosted on GitHub Pages (ironbytetools), installed to the iPhone home screen, and fully usable with no signal.

## Hard requirements
- Offline-first: open, count, save and view history with no connection.
- All data on the phone (IndexedDB plus a synchronous localStorage mirror of the live shift). No internet server, no account. The optional laptop server (v0.33) runs on Brad's own Mac, holds a copy only, and the phone never depends on it.
- Never overwrite: shifts are archived, not deleted. Discard archives. Import only adds.
- Versioned schema (now v4) with migrations, tested against real prototype data.
- One-file JSON backup and restore that merges, plus CSV export of shifts. Backup reminder.
- App version shown. Updates wait for a tap and never touch data.
- Public repo: no real company, lot or employee data in code or fixtures.
- Gridiron 1.0.1 design system, dark default, spacious density, bottom tab bar.

## Data model (schema v4)
IndexedDB `warehouse-shift-hub`, stores:
- `meta` {key, value}: schemaVersion, createdAt, lastVersion, lastBackupAt, importedLive, legacyChecked.
- `live` {key: "live", state, updatedAt}: the shift in progress.
- `shifts` {id, ...}: saved shift records.
- `notes`: reserved for Handoff notes.
- `snapshots`: import log, and pre-migration snapshots in later versions.
- `materials` {id, name, unit, min, place (warehouse, machine, both), order, createdAt, updatedAt, archivedAt, edits[], revs[]}: added in IndexedDB version 2 (schema v3). Archive instead of delete; edits keep the old values.
- `inventories` {id, at, kind (start or check), counts[{materialId, name, unit, min, place, warehouse, machine}], updatedAt}: IndexedDB version 3 (schema v4). Counts copy the material's name and minimum at the time, so later edits don't rewrite history.
- Trailers may carry `carried`: pallets already on the trailer from an earlier shift. They count toward the trailer's total but not toward this shift's pallets, pallets per hour or full-trailer times. Live state has `carried` for the open trailer.

Live state: tsz, lsz, trailer, lotLabel, used, cnt, segs[{lot, from, n}], tStart, shiftStart, needLot, lots[], lotUsed{}, log[] (oldest first), removed[] (trailers taken out, kept with removedAt), checks {pre:{id:true}, post:{id:true}}.

Shift record: id, startedAt, endedAt, tsz, lsz, trailers[] (oldest first), open (unfinished trailer or null), lots, lotUsed, checks, pallets, avgMs, status (saved, discarded, imported-live), archivedAt, source (hub, prototype), updatedAt, plus importedAt and conflictOf when imported. Schema v2 adds removed[] and revs[] (one timestamp per change to a saved shift).

Trailer: trailer, segs, total, start, end, dur, note, plus edits[] ({at, kind: edit, removed or restored, before}) and removedAt when set. An edit never replaces history: the previous version goes into edits[].before.

Schema 1 to 2 migration adds empty removed[] and revs[]. Schema 2 to 3 adds materials[] to the backup. Import adds new materials, skips older copies and names that already exist in the active list. Merge treats an incoming shift whose revs are a strict prefix of the local revs as an older copy and adds nothing; any other difference becomes a conflict copy as before.

Changes from the prototype: trailer lists are oldest first; checklists keyed by item id instead of position; delete and discard are archive actions; no cloud sync.

## Trailer edits and pallet map (v0.9)
Log → tap any trailer (this shift or a saved shift) to expand it inline (v0.10): a compact 2 x 10 strip of lot blocks, front on the left, with a lot legend, plus Edit and Remove. No per-pallet text and no popup; the edit form is the only dialog. Load order assumed: pallets 1 and 2 side by side at the nose, then pairs toward the doors. Finished trailers can be edited (trailer number, lot rows with first sticker and count, note) or removed. Removed trailers leave totals, times, Trends and CSV, stay listed under Removed trailers, and can be restored. Edits to the shift in progress don't move the counter's current lot or sticker. The open trailer's map is view only.

## Launcher and mini apps (v0.15, replaced in v0.35)
Home is a launcher: date, shift status, Start or Continue shift, and tile groups Shift (Count, Lots, Checks, Log), Tools (Inventory, Projections, Notes), Records (Trends, Previous shift), Admin (Setup, Settings). Every tile opens a full-screen mini app titled with its name. A bottom dock shows Home on every mini app and Count while a shift is running (not on Count itself). The launcher has no dock. Start shift still runs inventory then the loaded-trailer check, with Back between steps; outside that flow the dock is the only way back. Tests navigate with a go(page, app) helper: Home in the dock, then [data-app].

## Home and Shift Tools (v0.11, replaced by the launcher in v0.15)
Home is the first tab: weekday and date, a status card (shift in progress with totals, or the last saved shift), a big Start shift or Continue shift button, and tiles for Shift log (this shift) and Previous shift (newest saved shift, opened expanded). Start shift opens Shift Tools: Lot and trailer tracker, Take inventory (v0.12), Trailer projections (v0.14). The app opens on Home when no shift is running, on the counter mid-shift, and on Notes when a handoff note is unread.

## v0.17 changes
- Weight chart: was built in from v0.17 to v0.33. Since v0.34 it is a phone setting only (see below).
- Next trailer prompt: after M.add or Trailer done finishes a trailer and L.nextTrailer was not set, dialog mode "nexttr" asks for the next # (prefilled +1; Skip keeps it). If the lot also ran out, "needlot" is asked first, then "nexttr".
- meta.backupReminders (default on): off hides the backup banner and the strip's backup item.
- The app bar no longer shows the version; Settings > About does. The Update button and banner show only on the launcher and in Settings.

## 6-trailer projections (v0.16)
PJ.forecast(L, 6, now) simulates +1 on a copy of the live state until 6 trailers finish, starting with the open one (its loaded count shown). When the lot list runs out, placeholder lots stand in, shown as "Next lot", "Next lot +1" and so on, with "Not entered yet" as the Lot # on their bills. Partly used lots contribute only what's left. Bills use today's date; finished trailers keep their finish date. Example with 32 per lot and 20 per trailer: T1 A20; T2 A12 B8; T3 B20; T4 B4 C16.

## Trailer projections (v0.14)
Weight chart: bags per pallet and lbs per pallet, stored in meta.weightChart (backups carry it; import adopts it only when none is set). Weight = round(pallets x lbs per pallet). Projection simulates +1 on a copy of the live state until the open trailer is full, following the lot list; if the list runs out, the rest shows as "Lot needed". Bills of lading: one per lot per trailer with date, lot, trailer, pallets (with sticker range), bags and total weight, copyable as text. Finished trailers this shift list theirs. Next trailer #: optional, set in the trailer edit dialog; Trailer done uses it once, then numbering goes back to +1. Lot colors: index in the lot list (hash for lots not on it), rotating through Gridiron chart slots 1 to 8, always with a text legend.

## Guided flows (v0.38)
Shared frame: numbered steps, "Step n of N", Back on the left and the next action on the right of the bottom dock, no tab bar. The flow in progress is kept on the phone, so a reload or an update comes back to the same step with typed values. Leaving a start setup keeps it for 12 hours (Home shows Continue setup); leaving End shift or Trailer done drops the step screen and changes nothing.

**Start shift, 4 steps.** 1 Pre-shift check, with "Skip setup, go to first lot". 2 Inventory: one row per material, blank means not counted, order amounts show while typing, Copy order list; Next saves the count. 3 Trailer: number, optional door, Empty or Partly loaded. Partly loaded: pick a lot, tap its last pallet; those pallets are marked carried and don't count toward the shift. 4 Lots: the first lot is required, with its next sticker. Shift start time is when Start shift was tapped.

**Lots carried over.** Steps 3 and 4 offer lots as buttons in three groups: your lot list, the last saved shift (the last lot loaded and its unfinished lots), and the next 4 numbers in order. Pallets and sticker positions are not carried over, because other shifts load in between.

**End shift, 3 steps.** 1 Review. 2 Post-shift check. 3 Handoff note, then Save and end shift, or End shift without a note. Nothing goes to history before the last step. The end time is when End shift was tapped.

**Trailer done, 1 screen.** Before it leaves (3 checks, not stored), next lot when the lot ran out too, next trailer and door. Skip keeps the next number in order; if a lot is needed, +1 asks for it.

Take inventory in the Inventory tool still works at any time, on its own.

## Shift end (v0.39)
- The end is the scheduled end of the window the shift started in (from 1 hour before start), or the corrected end. A shift started off the schedule has no end until its times are corrected.
- A closed app can't run or alert, so the end is applied on the next open. Reopening or unlocking past the end asks: End shift at that time, Continue shift (asks again in 30 minutes) or Correct shift times. It also asks while the app stays open. Closing the app without choosing asks again.
- End shift opens the review with that end time. "Save now" skips the check and note. Running downtime stops at the shift end.
- Correct shift times: start and end, up to 24 hours, start not in the future. An end still ahead keeps the shift running and becomes its new end. Old times are kept in timeEdits. Also on every end review.
- Overtime: pallets counted after the end are kept and flagged. In the review, one tap moves them to the next shift, which starts at the first of them. A trailer split by the end stays open in the first shift, and its pallets are marked already loaded in the next.
- Log marks: Ended on schedule (within 15 minutes), Ended late, Times corrected, Auto-closed. A late end counts hours up to the schedule or the last pallet, whichever is later. A trailer started before the end and finished over an hour after it is left out of load times and Trends rates.
- Home shows a banner with End shift in the last 30 minutes.
- More than 24 hours past both the end and the last pallet, the next open closes the shift at its end. Undo on Home brings it back; the closed copy stays in the archive as Reopened.

## Materials (v0.10)
Setup → Materials: add, edit, archive and restore. Each material has a name, unit, minimum on hand and where it is kept. A starter list (pallets, stretch wrap, film, top sheets, bottom sheets) is offered when the list is empty. Inventory counts and order suggestions are not built yet.

## Trailer Counter (v0.1)
Full port of the prototype: +1 showing the next sticker, +5, Undo, Next lot, Trailer done; lots that fill across trailer boundaries; ordered lot list that blocks counting and asks for the next lot when it runs out; jump to any lot; editable trailer and lot; live timer, last, average and pallets per hour; pre-shift and post-shift checklists; End shift, Discard, Past shifts, CSV export.

## Trends (v0.4)
Range: 7 days, 30 days or all, by shift end time. Only saved shifts that aren't archived count. Pallets per hour = pallets on timed trailers / their total time. Trailer time = average of full trailers (total >= pallets per trailer, not closed early). Day of week = the day the shift started. Spread = histogram of full-trailer minutes with median and the 10th to 90th percentile. Best and worst = top and bottom 3 shifts by pallets per hour (never overlapping). Checklist = share of items done, plus the three most-missed items.

## Handoff notes (v0.5)
Note record: id, createdAt, updatedAt, equip (ok, issue or down), equipText, issues, left, snapshot, readAt, archivedAt. The snapshot is taken at save time from the live shift, or from the newest saved shift when the live shift is empty: open trailer, next trailer, current lot and next sticker, lot queue, unchecked items by label, pallets and trailers. The draft autosaves to meta.noteDraft plus a localStorage mirror. At startup the newest non-archived note opens first if it is unread. Import merges notes by content, ignoring readAt.

## Backup and import
- Backup: one JSON file `{format: "warehouse-shift-hub-backup", schemaVersion, appVersion, exportedAt, meta, live, shifts, notes}` saved through the iOS share sheet, or as a download where sharing isn't available.
- Import accepts a hub backup, the prototype export (see prototype-export.md), a raw prototype localStorage dump, or a bare prototype shift list.
- Merge rules: a record already present is skipped. A record with the same id but different content is added as a separate copy (`conflictOf`). An imported unfinished shift becomes the current shift only when the current shift is empty; otherwise it is saved as a record. Re-importing a file adds nothing.

## Out of scope so far
Sharing notes between people, cloud sync.

## Trailer buttons on Count (v0.28, Plan changed in v0.29)
BOL, Plan and Map sit above the stats on Count and open a dialog over it, so Close returns straight to counting. All three read PJ.plan(L, chart, now): the open trailer filled to pallets per trailer from the lot list. BOL lists one bill per lot in a table, for the full trailer rather than only what is loaded so far. When the lot list runs out, the rest shows as "Next lot" with a warning. Nothing in the shift changes.
Since v0.29, Plan covers the next trailer: one tab for its map, one for its BOL table, from PJ.plan(L, chart, now, 1). The last tab used stays selected until the app restarts.
Since v0.30, both maps are the Count trailer graphic turned upright (miniMap with upright set), front at the top.
Bills on Count are the Projections bill cards (bolCard), one per lot, each with Copy.

## Wallboard screens and dock map (v0.31)

- Modes, set on the laptop: Main only (default), Main with the dock map, or a cycle of Main, Dock map, and Trends and inventory. Header and pace band are on every screen.
- Main keeps the layout agreed on 2026-12-20: pallets and clock on top, current lot over current trailer, next lot over next trailer, pace band at the bottom.
- Layout file: `{format: "shift-buddy-dock", v: 1, name, cols, rows, items: [{id, type, label, x, y, w, h}]}` in grid squares; type is door, bay, floor, wall, lane, area or label. A bay is a trailer spot: its label is the door number and `back` (right, left, down, up) is the side facing the door.
- A bay is red with "No trailer" unless the loading, up next or next trailer has its door. Otherwise it shows a loading bar and the pallets still needed. Finishing a trailer empties its spot.
- Trends screen: load time per trailer in minutes with the usual time as a dashed line, this shift by hour, inventory.
- A door typed on the phone matches a door label by name or number. If it fits none, or more than one, the map does not guess and says so.
- Out of scope: storing the layout on the phone or in the repo.

## Keep the screen on (v0.32)

- The laptop page asks the browser to keep the display on (Screen Wake Lock) while its tab is visible, on the dashboard and the wallboard. On by default, with a switch in Wallboard setup. Works offline.
- It cannot stop sleep from a closed lid, the Sleep command, a hidden tab or a covered window, and the system may refuse on low battery. A refusal shows on the wallboard.
- The phone app does not use it.

## Laptop server (v0.33)
- Optional. Launch.command on the Mac starts it and opens the dashboard at http://localhost:8788.
- One-time setup per phone: install and trust the Mac's certificate, scan one code.
- The phone sends its shift after every count, on unlock and when Wi-Fi returns, while the app is open. iOS stops it while locked.
- One way, phone to laptop. The laptop never changes phone data.
- The one-time QR link still works without the server.

## Phone-only work settings (v0.34)
- The weight chart (meta.weightChart: bags, lbs per pallet) and the rotation (meta.schedule.pattern: one letter per day, D, N or O, 1 to 8 whole weeks) are typed on the phone. The app ships neither.
- No weight chart: bills and projections still work, bags and weight show a dash, and a banner links to the form in Settings.
- No pattern: Schedule asks for it. Settings saved before v0.34 keep their start date, times and edited days; Home shows a banner because auto start and end wait for the pattern.
- Both are in backups. Import fills in what is missing and never replaces a saved chart or rotation. A setup file is a backup file with only `meta` in it; its schedule may hold just `pattern`.

## Navigation (v0.35)
- Tab bar on every screen: Home, Count, Lots, Log, Tools. It hides only during start-of-shift setup, so a stray tap can't drop the setup.
- Home is shift status only. Gauge and Pace open Pace, Trailers done opens Log, Loading opens Count, Last shift opens that shift in Log.
- Tools holds 12 icons in three groups: During the shift (Pace, Downtime, Rejects, Projections), Start and end (Checks, Inventory, Handoff notes, Schedule), History and app (Trends, Records, Wallboard link, Settings).
- Checks has two tabs: Shift checklists and Equipment. Settings has two: Backup and app, Trailer and goal. Previous shift is in Log, Past shifts.
- Every screen inside a tool has a Back button above the tab bar that names where it goes. An edge swipe does the same. A swipe under an open popup does nothing.
- Each tool has one name, the same on its icon and its screen.
- Count: BOL, Plan and Downtime buttons. The pace status sits beside the title and opens Pace.
- Pace status: Down while downtime is open; otherwise On pace or Behind against the last 20 saved shifts; with no history, against the shift goal; "Pace soon" until there is enough data.

## Schedule (v0.37)
- Opens on the shift now or next, then 4 weeks from this Monday with arrows for 4 weeks back or ahead. Today is filled, past days are dashed, * marks a day changed by hand.
- Tap a day for Day, Night, OT Day, OT Night or Off. Times, note and moving to another date are behind one button. Back to the rotation undoes a change.
- Change my rotation: pick a shift, tap the dates, set how many weeks before it repeats (1 to 8), check the next 3 shifts. No start date or rotation day to enter.
- Hours (week list, week and rotation totals) and Auto start and alerts each have their own page.
- Going Back from the rotation keeps unsaved marks until Schedule is opened again from Tools. Cancel drops them.

## Text, icons and buttons (v0.40)
The rules are in docs/style-guide.md. Follow it for every new screen, and add retired terms to tests/text-style.test.js.

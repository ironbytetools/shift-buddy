# Roadmap

## Shipped
- v0.1 (2026-12-16): hub shell, Trailer Counter port, schema v1, backup and import, offline and update flow.
- v0.2 (2026-12-16): Gridiron 1.0.1 from the zip (manifest verified, lint.py passes), DSPanel dialogs.
- v0.3 (2026-12-16): renamed to Shift Buddy (title, home-screen label, export file names).
- v0.4 (2026-12-16): Trends.
- v0.5 (2026-12-16): Handoff Notes, on this phone only.
- v0.6 (2026-12-16): full-screen fix for iPhone home-screen app.
- v0.7 (2026-12-16): reliable update detection and an Update button in the app bar.
- v0.8 (2026-12-16): number pad for lot entry; add and remove lots one at a time.
- v0.9 (2026-12-17): pallet map per trailer, edit and remove trailers (shift in progress and saved shifts), "Current Lot" and "Tap to edit" labels. Schema v2.
- v0.10 (2026-12-17): compact inline trailer view (lot blocks only, no popup); customizable materials list in Setup. Schema v3.
- v0.11 (2026-12-17): Home screen (date, shift status, Start or Continue, Shift log, Previous shift) and Shift Tools screen, as a fourth tab.
- v0.12 (2026-12-17): start of shift: inventory against the materials list with order suggestions (skippable), and a check for a trailer already loaded that carries into the counter. Schema v4.
- v0.13 (2026-12-17): Gridiron enterprise pass: phone data tables, status badges, key/value panels, Gridiron steps, banners and form sections, status strip. Count layout kept.
- v0.14 (2026-12-18): Trailer projections with bills of lading per lot per trailer, pallet numbers and lot colors in the trailer strip, "Current Trailer" with an optional next trailer number.
- v0.15 (2026-12-18): launcher layout: tools as full-screen mini apps from a tile Home, a Home and Count dock, no tab bars.
- v0.16 (2026-12-18): Projections show the next 6 trailers with lot spill-over and bills of lading per lot per trailer.
- v0.17 (2026-12-18): built-in weight chart, next trailer # prompt, backup reminders switch, version and Update moved to Settings and Home.
- v0.18 (2026-12-18): trailer graphic on Count, shift goal gauge on Home.
- v0.19 (2026-12-18): Pace tool, Inventory Management tool, trailer bars on Home, goal bars on Trends, storage meter.
- v0.20 (2026-12-18): Pace outlook and hourly bars, trailer-done checklist, handoff pace and stock lines, order list history.
- v0.21 (2026-12-18): Full screen on the installed iPhone app (clipped the dock; replaced in v0.22).
- v0.22 (2026-12-18): Downtime log, Equipment check, Reject pallet log, lot colors per trailer, End shift on Home, delete archived shifts, screen fit fix.
- v0.23 (2026-12-18): Shift Schedule, Records, app-icon Home, Setup Shift panel removed.
- v0.24 (2026-12-20): shifts start and end from the schedule, iPhone Shortcuts shift-start alert, ?start=1 link.
- v0.25 (2026-12-20): already-loaded trailer entered on the 2 x 10 pallet map (fill to here, one pallet, lot per position).
- v0.40 (2026-12-31): one style guide for text, icons and buttons on the phone and laptop, with a test that blocks retired terms.
- v0.39 (2026-12-31): shifts stop at the scheduled time, with choices on reopen, overtime flags, end marks, end banner and auto-close with undo.
- v0.38 (2026-12-30): guided start shift (4 steps) and end shift (3 steps) that resume after a reload, one Trailer done screen, lot numbers carried over from the last shift.
- v0.37 (2026-12-30): simpler Schedule: rotation on real dates, 4-week calendar, one-tap day editor, Hours and Auto start on their own pages.
- v0.36 (2026-12-30): new app icon, Shift S.
- v0.35 (2026-12-30): navigation: fixed tab bar (Home, Count, Lots, Log, Tools), Back inside tools, 18 tools merged to 15, tappable status, icons that match each tool, Downtime button and pace status on Count.
- v0.34 (2026-12-30): weight chart and rotation are phone settings, no longer in the code.
- v0.33 (2026-12-30): laptop server on the Mac with automatic phone sync over HTTPS, one-time certificate and code, QR link kept as fallback.
- v0.32 (2026-12-29): laptop page keeps the Mac screen on.
- v0.31 (2026-12-29): wallboard dock map, 3-screen cycle, trends and inventory screen, dock layout editor and file, dock door on the phone, Update button on the wallboard.
- v0.30 (2026-12-29): the Map button and the Plan map use the Count trailer graphic, standing upright; BOL views use the Projections bill cards.
- v0.29 (2026-12-29): Plan on Count shows the next trailer, with a map tab and a BOL tab.
- v0.28 (2026-12-29): BOL, Plan and Map buttons at the top of Count for the current trailer; shorter +1 Pallet button.
- v0.27 (2026-12-20): Simpler laptop dashboard (Live view and tabs), crew wallboard (pallets header, current and next lot over current and next trailer, pace band at the bottom), setup-for-next-shift banner, lot countdown, behind-pace detail, wallboard flashes, scroll fix. Not picked: setup list in the banner (I), hour marks on the pallets bar (J).
- v0.26 (2026-12-20): Laptop link (WebRTC over Wi-Fi or hotspot, QR pairing), laptop dashboard with every panel chosen from the phone, detailed Trailers and Next trailers panels, wallboard, laptop alerts, snapshot file.

## Next (picked 2026-12-18)
- Dropped 2026-12-18: trailer inspection, seal numbers, multi-line.

## Brad's ideas (2026-12-20), not picked yet
- **Simplify inventory:** ideas to be proposed as a pick list.
- **Easier setup with pallets already on a trailer:** done in v0.25 (pallet map). **J. Carry-over prefill:** changed by Brad on 2026-12-30 and done in v0.38. Lot numbers carry over, pallets do not, because other shifts load in between.

## Laptop dashboard, not picked yet
- **P. Light theme** on the laptop for a bright office.
- **Q. Shift report** from the laptop: print and CSV.
- **R. Reorder panels**, beyond turning them on and off.
- Shift manager app: Brad has not defined it yet.

## Next (pick list: I build only what you pick)
- **H. Backdate a late end:** done in v0.39. Was: when the end-of-shift prompt comes well after the scheduled end, offer "End at 7:00 PM" so worked hours are not inflated.
- **I. Calendar alerts:** export the schedule as a calendar file so the iPhone Calendar alerts only on work days (Shortcuts fires every day).
- **D. Notes travel:** a copyable text summary for messaging, plus a note file export and import. Recommended next, if handoffs to other people matter.
- **E. Day or night shift tag:** set at shift start, so Trends can split by shift without guessing from clock times.
- **G. Light and high-contrast themes:** a theme switch in settings (Gridiron already has the tokens).

## From Brad's notes (2026-12-17)
- **Home / Start screen and Shift Tools menu:** date, Start, Shift log, Previous shift; tools grid (Lot/Trailer tracker, Take inventory, Trailer projections).
- **Trailer projections:** v0.14 projects the open trailer. **Done in v0.16:** project the next 6 trailers from the lot list: 20 pallets per trailer, lots load in list order and spill into the next trailer, with bills of lading per lot per trailer from the weight chart.
- **Start-of-shift module:** done in v0.12. Possible next: inventory history view, end-of-shift count. Was: inventory counts (warehouse and in machine), suggested orders against minimums (skippable), check trailers for pallets already loaded (lot numbers and quantity). Brad wants to discuss before building.

- **Shift manager app:** tabled 2026-12-17. Pushing settings from a manager app would need a server or a shared file; revisit later.

## Later
- Multi-person sharing once notes travel is proven.

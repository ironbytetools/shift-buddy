# v0.22 (2026-12-18)

- Screen fit on iPhone, second try: v0.21 made the app taller than the area iOS actually shows, which clipped the bottom dock. That is reverted. The page now asks iOS for the full screen height when installed (iOS 26 starts installed apps one status bar short), so the dock and status strip sit on the bottom edge. A new test checks the dock and strip are fully on screen on every tool at three iPhone sizes.
- Downtime (Shift group): tap a reason (Break, No forklift, Waiting on product, Machine down, Waiting on trailer, Other) to start the clock; Back to work, or counting a pallet, ends it. Totals by reason as bars and a list for this shift. Home shows a Down banner. Pace adds Downtime and a working rate that leaves it out.
- Equipment check (Tools group): unit (remembered), 10 forklift items with OK or Problem, Mark all OK, note, Save. History with Pass, N problems or N not checked; tap a row for the items.
- Rejects (Tools group): lot (defaults to the current lot), sticker #, reason, held where (remembered), note. Open list with Resolve, resolved list with Reopen. Never changes trailer, lot or shift counts. Tile shows the open count.
- Lot colors: colors follow the order lots were loaded, and lots that share a trailer never share a color.
- End shift: a button on Home while a shift runs (same confirm as before).
- Delete a shift: archived shifts now offer Delete next to Restore, behind typing DELETE. The phone keeps the deleted shift's id so importing an older backup skips it instead of bringing it back. The id list travels in backups.
- Data: schema 5 and IndexedDB 4 add a logs store. Upgrade from v0.21 with a shift in progress tested: pallets, saved shift and materials kept.

Tests: 73 unit and 223 browser checks pass, offline included.

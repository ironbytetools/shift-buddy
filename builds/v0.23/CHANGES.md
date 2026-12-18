# v0.23 (2026-12-18)

- Home looks like a phone: every tool is an app icon with its name centered below, still grouped under Shift, Tools, Records and Admin. Downtime and Rejects show a warning line under the icon when something is open.
- Schedule (Records group): your 4-week 12-hour rotation (W1 Mon-Thu days, W2 Thu-Sun nights, W3 Fri-Sun days, W4 Mon-Wed nights; days 7 AM-7 PM, nights 7 PM-7 AM). First open asks the rotation start date and which rotation day that is. Week view with Day, Night, OT Day, OT Night, Off badges. Tap a day to change its date (moves the shift; the old date becomes Off), times, shift type or note; Back to the rotation undoes an edit. Add a day for extra shifts. Hours scheduled and worked, regular and OT, for the week and the 4-week rotation. Worked hours come from your shift start and end. Next shift card and tile.
- Records (Records group): most pallets, best pallets per hour, fastest full trailer, most trailers, goal streak (current and best), all-time totals. While a shift runs it shows how many pallets you need to beat your best.
- Setup: the Shift panel is gone. End shift is on Home. Discard is retired: end the shift, then archive or delete it from Log.
- Data: schedule edits are saved in the logs store (no schema change), rotation settings in settings; both go in backups and merge on import.
- Upgrade from v0.22 with a shift in progress tested.

Tests: 82 unit and 247 browser checks pass, offline included.

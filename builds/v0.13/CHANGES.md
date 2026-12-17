# v0.13 (2026-12-17)

Gridiron enterprise pass across the app (Brad picked "Full pass, Count screen kept").

- Log and Past shifts: phone data tables with a column header (Trailer, Lots, Pallets, Time), monospace numbers and status badges (Loading, Unfinished, Edited, Removed, carried in). Tapping a row still expands it in place.
- Past shift details: a key/value panel (time, trailers, pallets, average trailer, checklist, lots run) above the trailer table.
- Lots: Now, Next and Done shown as Gridiron badges, counts in monospace.
- Setup: Gridiron form sections (Current position with an action bar, Shift, Materials). Materials is a table with a Kept badge per row.
- Home: shift status as a key/value panel.
- Start of shift: Gridiron step indicator (Inventory, Loaded trailer) and warning or success banners for order suggestions.
- Trends, Notes, Settings: Gridiron form titles and key/value blocks.
- New status strip above the tab bar: saved on phone, online or offline, last backup. Hidden on the Count screen so the +1 keeps its space.
- Count screen layout unchanged.
- No data changes.

Tests: 55 unit and 125 browser checks pass, offline included.

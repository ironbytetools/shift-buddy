# v0.9 (2026-12-17)

Trailer fixes and pallet map, from Brad's notes (items 1, 2 and 5).

- Log: tap any trailer to open its pallet map. Two pallets across, front (nose) at the top, rows numbered 1 to 10 from the front. Each slot shows the sticker number and lot, and lot changes are marked with a stripe and a legend. The trailer being loaded can be viewed too.
- Edit a finished trailer: trailer number, lot rows (lot, first sticker, pallets) and note. Works on the shift in progress and on saved shifts. The old version is kept in the record.
- Remove a trailer: it leaves totals, times, Trends and CSV, stays listed under Removed trailers, and can be restored. Nothing is deleted.
- Count screen: the lot panel reads "Current Lot", and the Trailer and Lot panels say "Tap to edit". Log lists say "Tap a trailer to see its pallet map or edit it."
- Schema v2: trailers carry their edit history, shifts keep removed trailers and a change list. v0.8 data upgrades on first launch. Backups from v0.9 won't import into v0.8 (it asks you to update first). Importing an older backup of a shift you've since edited adds nothing.

Tests: 47 unit and 86 browser checks pass, including offline edits and an upgrade from v0.8 with saved data.

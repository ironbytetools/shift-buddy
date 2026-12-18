# v0.14 (2026-12-18)

Trailer projections and bills of lading, from Brad's weight chart and notes.

- Shift tools, Trailer projections: enter the weight chart once (bags per pallet, pounds per pallet). It stays on the phone and in backups, never in the public code.
- The open trailer is projected full from the lot list: pallets and weight per lot, plus a total. If the lot list runs out, the rest shows as "Lot needed".
- One bill of lading per lot per trailer: date, Lot #, Trailer #, pallets (with sticker range), bags, total weight, with a Copy button. Finished trailers this shift list theirs too.
- "Check 1 to 20" shows the full chart so it can be checked against the paper copy.
- Log trailer view: each box shows its pallet number.
- Each lot gets its own color, rotating through the 8 Gridiron chart colors, with the lot named in the legend.
- Count screen: the trailer panel reads "Current Trailer". Set an optional next trailer number in its edit dialog; the panel shows "Next: N" and Done trailer uses it once.
- No schema change. Upgrade from v0.13 with a shift in progress tested.

Tests: 59 unit and 131 browser checks pass, offline included.

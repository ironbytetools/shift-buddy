# v0.12 (2026-12-17)

Start-of-shift module, from Brad's notes.

- Start shift (Home) now runs two steps, both skippable:
  1. Take inventory: a box for each material, split into warehouse and machine where it's kept in both. Blank means not counted. Saving shows what's below minimum and how many to order, what's fine, and what wasn't counted, with Copy order list for texting.
  2. Trailer already loaded?: "Nothing loaded" starts the shift. "Yes" asks the trailer number, the lots on it with pallet counts (first sticker optional) and the next sticker for the last lot, then opens the counter on that trailer.
- Pallets already on that trailer count toward the trailer (it still finishes at 20) but not toward your shift's pallets, pallets per hour or full-trailer times.
- Shift Tools → Take inventory runs a count at any time; the tile shows when the last count was.
- Home gets a Shift tools tile. Tapping the Home tab always returns to the Home page.
- Schema v4 and IndexedDB version 3 (new inventories store). Inventory counts are in backups and merge on import.

Tests: 55 unit and 125 browser checks pass, including offline runs and an upgrade from v0.11 with saved data.

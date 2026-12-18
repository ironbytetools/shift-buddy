# v0.16 (2026-12-18)

Projections rebuilt around Brad's rule: lots fill trailers in list order and spill into the next trailer.

- Projections shows the trailer loading now plus the next 5 (6 in all), using pallets per lot (32) and per trailer (20) from Setup.
- Example: T1 lot 1 x20; T2 lot 1 x12 + lot 2 x8; T3 lot 2 x20; T4 lot 2 x4 + lot 3 x16.
- Tap a trailer to get one bill of lading per lot on it: date, Lot #, Trailer #, pallets (with sticker range), bags, total weight, with Copy. The trailer loading now opens first.
- Lots already partly loaded count only what's left. Past the end of your lot list, rows read "Next lot" with "Not entered yet" for the Lot # until you add the lot on Count or Lots.
- Trailer numbers follow the Next trailer # from the Count screen when set, then count up.
- Recalculates on every +1, lot change or trailer edit. Finished trailers this shift still list their bills.
- No data changes. Upgrade from v0.15 with a shift in progress tested.

Tests: 62 unit and 134 browser checks pass, offline included.

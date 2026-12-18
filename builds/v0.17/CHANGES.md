# v0.17 (2026-12-18)

- Weight chart built in: 30 bags and 1,653.75 lbs per pallet, from your chart (1 pallet 1,654 lbs ... 20 pallets 33,075 lbs). Projections and bills of lading work with nothing to enter. Settings shows the chart with a 1-to-20 check; an override is optional and can be reset.
- Next trailer prompt: when a trailer finishes (20th pallet or Done trailer) and you haven't set the next trailer #, the app asks for it, prefilled with the next number. Skip keeps that number.
- Next lot prompt: when a lot runs out and the list has no next lot, the app asks for it right away. If the lot and the trailer end on the same pallet, it asks for the lot first, then the trailer.
- Settings: Backup reminders switch. Off hides the "Back up your shifts" banner and the backup status at the bottom. Backup, export and import still work.
- The version number shows only in Settings (About).
- The Update button and update banner show only on Home and in Settings.
- No data changes. Upgrade from v0.16 with a shift in progress tested.

Tests: 63 unit and 156 browser checks pass, offline included.

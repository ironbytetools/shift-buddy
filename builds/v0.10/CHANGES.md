# v0.10 (2026-12-17)

Lighter trailer view and a customizable materials list, from Brad's feedback on v0.9.

- Log: tapping a trailer now expands it in place. It shows a small 2 x 10 strip of lot blocks (front on the left, back on the right) with a lot legend, and Edit and Remove buttons under it. The popup and the per-pallet numbers are gone. Edit still opens a short form.
- Setup → Materials: add, edit, archive and restore the materials you keep stocked. Each has a name, unit, minimum on hand and where it's kept (warehouse, machine or both). An empty list offers a starter set (pallets, stretch wrap, film, top sheets, bottom sheets). Archived materials stay listed and can be restored; edits keep the old values.
- Materials are in backups and merge on import (names already in your list are skipped).
- Schema v3 and IndexedDB version 2 (new materials store). v0.9 data upgrades on first launch.

Not built yet: inventory counts and order suggestions (to discuss first).

Tests: 51 unit and 95 browser checks pass, including offline use and an upgrade from v0.9 with saved data.

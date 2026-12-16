# v0.1 (2026-12-16)

First build of Warehouse Shift Hub.

- Hub shell with bottom tab bar, version badge and hub settings.
- Trailer Counter ported from the prototype, restyled in Gridiron (dark, spacious).
- IndexedDB schema v1 with an instant localStorage mirror of the live shift.
- Archive and restore in place of delete. Discard saves to the archive.
- One-file JSON backup with a reminder, CSV export, and a merging import that also reads prototype data.
- Installable offline app: manifest, service worker, update on tap.
- Trends and Handoff Notes are placeholders.

Tests: 23 unit and 33 browser checks pass. Not yet run on a real iPhone.

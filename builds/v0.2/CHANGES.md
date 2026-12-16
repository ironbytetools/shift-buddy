# v0.2 (2026-12-16)

Gridiron swap. No data or feature changes, schema still v1.

- Gridiron 1.0.1 files now come straight from gridiron-1.0.1.zip, unmodified (MANIFEST.sha256 verified, lint.py passes).
- Dialogs open through Gridiron's panels.js (DSPanel): focus returns to the button that opened them, and toasts stay above dialogs.
- Fonts load through Gridiron's fonts.css. The app's own font file is gone.
- The "next lot" marker uses caret-right, because arrow-right isn't in the 1.0.1 icon set.

Tests: 23 unit and 34 browser checks pass. The upgrade from v0.1 to v0.2 was tested with data in place, including offline after the update.

# Gridiron files until the zip arrives

Decision: v0.1 ships tokens.css and components.css exactly as served by the published Gridiron v1.0.1 artifact (sha256 2730abf4… and d04c114b…), with the IBM Plex fonts and icon symbols pulled byte for byte out of the same page. Phone patterns go in a separate proposal stylesheet. Token use is checked with a stand-in linter (`tests/lint-tokens.py`).

Options: wait for the zip (blocks v0.1); hand-copy styles (forbidden fork); use the served files (chosen).

Why: it unblocks the build without editing Gridiron. When gridiron-1.0.1.zip arrives, its files replace these, MANIFEST.sha256 is checked, and the real lint.py runs. That ships as the next version.

## Resolved (v0.2)
The zip arrived. Its files replace the stopgap in `src/vendor/gridiron-1.0.1/`, unmodified, and the original zip is kept in `assets/design-system/`. MANIFEST.sha256 verified and lint.py passes. The served tokens.css and components.css turned out to be an older revision than the zip, and the zip's icon set has no arrow-right.

# Shift Buddy (Warehouse Shift Hub)

**Purpose:** Phone app for tracking trailer and pallet loading during warehouse shifts: trailer counter, trends, and handoff notes. Must work offline.

**Type:** Mobile App

**Status:** In development, live at https://ironbytetools.github.io/shift-buddy/

**Current version:** v0.40

**Platform / stack:** iPhone PWA: plain HTML, CSS and JS, IndexedDB, service worker, Gridiron 1.0.1, GitHub Pages

**Last updated:** 2026-12-31

---

## Folder layout

```
App Name/
├── README.md         this file: purpose, status, rules, changelog
├── Launch.command    double-click to run the newest build
├── src/              all source code
├── assets/           images, icons, sounds, fonts, sample data
├── docs/             specs, notes, design, user guides
│   └── decisions/    one short file per significant decision
├── builds/           versioned releases, one subfolder per version
└── tests/            test files and test data
```

## Rules for each folder

### src/
- The working code lives here and nowhere else.
- One entry point at the top (`main`, `index`, or `app`), supporting modules beside or below it.
- No build output, no copies of old versions, no scratch files. Old versions belong in `builds/`.

### assets/
- Everything the app loads or displays that is not code.
- Subfolders by kind once there are more than a handful of files: `images/`, `audio/`, `data/`, `fonts/`.
- Keep source artwork (editable originals) separate from the exported files the app actually uses.

### docs/
- `spec.md`: what the app does, features, and what is out of scope.
- `notes.md`: running development notes, ideas, and open questions.
- `decisions/`: one file per decision, named `YYYY-MM-DD-short-title.md`, containing the decision, the options considered, and why this one won.
- User-facing guides and screenshots also live here.

### builds/
- One subfolder per released version, named `v1.0`, `v1.1`, `v2.0`.
- Each version folder holds the shippable output plus a short `CHANGES.md`.
- Never edit a build after it is made. Fixes go into `src/` and become the next version.
- The newest version is also recorded in the header of this README.
- The public repo leaves out builds v0.17 to v0.33. The project folder keeps every build.

### tests/
- Test files mirror the structure of `src/`.
- Keep sample inputs and expected outputs here, not in `src/`.
- Record in `docs/notes.md` anything that was verified by hand instead of by an automated test.

## Launcher

`Launch.command` sits at the top of every app folder. Double-click it and it runs the highest version in `builds/` (`v1.10` beats `v1.9`, `v2.0` beats both). It looks inside that version folder for the first match in this order:

1. `*.app`
2. `run.sh`
3. `main.py`
4. `package.json` (runs `npm start`)
5. `*.jar`
6. `index.html` (opens in the default browser)

Web apps:
- `index.html` is opened straight from disk (`file://`). This works for self-contained pages only.
- Web apps that call Google Sheets, load modules, fetch local files, or hit any API that rejects `file://` origins need a local server. Put a `run.sh` in the build folder that starts one and opens the page, for example `python3 -m http.server 8000 & sleep 1 && open http://localhost:8000`.
- `run.sh` is checked before `index.html`, so adding it overrides the plain-open behavior automatically.

Rules:
- Every release in `builds/vX.Y/` must contain one of the entries above, or the launcher reports that nothing launchable was found.
- If a build needs special startup steps, put them in a `run.sh` inside that version folder.
- The launcher is identical in every app. Do not customize it per app; adjust `run.sh` instead.
- If macOS refuses to open it the first time, right-click it, choose Open, then confirm. If it loses its executable bit after a copy or download, run `chmod +x Launch.command` once.

## Development workflow

1. **Plan.** Write or update `docs/spec.md` before building. Record any significant choice in `docs/decisions/`.
2. **Build.** Work in `src/`. Keep changes small and finish one feature before starting the next.
3. **Verify.** Run the tests and check the feature by hand against the spec.
4. **Release.** Copy the working output to `builds/vX.Y/`, make sure it has a launchable entry, write its `CHANGES.md`, and update the version and date in this README. Confirm `Launch.command` opens the new version.
5. **Record.** Add a line to the changelog below and update Status.

## Versioning

- `v1.0`: first complete, working release.
- Minor bump (`v1.1`): new feature or improvement, no breaking change.
- Major bump (`v2.0`): breaking change or major redesign.
- Bug-fix-only releases bump the minor number too, and `CHANGES.md` says so.

## Naming conventions

- Folders and files inside the app: lowercase with hyphens (`score-board.js`, `user-guide.md`), except `README.md` and `CHANGES.md`.
- Dates: `YYYY-MM-DD`.
- Version folders: `vMAJOR.MINOR`.

## Changelog

| Version | Date | Summary |
|---------|------|---------|
| none | | Folder created from template |
| v0.1 | 2026-12-16 | Hub shell, Trailer Counter port, schema v1, backup and import, offline install |
| v0.2 | 2026-12-16 | Gridiron 1.0.1 from the zip (manifest verified, lint.py passes), DSPanel dialogs |
| v0.3 | 2026-12-16 | Renamed to Shift Buddy |
| v0.4 | 2026-12-16 | Trends |
| v0.5 | 2026-12-16 | Handoff Notes |
| v0.6 | 2026-12-16 | Bug fix: app fills the full iPhone screen |
| v0.7 | 2026-12-16 | Bug fix: updates are found reliably, with an Update button on every screen |
| v0.8 | 2026-12-16 | Number pad for lot numbers; add and remove lots one at a time |
| v0.9 | 2026-12-17 | Pallet map per trailer; edit and remove trailers, saved shifts included |
| v0.10 | 2026-12-17 | Compact inline trailer view; customizable materials list |
| v0.11 | 2026-12-17 | Home screen and Shift Tools |
| v0.12 | 2026-12-17 | Start of shift: inventory with order suggestions, loaded-trailer check |
| v0.13 | 2026-12-17 | Gridiron enterprise pass across every screen |
| v0.14 | 2026-12-18 | Trailer projections and bills of lading, pallet numbers and lot colors, next trailer |
| v0.15 | 2026-12-18 | Launcher layout: tools as full-screen mini apps |
| v0.16 | 2026-12-18 | Projections for the next 6 trailers with bills of lading per lot |
| v0.17 | 2026-12-18 | Built-in weight chart, next trailer prompt, backup reminders switch, version and Update placement |
| v0.18 | 2026-12-18 | Trailer graphic on Count, shift goal gauge on Home |
| v0.19 | 2026-12-18 | Pace tool, Inventory Management tool, more graphics |
| v0.20 | 2026-12-18 | Pace outlook and hourly bars, trailer-done checklist, handoff and order history |
| v0.21 | 2026-12-18 | Full screen on installed iPhone (no blank band at the bottom) |
| v0.22 | 2026-12-18 | Downtime, Equipment check, Rejects, lot colors, End shift on Home, delete archived shifts, screen fit fix |
| v0.23 | 2026-12-18 | Schedule with regular and OT hours, Records, app-icon Home, Setup Shift panel removed |
| v0.24 | 2026-12-20 | Shifts start and end from the schedule, iPhone Shortcuts shift-start alert |
| v0.25 | 2026-12-20 | Already-loaded trailer entered on the pallet map: tap the last loaded pallet |
| v0.27 | 2026-12-20 | Simpler laptop dashboard (Live view and tabs), crew wallboard with lots, setup banner and flashes, scroll fix |
| v0.26 | 2026-12-20 | Laptop link and live dashboard: QR pairing, panels chosen on the phone, wallboard, alerts, snapshot file |
| v0.28 | 2026-12-29 | BOL, Plan and Map buttons on Count; shorter +1 Pallet button |
| v0.29 | 2026-12-29 | Plan button shows the next trailer: map tab and BOL tab |
| v0.30 | 2026-12-29 | Trailer maps drawn like the Count graphic, upright; BOL views use the Projections bill cards |
| v0.31 | 2026-12-29 | Wallboard dock map and 3-screen cycle, dock layout editor, door # on the phone, Update button on the wallboard |
| v0.32 | 2026-12-29 | Laptop page keeps the Mac screen on, with a switch and status in Wallboard setup |
| v0.33 | 2026-12-30 | Laptop server: the phone syncs by itself on every count and on unlock, QR link kept as fallback |
| v0.34 | 2026-12-30 | Weight chart and rotation are phone settings, no longer in the code |
| v0.35 | 2026-12-30 | Bottom tab bar, Back inside tools, tools merged from 18 to 15, matching icons, Downtime and pace status on Count |
| v0.36 | 2026-12-30 | New app icon: Shift S |
| v0.37 | 2026-12-30 | Simpler Schedule: rotation marked on real dates, 4-week calendar, one-tap day editor |
| v0.38 | 2026-12-30 | Guided start shift and end shift, one Trailer done screen, lot numbers carried over from the last shift |
| v0.39 | 2026-12-31 | Shifts stop at the scheduled time: end, continue or correct times on reopen, overtime flags, end marks in the log, auto-close after 24 hours |
| v0.40 | 2026-12-31 | One style guide for text, icons and buttons across the phone app and laptop dashboard |

## Open items

- [ ] After updating to v0.34, enter the weight chart (Settings) and rotation (Schedule) once on the iPhone
- [ ] On the iPhone: check that an edge swipe goes back one screen in the installed app (v0.35)
- [ ] On the iPhone: read through one shift with the new wording and buttons, and note anything that is not what the floor says (v0.40)
- [ ] On the iPhone: leave one shift open past its end, lock the phone, reopen and pick a choice (v0.39)
- [ ] On the iPhone: run one start, one trailer and one end with the new steps (v0.38)
- [ ] On the iPhone: compare the next 4 weeks in Schedule with your real shifts (v0.37)
- [ ] Swap the iPhone icon with docs/icon-swap.md (v0.36)
- [ ] Review the Gridiron phone proposal in docs/gridiron-proposal-mobile.md
- [ ] Run one shift in airplane mode on the iPhone
- [ ] Set up the Shortcuts shift-start alert (Schedule, Auto start and alerts) and confirm Shift Buddy shows in Open App
- [ ] Set up the laptop server at home first (docs/laptop-server-setup.md), then run a shift on the mini router
- [ ] Open the dock layout file on the laptop (Wallboard setup, Open layout file)
- [ ] Check that the MacBook screen stays on with the wallboard showing (v0.32)
- [ ] Update the laptop dashboard from v0.26 (Exit wallboard, reload, Update)
- [ ] Pick the next build from docs/roadmap.md

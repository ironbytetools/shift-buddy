# Development notes

## 2026-12-16, v0.1

Verified by automated tests:
- 23 unit tests (`npm test`) covering counter logic, prototype migration from a real prototype run and a hand-built oldest-format state, merge rules, and IndexedDB atomicity.
- 33 browser checks (`npm run e2e`) in headless Chrome on an iPhone SE-sized viewport (375 × 667): count screen fits without scrolling, offline reload from the service worker, offline counting and saving, an immediate reload after a tap keeps the tap, end shift, archive and restore, discard to archive, offline backup, prototype import, re-import adds nothing, restore on a fresh phone, and the update flow (banner, tap to apply, data intact, old cache removed, still works offline).
- The prototype export snippet was pasted into a copy of the prototype and run with a stand-in downloads API. The file it produced imports correctly.

Not verified yet:
- Real iPhone Safari and a home-screen install. Chrome's offline mode stands in for airplane mode. iOS share-sheet saving, persistent-storage grants and haptics are untested.
- The real Gridiron 1.0.1 zip and its lint.py (see build-status.md).

Findings:
- The published Gridiron page serves tokens.css and components.css that are older than the CSS embedded in the page itself (the page has more tokens, such as dialog widths and motion-flash). The zip is the source of truth.
- IndexedDB writes can be lost if the app is killed within milliseconds of a tap. Fix: every change is also written synchronously to a localStorage mirror, and startup takes whichever copy is newer.
- navigator.vibrate does nothing on iOS, so haptics are best effort.

## 2026-12-16, v0.2
- Swapped in gridiron-1.0.1.zip: all 8 MANIFEST entries OK, lint.py reports 0 problems.
- Upgrade test: v0.1 served with a saved shift and an open trailer, then the files switched to v0.2. v0.1 kept running offline until Update was tapped. v0.2 then opened with the same data, also offline.
- Run Gridiron lint as: python3 src/vendor/gridiron-1.0.1/lint.py src/vendor/gridiron-1.0.1

## 2026-12-16, v0.6
- Brad reported the installed app not filling the iPhone screen. Cause: the shell used height:100dvh, which iOS 26.0 and 26.1 standalone apps report short (fixed in iOS 26.2 per Framework7 and MacRumors reports). Fix: position:fixed; inset:0 on .m-shell. Verified in Chrome at three iPhone sizes, but not on the device itself. Brad to confirm.

## 2026-12-16, v0.7
- Brad got no Update banner for v0.6. Likely causes: (1) the banner was hidden on the Count screen by design; (2) iOS resumes a home-screen app instead of reloading it, so no update check ran; (3) sw.js bytes didn't change between v0.5 and v0.6 (only the imported version.js did), and it's unverified whether WebKit byte-checks imported scripts. All three are fixed in v0.7.
- Release rule: bump the version in both src/js/version.js and src/sw.js. tests/release.test.js enforces it.

## 2026-12-20, v0.24
- Auto start and end from the schedule. Not verified on the iPhone: whether Shift Buddy appears in the Shortcuts Open App list (reports differ by iOS version), and how the automation behaves when the phone is locked. Chrome offline mode stood in for airplane mode.
- Finding: the project folder copy of src/vendor/gridiron-1.0.1/icons.svg and the PNG icons differ from the repo. The folder copies carry C2PA metadata added by the file platform; the repo copy matches MANIFEST.sha256. The repo is the source of truth for builds.

## 2026-12-20, v0.25
- Pallet map for an already-loaded trailer. Fill to here works per spot, not per pair, so an odd count is still one tap (tap the left spot of the last row). Gaps are flagged but not stored: the model keeps a count per lot, so the trailer graphic shows pallets packed from the nose. Storing positions would touch every map, edit and backup; not worth it unless Brad needs gaps remembered.
- Chrome offline mode stood in for airplane mode. Not verified on the iPhone.

## 2026-12-20, v0.26
- Laptop link: WebRTC data channel with no ICE servers; the SDP is cut to ufrag, pwd, fingerprint and UDP host candidates (code "SB1~o|a~..."), about 95 to 130 characters, then rebuilt on the other side. Proven between two Chromium contexts.
- Finding: Playwright's setOffline also blocks WebRTC in Chromium, so it cannot stand in for airplane mode with Wi-Fi on. The link test aborts every web request instead (no server reachable, like a hotspot with no internet). Both pages run from the service worker cache.
- With camera permission granted, browsers expose real LAN IPs instead of mDNS names, which helps between iPhone and Mac. Not yet verified on Brad's devices.
- Verified by hand: nothing on real devices yet. Brad to pair his iPhone and MacBook on the hotspot.
- Class clash fixed before release: `.d-bar` was used for both the header and the hour bars; hour bars are now `.d-hbar`.

## 2026-12-29, v0.28
- Two browser tests failed on v0.27 as well, both test faults: the Trends 7-day check depended on today's date (now runs at a fixed date), and the laptop scroll check put its tall block where the 1 s re-render wipes it (now outside).
- The +1 size check on the smallest phone (375 x 667) dropped from 120 to 70 px to make room for the button row.
- Chrome offline mode stood in for airplane mode. Not verified on the iPhone.

## 2026-12-30, v0.35
- Chrome runs of history.back() stood in for the iPhone edge swipe. Not verified on the iPhone.
- The laptop server test and the materials step in trailers-e2e can fail when many browser suites run at once; both pass alone, and the materials step did the same on v0.34. The materials step now waits for the dialog's focus.

## 2026-12-31, v0.39
- Pallet times are recorded from v0.39 on. A shift in progress during the update has no overtime flags for pallets counted before it.
- Auto-close waits 24 hours past the last pallet too, so it never closes a shift still being counted.
- Chrome offline mode with a set clock stood in for airplane mode and a locked phone. Not verified on the iPhone.

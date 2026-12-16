# v0.6 (2026-12-16)

Full-screen fix (bug-fix release).

- The app shell is pinned to the whole screen (`position: fixed; inset: 0`) instead of `height: 100dvh`. iOS 26.0 and 26.1 home-screen apps report 100dvh short, which left a dead band at the bottom. Fixed-inset sizing doesn't depend on that unit.
- Left and right safe-area padding added for landscape. Top and bottom safe areas are unchanged, so nothing sits under the Dynamic Island or the home indicator.
- The page background is the app background, so any gap the OS adds matches.

No reinstall needed: the update arrives through the normal Update banner.

Tests: 38 unit and 57 browser checks pass. The shell fills the screen at 375×667, 393×852 and 440×956. The v0.5 to v0.6 upgrade with data in place passes.

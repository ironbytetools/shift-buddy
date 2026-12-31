# Shift-start alert without a server

**Decision:** an iOS Shortcuts Time of Day automation opens Shift Buddy with the Open App action; the app itself decides from the schedule whether to open shift setup. Brad chose Shortcuts on 2026-12-20.

**Options considered**
- Web Push: needs a push server and subscription. Breaks the no-server rule.
- Shortcuts with Open URL to a start link: an https link from Shortcuts opens Safari, and Safari keeps separate storage from the installed Home Screen app, so it would open an empty copy. Rejected for the guide; ?start=1 is still built for Safari and testing.
- Shortcuts with Open App (chosen): opens the installed app with its data. Shortcuts can only repeat daily or weekly and a rotation can run several weeks, so the automation runs every day and the app does nothing on off days.
- Fallback: Show Notification if Shift Buddy is not listed in Open App on Brad's iOS version.

**Why:** works offline, no server, no account, and the schedule logic stays in one place (the app).

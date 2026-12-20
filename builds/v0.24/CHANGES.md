# v0.24 (2026-12-20)

- Shifts start from the schedule: open the app from an hour before a scheduled shift with no shift running and it goes straight to shift setup (inventory, then loaded trailer). Back leaves a "Start shift setup" banner on Home. Once per shift window; skipped if you already saved a shift in that window. Off days do nothing.
- Unread handoff note: the note opens first, with the Start shift setup banner on top.
- Shifts end from the schedule: after the scheduled end of the shift you started in, the app asks "Shift ended at 7:00 PM" with End shift or Keep counting (asks again in 30 minutes). End shift saves and opens the handoff note, same as Home. Shifts started off the schedule are never prompted.
- Schedule tool: "Auto start and end" switch (on by default) and step-by-step iPhone Shortcuts setup for a shift-start alert (Time of Day automation, Open App, Shift Buddy), with times 15 minutes before your day and night starts.
- Start link: ?start=1 opens shift setup (or Count if a shift is running), then clears itself from the address.
- Back from shift setup now returns to Home instead of Inventory Management.
- Data: three new settings (autoShift, autoSeen, autoSnooze). No schema change. Upgrade from v0.23 with a shift in progress tested offline.

Tests: 93 unit and 280 browser checks pass, offline included.

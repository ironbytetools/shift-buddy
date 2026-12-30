# 2026-12-29: Dock map and cycling wallboard

**Decision:** The phone asks for an optional dock door beside the next trailer number, and the wallboard map follows it (Brad's pick). The dock layout is a versioned file (shift-buddy-dock v1) drawn or opened on the laptop and stored only there.

**Options considered:**
- Click the door on the laptop: nothing new on the phone, but someone has to be at the laptop for every trailer change.
- A fixed picture with no trailers: simplest, but it does not tell the crew anything live.
- Layout in the code: ruled out, the repo is public.

**Why:** The phone is in hand at every trailer change and stays the source of truth. Leaving the door blank costs nothing.

**Trade-offs:** The layout is not in the phone backup, so it needs its own saved file. Layouts and wallboard choices live in a separate laptop database (shift-buddy-dash-cfg), so the shift copies on the laptop did not need a migration.

**Cycle behavior:** the pallets header and the pace band stay on every screen. Events return to Main, because that is where the crew acts on them.

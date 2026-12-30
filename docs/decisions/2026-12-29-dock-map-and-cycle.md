# 2026-12-29: Dock map and cycling wallboard

**Decision:** The phone asks for an optional dock door beside the next trailer number, and the wallboard map follows it (Brad's pick). The dock layout is a versioned file (shift-buddy-dock v1) drawn or opened on the laptop and stored only there.

**Options considered:**
- Click the door on the laptop: nothing new on the phone, but someone has to be at the laptop for every trailer change.
- A fixed picture with no trailers: simplest, but it does not tell the crew anything live.
- Layout in the code: ruled out, the repo is public.

**Why:** The phone is in hand at every trailer change and stays the source of truth. Leaving the door blank costs nothing.

**Trade-offs:** The layout is not in the phone backup, so it needs its own saved file. Layouts and wallboard choices live in a separate laptop database (shift-buddy-dash-cfg), so the shift copies on the laptop did not need a migration.

**Cycle behavior:** the pallets header and the pace band stay on every screen. Events return to Main, because that is where the crew acts on them.

**Changes after Brad reviewed the pictures (2026-12-29):**
- Trailer maps keep the Count screen's cell shape and are centered in the card. They no longer stretch to fill it.
- Dock layouts gained trailer spots (`bay`, tied to a door number, with the side its back faces) and a building fill (`floor`). His own layout is a file outside this repo.
- Empty spots are red with "No trailer". Docked trailers show a loading bar and the pallets still needed, in place of a pallet map.
- The app has no departure event, so a spot counts as empty once its trailer is finished, and as docked once a trailer is given that door.
- Load time per trailer replaced pallets per shift on the trends screen. The dashed line is the average of full trailers over the last 20 saved shifts, or this shift when there are none.

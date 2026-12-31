# Style guide

Text, icon and button rules for the phone app and the laptop dashboard. Approved by Brad 2026-12-31. `tests/text-style.test.js` checks the parts a test can check.

## Text
- Sentence case everywhere: Handoff notes, Wallboard link. All caps comes only from label styling, the +1 button and the wallboard band.
- Buttons start with a verb and name the object: Save chart, Export shifts. Exceptions: Cancel, Close, Back, Undo, Next lot, +5, Trailer done.
- A button, the screen it opens and the message after it use the same words.
- Full sentences end with a period. Titles, labels, badges, buttons and one-line messages do not.
- Errors say what happened, then what to do. No raw browser error text; it goes to the console.
- Ranges use an en dash: 6 AM – 6 PM, #1–20. Units: pallets/hr, lbs, min.
- `#` means a number on a label or in a field: Trailer #, Pallet #.
- Dates: Wed, Dec 9 in text, Wed 12/9 in tight rows. Bills of lading keep YYYY-MM-DD.

## One name per thing
| Use | Not |
|---|---|
| Pallet # | Sticker # (the physical sticker is still a sticker) |
| Front, Back | Nose, Doors |
| Settings | Setup |
| Trailer done | Done trailer |
| Pre-shift check, Post-shift check, Shift checks | Checklist |
| Equipment check | Pre-use check |
| OK, Problem | Pass, Passed, Issue (for equipment) |
| Inventory count | Take inventory, Count (alone) |
| Bill of lading, BOL on buttons and tabs | |
| Current | Now, Loading |
| Wallboard link; Automatic sync; QR pairing | Laptop sync, Phone sync, Live dashboard, Unlink |
| Average, Avg where tight | Your average, Usual |
| Not enough data yet | Pace soon, Need a few more minutes |

## Buttons
| Type | Size | Use |
|---|---|---|
| Hero | Fills the space | +1 only |
| Action `.m-action`, `.m-wide` | 60 px, 16 px text | Main actions, dialog buttons, Back and Next in guided steps |
| Quick and choice `.m-quick-btn`, `.m-pick-b` | 44 px | BOL, Plan and Downtime on Count; picking one of a few choices |
| Row `.btn` | 40 px, 14 px text | Beside a heading, in a banner or list row. The Back row above the tab bar is this height with 16 px text |

- All button text is semibold.
- One primary per card or dialog, for the action that moves the work forward.
- Cancel left, primary right. A view-only dialog closes with a plain button.
- Red only for permanent delete. Archive and Remove can be undone, so they are plain.
- Selected choices use the accent outline.

## Icons
- One icon, one meaning. Play starts or resumes work. The disk means backup. The lock means protected storage. Circling arrows mean update or sync.
- QR code for scan and pair, camera for the camera, Wi-Fi and Wi-Fi slash for online and offline, package for inventory, prohibit for rejects.
- Save buttons carry no icon.
- Status is always icon plus text.

## Never reword
Saved records, note text, material names, downtime reasons, CSV column names and backup keys.

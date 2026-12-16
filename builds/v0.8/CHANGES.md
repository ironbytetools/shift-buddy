# v0.8 (2026-12-16)

Number pad for lot numbers.

- Lots screen: a single "Add a lot" field opens the number pad. Type a number, tap Add (or Done), and it joins the end of the list. Duplicates are refused. Leading zeros are kept.
- Lots that haven't started yet have a remove button. Undo on Count puts a removed lot back.
- Lot edit, the next-lot prompt and Setup's lot field open the number pad.
- "Edit the whole list as text" still opens the old text editor, so lot labels with letters or dashes can be typed and old saved labels keep working.

Tests: 41 unit and 64 browser checks pass.

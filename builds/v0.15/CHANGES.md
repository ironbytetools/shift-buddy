# v0.15 (2026-12-18)

Launcher layout (Brad picked "Launcher first").

- Home is now a launcher: date, shift status, Start or Continue shift, then tiles in four groups. Shift: Count, Lots, Checks, Log. Tools: Inventory, Projections, Notes. Records: Trends, Previous shift. Admin: Setup, Settings.
- Each tile opens its tool full screen, titled with its name. Inside, the tools work as before.
- The bottom tab bar and the Counter sub-tabs are gone, so Count has more room.
- A dock at the bottom of every tool: Home on the left, and Count on the right while a shift is running.
- Settings moved from the gear in the app bar to its own tile.
- No data changes. Upgrade from v0.14 with a shift in progress tested.

Tests: 59 unit and 132 browser checks pass, offline included.

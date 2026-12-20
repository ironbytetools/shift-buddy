# v0.26 (2026-12-20)

- Laptop link: a new tile on Home. The phone streams the shift live to a dashboard on your laptop over the same Wi-Fi or the iPhone's hotspot, with no internet, no server and no account. Pair with two QR scans, or with copy and paste.
- Laptop dashboard at ironbytetools.github.io/shift-buddy/dash.html. It installs and works offline, and it keeps its own copy of each shift on the laptop. Panels:
  - Headline numbers and the shift goal bar (always shown)
  - Current trailer map
  - Finished trailers: lot bar, lots with pallet ranges, pallets, bags, pounds, start and done times, load time against your average, and the gap between trailers
  - Lot queue
  - Pace outlook
  - Pallets per hour, by hour
  - This trailer against your average
  - Downtime
  - Rejects and equipment check
  - Low stock and orders
  - Next 3 trailers, each with a pallet map, finish time and bill of lading lines
  - This shift against your last 20
  - Records and schedule
- Choose the panels on the phone, under Laptop link, Dashboard panels. Recommended ones are on by default, and your choice is saved on the phone and in backups.
- Wallboard mode on the laptop shows huge numbers for reading across a room.
- Laptop alerts: a sound and a banner when the phone needs a lot number, the line goes down, or the link drops.
- Snapshot file: save the current shift on the phone and open it on the laptop, for example over AirDrop. It uses the same versioned format as the live link (shift-buddy-snapshot v1.1).
- Data: one new setting (dashPanels). No schema change. Nothing on the phone is ever overwritten by the laptop.

Tests: 106 unit and 326 browser checks pass, including 46 for the link and dashboard run with no internet on either side.

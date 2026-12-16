# v0.4 (2026-12-16)

Trends.

- Date range: 7 days, 30 days or all.
- Headline numbers: shifts, pallets, average full-trailer time, pallets per hour.
- Charts (Gridiron DSChart, each with a table view, keyboard and tooltip): pallets per hour by shift, average full-trailer time by shift (latest 10 shifts), pallets per hour by day of week, trailer-time spread with median and middle 80%.
- Best and worst shifts by pallets per hour, checklist completion with the most-missed items, and lots run.
- Rules: only saved shifts count (archived, discarded and the shift in progress are left out). Trailer time uses full trailers only. Early closes count toward pallets per hour but not toward trailer time.

Tests: 31 unit and 42 browser checks pass, including Trends offline. The v0.3 to v0.4 upgrade with data in place passes.

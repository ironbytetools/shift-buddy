# v0.5 (2026-12-16)

Handoff Notes (on this phone only for now).

- A note has an equipment status (OK, issue but still running, down) shown as icon plus text, plus equipment notes, issues and what's left.
- Each note captures the status at handoff automatically: the open trailer, the current lot and next pallet sticker, the lot queue, unfinished pre-shift and post-shift items, and shift totals. It reads from the shift in progress, or from the last saved shift right after End shift.
- End shift now opens a new handoff note. The Counter waits on Lots for the next shift.
- Drafts save as you type and survive closing the app.
- The newest unread note opens first when the app starts, until you tap Mark as read.
- Notes are archived, never deleted, and can be restored.
- Backups include notes. Import merges notes without duplicating them or overwriting their read state.
- Fixed: the bell icon isn't in Gridiron 1.0.1. A test now checks that every icon the app uses exists in the sprite.

Tests: 38 unit and 57 browser checks pass, notes offline included. The v0.4 to v0.5 upgrade with data in place passes.

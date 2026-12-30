# 2026-12-30: Laptop server for automatic sync

**Decision:** The Mac runs a small server. The phone, still installed from GitHub Pages, sends it the shift over HTTPS after every count and on unlock. Brad chose a certificate made on the Mac and trusted once on the iPhone.

**Options considered:**
- Keep the QR link only: needs two scans after every phone lock.
- Serve the phone app from the laptop: a new address means separate, empty storage on the iPhone, and the app would depend on the laptop.
- Plain HTTP to the laptop: iPhone blocks it from an https page.
- HTTPS with a local certificate (chosen).

**How the risk is held down:**
- The certificate authority is limited to this Mac's own .local name and its signing key is deleted right after use, so it cannot vouch for any other site.
- The phone port only accepts writes, only from the Shift Buddy address, and only with the code from the QR. Reading is limited to the Mac itself.
- Keys, code and shifts stay in the Mac's Application Support folder, outside the project and the repo.

**Trade-offs:**
- iOS suspends the app when the phone locks. Nothing sends until it is unlocked. No design avoids that for a web app.
- The certificate lasts 820 days (Apple's limit is 825), then needs a new install.
- WebKit is building a permission check for public pages that call local devices. If a future iOS turns it on without a prompt, sync stops and the QR link or snapshot file is the way through. Seen in WebKit pull request 72725.
- The dashboard at localhost keeps its own history, apart from the GitHub-hosted dashboard. Neither is deleted.

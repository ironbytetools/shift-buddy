# Work details stay on the phone

**Decision:** The weight chart and the shift rotation are phone settings, not code. Brad picked this on 2026-12-30 after a scan of the public repo.

**Options considered:**
- Reword the docs and block private files only: smallest change, but the values stay in the app.
- Move the values to phone settings (chosen): each is entered once, then lives in the phone's data and backups.
- Also rewrite the git history: rejected. Closed pull requests keep the old commits, and nothing found was a secret.

**Consequences:**
- After the update the phone asks for both once. A setup file can fill them in through Import.
- Older builds that carry the values are left out of the repo and kept in the project folder.
- `.gitignore` blocks the project folder's reference files, mockups, certificates and backups.

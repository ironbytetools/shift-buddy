# Storage, archive and merge

Decision: IndexedDB as the store of record, with a synchronous localStorage mirror of the live shift. Records are never deleted: delete and discard set `archivedAt`. Import only adds, using IndexedDB `add` so an existing id can't be overwritten.

Options: localStorage only (as the prototype did; small cap and no transactions); IndexedDB only (an async write can be lost if the app is killed right after a tap); both (chosen).

Why: end shift and import are atomic transactions, and the last tap survives an immediate kill. A merge conflict keeps both copies, because merge must never overwrite.

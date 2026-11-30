# Nebutra host integration on canonical main

Nebutra composes the canonical market host with its own same-origin provider
addresses. An explicit connection override still takes precedence. The first
history target covers the visible width and one screen of left-side history,
within a four-page target. The service handles cursor continuation and each
connector's own page cap.

The browser Agent uses the canonical SharedWorker protocol. The Nebutra host
chooses one worker and storage scope per account and workspace. The in-memory
managed profile participates in Provider selection while persisted settings
contain only user-owned profiles. Legacy JSONL sessions open from a scoped
copy, so rollback can still read the original database.

Named v2 and v3 layouts are read from their original scoped database and written
to the v5 database. The migration keeps names, pane ratios, choices and settings.
The old viewport stored a pixel offset and the new viewport anchors to chart
slots. The migrated chart repositions to the latest data on its first open.

The detached editor loads compiled assets in a same-origin browser document and
retains window and origin checks before transferring its message port.

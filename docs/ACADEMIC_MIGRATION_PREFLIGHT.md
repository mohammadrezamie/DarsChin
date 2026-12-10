# Academic reference integrity and private migration preflight

Refs #431, #460 and OWN-BATCH-DEVELOPMENT-20261210. This milestone protects the current JSON catalogue restore and adds an offline inventory/checkpoint for a future SQL migration. No database conversion or deployment.

## Restore semantics

The existing catalogue allowlist, published chart protections, demand checks and atomic replacement remain authoritative. Additional comparisons detect newly introduced broken references in retained plan selections, wishlist, legacy and ordered priorities, fallback groups, historical course terms, profile scope, survey and response references, nested rule sources and optional code/track/province links. A saved offering identifier cannot be removed or reused for another course, term or campus. Existing unchanged legacy defects in these additional checks do not block unrelated repair; preflight still reports them. Existing stricter restore checks remain unchanged. No academic rule is inferred, repaired or approved. Errors sent by the API are generic and contain no private row IDs.

## Offline preflight

On a private, frozen copy of a verified operator backup (not an admin catalogue export):

```sh
node --experimental-strip-types scripts/research/migration-preflight.mjs --snapshot /private/frozen-copy.json
```

Node 22.13+; run only on a trusted operator machine. Explicit file path required. The tool reads JSON without initializing the application or writing any file. It outputs fixed collection names, counts and fixed issue codes; no raw records, unknown field names, filenames, account identifiers, credentials or exception details. Exit 0 means these checks found no issues, exit 1 means review needed, exit 2 means invocation/read/parse error. Even counts can be sensitive; keep actual reports private, never upload them to this public repository or CI. The inventory exhaustively classifies current DatabaseSchema fields at compile time. Required missing collections, duplicate identities/scopes, unknown top-level fields, orphaned receipts, complete plan payload shapes and selected academic, import and support relationships are flagged. Legacy optional collections are not fabricated. Opaque legacy collections are counted but not assigned invented identity constraints.

This is not a full schema validator, official academic audit, complete mutation inventory, backup creation, migration, or cutover approval. The existing private snapshot remains unchanged. Further work must cover all row shapes and relationships, retention, identity/session and authorization parity, deterministic relational import/export, restore/reconciliation after post-cutover writes and staging load tests. Do not repair or delete records automatically. No real data is used in repository tests. Rollback: revert this milestone; no persisted data format changes.

Graphify reviewed at 6e34a4b (prepareCatalogRestore, readPersistedJson, readDependencySources); main a893094 adds #460. Exact compare and source review confirmed the restore function and dependency helper are unchanged, with the receipt collection newly added. Automated PR review quota exhausted. Fresh candidate CI required.

The isolated relational workflow also executes the exact CLI against synthetic temporary files: successful inventory, review-needed duplicate/unknown fields, and malformed/omitted input. It asserts source bytes and directory contents unchanged and absence of synthetic sensitive markers from stdout/stderr. These are checks of the offline tool, not authorization to inspect a live installation. Rule major/year references are checked for existence, without inventing scope-equality rules for contextual academic expressions.

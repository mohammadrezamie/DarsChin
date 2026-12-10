# Whole-snapshot PostgreSQL transfer rehearsal

Refs #431, #458, #460, #461 and OWN-BATCH-DEVELOPMENT-20261210. This milestone bridges the complete current JSON collection inventory to an isolated PostgreSQL transfer envelope. It is not the final domain schema, an application adapter, an operator import command, or production authorization.

## Design

Prepare the already-parsed JSON source with the existing preflight; reject unresolved findings before connecting. Canonical encoding preserves object meaning, array order, explicit null, absent versus empty collections, historical IDs, timestamps, optional fields, and receipt payloads. Reject nonfinite or unsafe integer JS values, sparse arrays, cycles, nonplain objects and excessive nesting. This is semantic round-trip equality, not byte-for-byte JSON equality; already-parsed JS cannot reconstruct precision lost by an earlier parser. PostgreSQL JSONB conversion failures roll back the entire transfer.

The envelope stores one manifest entry per classified collection, including absent collections, and individual JSONB records in ordinal order. Each collection digest plus an independently retained source digest is checked against the reconstructed complete snapshot inside the same transaction. The target must be empty; repeat import is rejected. Baseline export locks all envelope tables, verifies inventory, counts, ordinals, digests and preflight, and refuses changed state. A missing or mismatched digest cannot authorize rollback. A simulated lost response after real COMMIT is reconciled by a separate verified read, never by retrying the import.

The digest is integrity evidence, not cryptographic authentication against a malicious database administrator. Protect the independently retained original and digest privately. No automatic rollback after application writes; this envelope is not a change journal and cannot reconcile operational post-cutover changes. The fixed schema belongs only to a disposable local CI service. Only synthetic fixtures are passed to it; no path/DSN/production import CLI is supplied. The research login is privileged, not the proposed service role. No raw fixtures or digests are printed by successful tests.

## Acceptance

The actual Node/PostgreSQL test exercises all classified collections, two plans, receipts, historical academic records, demand, import, support, audit, transient security and legacy opaque rows. It verifies source preservation, 3 injected partial-transfer failures, one real PostgreSQL JSONB encoding failure, lost response reconciliation, duplicate import refusal, altered payload/ordinal rejection, and absence versus empty preservation. Independent pure tests cover canonicalization and invalid source refusal before acquiring a connection. Fresh exact-head CI is required; no deployment or data conversion is claimed.

## Next milestone

Build domain-specific relational tables and foreign keys, transform the verified envelope into them with explicit per-field parity, review identity/authorization/retention, and prove full API behavior and reversible staging cutover. The bridge is an intermediate research checkpoint, not a second production datastore. No actual user snapshot has been inspected or transferred. Revert this PR to remove the research modules and CI step; no live storage changes.

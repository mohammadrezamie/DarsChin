# DarsChin architecture

## Product boundary

DarsChin is a web application for student course planning. The Chrome extension is an optional historical way to collect Educationalyar offering data, not the application itself. The architecture is provider-independent and does not attest to a live Educationalyar or Me'yar integration.

## Layers

1. **User interface:** React pages for students and administrators, forms, weekly schedules, priorities, and the manual registration queue.
2. **API:** Express routes enforce authentication, authorization, scope, and ownership on the server.
3. **Domain:** Verified academic policy, eligibility, conflicts, credit limits, and recommendations are independent of the source of the offering data.
4. **Source adapters:** The legacy Educationalyar extension, approved file imports, and a future official API only where authorized.
5. **Validation and reconciliation:** Validate structure, normalize codes and times, detect duplicates, retain provenance, and reconcile a complete dataset.
6. **Persistence:** Accounts, curricula, academic history, offerings, sync staging, and audit records.

## Data flow

```text
Authorized provider or approved file
  → Source adapter
  → Validation, normalization, and duplicate checks
  → Sync job and input chunks
  → Reconciliation of a complete dataset
  → Import queue and manager review
  → Verify source, course match, and permission
  → Separately approved and audited publication
  → Confirmed offerings
  → Eligibility and scheduling-conflict checks
  → Recommendations and manual registration checklist
```

This is the separation of responsibilities, not a claim that every link is live. Extension input in the implementation described here stops at the manager review queue. Never publish student-source records automatically as official offerings. Any later publication workflow needs separate authorization and testing.

## Invariants

- Student extension payloads never directly modify trusted `courseOfferings`.
- Do not duplicate academic rules in an adapter, the client, or the extension. The domain logic and server validation are authoritative.
- Failed or incomplete sync must not deactivate offerings absent from that input.
- Repeating the same complete input must not create duplicates.
- A failed or invalid wishlist catalog read is not an empty catalog. The UI preserves confirmed saved counts and waits for a valid read before offering edits or cleanup.
- A job and its snapshot are available only to an authorized owner, and history must remain correct after restart.
- Keep secrets and private data protected. Do not put real student records in source, error messages, logs, or demos.
- An HTTP success does not prove that extraction from an external service is correct.

Historical sync paths could previously promote student data into shared offerings. They were restricted to `AWAITING_REVIEW`; older `RECONCILED` states do not necessarily reflect human approval. A live provider claim requires a separate authorized raw-source test on the current revision. Green CI or a Vercel frontend preview does not establish that. See the [documentation index](INDEX.md), [import review guide](EDUCATIONALYAR_IMPORT_REVIEW_FA.md), and [local QA guide](QA_WITHOUT_ACTIONS_FA.md).

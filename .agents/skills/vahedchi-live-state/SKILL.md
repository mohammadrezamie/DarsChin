---
name: vahedchi-live-state
description: Design genuinely responsive live state and safe synchronization without fake activity.
---

# vahedchi-live-state

Extends data-presentation and security with event lifecycle, connection health and reconciliation. Read the owner ledger and full catalog before development. Project rules override generic upstream suggestions.

## Choose the actual live mechanism
- Map the state owner, event source, freshness expectation and user action. A local timetable calculation is live within the browser; it is not live university data. A server event must originate from a verified authorized source, not a decorative random generator.
- Use local React state for synchronous derived UI; use bounded polling for infrequent server refresh; consider SSE for one-way events and WebSocket only for a proven two-way need. Do not add a connection protocol without a design and security review.
- Use monotonic revisions/sequence where available, reject stale events, close on route/logout, cancel obsolete requests and reconcile reconnect with a fresh scoped snapshot. Backoff and bound buffers, event frequency and subscriptions. Never broadcast private records to the wrong role.
- Show stale/offline/reconnecting distinctly from success; keep real data and synthetic examples labelled. Optimistic changes need rollback and server truth, never automatic official registration.
## Acceptance
Simulate slow, duplicate, reordered, failed and disconnected events; verify no wrong-scope payload, memory growth, stale overwrite or double commit. Test fast interactions while the connection is unavailable.

## Sources

- https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events
- https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API

Original project-specific guidance based on the referenced primary documents; no upstream code or remote installer execution.

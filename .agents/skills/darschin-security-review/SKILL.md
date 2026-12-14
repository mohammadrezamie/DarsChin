---
name: darschin-security-review
description: Security review for React and Express routes, role and cohort authorization, student data, imports, exports, and public source.
---

# DarsChin security review

1. Read SECURITY.md, the permanent security policy, owner decisions, and the affected API routes before changing behavior. Map authentication, role, university, campus, degree, major, cohort, record ownership, and delegation scope.
2. Authorization must be enforced server-side for every read, write, export, import, and administrative action. Hiding a button or route is not authorization. Do not infer new roles or permissions from a UI design.
3. Validate hostile inputs, stale requests, cross-tenant identifiers, file paths, uploads, CSV/XLSX exports, XSS, CSRF, SSRF, rate limits, and error handling as relevant.
4. Use synthetic fixtures only. Do not commit credentials, OTPs, keys, real records, private imports, backups, or sensitive logs. Redact personal data from screenshots and test output.
5. Test denied roles, wrong scopes, malformed payloads, duplicate submissions, failed writes, rollback, and recovery. Confirm failures do not partially publish or corrupt academic records.
6. Treat the public-source scan as a current-tree check, not proof that historical Git objects or old releases are clean. Do not close the historical security incident without owner-side evidence.
7. Record severity, reproducible safe steps, affected route, regression test, exact SHA, and remaining uncertainty. No live attack, production change, or credential rotation without separate authorization.

---
name: vahedchi-secure-engineering
description: Review authentication, permissions, academic integrity, data changes, public source and dependencies before implementation.
---

Read SECURITY.md, the permanent security policy, owner decisions and exact affected routes before changing code. Inspect Graphify impact and actual authorization at server boundaries. Use synthetic data. Test denied roles, wrong scopes, malformed and stale requests, failed writes and rollback; never treat hidden UI as authorization. Keep tokens, OTPs, keys, records and backups out of source, tests and logs. Review upstream dependencies and licenses; use pinned dependencies, no untrusted script execution. Run public-source checks but distinguish HEAD from historical incident remediation. Never change server, official academic rules or production authorization implicitly.

References: [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/), [OWASP cheat sheets](https://cheatsheetseries.owasp.org/), [project security policy](../../../SECURITY.md). Original project-specific skill; links only, no copied external text.

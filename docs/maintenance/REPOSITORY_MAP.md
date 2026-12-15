# Repository ownership map

The root currently contains 22 audited files; see [root-file audit](ROOT_FILE_AUDIT.md). Root-level files are limited to repository policy, build/runtime entrypoints, toolchain and deployment configuration, and the documented legacy extension archive. New files require an explicit audit and allowlist update.

| Path | Purpose | Rule |
| --- | --- | --- |
| src/ | UI and domain | Coherent design, feature boundaries; no server secrets |
| server/ and server.ts | API and persistence | Authorization and data integrity |
| app/ | Existing application support | Audit imports before moving |
| extension/ | Browser intake | Explicit public allowlist |
| mock-educational-system/ | Synthetic integration testing | Not evidence of real portal support |
| assets/, public/ | Original approved/public assets | No records or private files |
| scripts/, tests/ | Reproducible tooling and tests | No generated artifacts in Git |
| research/laravel-student-plan/ | Isolated Laravel Rust parity and recovery crate | Test-only; locked dependencies; no deployed service or real data; exclude generated targets and database sidecars |
| .github/ | Workflows, templates and automation | Exact-SHA gates; public CI allowed |
| .agents/skills/ | Licensed learning, local agent instructions | Mandatory study; not served |
| docs/design/ | Identity, learning and design decisions | English; source attribution |
| docs/maintenance/ | Repository governance and triage | One canonical register |
| docs/ | Existing historical and operational docs | [Topic catalog](DOCUMENT_CATALOG.md); preserve links |
| deploy/ | Authorized deployment configuration | Runtime only; no implicit approval |

Root should contain only necessary entrypoints, package/lock/configuration, license and top-level guides. The historical tracked extension ZIP and existing root entrypoints are referenced by packaging/build contracts; do not remove or move without dependency and release-asset audit. Do not rewrite history. New documentation belongs in appropriate topic folders. Existing files are indexed rather than blindly renamed: moving them requires inventory of code/test references, relative links, GitHub URLs and migration validation. No private records in public history.

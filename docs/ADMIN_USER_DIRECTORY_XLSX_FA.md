# Centralized user directory, search, and Excel export for the super administrator

**October 28, 2026 — owner-requested implementation step.**

Scope: `mohammadrezamie/DarsChin` only. This change did not write to other repositories, DNS, VPS infrastructure, or real telephone numbers.

## Operational requirements

- The super administrator must be able to search by name, mobile number, or student number and manage students and administrators separately without entering internal identifiers.
- Delegated administrators see only the administrators the API authorizes them to view. The student workspace never shows administrator names, permissions, or the export route.
- The super administrator can filter by role and download a genuine **XLSX file** for administrative reporting. It includes name, mobile number, student number, role, mobile verification status, and permission names. It excludes passwords, recovery keys, OTPs, and tokens.
- The service guards the export with `requireSuperAdmin` and rejects unauthorized roles. It uses `Cache-Control: private, no-store` and records `USER_DIRECTORY_EXPORTED` with role, record count, and format only, **not user content**. The safety limit is 20,000 rows.
- The existing `adm-zip` dependency creates Office Open XML. Cell values are sanitized XML `inlineStr` text, not Excel formulas. The Persian workbook is right-to-left and uses the `.xlsx` format.
- The super administrator view added instant search by name, mobile number, or student number and a student/admin/super-admin role filter. Role editing was removed for non-root users so the UI would not suggest an unauthorized operation.

## Historical verification and limitations

- The isolated `tests/admin-user-excel.test.ts` suite passed **4/4**: formula-free ZIP/OOXML generation, rejection above the cap, denial for guests and ordinary administrators and for unauthorized filters, and student-role output with an audit record.
- TypeScript exited 0 in the restored sandbox with matching hashes for the relevant files. The React, Express, and extension build also exited 0.
- This was **not a full gate on the latest main SHA at the time**. The sandbox was restored from an older snapshot and did not include all 300-plus files of the newer revision. At this checkpoint the PR was to remain draft and unmerged until `bun run qa:full` and browser/UI verification on the final SHA.
- Vitest checked the OOXML structure. Opening the workbook in Excel or Numbers and Safari/iPhone testing were not done.
- Search worked on the received dataset. Server-side pagination and database indexes for tens of thousands of users were not implemented. The 20,000-row temporary limit was not a scalability solution.

## Privacy boundary

Excel export is not a bulk-SMS feature. Before sending news, marketing, or other student notifications, define and approve the purpose for using phone numbers, internal authorization, consent and opt-out where applicable, message template, rate limits, and delivery logging. This change did not automatically transfer numbers to an outside provider.

**Remaining work at this checkpoint:** Run full QA on current code; check desktop and mobile browsers; review the permissions to create and promote administrators; add safe pagination; and validate management workflows without raw IDs. The General Islamic Studies curriculum remained subject to owner clarification and a credible source under OWN-055.

## Single-root workflow and table follow-up — October 29, 2026

- The role-change API at `/api/admin/users/:id/role` no longer accepts a request to create a second `super-admin`. It protects the reserved `usr-super` account by its stable identifier, not a hard-coded mobile number.
- `/api/admin-management` also prevents creating or promoting a second root administrator and changing the original root identity. Ordinary administrators get distinct UUIDs to reduce collisions in concurrent requests. Sensitive endpoints remain guarded on the server.
- The root directory includes name, mobile number, and student-number lookup; a role filter; local 25/50/100-row pagination; and a Download Excel control. Local filtering and pagination served the pilot; large datasets still require server-side paging.
- **Verification:** 328 nonbinary files matched their GitHub hashes. `bun run qa:full` passed **358/358 tests in 65 files**, as well as TypeScript, build, and API smoke checks. New cases covered attempted second-root creation, root edits, and unauthorized administrative promotion. Chromium ran with synthetic data and mocked API responses at 320, 360, 390, 430, 768, and 1440 px. Student-number search, pagination controls, absence of a second-root promotion option, and no overflow or browser errors were verified.
- **Acceptance boundary:** The UI check used mocked API responses and a synthetic JWT; it did not verify real sign-in or production authorization. Supertest and the isolated OOXML artifact verified the actual Excel authorization path. Opening a workbook in Office/Numbers, physical Safari testing, production load, VPS operation, and release still needed independent checks.

# Course-demand form builder and staged rollout

**Original decision and delivery record: November 15, 2026 (24 Aban 1405).** The owner prioritized an operational form builder with familiar controls, using the authenticated student's chart, degree, major, track, and entry cohort. The demo remains available as a temporary test surface until the real replacement is accepted; do not remove it early or change the landing page to imply readiness.

## First implementation slice

- **Custom questions:** Up to 20 per survey, across single choice, multiple choice, short text, long text, and a scale from 1 to 5. The manager controls title, help text, required status, and 2–15 choices for choice questions, and can reorder, remove, duplicate, or preview questions.
- **Draft editing:** `PUT /api/demand/surveys/:id/draft` edits title, description, scheduling and questions only while the survey is `DRAFT` and no response exists. Questions of a published revision are locked; use a new form for structural changes.
- **Survey templates:** Managers can copy the title, questions, chart, and course choices into a proposed new form and review it before saving. Responses and student identities are not copied. For another cohort, select its chart explicitly.
- **Student answers:** RTL controls work with mobile and keyboard input. The server validates question ID and type, text length, valid options, required answers, overall size, and dangerous identifiers such as `__proto__`. Earlier surveys without custom questions remain valid.
- **Timing:** If `startsAt` and `endsAt` are configured, only the server-side interval permits responses. An open label in the manager interface does not override the time window.
- **Deep link:** A manager can copy `/dashboard?tab=demand&survey=<id>` for a signed-in student in the permitted major and cohort. It is not a public or anonymous link; access is still enforced by the server.
- **Reporting:** Aggregate reports show option counts and the number of long-text answers, not personal response text, for a manager with only `demand.manage`. A separate `answers.csv` export requires `demand.export`, is audited, and protects CSV from spreadsheet formula execution.
- **Temporary demo:** The browser simulation covers custom questions, draft edits, required answers, separate export, and scheduling. It does not substitute for testing the actual server.

## What was and was not verified

The existing chart/cohort link still needed regression testing. The new builder, student answer edits, and scheduling still needed exact CI and browser or end-to-end testing. The private export required a privacy review. Automatic notices were not scheduled. Anonymous forms, file uploads, custom themes, advanced analytics, full post-publication question versioning, and group notifications had not been implemented. Conditional branching was not part of this first slice; see the [subsequent smart draft and reporting record](SMART_DEMAND_DRAFT_EDITOR_20261115_FA.md). Real iPhone/Android and network testing in Iran, and a production rollout, remained unverified.

## Independent DarsChin SMS and staging

The original work compared a separate project's provider practices read-only. DarsChin runs its own Node service with `server/sms/service.ts` and `server/routes/sms-center.ts`. Its settings include `NIAZPARDAZ_API_KEY`, `NIAZPARDAZ_SENDER_NUMBER`, `SMS_PROVIDER=niazpardaz`, and `NIAZPARDAZ_SMS_OTP_APPROVED=true`. These are names or documented settings, not live credentials or permission to enable sending. Do not copy any credential, sender number, or private template between projects. An unknown provider result is not a reason to retry a message blindly.

1. Review the builder against a synthetic database. Test HTTP behavior, manager/student boundaries, TypeScript, and build at the exact revision before any approved merge.
2. With separate authorization, prepare isolated staging with its own DarsChin port and domain, the recorded revision, a persistent private `DARSCHYN_DATA_DIR` outside Git, an authorized owner account, and secrets in private configuration. No current VPS changes are part of this work.
3. With authorization, test Niazpardaz with an approved test number and template, including expiry and provider failure. Do not enable public registration that relies on mobile identity, or announce successful SMS/OTP, before verification.
4. Test with a department manager and synthetic or approved test students in two cohorts with distinct charts. Cover response editing, privacy, CSV and mobile RTL.
5. Verify encrypted backup, restore, service health, disk failures, rate limits, and rollback. The owner then decides whether to approve a limited rollout.
6. Replace the temporary demo only after staging and security acceptance. Do not remove the demo and change the landing page in an unverified production rollout.

The durable JSON datastore is single-process. Load tests, locking under concurrency, backups, and gradual migration to a transactional database are needed before claiming high-volume readiness. Do not replace existing data with a seed or demo datastore.

## Acceptance

Exercise create, edit, publish, required and invalid answers, editing an answer, aggregate reporting without personal data, authorized exports, and rejection of post-publication structural changes. A student from another cohort cannot read or answer a survey even with a modified ID. Do not put real secrets or OTPs in GitHub, artifacts, or public documentation. Real browser testing, Vercel/Pages previews, and VPS deployment are separate gates; a green CI result does not prove any of them.

This historical work did not change another project, a server, DNS, production configuration, the landing page, or demo availability. General-education rules remain unchanged without owner approval.

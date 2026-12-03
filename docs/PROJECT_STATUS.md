# DarsChin project status and evidence archive

The dated entries below record October 2026 work. Phrases such as “untested,” “open,” and “build passed” apply only to the cited revision or environment, not current `main`. Use the evidence checklist at the end to assess today's status.

## October 24, 2026: integration and API smoke

The initial large PR was moved onto the sanitized Bun-based `main` in `feat/landing-sync-rebased-20261024`. The separate removal of confidential files, runnable `bun run verify`, and single `bun.lock` were retained. The old Actions workflow was not imported at that point because of quota limits.

The historical isolated Node 24 / Bun 1.4.4 run exited zero after locked installation, TypeScript, Vitest, extension packaging, Vite, and the server build. Express smoke used a temporary database and synthetic secrets: `GET /api/health` returned `ok`, and an unknown `/api/*` path returned JSON 404. OTP type and validation handling were fixed, and recovery tests received a controlled clock.

The actual Educationalyar DOM and data were not checked. Vercel showed only the frontend. Real-user activation, SMS, HTTPS, root bootstrap, VPS persistence, and backup/restore needed separate verification. This report did not perform a production deployment.

## October 13, 2026: initial assessment

The baseline was `main` at `61837f949d015e899c46a5be55e9070eafaf4667`, with development branch `fix/ci-regression-tests` at `055db1a9231e8f415f5e7ab9f03406110fd0a02f`. These are historical references, not rollout targets.

| Area | Historical observation | What remained to verify |
| --- | --- | --- |
| React/Vite | Preview built; initial JS chunk decreased from 699.41 to 271.06 KiB | Frontend builds do not prove the API works. |
| Express | No durable Vercel service had been established | Direct HTTP and independent Node staging. |
| Authentication | Role routing and recovery had source changes | Invalid input, OTP, authorization, replay, and the full regression suite. |
| Academic engine | Some rules and tests existed | Exceptions, concurrent requirements, and final semester behavior. |
| JSON storage | Persistent file needed restart checks | Isolated data, backups, and restore. |
| Extension and sync | Legacy extractor and nested unique-code/name matching existed | Authorized source data, runtime acceptance, and publication boundary. |
| CI and production | No complete green evidence for that SHA | TypeScript/Vitest/build, security, persistence, deployment, and official data. |

The assessment also recorded an earlier Boolean misuse of the object returned by `login()`; extension schema 2.0 data (`course`, `courseClass`, `_meta`) differed from older types; invalid extraction times were not to be guessed; unverified enrollments were not attributed to Educationalyar. Sync history, test isolation, environment values including `JWT_SECRET`, and old scripts and ZIP provenance needed review. The Vercel build reported eleven npm advisory warnings (three moderate, seven high, one critical). This is not a current dependency report; identify exact affected packages before updating or forcing upgrades.

## Historical implementation notes

- The [master requirements](MASTER_PROMPT.md), [course-demand plan](FEATURE_COURSE_DEMAND.md), [architecture](ARCHITECTURE.md), and [development stages](DEVELOPMENT_LEVELS.md) were recorded.
- `server/sync/validation.ts` checked chunk number and size, record types, finalization, and identical retries. `server/sync/reconciliation.ts` described stable source identities, duplicate handling, and rejection of invalid times/capacity. `RUNNING`, `RECEIVED`, `RECONCILED`, and `FAILED` remained distinct; incomplete data must not damage valid groups. Newly written October 13 sync tests had not run in that environment. That does not describe later November tests.
- The older UI work covered a responsive landing page, synthetic interactive preview, clear sync states, removal of fabricated counts, permission-aware admin monitoring, Persian links, separate student/admin sign-in, and lazy-loaded pages. The then-observed `https://dars-chin-git-fix-ci-regression-tests-tna12.vercel.app/` returned frontend HTTP 200 only. systemd and Nginx configurations were examples, not evidence of server changes.
- Iranian mobile normalization accepted Persian/Arabic digits and normalized to `09xxxxxxxxx`; the old permissive parsing was removed. Zod reset validation rejected malformed values before string operations, used `ZodError.issues`, and was exercised for HTTP 400 handling.
- OTP work distinguished `login` and `password_recovery`, checked phone format and expiry, and prevented reuse. An old regex escaping mistake was corrected. Verified recovery challenges stayed available until the reset used them; expired or used CAPTCHA/OTP values were removed. Synthetic eleven-digit numbers and the local CAPTCHA were used; never include an OTP in an API response.
- The historical `scripts/verify.sh` note outlined Bun installation, TypeScript, tests, and build, but did not by itself prove execution. Several changes were visible in source or selected builds only; their old limits are not evidence of a present-day failure.
- Sync jobs were restricted to the student's own campus. Root access required the reserved `usr-super` identity rather than matching a mobile number in login or `/api/auth/me`. Public registration granted only the student role; recovery from older root storage required an approved offline procedure. Test data used temporary `DARSCHYN_DATA_DIR` and synthetic root accounts, not live files.

## Check current evidence

1. Check the exact `main` SHA, [open pull requests](https://github.com/mohammadrezamie/DarsChin/pulls), and [Actions](https://github.com/mohammadrezamie/DarsChin/actions).
2. Consult the [documentation guide](START_HERE.md), [owner decisions](OWNER_DECISIONS_FA.md), and [release tracker](https://github.com/mohammadrezamie/DarsChin/issues/150). Separate work in a branch from merged work.
3. Label each result accurately: **source reviewed**, **test passed on a known SHA**, **build passed on a known SHA**, **synthetic fixture verified**, or **live authorized system verified at a stated time**. They are not interchangeable.
4. Do not infer deployment, official policy approval, or access to the existing VPS from this file.

A green CI check does not remediate [the historical disclosure](https://github.com/mohammadrezamie/DarsChin/issues/4). See the [owner security checklist](OWNER_SECURITY_ACTION_CHECKLIST_FA.md) for that separate workflow. General education rules remain subject to explicit owner approval.

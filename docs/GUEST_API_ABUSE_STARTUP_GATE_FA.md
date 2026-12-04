# Guest request limits and startup failure: October 26, 2026 record

**Historical DarsChin change, October 26, 2026.** This describes two controls added to the application. It is not a current deployment report, authorization to operate a server, or proof that any deployment accepts real students.

## Two separate controls

- **Guest request limits.** A verified CAPTCHA checks a challenge but does not rate-limit how often it is requested. The recorded change added separate single-process limits for issuing a local CAPTCHA, sign-in, registration, and requesting OTP delivery. These guest limits complemented account-level protections; they were not applied to health checks, static pages, or signed-in routes. Throttling returned an uncached JSON HTTP 429 with a retry hint and the standard rate-limit header.
- **Startup failures.** A rejected startup promise must produce a failing exit rather than merely log the exception. The historical change made startup failures exit with code 1. This corrected a deployment check signal; it did not identify or fix the independent VPS startup incident. See the [dated shared-host record](SHARED_VPS_GITHUB_OPERATIONS_2026-10-26_FA.md) for what was actually observed there.

## New acceptance needs current evidence

- Review the current DarsChin revision and deployed configuration instead of using historical dependency pins or thresholds as live values. Check that the actual reverse proxy supplies the trusted client identity correctly and that forwarded input is not trusted across unauthorized boundaries.
- Measure legitimate campus/shared-address traffic before interpreting throttling as misuse. Historical single-process in-memory counters did not synchronize across processes, servers or restarts. Multiple instances need a separately verified shared limiter and durable, atomic challenge consumption; the historical single-writer JSON setup is not evidence that distribution works.
- Verify that the expected process stays running, only the intended interface listens, health returns the expected release, and restart counts remain stable. An installer success label alone is insufficient. New live checks require authorization and must not expose sensitive logs.
- The record did not verify real phone ownership, SMS delivery, assistive CAPTCHA alternatives, or mobile device and regional availability. Do not treat successful local tests as live acceptance of any of them.

## Disposable verification entry points

The [guest protection tests](../tests/guest-abuse.test.ts) exercise response and retry behavior, proxy identity handling, address grouping, and separation from health checks in an isolated app. The [API smoke script](../scripts/smoke-api.cjs) verifies expected service behavior with synthetic accounts and a separate invalid startup with a nonzero exit. These checks do not contact production or use real phone numbers.

Use the [current security guide](SECURITY.md) for operating boundaries and [deployment and rollback](DEPLOYMENT.md) for authorized verification. No proxy config, server, credentials, or other repository was changed by this historical application task.

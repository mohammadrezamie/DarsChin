# P0: Registration identity and protection of the owner account

October 27, 2026. Scope: `mohammadrezamie/DarsChin` only. No VPS, real data, Tekin settings, or other repository changed.

## Historical findings

1. Root bootstrap could select an existing account by the configured phone number or ID, creating a path for an incorrectly configured number to promote a student. Bootstrap must never promote a student implicitly.
2. Fresh registrations formerly used millisecond-based identifiers; concurrent or rapid registrations in a single millisecond could collide. As the database rejects duplicate identities on boot, this could also block startup.
3. The legacy recovery key was generated without a cryptographically secure random source.

## Recorded fixes

- Only reserved account `usr-super` is eligible for owner bootstrap. `resolveBootstrapRoot` requires a standard Iranian mobile value in `09xxxxxxxxx` format and rejects boot if that number matches any non-root account, including Persian-digit and `+98` representations. No implicit promotion or database write occurs.
- Change the root mobile or transfer ownership only through a separate controlled administrator process; do not casually edit configuration and restart.
- Registration uses `crypto.randomUUID()` for distinct identity. The legacy API-compatible default recovery key uses `crypto.randomBytes(24).toString('base64url')`. That is not a recommendation to reintroduce unsafe or plaintext recovery storage. The intended recovery direction is a real OTP and verified mobile ownership.
- Apply owner privileges only after checking both the reserved identity and configured mobile. A conflict leaves the data file and student role unchanged.

## Recorded evidence

- `tests/root-registration-identity.test.ts`: five tests covered reserved identity, refusal to promote a student, equivalent `+98` and Persian number forms, invalid settings, and two registrations with the same `Date.now()`. Both users remained students with distinct IDs and profiles.
- `scripts/smoke-api.cjs` added a conflicting non-root account to an isolated synthetic production-mode database. The second boot exited 1 without changing the file bytes.
- From the GitHub source in an isolated sandbox, frozen Bun and `bun run qa:full` passed: 306 tests in 55 files, TypeScript, frontend/Express/extension builds, and API smoke. This evidence does not establish production deployment or real SMS delivery.

## Limits and related follow-up

- At this checkpoint, registration did not yet require mobile ownership verification. CAPTCHA only addresses human verification, not SIM ownership. The separate [verified registration record](VERIFIED_REGISTRATION_FA.md) describes the follow-up OTP flow and the outstanding carrier and live acceptance boundary.
- Review migration from legacy recovery storage to a digest or a planned retirement. An unplanned recovery change can lock out accounts.
- `ROOT_OWNER_MOBILE`, JWT, and SMS credentials must be dedicated to DarsChin and not reused from Tekin or another repository.
- The historical `darschyn.service` restart loop was not closed without reviewing real service logs. This change only covered unintended privilege promotion and identity collision.

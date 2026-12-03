# P0: Revoke older sessions after password changes and recovery

**Original delivery: October 28, 2026 (1405/08/06).** This dated record covers `mohammadrezamie/DarsChin` only. It does not describe the current logout contract or attest to production deployment.

## Verified problem

The prior `server/middleware/auth.ts` accepted JWTs for up to seven days based on the token's signature, expiration, and whether the user existed. Changing a password via `/api/auth/change-password` or recovering it via OTP at `/api/auth/recover-password` updated the saved password, but a stolen earlier token still worked.

## Password-change contract

- Persist optional `User.sessionVersion` in JSON. A legacy record without a version uses zero.
- Set the JWT's `sv` claim from the trusted database record of the same user, never from request data.
- Compare the token version with the stored version on each authenticated request. Invalid, tampered, or mismatched values return HTTP 401.
- On successful password change, increment the version and issue a new token only after the save succeeds. `AuthContext` updates the current browser with the new token; older tokens and other device sessions are revoked.
- On recovery with a valid OTP, increment the version to revoke all older sessions. Require sign-in with the new password. The OTP remains single-use.
- A legacy JWT without `sv` is accepted only while the account's version is zero. After the first password change or recovery, it no longer works. This preserves existing sessions at rollout without trusting them after rotation.

## Historical test evidence

- `tests/auth-session-revocation.test.ts` exercised three API cases with `express` and `supertest`: password change and new token, single-use OTP recovery, and rejection of forged or old tokens after the first rotation.
- Source in an isolated Vercel Sandbox matched the repository revision. `bun run qa:full` exited successfully with a frozen install, TypeScript, 327 Vitest tests in 60 files, React/Vite/Express and extension builds, and isolated API smoke.
- Git blob hashes matched for 301 non-binary files. Binary files and ZIPs were outside that audit.
- Real iPhone/Safari testing and VPS release verification were not done.

## Limits of this delivery

At the time, ordinary `/api/auth/logout` only removed the local token. The password-change PR did not change ordinary logout or implement per-device revocation. A deliberate all-device logout through version increment was a separate proposal, not part of this delivery.

The JSON implementation is single-process. Multiple application instances need a shared transactional datastore and session/refresh-token design. Revoking tokens after password rotation does not replace TLS, XSS mitigation, careful browser storage, or limiting token lifetime. Database failures, actual SMS, proxy and server behavior, and deployment require separate verification. No real data, private key, VPS, or other repository changed.

**Acceptance:** An authenticated request using a previous token must get 401 after password change or recovery. A newly issued token after a password change should get 200 in the current browser. Recovery requires signing in again.

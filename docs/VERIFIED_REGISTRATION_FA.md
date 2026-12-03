# P0: Mobile ownership verification during real registration

Recorded October 27, 2026. Scope: DarsChin only. No production service, Tekin repository, real SMS control panel, or DNS changed.

## Why this matters

CAPTCHA alone does not establish that a student owns the submitted mobile number. The previous registration flow allowed someone to enter another person's number and set a password. Public registration needs a real OTP flow verified by the server before acceptance.

## Registration flow

`DARSCHYN_REGISTRATION_OTP_REQUIRED=true` enables the documented flow. An isolated demo may keep it false to avoid sending SMS, but false is not acceptance for public registration.

1. Registration reads the public `registrationOtpRequired` setting from `GET /api/security/challenge`. A fetch error must not silently bypass verification.
2. When enabled, the user submits a mobile number and an `otp` CAPTCHA to `POST /api/auth/otp/send` with `purpose=registration`. The challenge is specific to that number. A previously registered number is rejected.
3. The six-digit OTP lasts two minutes. Persist its bcrypt hash in the temporary challenge store and never return the raw answer to the browser. Existing gates limit requests and attempts.
4. The user submits the SMS code, name, password, and a separate `register` CAPTCHA. The server requires matching challenge ID, mobile number, registration purpose, OTP, and expiration.
5. The OTP is consumed once with account creation. Record `mobileVerifiedAt` only after successful verification. Login and recovery codes do not qualify; generic `/otp/verify` does not consume registration codes.
6. SMS failures, timeouts, expiry, and invalid configurations stop registration with clear feedback. Changing the mobile number invalidates the displayed OTP. The demo path does not falsely mark an unverified number verified.

## SMS and production acceptance

- Verify the DarsChin-specific Niazpardaz sender, credentials, approved OTP template, `SMS_PROVIDER=niazpardaz`, and `NIAZPARDAZ_SMS_OTP_APPROVED=true` in the project secret store. Never reuse another repository's credentials.
- `SMS_PROVIDER=log` under `NODE_ENV=production` is not actual delivery and must return HTTP 503. Synthetic OTPs are for isolated tests only.
- The recorded `deploy/.env.vps.example` and `deploy/.env.staging.example` use false as an initial, unaccepted state. Public registration needs an explicit owner decision and successful end-to-end SMS send and receipt before enabling the flag.
- A Vercel frontend without Express cannot issue a real verification. Same-origin API routing and TLS are required before launch.

## Test plan and limits

- `tests/verified-mobile-registration.test.ts` covers missing and wrong codes, mobile mismatch, expiry, reuse, alternate-route consumption, production log-mode rejection, and the demo path.
- Execute `bun run qa:full` with locked dependencies, TypeScript, Vitest, frontend/backend/extension builds, and isolated synthetic API smoke. Test multiple browser widths with OTP enabled and disabled, a network failure, and returning to the earlier form step.
- The recorded JSON store is single-process. Multiple instances require atomic consumption and a shared or transactional database.
- The recorded anti-abuse limits are IP-based; tune university-network and CGNAT behavior only after real testing.
- Software tests do not prove that the carrier delivered a message. Real student sign-in stays unaccepted until actual SMS, domain, and VPS/service checks pass. Use only synthetic numbers and passwords in ordinary tests. This document does not authorize deployment or changes elsewhere.

## Recorded branch QA, October 27

- An isolated Vercel Sandbox used exact DarsChin source and frozen Bun install. `bun run qa:full` passed 315 tests in 57 files, TypeScript, frontend/Express/extension builds, and API smoke. Browser testing found a mobile number validation bug; the shared helper and three new tests were checked in a full successful rerun.
- Chromium/Playwright at 320/360/390/430/768/1440 px passed all six checks: opening the code request, showing the SMS and final CAPTCHA fields, returning to the first step after a number change, no horizontal overflow, and no JavaScript errors. SMS sending was mocked in-browser. Vitest exercised server-side hash, expiry and purpose validation without actual SMS delivery.
- This evidence concerns the branch and sandbox only. Record integration and durability verification at the relevant exact SHA; this was not VPS deployment or proof of carrier delivery.

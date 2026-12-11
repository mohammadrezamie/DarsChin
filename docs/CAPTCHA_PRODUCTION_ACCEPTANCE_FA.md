# DarsChin operational CAPTCHA acceptance gate

**Date:** October 26, 2026
**Scope:** `mohammadrezamie/DarsChin` only. No changes were made to other repositories, real accounts, the VPS or DNS.
**Goal:** Protect the public form on the server, including when a user in Iran cannot reach an external provider.

## Two real modes, not a decorative or simulated checkbox

| Configuration | Sign-in and registration | OTP recovery |
| --- | --- | --- |
| `TURNSTILE_ENABLED=false` | Local SVG challenge with a random ID, a recorded action, a user-entered answer, a five-minute expiry, at most five attempts and single use | Local SVG challenge with mandatory validation before creating the OTP challenge |
| `TURNSTILE_ENABLED=true` | Real Cloudflare Turnstile widget, validated by the server through Siteverify with exact `action` and `hostname` | The same widget with action `otp`; a provider error does not silently permit the request |

- The local generator is `GET /api/auth/otp/captcha/generate?action=login|register|otp`. Its response contains only the ID and SVG, uses `no-store`, and does not send the answer to the browser. An invalid action returns HTTP 400.
- Challenges are bound to their server-recorded action: a sign-in challenge cannot authorize registration, and a recovery challenge cannot authorize sign-in. A guest form without a challenge or with a reused answer returns HTTP 403.
- Sign-in, registration and recovery display the SVG through an `img` using local image data, not `innerHTML`. Failed retrieval shows an error with retry.
- The [Cloudflare server-side validation reference](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) documents a maximum 300-second, single-use token and mandatory Siteverify validation. Do not use test keys in production.
- Enable Turnstile only with real DarsChin public/private keys and a matching `TURNSTILE_ALLOWED_HOSTNAMES`. Do not copy keys from another repository or service.
- If an external provider is not reliably reachable in Iran, explicitly choose local mode beforehand with `TURNSTILE_ENABLED=false`. A Turnstile outage does not automatically bypass validation.

## Branch quality gate

- Tests cover missing challenges, wrong actions, attempting registration with an OTP challenge, sign-in and registration, single use, expiry, attempt limits, Siteverify and network availability.
- `scripts/smoke-api.cjs` uses production mode and an isolated synthetic database. It verifies HTTP 403 for sign-in without a challenge, successful sign-in with a valid local challenge for a fictional user, and HTTP 403 on challenge reuse. The image answer is read only from a temporary fixture and never printed in logs.
- Record actual test results and the exact SHA in the PR. A green Vercel check does not by itself establish Express or SMS behavior.

## Dependencies before admitting real students

1. On the final HTTPS domain, route the same-origin API to Express and verify real JSON responses. A purely static preview intentionally cannot validate a challenge.
2. Protect against request floods with proxy-level throttling and trusted client IPs, monitor CAPTCHA health, and test reachability in Iran. Review request volume and challenge storage before raising capacity.
3. The current JSON database and local challenge storage are suitable for one process and a small pilot. Multiple instances or commercial scale require a shared store with atomic consumption, TTL expiry and shared rate limiting. More RAM alone does not remove that limitation.
4. For recovery, test actual delivery and receipt of SMS codes with private provider credentials, attempt limits and failure handling. The log provider does not send SMS.
5. Manually check TalkBack and VoiceOver and provide an accessible alternative for students with visual impairments. An image challenge alone does not provide full accessibility.
6. Before release, independently check browsers in Iran, real mobile devices, timeouts, internet interruption, private browsing and attempt limits.

**Change boundary:** No other repository, production configuration, real-user database or private key was changed.

## Protection added after PR #35 (October 26, 2026)

This checkpoint added separate `express-rate-limit@8.7.1` middleware for image generation, sign-in, registration and OTP sending, with an IPv6 /56 IP policy. Open registration still requires proof of phone ownership and monitoring for shared campus NATs. See the [guest API abuse and startup gate](GUEST_API_ABUSE_STARTUP_GATE_FA.md) for quotas, trusted proxies, expiry review and the shared-store plan. This change did not deploy a real VPS or send real SMS.

## Registration supplement (October 27, 2026)

Solving a CAPTCHA does not prove phone ownership. For a real-account pilot, once the SMS provider is ready, set `DARSCHYN_REGISTRATION_OTP_REQUIRED=true` only in DarsChin's dedicated environment. The two controls are independent: the confirmation-code request uses the `otp` challenge, and account creation uses the `register` challenge. The registration OTP is bound to the same phone number, expires after two minutes, allows at most five attempts and is consumed once on the server. `SMS_PROVIDER=log` is never proof of real delivery in production. See the [verified registration gate](VERIFIED_REGISTRATION_FA.md).

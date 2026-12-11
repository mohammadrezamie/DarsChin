# Public authentication origin readiness and CAPTCHA incident

## December 11, 2026: public preview CAPTCHA incident (#484)

Fresh public GET to https://dars-chin.vercel.app/api/security/challenge returned HTTP 404 HTML (Vercel NOT_FOUND). Vercel project metadata identifies a Vite deployment at main 4e2e5d8e92faf1c82723038cc4bccf16fa89bd14. The checked-in frontend rewrites do not expose Express guest endpoints. GitHub Pages intentionally disables live API access. The old login mounted the challenge only after a separate phone step. Both explain absent CAPTCHA; actual final-domain Express routing/configuration is not confirmed.

Candidate changes: one-screen login, real challenge region from initial render, bounded provider script load, retry on configuration/image errors, explicit static preview notice with no real account fields, registration settings retry and missing-token guard. Isolated browser smoke tests use disposable accounts only and verify first-screen configuration failure and retry, real SVG, UI missing-token prevention, independent backend missing-token rejection, wrong answer, refresh, valid login and role/invitation flow. Static previews never simulate a challenge. No server validation, rate limit, secret, domain or deployment change. The final live origin still requires same-origin HTTPS Express routing and verification; for an Iran pilot prefer the explicitly configured local mode if the external provider is unreliable. Do not invent a fallback token or proxy hostname. The user must separately authorize any production change.

Graphify current main/index 4e2e5d8e92faf1c82723038cc4bccf16fa89bd14; rank_files, GuestHumanCheck neighbors (Login, Register, ForgotPassword, AuthModal, API client) and Login tests_for (weak only) inspected with exact source. Corrected integrated candidate previously passed all four gates; this new head must pass again. The owner incident is recorded in #484, with the candidate on #482. No real credentials or secret were accessed.

## Operational acceptance

The new frontend does not make the missing live API available. Resolve the real Express deployment and same-origin routing before advertising sign-in, and rerun production authentication acceptance on the approved origin. Do not copy a secret or use a guessed backend URL. No deployment authorized. Historical CAPTCHA guide remains unchanged on this branch to preserve the English translation in #480.

## GET-only readiness probe

From the checkout run `node scripts/check-auth-origin.mjs https://YOUR-APPROVED-HOST`. The probe checks public configuration and, in explicitly selected local mode, requests one ordinary login image; it does not solve the image, submit credentials, change the deployment or print the response body. It rejects non-HTTPS origins, redirects, 404, non-JSON, missing no-store and malformed responses. Turnstile configuration reachability alone does not establish widget availability or server verification. Six mock response cases cover the diagnostic; the existing isolated and production acceptance gates remain required.

## Root preview distribution boundary

The public Vercel frontend is not the final Express origin. Its dedicated candidate build uses VITE_FRONTEND_ONLY_PREVIEW=true, root BrowserRouter (not Pages hash mode), synthetic student demo, explicit auth notices and no durable auth-token reads/writes or live API calls. Keep hosted administrator demo denied without an authorized real session; account-free synthetic admin remains available only in the independently isolated Pages build. Never point an API at an unverified origin. Root preview build omits the Express bundle, audits output, and sets the preview PWA start URL to the synthetic student demo without changing real deployment metadata. Dedicated isolated Chromium desktop/mobile smoke verifies actual root URLs, stale session claims, protected-route denials, zero live API attempts and reload. The real Express build remains separate. These changes do not repair the missing live API; owner-approved Express staging, exact release health, HTTPS routing and public probe are still required.

Graphify current main/index 4e2e5d8: api.ts neighbors and seven linked tests, AuthContext and App dependencies, GuestHumanCheck and AuthModal neighbors checked against candidate source. This is a stacked candidate after #482; do not merge without exact combined gates and approval. No server, DNS or production changes.

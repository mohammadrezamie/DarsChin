# DarsChin SMS and human verification: October 25–26, 2026 design record

**Historical design record, not a production acceptance report.** The October comparison was read-only. DarsChin adopted general defensive patterns, not shared code, accounts, credentials, configuration, or data. No other repository was changed or is needed to operate DarsChin.

## DarsChin boundaries

| Area | Historical decision |
| --- | --- |
| SMS delivery | Use one provider adapter in `server/sms/service.ts` with separate log and real-delivery modes. Niazpardaz is an SMS provider, not the course-demand module. Keep sender configuration private, mask delivery identifiers, and never store a code or API key in delivery history. |
| OTP lifecycle | Hash challenges and bound expiry and attempts. A failed delivery must not leave a usable challenge. A provider acceptance receipt alone does not establish handset delivery. |
| SMS administration | The SMS Center is separate from course-demand surveys. The original implementation recorded scoped administration, readiness, a bounded delivery history and auditable changes. Server configuration and credentials do not belong in responses or the UI. |
| Approved templates | Use approved templates with the controlled `{code}` placeholder; reject unsupported variables and do not assume provider approval or delivery. |
| Course-demand surveys | Preserve a separate chart/cohort-scoped workflow and explicit opening/closing, independent of messaging configuration. |

## Challenge and recovery design

The guest login, registration and recovery interfaces were designed to require a server-verified challenge. The October 26 clarification made the local SVG challenge mandatory when Turnstile is explicitly disabled in configuration. For a configured and authorized Turnstile deployment, verification is server-side and checks the expected hostname and action. The local challenge is request-action-specific, single-use, time-limited, and bounded by attempt count. Provider errors never make a form automatically accepted.

The old recovery-key form in the login modal was replaced with a link to the supported `/forgot-password` flow. Verified phone OTP is separate from the human-verification challenge; a browser-side challenge success is not a password reset authorization.

## What was not verified

The initial source review did not prove a successful build, real SMS delivery, deployed credentials, or live browser/provider reachability from Iran. Production must not send real SMS in log mode or treat that mode as successful delivery. Enabling real delivery requires an authorized operator, independently approved provider templates, private configuration, and controlled acceptance. Test credentials belong only in disposable environments. Retry queues and additional delivery controls discussed at the time were proposals, not verified deployed features.

Use the [current environment guide](ENV_CONFIGURATION_FA.md), [CAPTCHA acceptance checklist](CAPTCHA_PRODUCTION_ACCEPTANCE_FA.md), and [security controls](SECURITY.md) for a new authorized review. This dated record does not change settings, send a message, or authorize a production test.

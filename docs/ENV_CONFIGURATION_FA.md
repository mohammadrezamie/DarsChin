# Safe environment configuration for self-hosted DarsChin

**Original guidance: 1405/08/10.** The public repository contains the source. Configuration, credentials, and data are private to each installation. A self-hosted instance does not need the original owner's number, credentials, SMS keys, or database.

## Templates and private configuration

- `.env.example`: local Bun/Node template.
- `deploy/.env.vps.example`: Docker Compose template. Create a private `deploy/.env.vps` on your own server.
- `deploy/.env.staging.example`: systemd/Node staging template. Use a private destination such as `/etc/darschyn/staging.env`.

The templates do not fill in credentials, owner phone numbers, domains, email addresses, service keys, or a release commit. Keep real values only in protected configuration for that installation. Values like `false` and `log` are safe switches, not account details. `git pull` updates tracked templates, not an operator's private `deploy/.env.vps`. Never overwrite an existing environment file with the sample. Do not change a running instance, volume, or container without authorized access and a verified backup.

## Settings

| Name | Purpose |
| --- | --- |
| `JWT_SECRET` | Private session signing key. Use at least 32 random bytes. Rotation invalidates older sessions. |
| `ROOT_OWNER_MOBILE` | That installation's owner phone number, in `09xxxxxxxxx` format. |
| `ROOT_OWNER_PASSWORD` | A strong, unique root password. Changing the environment alone does not replace the password hash in an existing database. |
| `ROOT_OWNER_RECOVERY_KEY` | A separate strong recovery key, not the login password. Keep only on the server. |
| `DARSCHYN_ACCESS_MODE` | `owner_only` restricts the API to the owner; `multiuser` supports student accounts. This does not hide static pages or demos. |
| `DARSCHYN_REQUIRE_EXISTING_DB` | `false` for verified first provisioning only. After backup and restore checks, use `true` so a missing database does not cause creation of an empty replacement. |
| `DARSCHYN_REGISTRATION_OTP_REQUIRED` | Requires verification of the student's number. Enable for real registrations only with an approved, tested SMS service. |
| `SMS_PROVIDER` | `log` does not send actual messages. A real provider needs separate configuration. |
| `NIAZPARDAZ_API_KEY` | Private SMS provider credential. Keep out of Git. |
| `NIAZPARDAZ_SENDER_NUMBER` | Verified sender for this installation only. |
| `NIAZPARDAZ_SMS_OTP_APPROVED` | Set `true` only after provider approval of the OTP template and a live test. The safe default is `false`. |
| `TURNSTILE_ENABLED` | `true` with valid domain-specific keys; otherwise the application uses its verified image CAPTCHA flow. |
| `TURNSTILE_SITE_KEY` | Public widget key. Leave it empty in a generic template so each instance supplies its own. |
| `TURNSTILE_SECRET_KEY` | Private server-side key; never put it in Git or the client. |
| `TURNSTILE_ALLOWED_HOSTNAMES` | Comma-separated hostnames to accept during CAPTCHA verification. |
| `DARSCHYN_DOMAIN` | Actual site domain for a deployment with its own Caddy proxy. |
| `ACME_CONTACT_EMAIL` | HTTPS certificate contact email for that Caddy proxy. |
| `DARSCHYN_LOCAL_PORT` | Internal port with a shared Nginx VPS. Check the real upstream and port availability before changes. |
| `DARSCHYN_RELEASE_SHA` | Exact tested commit, normally 40 hexadecimal characters, to compare against deployment health evidence. |
| `NODE_ENV`, `HOST`, `PORT` | Node runtime and bind settings for systemd or staging. |
| `DARSCHYN_DATA_DIR` | Persistent database directory outside Git and the release. Docker uses `/app/data` on a separate volume. |

On a shared Nginx VPS, the `darschin` service should work with blank `DARSCHYN_DOMAIN` and `ACME_CONTACT_EMAIL`. Set them only for the dedicated Caddy installation. Use an isolated private environment file and backups, restrict the file to the service account (for example `chmod 600`), and keep the shared installation on its localhost-only Compose profile and existing proxy. Do not reset a live database or volume because an operator has lost access.

A credential previously exposed in Git history must still be rotated or revoked by the authorized owner. Changing HEAD or clearing a sample does not remove historical Git data or old PRs. `bun run repo:public-check` checks current tracked sensitive paths, known token patterns, private settings accidentally populated in the three templates, and tracked extension ZIPs without printing matched values. It cannot certify history, forks, old PRs, or a live server.

See the [self-hosting guide](SELF_HOSTING_OPEN_SOURCE_FA.md), [security guide](SECURITY.md), and [historical public-repository readiness record](PUBLIC_REPOSITORY_READINESS_20261101_FA.md).

# Historical plan for a full-stack DarsChin test environment on Vercel

**Review date: October 25, 2026. This is a historical plan, not confirmation that the site is ready.** Use the [current deployment guide](DEPLOYMENT.md) and [project evidence checklist](PROJECT_STATUS.md#check-current-evidence) for current operation.

## What the connected environment showed

- Vercel project: `dars-chin`, then serving Vite and HTML output.
- GitHub branches used at the time: `main` for the stable track and `develop` for Preview. Automatic deployment on push was tested.
- At the time of this review, the project had no environment variables configured and the team integrations list showed no attached database or storage.
- The browser therefore did not reach a durable backend through `/api/auth/*` or `/api/sync/*`. An HTML response from an API route is not proof of API health.
- Do not use `data/darschyn-db.json` or sample accounts from `server/db/seed.ts` as a public database.

## Architecture options considered

**Option A: Vercel UI plus separate Express with durable storage.** This was the lower-risk migration for the existing code.

1. Run Express in a separate Node.js service under HTTPS and a dedicated demo API hostname.
2. Forward Vercel `/api/*` through a controlled rewrite or proxy; preserve the browser origin and avoid unnecessary CORS.
3. Keep data separate from the repository, with backups and tested restoration.
4. Test signup, sign-in, recovery, roles, terms, planning, and synchronization with wholly synthetic data.
5. Provide error monitoring, rate limits, TLS, and rollback.

**Option B: Vercel Functions plus a managed database.**

1. Separate the Express app export from `listen` and adapt the request entry point to Functions.
2. Replace local JSON with storage that supports transactions and concurrent requests.
3. Use async storage I/O and thoroughly test auth and synchronization.
4. Manage secrets in Vercel; verify persistence and recovery after a cold start.
5. Test load and function duration limits; isolate demo from production.

Transient function `/tmp` storage is not a user database. A JSON file there provides neither durability nor consistency across concurrent requests.

## Acceptance sequence proposed at the time

| Step | Work | Acceptance |
| --- | --- | --- |
| 0 | Document scope and service state | Capabilities, pending policies, and risks are recorded in Git. |
| 1 | Secure API routing | Preview `GET /api/health` returns JSON; an invalid API route returns JSON 404. |
| 2 | Isolated durable demo storage | Synthetic records survive restart or cold start; backup and restore work. |
| 3 | Authentication and roles | Signup, sign-in, sign-out, recovery, and access controls work against the API without exposing secrets. |
| 4 | Student journey | History, offerings, search, course basket, priorities, and weekly schedules are saved. |
| 5 | Administration and import | An authorized administrator can make and review changes using synthetic records. |
| 6 | Educationalyar synchronization | Verify separately authorized real input against approved examples; failures do not corrupt existing records. |
| 7 | Security and usability | Check RTL, mobile, accessibility, 401/403/404, rate limits, backups, and rollback. |
| 8 | Production readiness | Remove fixed demo accounts; confirm privacy policy, domain, TLS, and owner sign-off. |

## Publication guardrails

- Do not describe the system as fully operational before choosing and connecting durable storage.
- Check cost and obtain a specific decision before creating a paid service, changing DNS, migrating real data, or enabling public sign-in.
- Development changes were scoped to controlled demo or preview environments. The plan did not authorize changes to `main` or the production domain.
- A green frontend build on Vercel does not replace independent `bun run verify` and `bun run smoke:api` runs.
- Record observed bugs with URL, commit, browser, reproduction steps, expected and actual behavior, and a screenshot free of sensitive data.

## Gateway experiment on the development branch

The October plan recorded an experimental `api/[...path].ts` same-origin gateway to an external Express service. This path is not present on the main revision reviewed for this translation; the description below does not assert current API routing.

- Preview used `DARSCHIN_API_ORIGIN` to route `/api/*` to an HTTPS origin such as `https://api-stage.example.org`, without a path or credentials. Public routing must not use HTTP.
- With no backend configured, the gateway intentionally returned JSON `503 API_BACKEND_NOT_CONFIGURED` rather than hiding the problem behind HTML.
- It forwarded only required headers such as Authorization, omitted Vercel protection cookies, did not follow external redirects, and did not cache responses.
- It did not create a database, start the backend, or solve persistence.
- A preview backend and variables were to be isolated from production, after access, cost, and security review.

At that checkpoint, the blocker was an isolated backend endpoint with durable storage. The next step was to connect and verify the infrastructure rather than build more screens that only appeared complete.

# DarsChin demo-only preview on GitHub Pages

**Status:** Source and workflow are available. Confirm that GitHub Pages is enabled and that a real deployment succeeded before treating these URLs as live.

## Scope and safety

The workflow deploys only the Vite frontend output from verified `main`. With `VITE_STATIC_PREVIEW=true`, the app uses hash routing, disables the real API, and serves synthetic demo responses in the browser. Do not include real student data, a database, environment files, JWT credentials, SMS integration, or the Express server. The demo admin panel uses a fictional identity and grants no actual server access.

The static preview does not offer a browser-extension ZIP. Its synthetic manual import remains available; this is not a live Me’yar integration.

- Home: `https://mohammadrezamie.github.io/DarsChin/`
- Student demo: `https://mohammadrezamie.github.io/DarsChin/#/demo/student`
- Simulated admin demo: `https://mohammadrezamie.github.io/DarsChin/#/demo/admin`
- Sample planner: `https://mohammadrezamie.github.io/DarsChin/#/demo`

## Initial setup (repository owner access required)

1. Under **Settings → Pages → Build and deployment → Source**, select **GitHub Actions**.
2. On the **Actions** tab, open **Deploy DarsChin Pages preview manually** and run it on `main`.
3. After successful deployment, check the student and simulated admin links on a mobile browser, including a direct reload. Hash routing keeps the route fragment out of the server request. A successful build alone does not establish user experience quality.
4. Dispatch again manually only when the preview needs updating. This workflow does not run on push and does not replace TypeScript, unit, security, backend, or production deployment verification.

## Local build

Run `bun install --frozen-lockfile`, then `node scripts/build-pages-preview.mjs`. Publish only the contents of `dist/`. Never upload the repository root, `data/`, `.env` files, `deploy/`, or `server/`.

## Rollback

To stop public preview hosting, disable it under **Settings → Pages**. For a source rollback, revert the relevant PR. Leave production deployment and the existing VPS connection unchanged.

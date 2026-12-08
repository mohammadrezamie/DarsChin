# Run the DarsChin quality gate without GitHub Actions

**Historical baseline:** The workflow below was exercised on October 26, 2026. Record fresh results separately for every PR and exact commit.

This route does not require GitHub Actions, a production server, real data, or cross-project services. The reference toolchain is Bun 1.4.4, Node.js 22 or later, TypeScript, Vitest, Vite, and an isolated API smoke test.

## Local commands

In a checkout of the exact SHA on Windows PowerShell, macOS, or Linux:

```sh
bun install --frozen-lockfile
bun run qa:full
```

`qa:full` runs `bun run verify` followed by `bun run smoke:api` and exits nonzero if either fails. Verification checks the locked dependencies, TypeScript, the full Vitest suite, and the production build. The test runner supplies synthetic credentials and an isolated `DARSCHYN_DATA_DIR`. The API smoke test exercises the built server with temporary data.

```sh
git rev-parse HEAD
bun --version
bun run qa:full
git status --short
```

Record the exact SHA, final result, and relevant worktree changes in the PR. Never publish credentials, JWTs, private records, environment values, temporary database files, or logs containing sensitive information. Do not accidentally commit a generated extension ZIP.

## Isolated cloud execution

A disposable Vercel Sandbox can run the same gate without connecting to production. In the 2026-10-26 trial, a plain Git clone could not access the then-private repository. The GitHub connector supplied text source files, which were checked individually using `git hash-object`; dependencies were installed with the frozen lockfile. No GitHub token or password was placed in the sandbox. Fetch and verify the current SHA in each new environment instead of reusing proof from an older deployment.

Three WOFF2 binaries were missing from that partial source transfer. Vite emitted three unresolved font warnings but exited successfully. Although the binaries were separately confirmed in GitHub, the sandbox build did not verify real-browser font loading or viewport behavior.

## Historical evidence: October 26, 2026

- The initial lint of PR #34 found two TS2339 errors in `StudentDashboard.tsx`. After correcting the list conversion, TypeScript passed.
- The initial Vitest run exposed two older CSS and registration-queue failures, along with a missing test JWT setup. After the fixes and temporary synthetic configuration, 44 files and 224 tests passed.
- The production build succeeded with the partial-transfer font warnings noted above.
- The API smoke test passed health, JSON 404, synthetic sign-in, private demand-survey access, the production reset guard, and sync persistence using temporary storage.
- The complete verification gate passed during the fixes. These are historical trial results, not final-head evidence for PR #34 or any other PR.

## Merge checks

Check the latest head against current `main`. Require the full gate, including API smoke, on that source revision and review the diff for scope and sensitive content. Record interactive and visual verification where the change warrants it, and respect applicable branch protection. Passing a gate on PR #34 does not qualify independent PRs such as #37 or #42.

A passing local gate alone does not establish production readiness, official academic data, coverage of every mobile viewport, or a resolved VPS incident.

## Hosted browser reference

The public browser authentication, multi-user demand, and static preview gates use the explicit Ubuntu 24.04 runner image and the repository's existing pinned Playwright toolchain. Pinning the image keeps an automatic upgrade of `ubuntu-latest` from changing dependency installation across these suites. The ephemeral runner setup also uses the canonical Ubuntu archive over HTTPS instead of an Azure or regional EC2 Ubuntu mirror. The setup only rewrites exact allowlisted Ubuntu archive entries, never the security archive or third-party repositories. It leaves Ubuntu's configured archive signing and other sources unchanged, and it refuses to change developer or self-hosted machines. Chromium, Firefox, WebKit and the existing desktop/mobile coverage remain unchanged where each is required. These gates use disposable application data.

When a runner is cancelled during dependency acquisition, distinguish that infrastructure result from an application test failure. Confirm the exact checkout, inspect the failing step, and retry only the affected job where possible. Do not waive a browser scenario or consider an unrun test successful.

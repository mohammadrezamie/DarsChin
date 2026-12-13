# Root-file audit

**Audited against main commit:** `6ced4ad9d50a2aea8cb02bd28b51fa2f17b1ae5c`  
**Root-level files:** 22. Directories are not counted. This inventory is a guardrail, not an instruction to move files whose consumers have not been traced.

## Approved root files

| Group | Files | Why they remain at root |
|---|---|---|
| Repository policy and entry documentation | `AGENTS.md`, `CONTRIBUTING.md`, `README.md`, `SECURITY.md`, `LICENSE` | GitHub and contributor conventions; standard repository entrypoints |
| Package and build toolchain | `package.json`, `bun.lock`, `tsconfig.json`, `vite.config.ts`, `vercel.json` | Toolchain and hosting tools expect these paths |
| Runtime entrypoints | `index.html`, `server.ts` | Vite document and Node/Express server entrypoint |
| Container and deployment configuration | `Dockerfile`, `compose.yaml`, `compose.pilot-ssh.yaml` | Standard Docker/Compose invocation paths and documented deployment |
| Local templates and repository configuration | `.dockerignore`, `.editorconfig`, `.env.example`, `.gitattributes`, `.gitignore` | Tooling reads these conventional root paths |
| App metadata — consumer not yet verified | `metadata.json` | Contains legacy DarsChin metadata and capability fields; do not rename or move until the exact consumer is identified. Brand replacement belongs to #505. |
| Legacy extension package | `darschyn-chrome-extension-v3.3.6.zip` | Tracked 139,480-byte legacy archive. `scripts/package-extension.cjs` currently writes versioned extension ZIPs to the root and `extension/README.md` describes the generated archive. Preserve until the packaging output and all distribution links are migrated together. |

## Directories

Application code stays under `src/` and `server/`; optional intake stays in `extension/`; mock portal fixtures stay in `mock-educational-system/`; static resources stay in `public/` and `assets/`; automated checks and build helpers stay in `tests/` and `scripts/`; deployment-only files stay in `deploy/`; governance and product research stay in `docs/`; agent instructions stay in `.agents/skills/`; workflows and templates stay in `.github/`.

## Rules

1. Do not add scratch scripts, exported reports, screenshots, local databases, secrets, backups, or generated bundles to the root.
2. Before moving a root file, search all code, CI, packaging, Docker, Vercel, extension, documentation and release references; update them atomically and test a clean build.
3. Keep the extension ZIP as a single versioned legacy exception for now. Do not commit additional stale ZIP versions. A future packaging migration should emit to a dedicated ignored artifact directory or GitHub Release, not silently change the current contract.
4. `metadata.json` and the old `index.html` app title still contain DarsChin-era identity. Track their brand migration in [#505](https://github.com/mohammadrezamie/DarsChin/issues/505); do not change app chrome as part of repository housekeeping.
5. The root allowlist is enforced by [`scripts/check-repo-layout.cjs`](../../scripts/check-repo-layout.cjs) and run through `bun run repo:check`. A legitimate new root file requires updating this audit and the allowlist in the same reviewed change.

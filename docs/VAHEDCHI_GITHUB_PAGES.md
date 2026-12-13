# VAHEDCHI manual GitHub Pages preview

Owner requested a GitHub-hosted live rebrand preview instead of relying on Vercel. This dedicated, manually dispatched preview branch is separate from main, the development PR and production infrastructure. It preserves OWN-PAGES-001 manual publication and synthetic-only scope.

Verified application source: 5bdc2a8a4878dd11180190a6ea5b2df4a8c74f47. All four exact-head gates completed successfully (main quality 49047686672; browser authentication 49047686733; multi-user demand 49047686645; browser preview 49047686674). The newer week-inspector candidate is excluded until its own verification is complete. Only workflow and documentation differ on this branch. Graphify d6e34d3 was consulted for Landing impact and is stale relative to main a96d28fa; inspected exact build script, flags and public assets.

The workflow checks out the pinned application SHA, enables the existing explicit static/brand/companion flags, builds only Vite assets under /DarsChin/, removes extension assets, checks the output allowlist, and uploads only dist. No server, credentials, real records or production secrets. Pages write/OIDC permissions are limited to the deployment job; repository/environment protections remain unchanged. No automatic push deployment.

Owner activation: Settings > Pages > Source: GitHub Actions, if not already selected. Actions > Deploy DarsChin Pages preview manually > Run workflow > Branch: preview/vahedchi-pages. If the existing github-pages environment restricts deployment branches, owner approval of this specific branch is required; do not remove protections. The connector does not expose Pages settings or workflow_dispatch, so this is prepared, not deployed.

After a successful run verify:
- https://mohammadrezamie.github.io/DarsChin/
- https://mohammadrezamie.github.io/DarsChin/#/demo/student
- https://mohammadrezamie.github.io/DarsChin/#/demo/admin
- https://mohammadrezamie.github.io/DarsChin/preview-version.json (exact source)
This uses the repository's existing Pages site and replaces its previous static demo if present, not the live server or Vercel. Rollback by manually dispatching the original main workflow, or disable Pages if needed. No production authorization. No live URL claimed until deployment and response verified.

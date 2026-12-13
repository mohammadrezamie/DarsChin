# VAHEDCHI professional navigation

Continuation of OWN-VAHEDCHI-AUDIENCE-DESIGN-20261213 and PR #506. Professional workflows should find destinations without decorative interaction.

The existing administration navigation gains normalized Persian/Arabic search, half-space and digit handling, and explicit aliases for common academic terms. Search only reads the already permission-filtered navigation labels, not student records, API data or unrelated user content. A single matching destination opens on Enter; ambiguous results stay visible and require an explicit choice. The toolbar opens/focuses the existing navigation search on desktop and mobile, and the existing keyboard shortcut uses the same path. Escape clears a nonempty search before the existing drawer close behavior.

Recent destinations reflect only explicit navigation actions during the current mounted workspace. They are bounded to three, deduplicated, keyed to the current user/menu in memory, and re-intersected with the current allowed list before display. No storage, telemetry, network calls or new access rules. Existing selectTab callback now also rejects destinations not in the role-filtered menu; server authorization remains authoritative. No new role or independent representative/specialist surface is claimed. This is source candidate work, not production activation.

Graphify d6e34d3fdde79d3d81d838c43605e8f4bc86c3e4 (2789 nodes, 7553 edges) is stale against main a96d28fa5028c4af9f1d9fd4783f8000f95654ba. AdminDashboard and Landing impacts inspected; exact source at f7ca1e33388a6a4767c0770dba15930c1f7c8b3f reviewed. Branch-only brand files are not graph-verified.

New unit coverage: glyph normalization, alias lookup, group order, unavailable permissions, recent ordering and scope. Existing browser gate extended with toolbar focus, alias query, keyboard selection, recent demand return and real section heading on desktop/mobile. Existing student pointer and 3D tests retained. Exact-head test results and human visual/device review pending. No new dependency, paid service, generated asset, deployment or academic-rule changes. Rollback: revert this atomic navigation milestone.

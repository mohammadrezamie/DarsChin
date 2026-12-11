# Quality-first shared application shell milestone

Owner reaffirmation December 11, 2026; no calendar deadline. IRC (https://irc.srbiau.ac.ir/#home) is a quality benchmark only, not a design or implementation source. See #423 and #150. Current browsing could not render IRC; no visual comparison is claimed.

## Candidate scope
- One permission-filtered navigation presentation model for the signed-in desktop and compact drawer, with the same labels, destinations and current-page semantics. No authorization, API, database or academic-rule changes.
- Use the compact menu through tablet widths and wide navigation at 1280px; place account actions in the drawer at compact sizes. Keep theme selection accessible. Icons communicate purpose without replacing labels.
- Close an open compact drawer on transition to the desktop breakpoint; release scroll lock, move focus to visible navigation, and handle an escaped tab focus. Maintain keyboard escape behavior.
- Make the skip link move actual focus and scroll without replacing the HashRouter fragment in the synthetic static preview. Remove unused shell props and the redundant dormant extension modal.
- No new dependencies or assets. Existing role visibility check and server/route protections remain authoritative.

## Evidence and gate
Graphify exact main/index SHA: 19df20f4e1e7734cc04c028a01047f3fa9ec38d1. graph_stats: 2,737 nodes, 7,409 edges. graphify_rank_files identified App, Navbar, ThemeContext. graphify_file_neighbors on Navbar identified seven related files and App/DashboardLayout callers. graphify_tests_for returned zero strongly linked tests; weak name matches are not coverage. Direct source review confirmed current independent navigation, breakpoint scroll lock, redundant modal/props, and skip-fragment risk. The new Vitest regression file covers model and source integration, not real browser behavior.

Before merge: full exact-candidate TypeScript, unit/integration, build, API smoke, security and browser gates. Test signed-in student and manager at 320, 390, 768, 1024, 1279, 1280 and 1440 widths; both themes, keyboard Tab/Shift+Tab/Escape, opening then resizing, focus visibility, scroll restoration, direct/HashRouter skip-link navigation, permission visibility, login and logout, extension and password dialogs. Verify no horizontal overflow, no accidental route changes, no focus behind overlays, and no new private data exposure. Record screenshots and compare with accepted baseline. No execution or visual review claimed; this is a candidate only. Rollback by reverting the candidate; no migration.

## Candidate completion: native drawer and browser regressions
The Graphify index still matches main at 19df20f4; the earlier candidate a3081ed is not indexed. Rechecked App and Navbar dependencies and exact candidate source; the drawer's manual key listener did not make background content inert. The new native dialog uses the browser modal top layer, scoped Tab wrap, explicit Escape and backdrop dismissal, synchronous closure before navigation/dialog handoff, and focus restoration to the actual desktop active link after resize. Account identity stays inside the authenticated header; no API or authorization changes. The protected skip link now focuses the workspace main rather than the wrapper before its navigation. Existing optical styling is preserved; no dependency or new asset.

Extended existing real isolated auth browser smoke to check five compact widths, active route, modal top layer, focus wrapping and resize restoration. Static preview smoke now checks keyboard skip without changing the HashRouter URL. These tests are authored, not executed here: the local environment cannot resolve github.com and Bun is unavailable. PR CI is required; additional role, theme and physical-device validation remains open. No production authorization.

# Interactive student week inspector

PR #506: extend the existing synthetic landing week from a passive heatmap to a keyboard/touch/mouse-accessible day inspector. The same canonical selected IDs drive day cells, exact class times, unit totals, conflict pairs and VACHI's day-specific cue. Selecting a day never edits the plan. Closing restores the prior mascot cue; a plan edit closes day review and uses the existing plan reaction. The normal studio link and explicit handoff remain unchanged. No academic eligibility or official enrollment claim, new data source, persistence, tracking, paid dependency or generated image.

The visual design highlights the selected column, shows the exact times with text rather than color alone, and uses bounded optional motion with reduced-motion and forced-colors treatment. Administrative workspaces are untouched. Day buttons are native, with pressed state and a labeled detail region. The existing passive rendering remains available to other callers.

Graphify d6e34d3fdde79d3d81d838c43605e8f4bc86c3e4 (2789 nodes, 7553 edges) is stale against main a96d28fa5028c4af9f1d9fd4783f8000f95654ba. Landing impact inspected and branch source at 5bdc2a8a4878dd11180190a6ea5b2df4a8c74f47 reviewed directly. New fixture model and component are not graph-verified.

Acceptance: exhaustive 256 synthetic subsets preserve units, courses, conflicts and cell bounds; targeted partial overlap and empty-day checks; static markup; desktop/mobile browser opens conflicted and empty day, verifies real VACHI cue and unchanged selection, and closes the inspector. Existing studio, role and motion gates retained. Exact-head tests and visual review pending. Rollback: revert this atomic feature batch.

# Selective reconciliation: ambiguous saved groups and the redesigned student workflow

## Source and boundary

Source PR #469 exact head 754f500ee1759296ace038693850c9ec5b8778bf was 35 commits behind main and contains twelve paths. It was not merged wholesale. Current VAHEDCHI successor base: fbae59ea8ec7b103900900fa2a4ec607d2ebafbd, which passed five exact-head gates: quality 1,835 tests / 244 files, auth, multi-user demand, study, and all four browser jobs. Candidate created from that base requires its own gates.

Graphify index 6ced4ad9 matches main (2,853 nodes, 7,668 edges, 159 communities). StudentDashboard, CourseRegistrationFlow, RegistrationLaunchpad, student-flow-stage, registration-queue and the linked queue/progress/teacher tests were inspected. Graphify impact was verified against exact source; it does not replace source or runtime evidence.

## Semantic reconciliation

- The current teacher comparison, search, per-course filters, exam/class review, and its actions remain intact.
- selectedGroupsByCourse de-duplicates repeated IDs. Only one distinct saved group can count as a primary. The queue emits an explicit ambiguous step with no code, offering ID or group code when multiple distinct groups exist.
- Progress marks for ambiguous courses are invalidated and cannot be restored by an unrelated missing-offering report. Exact marks for unrelated temporarily unverified courses remain preserved.
- The student can jump from the manual queue to the affected course's teacher step. Keyboard activation returns focus to that exact course after the guided stage transition.
- Explicit primary repair validates the unique eligible evaluation row, removes every known saved group for that course from the selected list, and retains displaced groups as ordered fallbacks. Other course choices and unknown IDs remain untouched.
- A full schedule proposal retains every displaced saved group in that course's fallback priorities. Reordering alternatives refuses to guess while the saved primary is ambiguous.
- The weekly review retains all selected groups, updates its explanatory copy, and warns when one course has multiple saved groups. It remains read-only.

The later partial eligibility-report and quick-copy state from the VAHEDCHI successor is preserved; #469's older queue implementation is not copied over it.

## Study and verification

Mandatory skills applied: .agents/skills/vahedchi-quality-engineering/SKILL.md, .agents/skills/vahedchi-secure-engineering/SKILL.md, .agents/skills/darschin-quality-gate/SKILL.md, .agents/skills/darschin-security-review/SKILL.md, .agents/skills/frontend-design/SKILL.md, .agents/skills/vahedchi-product-design/SKILL.md, .agents/skills/vahedchi-modern-web/SKILL.md, .agents/skills/vahedchi-web-interface-audit/SKILL.md, .agents/skills/vahedchi-visual-qa/SKILL.md, .agents/skills/darschin-visual-design/SKILL.md, .agents/skills/darschin-mobile-accessibility/SKILL.md, .agents/skills/darschin-browser-qa/SKILL.md, and .agents/skills/international-typography/SKILL.md. Lessons applied: fail closed on ambiguous identities, preserve server-side authorization, use exact-SHA gates, keep real registration manual, maintain keyboard focus, 44px controls, Persian RTL and responsive reflow, and retain loading/partial-report semantics.

Graphify exact source/test edges informed the impacted test set. Added queue permutation/duplicate-ID tests, progress invalidation tests, teacher-card/repair tests, and a real isolated browser route for keyboard repair, fallback retention, reload, and eight viewport widths. No new dependencies, API routes, roles, permissions, academic rules, live records, or production writes. No source credentials or private data.

## Remaining acceptance

- Run all five gates on the new exact head, including four browser jobs.
- Inspect actual screenshots and keyboard flow in the resulting artifacts; human visual approval remains separate.
- Keep #469 open until this successor passes exact-head gates and review; no merge or production deployment is authorized by this change.
- The weekly view is intentionally a read-only display of all saved groups, not a claim that one has been confirmed as the primary.

# Active work register — December 13, 2026

This is a triage snapshot, not completion evidence. At inspection: 27 open PRs and 36 open issues (63 combined). Recheck current GitHub state before each change.

| Workstream | Canonical tracker | Overlapping or related |
| --- | --- | --- |
| Commercial redesign, approved identity | #505, PR #506 | #481, #423, #421, #294, #142, #31, #26; PR #482, #475–#478, #503 |
| Repository learning and hygiene | This governance change | #137, #503 |
| Academic correctness and registration | #152, #153, #141, #433 | #32, #502, #501; PR #469, #163, #145 |
| Department tools and demand | #154, #418, #287, #30, #138 | PR #417, #416, #414, #289, #286 |
| Security and real-use blockers | #4, #155, #157, #484 | #40, #33, #16, #2; PR #164, #147, #146 |
| Persistence | #431 | PR #432 |
| Stable release | #150, #151, #156, #158, #159, #160, #11 | #24, #23; PR #162, #161, #149, #148 |
| Dependency updates | PR #333, #165, #100 | independent compatibility review |

Keep security and unfinished release blockers open. Older UX PRs #475–#478 were explicitly consolidated by #482 (its description identifies them), but their heads diverge from #506, so a separate diff audit is required before claiming all behavior preserved. Do not merge overlapping branches independently. Close duplicate implementation PRs only when their unique work is preserved and successor is linked; preserve branch refs and history. No issue is completed solely by a draft. Current design is owner-rejected and remains draft. Legacy Persian issue titles are historical; new metadata is English.

## Triage method

- One active PR per overlapping milestone. Label/organize and link canonical tracker. Keep separate security/academic work until its review.
- Review actual branch diff and CI; close superseded work with a reason and durable successor link, not delete history.
- Update this register after triage, maintain docs catalog, audit stale branch references before deletion. No forced history rewrite, no deployment.

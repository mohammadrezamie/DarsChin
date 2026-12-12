# Historical Educationalyar registration launchpad: quick copy and corequisite order

**Historical implementation status:** The initial version was committed to `main`. Browser and API acceptance, and the conformity of the rules with official regulations, were still unverified at this checkpoint. This record describes Educationalyar, not a verified integration with Me'yar. Use the configured provider name and URL in current workflows. Me'yar is the chosen successor; neither direct connectivity nor automatic registration is verified. See the [current documentation guide](START_HERE.md) and [readiness issue #159](https://github.com/mohammadrezamie/DarsChin/issues/159) for active evidence.

## Problem and intended workflow

Class groups can fill shortly after registration opens. An undergraduate electrical engineering student at the Science and Research Branch should be able to select courses and groups beforehand, put them in the preferred order, and copy a course code or separate group code into Educationalyar with one action during registration. Students can mark completed entries on a personal checklist and move to the next item.

The initial quick-registration tab was added to `/dashboard` and the student demo at `/demo/student`. It did not connect to Educationalyar or enroll students automatically. Marking a course registered was a manual checkbox saved in `sessionStorage` for the lifetime of that browser tab, not proof of acceptance by Educationalyar.

## Preserve personal priorities and enforce corequisite order

The test fixture assigns General Mathematics II as a corequisite of Differential Equations. **This is synthetic pilot data for testing the UI and logic, not an approved university rule.**

- If General Mathematics II was previously passed, no same-term reordering is required for it.
- If it was not passed but is already in this plan, General Mathematics II precedes Differential Equations in the operational queue, even when the student prefers the opposite order.
- If it was neither passed nor selected, show a warning. Do not present Differential Equations as ready to register.
- A `FAILED` or `ABSENT` attempt, or an imported grade below 10, is not a pass in this historical fixture and ruleset.
- A prerequisite is different from a corequisite. Moving a prerequisite ahead in the same term does not establish that it was passed in a previous term. Ask the student to review the applicable academic rules when the needed pass is missing.
- For `AND`, honor the order of all required corequisites. For `OR`, one valid option is enough; ambiguous choices get a warning rather than automatically adding every alternative.
- Do not label a dependency cycle or incomplete rule as a safe order.
- Scope rules to the exact campus, degree, major, entry cohort, curriculum and relevant track condition. Do not apply a rule from another context or infer a rule from the course title.

### Personal priority and operational order are separate

The student's preferred order stays saved in their plan. A stable dependency sort derives the order for manual registration. It must not silently change either the student's priority or the curriculum version.

Copying the next code must not advance a dependent item until it is ready and the relevant earlier items have been marked in the manual checklist. The dependent item's copy and manual confirmation stay unavailable until its required corequisite is marked.

## Codes and copying

- **Course code:** Prefer the raw code attached to the offering. If only a catalog code exists, label it as needing verification against Educationalyar.
- **Group code:** Display and copy separately. The platform may use different search fields; do not build a synthetic combined code.
- Confirm successful copying on the same screen. The first implementation attempted a browser fallback where the Clipboard API was unavailable on a VPS without HTTPS. Report a failed copy plainly.
- Show other groups as possible alternatives. Copying their codes does not reserve a place, secure an instructor, or register the student.
- Verify the relevant listing and available places in Educationalyar at the time of registration. Imported information may be stale.

## Technical map recorded at the checkpoint

| Path | Role |
| --- | --- |
| `src/domain/registration-queue.ts` | Independent, testable order for corequisites and prerequisites, with cycle and OR warnings. |
| `src/components/RegistrationLaunchpad.tsx` | Persian RTL queue, separate course/group copy, next-item action and manual marking. |
| `src/components/StudentDashboard.tsx` | `registration` tab tied to saved priorities and the exact student curriculum. |
| `src/domain/eligibility-engine.ts` | Makes an available `rawCourseCode` visible without claiming it is an officially verified code. |
| `server/schemas/student.ts` | Accepts the ordered `coursePriorities` array and the older numeric-rank object. |
| `src/demo/mock-api.ts` | Synthetic General Mathematics II and Differential Equations fixture, without changing official rules. |
| `tests/registration-queue.test.ts` | Order, pass, failure, missing corequisite, OR, cycle, scope and source-code cases. |
| `tests/demo-registration-queue.test.ts` | Demo curriculum, transcript and ordering. |
| `tests/student-plan-priorities.test.ts` | Server persistence of new and legacy manual-order formats. |
| `tests/registration-quick-ui.test.tsx` | One-touch copy and manual-only warning in the RTL UI. |

## Historical acceptance plan

1. In the student demo, add the sample General Mathematics II and Differential Equations offerings. Give Differential Equations a higher personal priority in My Plan.
2. Open Quick Registration. The effective queue should put General Mathematics II first. Identify `DEMO-109` explicitly as synthetic. Copy its code, mark it, and verify that copying Differential Equations becomes available.
3. Mark General Mathematics II as passed in the transcript and reopen the tab. The forced order should no longer apply. Exercise a failed attempt, a missing corequisite, OR, and a dependency cycle in unit tests.
4. Change the personal priority and reload. The same preference should return from the server or, in the demo, the same browser's storage.
5. Check day and night themes at widths 320, 375, 390, 430 and 768 px. Keep codes LTR and Persian explanations RTL. Verify touch targets and readable copy feedback.

## Limitations and next decisions at the checkpoint

- **Academic rules:** An academic administrator or product owner must verify the rule in each curriculum version, track and cohort. Do not assume a corequisite is uniform across campuses.
- **Next work:** User-ordered alternative groups, a compact printable fallback for slow connections, offering-code history and last-updated information, plus practical browser/VPS QA.
- **Security boundary:** No Educationalyar password, login access or session is required. Automatic submission and bypassing registration controls are not part of this feature.

**Historical release gate:** `bun run lint && bun run test && bun run build` and the browser scenarios on the exact latest SHA. A committed file or `READY` deployment is not proof of a successful test.

### Checklist recovery when a group is missing from analysis

A verified but incomplete report cannot clear the exact checklist mark for a
group that is still in the saved plan and current course selection. Its row
and mark are not shown until the group appears with the same code. A known
replacement, code change, deselected course or removed group invalidates the
old mark. Plan saves and failed or pending analysis do not rewrite checklist
progress. Marks remain local to the current account, term, chart and tab;
this does not save to the plan or confirm enrollment in Me'yar.

# Ambiguous saved primary group recovery

## Problem

Legacy student plans can contain two or more distinct selected offering IDs for the same course. The previous UI and queue used the first matching evaluation row, which made the apparent primary depend on array or report order. That could display the wrong instructor, group number, and registration code, inflate readiness, or attach a manual completion mark to a group the student had not confirmed.

## Required behavior

- Group saved selections by course using distinct offering IDs. Repeated copies of the same offering ID are not ambiguity.
- A course with more than one distinct saved group has no confirmed primary. Do not infer one from selection order, evaluation order, fallback priority order, or the first API row.
- The student teacher step must identify the ambiguous course and allow an explicit, currently eligible primary selection. Previously saved groups are visibly identified so the student can make an informed choice.
- The manual Me'yar queue must not display an instructor, group number, or registration code for the ambiguous row. Disable copy and manual completion for that row; its stale progress tokens must not count or survive reconciliation.
- Keep dependent corequisite steps locked until the exact selected group is confirmed and marked. Independent courses remain usable.
- An explicit repair replaces all known selected groups for that course with the chosen group, retains displaced groups as ordered fallbacks, and leaves unrelated groups, wishlist, and course priority untouched.
- Applying a suggested schedule must retain every displaced known group as a fallback. Reordering fallbacks must refuse to proceed while the primary is ambiguous.
- The weekly timetable remains read-only, displays all saved groups, and explains that a primary must be chosen in the teacher step.

## Boundaries

This work does not change academic regulations, eligibility outcomes, prerequisites, corequisites, credit limits, course availability, official registration, Me'yar connectivity, API authorization, persistent storage contracts, or production data. A manual checkbox is still only a local checklist, never proof of university enrollment. No live student account or university credential is used.

## Verification plan

- Domain tests: order-independent ambiguity, duplicate-ID normalization, exact primary coverage, safe explicit repair, fallback preservation, and stale progress-token removal.
- Component tests: no guessed group details, no quick-copy or checklist for the ambiguous row, accessible return to teacher selection, and visible previously saved groups.
- Isolated browser journey: synthetic legacy plan, no mutation before explicit repair, reload persistence, keyboard navigation, preservation of unrelated courses and fallbacks, and responsive light/dark layouts.
- Exact candidate SHA must pass frozen install, documentation/public-source checks, TypeScript, full Vitest, production build, isolated API smoke, and all required browser/security gates. A parent or historical PR result is not evidence for the current candidate.
- Human review and owner visual acceptance remain separate. No main merge or production deployment is authorized by this document.

## Provenance

Rebuilt against `main` at `6ced4ad9d50a2aea8cb02bd28b51fa2f17b1ae5c`, matching the Graphify index. The earlier draft #469 is retained as historical evidence but was 35 commits behind this baseline and is not merged wholesale. Graphify findings and linked tests were confirmed against current GitHub source. The Graphify automated review quota was exhausted during this work; no Graphify PR review result is claimed.

## Narrow-viewport qualification recovery — December 13, 2026

The exact prior safety-only head `f5244b7e` (browser run 49101470487, job 151040327483) failed mobile WebKit at 320 CSS pixels after explicit repair: document width 342px. Independent diagnostics found a native criterion select whose label had 270px client width and 317px scroll width, and the demo reset button at x=-40. Local peer evidence for the two fixes was positive, but not exact successor CI. Both causes are corrected in this batch: a min-width-zero responsive grid with a width-constrained native select, and a wrapping ordinary demo toolbar. Product compact management disclosure is unchanged. No global overflow masking, removed controls, academic rule, storage or permission change. The existing reflow matrix remains; browser checks now also require both controls to lie inside the viewport in light/dark at 320px, both criteria to be selectable, reset cancellation to succeed and the exact saved plan to remain unchanged. Graphify index 6ced4ad9 matched current main; SmartScheduleBuilder links to smart-schedule, student-flow-stage and UI tests, DemoWorkspace links to demo provider, theme, feedback and synthetic routes. Exact source was checked on both branches. New exact-head CI and human review required; no physical-device claim or production authorization.

## Safety parity with the product candidate

The safety-only lane at 48d700cd differs from the product lane at efc43fd1 in three material domain behaviors. Reuse its exact reviewed student-flow-stage, registration-queue and registration-progress blobs: duplicate candidate evaluation IDs refuse explicit repair; ambiguous corequisites are not ready; known ambiguous-course marks cannot be restored by a temporary report gap, while unrelated unknown marks remain preserved. The quick-copy summary receives the ambiguity count, preserving independent actionable courses. The original safety-only tests remain and add the product regression cases. Its existing teacher navigation UI is retained rather than copying the full commercial shell. Quality run 49105666377 failed an obsolete source guard for the former nonwrapping toolbar; now checks the width-bounded wrapping container. This is a staged safety parity candidate, not an authorization to merge or publish. Graphify 6ced4ad9 matched current main; exact three domain blobs and Launchpad dependencies/linked tests compared. Human and exact-head review remain required.

The first narrow-control successor passed the previously failing WebKit mobile job on both lanes (49105648653 / 151053529012, 49105666437 / 151053583589). A newly added dark-control assertion failed in Chromium (product desktop/mobile and safety desktop). Artifact 16673125317 was inspected; the generic failure screenshot captured the outer test page rather than the isolated repair page, so it does not identify the offending control. The new probe uses the real accessible theme selector, waits for committed theme and painted layout, asserts the same viewport/width bounds, and records the exact control name, geometry, document width, theme and isolated screenshot on failure. No control is hidden and no tolerance is increased. The current peer source-guard fixes are preserved as the first parent; no duplicated test-guard changes. New exact-head CI remains required.

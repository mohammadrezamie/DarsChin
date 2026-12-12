# Manual registration queue: clear priorities and no assumptions

Owner decision [OWN-028](OWNER_DECISIONS_FA.md), October 25, 2026.

Each row must show the rank, **course name**, **instructor name**, **class day and time**, and **group number** in full without opening details. The registration code is available in the copy button and the details. Do not truncate names. At 320–430 px, allow text and the action row to wrap and maintain suitable touch targets.

The manual queue documented for Educationalyar only prioritizes and copies codes; it does not register courses. Students may mark a row after registering it themselves, and the marker is local display state only. Synthetic demo credentials and codes are not valid in Educationalyar. Keep corequisite dependencies and important warnings available in the details, and preserve the engine's dependency order.

UI: `src/components/RegistrationLaunchpad.tsx`. Server-rendered UI coverage: `tests/registration-quick-ui.test.tsx`. **Historical status:** Draft [#37](https://github.com/mohammadrezamie/DarsChin/pull/37); execution and browser review still required local verification at the time.

## Registration marking safety: November 1, 2026

- A student's manual registered mark applies only to the same selected group, keyed by offering identifier, group number, and the current real or displayed code. It is not confirmation from Educationalyar.
- The previous `courseId`-only marker could wrongly mark a replacement group and cause the next-copy action to skip it. The versioned `v2` marker uses course, offering, group, and code.
- Old course-name or course-only markers are not trusted automatically. After successful loading of records and rules for the same account, term, and chart, and confirmation of the actual group list, remove markers for replaced or removed groups from that tab. A transient empty list while loading must not clear valid marks. Returning to a prior group must not revive its old marker.
- Priority order and corequisite dependency enforcement are separate. A rank change alone does not remove a marker for an unchanged group. A corequisite ordering lock is lifted only by a valid marker for that same group.
- Progress uses this browser tab's `sessionStorage`; it does not register courses, synchronize devices, or represent official university status. Users may need to reconfirm previously marked groups once.
- Coverage: `tests/registration-progress.test.ts` and `tests/registration-quick-ui.test.tsx`. Live phone and Educationalyar checks were still outstanding at the time.

## Isolate unresolved corequisite chains

A circular corequisite chain must not disable manual quick copy for unrelated, otherwise eligible courses. The queue still flags that it contains an unresolved rule and keeps both the cycle and all courses that depend on it unavailable for quick copy. This does not change eligibility, waive dependencies, or submit registration.

## Unsafe or unreadable saved rule structures

Registration quick copy checks the entire structure of each applicable saved prerequisite or corequisite before interpreting it. If the expression is unreadable, the affected row shows that the rule needs review and remains locked. A readable branch of a malformed OR expression does not grant readiness. Unrelated eligible rows remain usable, and there is no change to academic eligibility, the selected groups, or university registration.

### Unverified exam times

The planner counts only confirmed class and exam overlaps as conflicts. Same-day exam pairs with an unverified time have a separate review notice, count and course-level hint. This distinction does not change server save rules or the dates exported to calendars.

### Partial timetable coverage

If a successful analysis omits a saved offering, the timetable and its print view disclose the incomplete coverage, including alongside the calendar download button. Known groups and conflicts remain visible, but an incomplete result does not certify conflict-free scheduling or remaining credit capacity. No saved selection is removed or rewritten by this warning.


### Retry incomplete registration coverage

If a successful eligibility analysis omits one or more saved groups, the registration queue says its coverage is incomplete, including when it cannot show any rows. It does not instruct a student to reselect a group they already saved or claim the displayed rows complete the plan. Known eligible rows remain available under the same copy checks. The retry requests a fresh eligibility analysis for the existing saved selections without issuing a plan, priority, or registration write. An omitted group stays hidden until its current result is verified, and its exact tab-local mark is not lost during the retry. This is not official registration or a change to any eligibility rule.

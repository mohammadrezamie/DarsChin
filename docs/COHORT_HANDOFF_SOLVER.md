# Exam-complete cohort proposal contract

The ordinary `solveCohortPattern` is an exploratory timetable tool. It may return a lower-gap proposal with incomplete exam data, clearly flagged as incomplete. This behavior and its objective are unchanged.

`solveExamCompleteCohortPattern` is the opt-in search for callers that require complete exam information before preparing a handoff. It uses the same validation, conflict rules, ordering objective and node budget. A group is eligible if the supplied catalog explicitly marks the exam not required or provides a valid date, start and end. Unknown dates and missing ends are not inferred. A locked group is not substituted. Invalid allowed input still takes precedence over an infeasibility result.

`impossible` means no result meets this search policy in the supplied eligible groups, not that no class schedule exists. A caller may use the exploratory search to display unconfirmed alternatives, but it must not present them as ready. `undetermined` and `approximate` retain their existing bounded-search meanings.

This contract does not authenticate the catalog, validate shared capacity, publish packages, or register students. It is not connected to a manager screen or an API in this change. A future adapter must scope and verify its own catalog and confirmed residual capacity, then recheck quotas and permissions before any handoff. The official registration system remains authoritative.

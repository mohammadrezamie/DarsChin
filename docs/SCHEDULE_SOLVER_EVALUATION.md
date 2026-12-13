# Independent schedule solver reference

Related [#433](https://github.com/mohammadrezamie/DarsChin/issues/433), #423, #421 and #153. Graphify index and GitHub main both at `516c0298d40cdd2c8964125f1dbfc46a0e139127`. Direct source: `src/domain/smart-schedule.ts` uses bounded beam search, default 180 states, maximum 400, stable group ordering, and marks approximate when states are pruned. Graphify lists seven related files and three linked tests (smart-schedule-core, student-schedule-collisions-api, smart-schedule-ui). The server's eligibility and conflict checks remain authoritative.

This test-only slice adds an independent exhaustive Cartesian-product oracle with numeric minute intervals, complete per-course selection, day cap, independently recomputed same-day gaps, and teacher rank. It covers 64 deterministic fixture seeds, three day caps and both current objective functions (384 comparisons, up to 81 combinations per comparison), plus a deterministic counterexample where a beam of width one can miss valid solutions. The test compares objective vectors rather than arbitrarily preferring one equivalent tie. It checks every returned schedule is one of the independently feasible combinations. It does not import the production conflict parser or implement the production pruning logic.

Scope: synthetic eligible single-session classes with known times only; no verified exam windows, retained offerings, credits or ambiguous data. Existing tests for those remain in place. The oracle is not a full replacement solver. No new runtime dependency or behavior change; execution against current checkout is required before claiming passing parity. A local Git clone is unavailable in this environment (DNS resolution failed); do not claim local Vitest execution.

## Independent mixed-calendar and retained-group oracle

The mixed-exam oracle exercises the current scheduler against a separate
numeric fixture model. It enumerates up to 27 combinations per case
without importing the production date parser, conflict helpers, or search
code other than the public solver entry point. The fixture encoder alone
uses a fixed pair of Gregorian and Jalali representations for each of
two dates. This avoids testing the parser with itself.

The matrix compares 64 seeds across three wishlist-day caps, two ranking
objectives, and two academic credit ceilings (768 comparisons), with nine
explicit boundary tests. It checks the feasibility and objective vectors
of the displayed top three, attendance versus whole-plan days, retained
rows and replaceable wishlist sections, confirmed credits and extra-credit
rows, and exactly which same-day exam pairs still require human review.
Unknown saved IDs, conflicting retained groups, and inconsistent credit
facts are tested separately. The fixtures do not authorize any course
selection or assert an institution's eligibility policy.

Graphify on baseline `18b033300d9587c711192d1ea6f9fbd9511e678e` located
`suggestSmartSchedules` at `src/domain/smart-schedule.ts:90`. The promoted
graph and GitHub baseline matched; this test-only change does not modify
the runtime solver, parser, API, or dependencies.

Next: define a portable constraint contract and compare TypeScript
branch-and-bound and Python OR-Tools CP-SAT with identical fixtures,
measuring objective quality, latency, memory and timeout handling. A
pruned empty result is not proof of infeasibility. No migration or
deployment until evidence supports an ADR.

## Bounded frontier retention without changing the solver

The current beam still uses the existing objectives, candidate order and
width. It no longer retains an entire intermediate layer just to discard
everything outside the best configured width. A bounded heap keeps the
same prefix a stable full sort would choose, including insertion order
when all rank fields compare equal. A layer that never exceeds the limit
is sorted directly. A layer that discards any valid candidate still marks
the result approximate.

This changes memory and ranking work, not the set of constraints or the
promise of optimality. Selected groups, retained groups, warnings, credit
checks, and the final server validation are unchanged. The frontier test
compares its output with ordinary stable sort across weighted and
lexicographic ranks, complete ties, and capacities from zero to 400.

## Bounded recovery after an empty, pruned search

With four synthetic courses on one day, a default-width search can retain
only the preferred early groups, all of which overlap the last mandatory
course. Increasing the width would not always recover the one compatible
group. The result is correctly marked approximate; an empty approximate
result never proves infeasibility.

The default search now tries for one feasible witness only if its beam was
pruned and came back empty. It leaves successful beam rankings alone. The
fallback is deterministic, uses the same verified class rows and confirmed
conflict predicate, and is limited to 16 courses, 480 candidate groups, and
12,000 visits or comparisons. A branch without a compatible group for a
mandatory course cannot produce a witness. Passing that local check is not
proof that a complete plan exists. A found witness or an empty result
remains approximate. Explicit beam-width experiments are unchanged.

The fallback cannot widen the attendance cap, infer eligibility, waive a
confirmed conflict or credit block, remove a retained group, or save a plan.
Exam uncertainty is still shown before confirmation, and the server still
validates a requested save. Cover the false-empty case under both scoring
objectives, known and incomplete mixed-calendar exams, retained groups,
credit limits, and bounded failure. The evidence is synthetic, not a claim
of optimality or of official enrollment.

# Demand workspace isolation across requests, surveys, and accounts

**Original delivery: October 26, 2026.** This is a DarsChin-only record for the student and manager demand workspaces. Neither private student information nor a manager report may carry over to a different context, or be replaced by an old response. The test evidence below is historical.

## Original failures

1. An old survey-list response could arrive after a newer request and restore stale choices or reports.
2. Switching surveys could leave the previous student's choices or manager statistics visible while the next response was pending.
3. Changing the chart could make prerequisite relationships from the previous chart look valid.
4. Cleanup in `useEffect` happens after the initial render. A change of role, user ID, permissions, or manager scope must reset the workspace before that context's first render.
5. The term and chart selected after a role reset must be based on the new response, not an earlier refresh closure.

## Client isolation contract

- `createRequestEpoch()` makes older refreshes invalid when a new one starts or the component unmounts.
- On survey change, check `demandDetailKey(role, surveyId, revision)` during render as well as running effect cleanup. Show the report, course choices, student number, and self-reported final-term status only when the settled key matches and the detail is `ready`. Otherwise show loading or error, with the form disabled.
- A failed detail load has an `error` state and retry. Do not allow submission without a successful current detail load.
- Accept chart conditions only when the loaded chart matches the required chart. For refreshes of the same chart, use `loadedChartRevision` too; an equal ID alone cannot validate a stale revision. Until the refresh completes, indicate that the relationships have not loaded.
- Key the inner `DemandWorkspace` by role, user ID, roles, permissions, and `demandScopes`. The remount separates identities before rendering. It does not replace server authorization.
- Changing role clears the draft, student number, final-term flag, old report, and old chart. Use `refresh(true)` to determine the default chart and term from new data. Do not change university policy or server permissions.

## Validate responses and invalidate stale operations

HTTP success does not prove a response belongs to the current context. Before showing a GET response or accepting a PUT result, `isDemandResponseForContext` verifies `userId`, `surveyId`, `studentNumber`, declared final-term status, and that `courseIds` are unique and belong to that form. `null` is valid only for the authenticated user and a valid form. No university rule is encoded here.

Allow `submit` only for an `OPEN` survey with current details and no concurrent save. Record its request generation and detail key; drop late success and data for another form. Unmount invalidates the save generation. A mismatch displays a readable error, requires a fresh load, and never shows alleged private data from another survey.

Invalidate the report and detail key, save confirmation, and CSV export generation synchronously before awaiting a list refresh. If the list request fails, previously loaded responses remain non-editable and cannot be submitted. The eleventh asynchronous-race test checks invalidation before network activity.

Private row-level CSV export requires a successfully loaded report and server permission. A late export after the survey, account, or access scope changes creates neither a `Blob` nor a download. Delay releasing the `Blob URL` briefly so browsers such as Safari can start a valid download. These UI safeguards do not replace server authorization.

Implementation references: `src/utils/demand-response-context.ts`, `src/components/DemandWorkspace.tsx`, `tests/demand-response-context.test.ts`, and `tests/demand-workspace-races.test.ts`.

## Manual acceptance with synthetic data

1. In the student demo, open a survey with an answer and switch immediately to another. The old answer must not appear or remain actionable as the new response while the request is pending.
2. Switch between two manager reports quickly. Old charts and counts must not appear under the new survey.
3. Switch between manager and student roles and different test identities. Earlier surveys, student number, selections, and statistics must not render under the new identity even briefly.
4. Disconnect during refresh. Show retry or error; never re-enable saving old survey data.

## Historical QA evidence

- The first scoped run used the exact GitHub source in an isolated Vercel Sandbox. `tests/demand-workspace-races.test.ts` passed 10/10 tests (six initial, two covering identity/default reset, and two covering the render-time key). The run exercised `isCurrentDemandDetail` for changes in survey, role, and revision, and the error path. TypeScript `transpileModule` found no TSX syntax errors; it did not substitute for full `tsc` or browser interaction.
- Later scoped evidence reported 19/19 Vitest tests and strict TypeScript for helpers and types. Files matched GitHub blobs using `git hash-object`. The original record does not reconcile the reported total with its earlier breakdown. Scoped verification alone did not establish full-app QA, browser behavior, a merge, or deployment. Preview publishing reached a Vercel quota.
- A separate complete gate matched all 286 Git blobs at base `707fc8368a4bbc70a7db1e80d4155b030b5fd8f7` using `git hash-object`. The first run exposed missing React types in `package.json` and `bun.lock`, with three `AppErrorBoundary` TypeScript errors and one constructor-related test error. After pinning `@types/react@19.3.0` and `@types/react-dom@19.3.0`, `bun run qa:full` exited 0 with 278/278 tests in 50 files, TypeScript, extension/frontend/Express builds, and synthetic API smoke. Uploaded package and lockfile hashes matched the versions tested. This does not establish a successful production CI run or deployment.
- After that gate, headless Chromium and Playwright tested the real `dist` pages with synthetic data in the same isolated Sandbox. Via `/demo/admin`, a manager opened a draft and switched surveys; via `/demo/student`, the demand button became enabled and its form opened. Both workspaces had no horizontal overflow or `pageerror` at 320, 360, 390, 430, 768, and 1440 px.

Full acceptance still requires the exact source gate, rapid role switches in a browser, offline/error recovery, and valid chart/term updates in an authorized environment. The historical tests did not submit with real accounts, use the university network, test Safari on iPhone, conduct penetration testing, or verify operational database permissions. No live data, VPS, deployment, or other repository was changed.

## Manager cohort comparison recovery

The comparison and multi-cohort preparation pane require a complete, internally coherent cohort preview before exposing chart choices. An invalid successful response is an error, not an empty catalog. The retry requests the current preview only; it does not save a plan or create forms. Cohort and chart identities, declared counts, and course options must agree. These client checks do not replace the server's manager scope and publication checks.

## Chart editor read recovery

The curriculum editor keeps the selected chart ID when a detail request fails. It shows a read-only retry instead of losing the selection or showing another chart. While loading, the details and their edit/publish actions are unavailable. A successful body must identify the selected chart and contain its courses and prerequisite/corequisite collections; stale results from a previous selection remain ignored. Retrying GET does not replay a course, rule, or publication write.

### Adding a course while switching charts

A course assignment is submitted once per chart while the request is pending. A response for the earlier selection cannot clear the new chart's course or semester fields or show a stale error. If the manager returns to the original chart, a successful save refreshes its detail without replacing newer input. A failed or uncertain save is not retried automatically.

### Removing a course while switching charts

A confirmed removal targets the chart and assignment selected at submission. Its response must not close the rule editor or show an error in a later selection, even if both charts contain the same course. If the original chart is still selected, successful removal refreshes its details. An unconfirmed result is never retried automatically.

### Cloning while viewing a different chart

A confirmed clone opens automatically only if the originating chart selection has not changed. Otherwise the independent draft appears in the list with an explicit open action; the current chart and unsaved form remain untouched. Late failures cannot display in an unrelated chart, and an uncertain result is not replayed.

### Confirming chart activation after navigation

Only a confirmed response that identifies the submitted chart as active updates the chart list. If the manager has moved to another chart, the success notice names the activated chart separately; it never appears as the new chart's publication status. The selected chart and its unsaved fields remain unchanged, and an uncertain result is not replayed.

### Verify individual survey status after a write

Opening, closing or archiving a standalone form sends one mutation. The manager sees a confirmation only when a fresh scoped list includes exactly that managed form with the requested state. If the acknowledgment is lost and the list is unavailable, the old form is non-actionable and Refresh checks status without repeating the mutation. A different observed status is presented as unconfirmed, not as success.

### Verify the draft save receipt before clearing the editor

A successful HTTP response is not enough to dismiss a draft editor. The receipt must name the same draft and chart and match the submitted fields, question definitions, course thresholds and exact effective response window. An incomplete or different receipt leaves edits intact and does not enable publication or replay the save.

### Verify the student response receipt before replacing form values

A receipt can identify the correct student and survey but describe an older response. Confirm the submitted student number, graduation status, requested courses and validated answers before replacing the current values or reporting success. Accept the API's canonical digits for a localized student number. A mismatched receipt leaves the current edits intact and does not replay the write.

### Confirm a newly created standalone draft before resetting the form

Creating an independent survey sends one POST. A receipt must identify a new, ungrouped draft and match the submitted scope, questions, response window and course thresholds. A fresh scoped list must contain exactly that confirmed draft before the editor selects it or clears the current course choices. An unconfirmed result preserves the form. Refresh is a read-only check, not another creation attempt.

### Verify multi-cohort group status from a separate read

Send one lifecycle write for the selected saved group. Then fetch that group again and verify the same unique cohort and form IDs, with a coherent status across all forms. A write acknowledgement does not prove publication or closure. A failed or inconsistent read hides lifecycle controls and offers a read-only retry; it never replays the write. If the read confirms a different state, show that state rather than a success notice.

### Confirm the saved plan is linked to the newly materialized group

Creating all cohort drafts sends one POST for the selected saved revision. Before enabling lifecycle actions, re-read the scoped plan list and confirm the same plan, choices, next revision and linked group; then re-read the linked group and check every expected cohort. If the original unchanged revision is still unlinked, the editor stays open for a deliberate new attempt. Unavailable or inconsistent receipts keep the selections, block further creation and offer a retry that only reads.

### Confirm changes to an existing multi-cohort plan

A successful write receipt does not mark an edited plan ready for materialization. Check the same scoped draft and exact next revision, title, charts, courses, tracks and thresholds in a fresh list read. If verification fails or another revision is returned, preserve the editor and offer a read-only retry. Only a verified revision can enable form creation. An unchanged prior revision leaves the edits unsaved and allows a deliberate new save.

### Confirm the first save of a multi-cohort plan

The first save sends one POST after the scoped plan list is available. To select a new plan automatically, match the receipt and a fresh list read to the same new ID, revision one and exact submitted fields. An unlisted receipt cannot enable edits or form creation. If a response was lost, show newly listed plans for explicit review rather than guessing which request produced them. Recheck by reading only; never retry the POST automatically.

### Confirm the selected report before rendering statistics

A manager report must identify the selected form and account for its exact courses and thresholds. Missing or contradictory statistics are not zero demand. An incorrect or incomplete response hides the figures and gives the manager a read-only retry for the same form. No demand response, survey, or academic record changes during that retry.

## Verify a standalone manager draft after a missing save acknowledgement

If an edit has no trustworthy acknowledgement, the existing draft editor retains
its fields and blocks another save or publication. The check button issues one
read of the authorized manager list, not another mutation. The exact standalone
record must match the captured form identity, scope, revision and canonical
edited values. A match confirms what is stored, not operation identity or
filesystem durability. If the read sees the exact previous revision and values,
the editor re-enables manual Save without losing any typed changes. Missing,
ambiguous, older or different data keeps the edit visible without replacing it;
the manager can check again or explicitly discard the edit and reload. There
is no change to the API, authorization, demand status or Me'yar.

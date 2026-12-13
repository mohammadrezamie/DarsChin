# Course demand surveys: product contract and requirements

Product agreement, October 25, 2026. Recorded pilot scope: undergraduate electrical engineering at Islamic Azad University's Science and Research Branch. Verify official curricula and academic rules individually. Demo data is synthetic. **A demand survey is not registration and does not authorize an offering.**

## Product purpose and current scope decision

Demand surveys collect expected demand for a future term before registration. The separate registration planner helps build a schedule from verified offerings for the current or target term. The connection is informational:

- Show whether the student previously requested a course for the target term. Not having requested it does not prevent registration.
- Use relevant passed courses, cohort, major, track and chart to explain courses that could unlock later work; this is not eligibility before the relevant regulation is verified.
- Replace repetitive forms with a consistent student workflow; retain the student's name and student number in their protected account and reuse them for subsequent responses.
- Crossing a recommended threshold alerts a manager to review whether a group might be feasible. Never publish groups, capacity, times, instructors, or offerings automatically.

**Superseding owner decision, October 25, 2026:** One survey may cover one cohort, several selected cohorts, or all authorized cohorts, even with different charts. Each student can see and request only valid courses from their own cohort chart. Reports include participants, courses requested by each, self-reported graduation, and a cohort breakdown. An official track is not mandatory for a general survey; students may disclose their track optionally. Do not prohibit another track's electives without approved academic rules. The original single-chart, single-cohort, or mandatory-track restrictions below are historical. [OWN-004 through OWN-007](OWNER_DECISIONS_FA.md) govern; acceptance still requires multi-cohort API, authorization and workflow tests.

### Original single-cohort design, retained for context

Cohorts 1402 and 1403 need not share a chart even within the same university, degree and major. The original design bound each survey to exactly one `curriculumId` and `entryYearId`. It called for separate surveys for different cohorts, allowing survey choices to be copied as a template while keeping responses and aggregates separate. Managers selected university, campus, degree, major, chart and cohort, then optionally a track. The course list came from chart assignments, not the whole university catalog; track-only courses from other tracks were not recommended if no track was chosen.

Server-side profile scope and structural keys, not a title label, control which surveys and requestable courses students see. The original pilot allowed one official track for a track-specific survey and an optional track for a general survey within the same cohort. It called for separate results by cohort with cohort/track in the title and CSV; a later explicitly chosen rollup would preserve the breakdown. The demo simulated cohorts 1402 and 1403; changing the synthetic cohort in `/demo/student` did not allow a real student's cohort to be changed on the server.

## Manager workflow

1. A department manager with `demand.manage` creates a survey for `targetTermId` only within assigned university, campus, degree, major and applicable track scope. A super-admin can view all scopes.
2. Set title, description, local opening and closing times, cohort/chart and track scope, eligible courses, recommended minimum demand by course and privacy instructions.
3. States are `DRAFT` (prepare/edit), `OPEN` (visible to students), `CLOSED` (responses preserved and locked), and `ARCHIVED`. Auditing is required for reopening. Do not permanently delete a survey with responses.
4. Monitor unique participants, demand per course versus its recommended minimum, self-reported final-term students, cohort/track breakdowns, progress and data quality.
5. Produce a Persian, Excel-compatible UTF-8 BOM CSV with formula-injection protection, one row per student and requested course. Include name, student number, cohort, major, official track status, track, self-reported final term, course code/name and response time. Keep aggregate exports separate. Detailed exports require `demand.export` and an audit record. XLSX/PDF was a later phase.
6. Thresholds assist capacity planning; they are neither academic rules nor guarantees. Forecasts and cross-period comparisons need reliable history.

- Managers can copy an invitation for the selected open form. If the browser
  blocks the clipboard, the exact invitation is available as selectable,
  read-only text. Switching forms clears it; a link does not grant student access.
- In the multi-cohort plan builder, managers can search each cohort’s eligible courses independently by name or code, including Persian and Arabic digits and keyboard variants. Filtering the list does not change hidden selections or thresholds and does not send a request.
- Copying a saved form as a template requires confirmation before replacing an
  in-progress new-form draft. Cancel keeps all local selections and fields.
  Confirm copies only the template into the builder; it neither saves nor
  publishes and never copies student responses. The chart ID must be unique in the received catalog, even if another row is archived or outside the selected scope. If it is ambiguous, copying leaves the existing draft intact.

## Student workflow

- A signed-in student sees only applicable surveys and has one effective response per survey. Resubmission replaces it and cannot add another vote.
- The protected academic profile supplies account name, student number, university, campus, degree, major, cohort, track declaration or preference, and possible final term. Anticipated graduation is self-reported, not a binding determination.
- Restrict selection to the survey's allowed courses in the applicable chart. Mark completed or out-of-chart courses for review. Prerequisite, corequisite, unsuccessful-attempt and exception rules require approval before use in the shared engine; demo data is not authoritative.
- Explain recommendation scores using direct and indirect courses unlocked, suggested term, completion status and aggregate demand without identifying other students. These recommendations are not permission to enroll.
- Show a previously-requested/not-requested indicator in term planning without making it a prerequisite for selection.

## Data and access

- `DemandSurvey` records identity, title/description, target term, academic scope, course choices, thresholds, start/end, state, author and timestamps. The original one-cohort schema required `curriculumId`, one entry in `entryYearIds[]` and at most one `trackIds[]`; the later scope decision supersedes those product restrictions.
- `DemandResponse` records the survey, account, course IDs, student number or secure reference, anticipated graduation, profile scope snapshot and update time. Enforce uniqueness on `(surveyId,userId)`; distinguish the response snapshot from the current profile.
- `DemandManagerScope` binds a manager to their assigned academic scope. General `admin.panel.access` never authorizes other departments' private data.
- The recorded initial model separates `demand.manage` from `demand.export`. Only super-admins may update assigned department scopes via `PUT /api/admin-management/:id/demand-scopes`. Reject duplicates and invalid scope choices and audit changes. Incorrectly granted permissions do not turn a student into a survey manager. At recording time `tests/demand-manager-scopes.test.ts` had been written but not confirmed passing.
- Initially, manager scope is campus/degree/major; survey chart/cohort/track scoping is separate. Track selection cannot bypass manager scope. A narrower optional manager track scope is later work.
- Require authentication, CSRF/CORS controls, server-side scope checks, input bounds, safe spreadsheet exports, audit access/export of identifying data, retention and deletion policy, and encrypted backups. A transactional datastore with uniqueness constraints is recommended for live use instead of single-process JSON.
- Students see their own response only. Authorized managers see appropriate aggregates; individually identifying data requires explicit permission and operational need.
- Derive profile data on the server; ignore attempts to supply a different account identity, final graduation status or administrative scope.

## Private participant list

Managers with scoped personal-report permission can explicitly open a separate, audited list of respondents with their requested courses. Filter by the cohort and declared track recorded at submission, including students who did not declare a track; a preference is not a declaration. Empty course selections remain visible. The aggregate report does not include these records, and the private list does not include free-text answers, account IDs or contact details. This list does not enable multi-cohort survey creation.


## Explicit chart bindings

Demand validation rejects duplicate chart or admission-cohort records instead of selecting the first match. A chart must match the academic scope and cohort. Draft preparation may use a draft chart; publication requires an active chart. The resolver can validate a collection of explicit bindings as a unit, but this release still accepts only one cohort per survey. Student projection, historical response context and aggregate reporting across separately scoped charts must be verified before enabling multiple cohorts.

Draft course edits and opening a survey use the same validated chart/choice binding. A chart conflict preserves the draft instead of writing new selections; each tested cohort binding accepts only its own active chart courses and matching thresholds. The live survey format is unchanged.

For responses to chart-bound surveys, the single stored cohort and globally unique chart identity must still resolve. If an open survey has an ambiguous or inactive cohort, an invalid binding, or a duplicate chart identity, it accepts no new or edited response; the owner can still read their saved response. Students explicitly pinned to a valid archived chart retain the existing exact-version behavior. No-chart legacy forms retain their original scope rules. An owned response keeps its original cohort and, when captured, exact chart binding: if either no longer matches, the student can still read it but cannot move it by resubmitting. New accepted chart-bound responses record the server-resolved chart ID; no historical rows are backfilled. This does not open multi-cohort submission. The isolated demo uses the same decision.

The manager can compare admission-cohort charts within the selected academic scope before preparing a form. This read-only preview shows the distinct active chart and its course names, codes and count for general demand. A shared badge counts the other resolved cohorts in this preview that offer the same catalog course. The preview excludes unavailable or ambiguous course records and does not silently choose among multiple active chart versions. It does not expose students, count eligibility, create a survey, or enable multi-cohort submission.

## Separate request: versioned academic rules by scope

Use `universityId, campusId, degreeLevelId, majorId, entryYearId?, trackId?, effectiveFromTermId?` instead of assuming rules apply throughout the university system. Maintain scoped rule sets with `DRAFT | VERIFIED | RETIRED`, an official source, approval date and change history.

Copying a reference set into another scope creates an independent draft; changes never propagate back without an explicit relationship and auditable history. AND/OR prerequisites, corequisites, failed-course exceptions, credit and GPA thresholds, enrollment duration, internships, projects, summer and final term need IDs, approved sources and positive/negative tests. Cross-scope copying does not authorize an offering or a chart at the destination. Do not guess rules or thresholds: use [the academic rules intake](ACADEMIC_RULES_INTAKE_FA.md). Dependency counts explain ranking, not academic law.

### Academic scope and historical integrity

- Persist an assignment's `trackId` and verify on the server that it belongs to the chart's major.
- Removing a prerequisite or co-requisite from a draft chart requires confirmation that names the chart, target, related course and scope. Cancel does not send a request; the existing server authorization and draft-only restrictions still apply.
- If the curriculum list cannot be loaded or validated, the chart workspace preserves the last confirmed choices and search instead of showing an empty catalog. Reloading the list is read-only and does not repeat administrative actions.
- Copying a chart accepts only the exact destination draft receipt. An uncertain reply keeps the source chart and the form in place; a read-only lookup can offer a matching destination for review without repeating the copy.
- A new chart form opens a draft only after the returned title, version, notes and academic scope match. For an uncertain receipt, explicitly read the chart list to recover the exact draft without replaying creation; an ambiguous result never opens another chart.
- Panel access alone allows reading active charts but does not expose chart creation, copying, version pinning, replacement, or course assignment actions. The existing server permissions still apply.
- Chart administrators without rule-edit access can still read shared and track-specific rules and manage authorized course assignments. The interface hides rule mutations; existing server authorization remains unchanged.
- Match the student's active chart exactly by university, campus, degree, major and cohort. Return `null` instead of guessing when no match exists.
- Do not silently invalidate survey history by deleting linked charts, courses or tracks, or moving a chart to another cohort or major.
- Where shared and track-specific course assignments coexist, require explicit track context for deletion. Removing one assignment must preserve rules for a remaining shared assignment. The demo exercises the same behavior.
- Scoped survey rights do not grant global administration. At recording time the related tests in `tests/curriculum-demand-integrity.test.ts`, `tests/demo-track-chart-editing.test.ts`, `tests/demo-demand-manager-access.test.ts` and `tests/admin-navigation.test.tsx` were not yet verified in a complete run.

## Recorded delivery stages and acceptance

| Stage | Deliverable | Status at recording |
| --- | --- | --- |
| D0 | Requirements, academic scope, data, permission, privacy and versioned copying | Documented |
| D1 | Minimum create/open/close API, single student response, manager counts and CSV | In development |
| D2 | Synthetic student and manager demos | In development |
| D3 | Nonblocking registration link and dependency scoring | In development |
| D4 | Verified guidance, notifications, and threshold tracking | Waiting for policy and data |
| D5 | Scoped rule sets, draft copy, versions, rules and manager authorization | Phased design and implementation |
| D6 | Excel/PDF, survey history, comparison and scaled monitoring | Future |

Production must not reset to seed data. `scripts/smoke-api.cjs` checks the demo paths, private survey API, disabled production reset and install-commit fingerprint. A real service must not depend on seed files or demo accounts.

D1 requires enforced student/manager scope, no duplicate votes, closed response retention, safe separated detailed/aggregate CSV, no automatic section publication, mobile and assistive-technology checks, tests/build and separate deployment verification.

Use [academic rules intake](ACADEMIC_RULES_INTAKE_FA.md) for rule decisions, one question at a time. Record an authorized source and approval before any engine behavior change. Older wording overclaimed confirmation for the Calculus I/II prerequisite and failed-course exception; those remain hypothetical examples until separately approved.

## Publication revalidates the academic catalog

Managers can prepare a survey draft before its curriculum is active. Opening or reopening the survey rechecks the exact active curriculum, its cohort and track, the target term, and the course assignments and catalog entries. A stale selection returns a conflict before creating an audit entry or changing what students can see. Existing surveys can still be closed or archived when their catalog changes. This does not change survey answers, registration, or academic rules.

A survey target must identify exactly one academic term during creation, an explicit target change, or opening and reopening. A missing or duplicate identity cannot be used even if only one of its rows is active. Managers can repair the target on a draft and still close or archive a historical survey; existing submissions are not rewritten.

The manager's term selectors omit all rows sharing an identity. A draft with an unavailable term remains unchanged until the manager explicitly selects a valid replacement and saves. The create wizard does not silently substitute a term invalidated by a later catalog refresh. It also refuses a chart response whose identifier does not match the current selection, leaves the draft unchanged, and allows the same read to be retried.

## Draft response-window precision

The manager cannot reopen the same draft editor or publish the previously saved version while that draft is being edited. Save or cancel the edit before opening the form to students. A successful save updates the draft but does not publish it.

The draft editor displays dates at local minute precision. Saving other fields does not overwrite unchanged times, including existing seconds or fractions. Changing one bound leaves the other untouched; clearing a populated input explicitly removes that bound. The effective start and end are validated as actual instants.

Creation and draft editing reject a newly entered local minute that is skipped or occurs twice due to a clock change. Choose a nearby unambiguous minute before saving. Already saved instants are preserved if their displayed fields were not edited.

The active label, student editor, response API, and browser demo use the same response-window decision. Both exact boundary instants are active for a valid window. A malformed stored bound or a window with no duration cannot accept changes; the student can still read their own previous answer. This does not change cohort eligibility.

Stored dates must be valid calendar timestamps with an explicit UTC marker or offset. A date-only value, an impossible calendar day, or a time without its zone is not guessed or normalized.

## Unsaved student response navigation

In the student survey workspace, refreshing or choosing another form requires confirmation when the current response has unsubmitted edits. Cancel keeps the current fields and does not send an answer. Confirm discards that local draft but does not delete or change a submitted response. Drafts are not stored across page reloads, account changes, or sessions.

### Verify a response after an unconfirmed save

Students can check the saved response for the current form without resending the submission or discarding their inputs. The check confirms only a response for the same student and form with the same normalized answers and course choices. An unavailable, different, or invalid response leaves the draft unchanged.

## Catalogue restore and survey choices

Restoring a catalogue cannot remove or deactivate a currently valid course choice in an open or draft survey, including by moving its only usable assignment out of the selected track scope. A restore may repair an already unavailable choice without editing saved survey definitions or responses. A direct catalogue edit also refuses to deactivate a currently selectable course on an explicitly bound open or draft survey. Revisit the survey choices before deactivating that course. This check uses the existing single-chart membership rule; it does not enable multi-cohort surveys.

## General surveys and track electives

For the exact cohort chart, a general survey may offer common courses and active assignments explicitly classified as electives in an active track of the same major. A student does not need to declare that track to request a course selected by the manager. Other tracks' required or unclassified assignments remain excluded. An explicitly track-scoped form still targets its selected track and keeps the existing track audience. These choices record demand only, not eligibility, credits or registration. Survey creation, draft edits, publication and catalogue restore use the same choice rule. The current creation flow still supports one cohort per survey.

## Aggregate Excel workbook

The selected comparison baseline is retained across a refresh or retry of the same managed form. If it is still eligible in the confirmed list, the baseline is read again after the current report succeeds; comparison rows are hidden until both reports are fresh. A baseline removed from that list is not restored later. An already pending baseline read cannot be restarted by the refresh button. Managers can still select a different eligible baseline, or refresh explicitly after the read settles. Selecting a different form or changing the manager's scope clears the choice. This does not write or combine response records.

Course report search, status filter and ordering are kept when retrying the same selected form. During a failure, previous course rows are hidden; retained filters apply only to the refreshed report. Switching the form, account or managed scope resets the controls. They are not written to the server.

Capacity scenario assumptions are temporary. A report refresh or retry for the same selected form retains the inputs, but does not show calculated results while the report is unavailable. A refreshed report is used for the next calculation. Selecting another form starts a fresh scenario; assumptions are not saved to the server or to the academic offering.

The manager report can export its currently displayed authorized aggregate as a real XLSX workbook with a scope/metadata sheet and a course statistics sheet. The file is generated locally in the browser, including the isolated demo, with numeric counts, numeric percentages, literal text cells, a frozen course header and RTL worksheets. It does not retrieve any additional records or include student identity or private text. Missing denominators and undefined threshold gaps remain blank. Refresh the report before export if current counts are needed. This first workbook does not yet include question aggregates, dependency analysis, capacity scenarios or a PDF export.


## Integrated participant report enhancement (December 6, 2026)

Issue #287: main acquired a separate participant report while PR #289 was in progress. This integration builds on the main implementation instead of introducing a duplicate panel. The POST path adds private name/number search, course and final-term filters, all-result cohort/declared-track counts, course-card drill-down and filtered CSV/XLSX. Export fetches freshly authorized, audited results with a 2,000-respondent limit; the browser builds literal-text spreadsheets without server file persistence. No real data used. Exact-head tests and merge remain pending; multi-survey and multi-cohort creation are separate work.


### Integrated participant report search

Explicitly submit name/number search instead of requesting a private report for every keystroke. An unapplied search leaves the confirmed rows in place but disables CSV and Excel and stops any pending browser download; apply or clear the search to export again. Clear all filters with one action; selecting a cohort resets a stale track filter. Display the stored response revision time in Tehran time, with the original timestamp in exports. Preserve the current-main ambiguity guard for chart-bound submissions; saved responses remain readable by their owners.


## Same-term cross-survey aggregate

Select 2–20 published surveys from one exact term and academic scope. Each form independently requires manager permission. Use the same historical response scope as other reports (including captured chart pin); deduplicate the latest valid response per account and survey and union requested courses across selected forms. Conflicting historical cohort IDs use a separate bucket. No student identity, answer detail, summed threshold or inferred eligible roster. The displayed aggregate can be exported as a local two-sheet RTL XLSX with counts, form/cohort breakdown and literal labels. Read-only; no storage or publication changes. Exact integrated-head tests pending.


The browser does not show or export an incomplete report. If the read fails or the returned selection and totals are inconsistent, the manager can recompute the same selection without saving any changes. The cross-survey aggregate also rejects a missing or ambiguous target-term identity. The browser acceptance exercises selection of two same-term synthetic forms, the unique-account count, the separate ambiguous historical cohort, actual XLSX download and removal of stale results on deselection. These checks are pending execution on the integrated head.


## Multi-cohort preparation preflight (December 6, 2026)

The owner requires one survey covering selected or all authorized cohorts with different charts. First delivery slice: the manager can choose 2–20 active cohort/chart pairs, choose each cohort's own courses and independent thresholds, and validate the whole general-demand plan against the server catalog and unique target term. No persistence, audit mutation, publication, student eligibility change or new survey schema in this slice. Reject invalid or ambiguous bindings and unauthorized scope; no partial success. Demo uses the same domain validator. Subsequent implementation must introduce explicit per-cohort persisted binding and projection, enforce response choices and historical pins, update catalog reference protections and all reports/exports, and prove atomic lifecycle behavior before enabling publication. Exact-head tests pending.

The preflight browser test selects two distinct active charts and independently sets thresholds, checks catalog isolation, refuses a student request and verifies that the survey list remains unchanged. Fix the result discriminant so the internal chart map is never exposed as a possible successful API response. Invalid numeric entry remains empty and blocks submission. Pending exact-head CI.


## Stored multi-cohort planning drafts

A separate optional database collection stores authorized, validated preparation plans with titles and explicit cohort/course/threshold choices. These records are not DemandSurvey records and have no student form, response, reporting or publishing route. The manager lists plans only in the exact selected term and academic scope; saving revalidates the live catalog and writes an audit event atomically, rolling back both on failure. Old databases initialize the collection, and catalog-only restore retains it. Reopening checks the current preview; stale plans are retained and cannot be silently converted. Limit 50 plans per exact scope/term. This slice does not yet support replacing or deleting saved plans or publishing them. Exact-head tests pending.

Stored planning records support optimistic revision checks. Updating the same record requires its current integer revision, unchanged academic scope and term, repeated catalog validation and atomic audit persistence. A stale revision is rejected, not silently overwritten. Reopening and editing the same plan are covered by manager browser acceptance; deletion and publication remain separate.


## Atomic multi-cohort publication and student isolation

A validated saved plan can now be materialized as one ordinary single-cohort survey per selected entry year. Each child freezes its exact active chart, course list, independent thresholds and optional single track scope. Children share an internal group identity and are created in one database save. Students continue to receive only the one standard survey matching their active entry-year/chart and selected track; the internal group identity is excluded from the student projection. Managers can inspect each child with existing private participant reports and combine same-term children using the existing unique-account aggregate. Group open/close is atomic: all children must be structurally complete, manager-authorized, in a consistent lifecycle state, and revalidated before opening. Individual child lifecycle/edit controls are hidden to prevent partial publication. No student access is widened and no cross-cohort course list is exposed. Exact-head tests pending.


### Group lifecycle integrity follow-up

Individual member status and draft-edit endpoints reject grouped surveys, including direct API calls; group operations remain the only lifecycle path. Group membership must have unique survey, cohort and chart identities. Creating a group requires the current saved plan in the manager interface, not unsaved changes. The multi-user browser fixture now explicitly denies the management-only account access to the private roster and uses its separately authorized exporter account to verify the response. No permission was broadened. Exact-head tests pending.


When a saved plan is reopened, the group summary must match the saved name, every cohort, and each cohort’s course count before lifecycle controls appear. A status-only refresh cannot change group or member names or course counts. A mismatched summary offers an exact read-only retry.

## Group-wide private student roster

For an atomically published multi-cohort group, the manager's private participant report combines all child forms while preserving each response's historical entry year, selected track, and that cohort's permitted course list. Filters for entry year, official track, requested course, graduation self-report, and student name/number apply across the group. Rows are deduplicated per student account within each child survey, not across different historical cohorts, so a later cohort change does not rewrite an earlier response. The group report and filtered XLSX/CSV export require both demand-management scope and explicit `demand.export` permission. The internal group ID and other management metadata remain excluded from student-facing survey projections.

### Saved planning list recovery

A failed saved-plan list is not an empty list. Retry reads the exact manager scope and term without clearing unsaved title, cohort choices or thresholds, rerunning validation, or resending a write. The manager can reopen only records from the latest verified list.

If a restored plan's group status cannot be read, the manager can retry that exact group lookup in place. Lifecycle controls remain unavailable until the verified matching group returns. Retry does not create, open, close or archive a group, and changing the selected plan cancels the lookup.

### Same-term aggregate report recovery

During a refresh or retry of the same managed form, the selected companion forms are retained only while they remain eligible in the confirmed list. The previous report and workbook are discarded, and the manager must explicitly calculate again. Switching the form, account or managed scope starts a new selection.

### Submitted response state

Private participant lists and filtered exports accept `responseState` (`with-courses` or `without-courses`), evaluated against the submitted response and that form's permitted courses before pagination. Responses with no reportable courses remain represented, including in exports. This is not a nonresponse or participation-rate report: it never invents an eligible student roster. The same rules apply to individual and multi-cohort reports and the synthetic demo.

### Protect unsaved multi-cohort plan edits

Opening a saved plan or starting a new one cannot replace an edited plan until the manager explicitly discards the unsaved changes. Keep editing and Escape preserve the current cohort, course and threshold inputs. Confirming replaces only the local editor state; neither action saves a plan nor changes a survey. Collapsing and reopening the comparison in the same scope and term keeps the current editor, verification state, and any unsaved inputs in place. The toggle makes no new request after a successful preview. Changing context or refreshing the catalog still invalidates the appropriate workspace.

### Review multi-cohort choices before validation

Managers can expand a single read-only view of the selected courses, track scope and thresholds for each cohort. Search filters do not hide selected items from the review, and a blank threshold is shown as missing rather than zero. This view does not validate, save or publish the plan.

### Review a newer saved cohort plan

If a read-only check after saving confirms a newer conflicting revision, the manager sees the saved title and revision without replacing their current inputs. Opening that revision uses the existing discard confirmation. Cancel preserves the current inputs, while accepting only reopens the saved snapshot for validation; neither action saves a plan or creates a group. An unavailable or malformed read still offers read-only verification and does not claim that a conflict exists.

### Opt-in private question details

The paginated private roster accepts `includeAnswers: true` only for an explicitly requested detail view. Responses are validated against the matching form before projection; unvalidated historical answers are withheld. Default lists and course-roster exports omit these values. The existing private report authorization and audit-save gate apply unchanged, and the synthetic demo follows the same projection. Raw custom-answer exports remain separate.

### Academic scope and workbook counts

Private participant rows resolve the major and degree labels from the authorized form's academic scope, never from a student's current profile. Missing catalog labels are displayed as unknown. CSV and XLSX include these labels. Private workbook metadata distinguishes response rows from unique accounts, with a unique count supplied by the group report rather than inferred from names or student numbers.

### Verified eligible roster and coverage boundary

The current application has no verified, complete university enrollment roster for the exact form scope and term. Student accounts, mobile verification, self-entered student numbers and academic profiles are not proof of enrollment or roster completeness. The participation panel therefore presents submitted responses separately and explicitly marks eligible-student count, nonrespondent count and overall participation rate as unavailable. A submitted response with zero courses remains a response.

Future verified roster acceptance (#287): use an institution-approved source (an authorized Me'yar integration or explicitly verified institutional import), with source provenance, exact campus/degree/major/term/cohort/track scope, completeness confirmation, version and as-of date. Do not fetch or infer real roster data from public sources or seed it in a demo. Keep roster imports private and separately authorized; reject scope mismatch, duplicate or ambiguous identities, partial imports and invalid revisions atomically. Use a confirmed institutional identifier mapping rather than names or unverified self-entered numbers. Preserve historical form scope and roster version; treat unmatched responses as exceptions, not inferred nonrespondents. Reconcile only against a complete confirmed roster; for groups deduplicate confirmed institutional identities without conflating historical response rows. Zero eligible students yields no percentage. Audit imports, reads and exports, deny revoked permissions, and withhold nonrespondent identities from aggregate-only managers. Require synthetic domain/API/browser regression evidence, including zero-course submissions, unmatched identities, stale/partial roster, cross-scope access and permission revocation, before enabling the feature. This PR adds the explicit unavailable state only, not a live roster integration.

## Private roster validation and workbook separation

Selectively reconcile #414 and #417 into #506: validate the exact survey/group identity, page and counts, unique options and cohort/track groups, current selected filters, row shape, and explicit private-answer opt-in before showing rows or exporting. On invalid reads, hide private rows and clear filter options; reject invalid exports before creating a file. Server-side role/scope and durable audit gates remain unchanged and authoritative; this browser validation is defense in depth, not a new authorization mechanism. Private XLSX separates actual course rows from submitted zero-course records into distinct RTL sheets and counts both in metadata; a course-filtered export rejects rows without that course. CSV keeps its established sentinel and aggregate XLSX stays unchanged. Unit tests inspect ZIP relationships, literal cells, numeric counts, no custom-answer leakage, filter and scope mismatches. Browser tests simulate a mismatched report identity and export response using synthetic authorized data, then recover with the real scoped response. No real student data or deployment. #414 and #417 retained until exact-head QA and human review.

## Stable private roster sorting

Reconcile #416 into the current report contract. The manager selects name (default), descending distinct permitted requested courses, or most recently updated response. Sorting is computed before pagination; the same scoped POST filters and order apply to all-row CSV/XLSX exports and the isolated demo. A grouped record remains one historical response, not a deduplicated person; equal primary values retain deterministic identity tie-breakers. Invalid dates sort last and foreign or duplicate course IDs are not counted. The browser validates the applied search and primary numeric/date ordering before disclosure or file generation; this is defense in depth, not proof of full server ordering or authorization. The private XLSX's separate zero-course sheet retains relative order within each sheet. Five focused regressions and grouped browser/API parity coverage. No permissions, audit, schema, dependency or deployment change. Keep #416 pending review and exact-head verification.

## Comprehensive aggregate workbook

Reconcile #286 into #506 without replacing the private three-sheet or term two-sheet contract. The aggregate workbook contains five RTL sheets: metadata, course counts, submitted-response participation, conditional question summaries and scoped dependency analysis. Explicit unavailable sections preserve core counts; no inferred eligible population or nonrespondent count. Completion and option percentages use their own denominators, empty shares remain blank, question titles/options come from frozen definitions, and raw answers are omitted. Dependency figures describe structural reachability rather than predicted enrollment; ambiguous multi-track scope is withheld. One shared bounded ZIP writer emits worksheet relationships and literal cells. Browser download checks and three new workbook regressions accompany the corrected #416 export test (flattened rows correctly repeat a student for each requested course). No change to roles, server data or deployment. #286 stays open pending exact-head gates and review.

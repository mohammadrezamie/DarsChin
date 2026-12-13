# Ministry curriculum sources, university charts, and file import

**OWN-CURRICULUM-SOURCE-023 · P0 · November 27, 2026. Historical status:** Four samples were received and reviewed initially. Confirmation of their scope and implementation were pending. Follow [issue #141](https://github.com/mohammadrezamie/DarsChin/issues/141) and [issue #140](https://github.com/mohammadrezamie/DarsChin/issues/140) for the model and track work.

## One file does not establish a single source of truth

Keep the approved Ministry of Science curriculum as the academic reference, but keep four layers distinct:

1. **Ministry reference curriculum:** Major and degree level, curriculum title and approved tracks, approval number, date and authority, theory/practical credits, course types, formal rules, effective intake or date, and end or replacement date when available.
2. **University or campus implementation chart:** The version used by that university for a particular intake and major. It may have local codes, offering order, or implementation documents. Each difference needs its source or authorization and manager approval. Do not call it Ministry-approved without evidence.
3. **Suggested term-by-term plan:** Independent, optional academic planning guidance. It can cover only some courses or groups or be absent for a major or intake. Its absence must not block defining or publishing a chart, course selection, demand assessment, or cohort pattern planning.
4. **Actual course offerings for a term:** Sections, instructors, all meeting times, delivery format, capacity, and exams. These are term-specific and independent of both a suggested plan and an approved chart.

Do not combine these layers. A suggested semester is neither a promise that a course will run nor a formal requirement.

## Proposed architecture

### Chart families and track branches

In the model at the time, the chart scope was university, campus, degree, major and intake. Course assignments could already be common or track-specific through `CurriculumCourse.trackId`. Start with one intake chart family containing shared courses and track branches rather than duplicating active charts by default. Each branch can have its own prerequisite/corequisite and elective rules. The samples show specialty packages and changes across versions, so retain independent branches and versions when approvals differ. Do not add a nominal track field before it represents genuine data.

### Reference evidence and versioning

Proposed fields before migrations:

- **CurriculumSource:** Ministry, university, campus, department or owner source type; issuing authority; approval number and date; URL or document ID; file SHA-256; acquisition date; authenticity and review status; scope and notes.
- **Curriculum:** Family ID; university, campus, degree, major, intake or intake range; version; draft, active, replaced or archived status; primary source and superseded reference.
- **CurriculumCourse:** Canonical course; source code and title; local code and effective period; course type, theory, practical, lab and total credits; shared or track-specific scope; required or elective status; suggested semester only when supported by a reliable source.
- **CurriculumStudyPlan (optional):** Suggested plan version, source, status, track branch, recommended order or semester, and items covered. Partial plans are allowed and their coverage is disclosed.
- **CourseOffering:** Real term section independent of a suggested plan. Distinguish not offered, unknown capacity and unverified data.

Treat a published version as immutable. Correct it by cloning to a new version and reviewing it, not by silently editing or deleting the published chart. A code change does not create a new course identity: preserve the stable identity apart from local and intake-specific codes.

## Manager workflow for manual entry or imports

1. Explicitly select a consistent university, campus, degree, major, intake or range, and valid tracks.
2. Select the document type: Ministry reference curriculum, university implementation chart, or suggested plan. Show the appropriate fields.
3. Record the approving authority, number and date, effective year, validity and supporting file. Use **pending verification**, not **approved**, if the source or approval number is unknown.
4. Accept eligible PDF, Word, Excel or CSV files with a type and size limit, safe inspection, private storage and a hash. Do not accept student or identity documents.
5. Extract into a staging draft. Never publish extracted data or feed it to eligibility automatically. Require full manual review of scanned PDFs or low-confidence OCR.
6. Reconcile title, code, theory/practical credits, type, category, track, suggested semester, prerequisites and corequisites row by row. Show uncertainty, confidence or status, and reasons. Do not guess or silently drop rows.
7. Compare with the prior version. Check total credits against the document only if it states a total. Report duplicates, omissions and code conflicts, then obtain manager approval and publish a version.
8. Select the exact published chart from the student's record. Each rule and course must match the family, version and track.

## Optional suggested plan

The initial design recorded that `CurriculumCourse.suggestedSemester` was required, tying chart creation to recommendations. Make it optional in a backward-compatible way or move it into the separate suggested plan. Never invent a semester-one default. A partial plan can leave other courses unspecified. The absence of a proposed plan must not make the main chart incomplete or unpublishable.

## Public examples and limits on their use

- [Irangaah higher-education curriculum directory](https://irangaah.ir/academic/curricula) describes its catalog as coming from Iran's national open-data portal and shows active/superseded status and approval years. Use it for discovery, not to authenticate a PDF or replace the approval itself.
- [Sample Electrical Engineering suggested sequence for 1400](https://jdeihe.ac.ir/wp-content/uploads/2022/02/%D8%AA%D8%B1%D9%85-%D8%A8%D9%86%D8%AF%DB%8C-%D9%BE%DB%8C%D8%B4%D9%86%D9%87%D8%A7%D8%AF%DB%8C-%D8%AF%D9%88%D8%B1%D9%87-%DA%A9%D8%A7%D8%B1%D8%B4%D9%86%D8%A7%D8%B3%DB%8C-%D9%85%D9%87%D9%86%D8%AF%D8%B3%DB%8C-%D8%A8%D8%B1%D9%82-1400.pdf) describes itself as suggested. It illustrates possible columns such as code, theory/practical credits, type, prerequisite and semester. It is not evidence of the latest approved curriculum.
- [Computer Engineering bachelor's chart for the 1400 intake](https://qazvin.kar.ac.ir/wp-content/uploads/2024/07/%D9%85%D9%87%D9%86%D8%AF%D8%B3%DB%8C-%DA%A9%D8%A7%D9%85%D9%BE%DB%8C%D9%88%D8%AA%D8%B1-%D9%88%D8%B1%D9%88%D8%AF%DB%8C-1400.pdf) is a university publication for one cohort, not a reference for Electrical Engineering.
- The four owner-provided files are reviewed below. Do not seed or publish any course list or rule as official until source, version and local scope are verified.

## Required tests

- Valid, incomplete and scanned imports; Persian and Latin codes, Persian and Arabic-Indic digits, duplicate rows, fractional credits, and courses without a suggested semester.
- Courses shared across two tracks and courses specific to each; distinct rules, students without a confirmed track, track changes, and old and new intakes.
- Publishing and using an approved chart with no suggested plan; partial recommendations remain visibly advisory and never block the chart.
- Cloning a version, changing a code, replacing an approval and archiving; existing demand and academic records are not moved or deleted.
- Manager import, review and publication, and student exact chart selection, eligibility, planning and demand, using synthetic data with roles and audit checked.
- Verify the exact CI SHA, mobile and desktop behavior, and readback after restart. A successful build or parse does not establish academic correctness.

## Prohibited shortcuts

- Treating every university PDF as an approved Ministry curriculum.
- Treating a suggested plan as mandatory or its absence as a missing chart.
- Guessing credits, prerequisites, corequisites, effective year or equivalencies.
- Seeding an Electrical Engineering chart from search results without the original approval and reconciliation against owner samples.
- Posting owner files or other private material in the public repository. Keep raw documents only in approved private storage.

**Boundary at this stage:** Design and issue #141, based on a sample review. No schema migration, real import, or academic rule change occurred at that stage.

## Four owner-provided samples reviewed on November 27, 2026

These are design samples, not approval of any rule for operational use. The owner identified two Ministry examples as rule sources and the other two as department recommendations. Keep rules independently configurable by major, degree, track, intake and version. These documents do not establish rules for all universities.

| Sample ID | Document | Recorded source type and scope | PDF pages | SHA-256 |
| --- | --- | --- | ---: | --- |
| REF-EE-1400 | Electrical Engineering bachelor's curriculum, 1400 to 1402 intakes | Ministry reference for a continuous bachelor's degree; meeting 159, 1400/05/17, PDF p. 2 | 150 | `9df499fb1df687f7213f51002b76b1e80d5c7feb92a54c13b13b3d39d36c7b17` |
| REF-EE-1403 | YarinEducation.pdf | Revised Ministry reference for a continuous bachelor's degree; meeting 179, 1403/04/10, PDF p. 2 | 262 | `415d4eb4930cd30a9d7d0107d7244d6d99c673bc93a1cc3b527af621740bd189` |
| PLAN-SRB-1402 | Suggested term sequence for the 1402 intake | Electrical Engineering department, Islamic Azad University Science and Research Branch; 1402 intake with tables and guidance | 12 | `c4e85d9870196ae9435894d6c15c6f2c02e70b9da077c3c01c12a28f29061482` |
| PLAN-SRB-1404 | Electrical Engineering bachelor's chart for 1404 onward | Electrical Engineering department recommendation, Islamic Azad University Science and Research Branch; 1404 onward with tables and appendices | 25 | `0adc49c859a3710e52afa090f74ba7a051a5a5767291012c51226e41c4368ca1` |

The raw files were not uploaded to the public repository. Page references count from the first PDF page, not the document's printed page numbers. The review sampled approval structure, credit tables, rules, elective packages, term suggestions and appendices; it did not reconcile all 449 pages line by line. Some extracted digits in the older file were wrong; page images took precedence. Neither authenticity nor the university's actual implementation was independently verified.

### Differences between the reference versions

| Topic | REF-EE-1400 | REF-EE-1403 |
| --- | --- | --- |
| Reference credit total | 140 | 140 |
| Categories | General 22, foundation 26, core 51, required specialty 15, specialty electives 11, electives 10, project 3, internship 2 (p. 5) | General 22, foundation 20, required specialty 77 including core 56 and specialty 21, specialty electives 13, skills 5, project 3 (p. 9) |
| Circuits II and Electronics II | 2 credits each (p. 10) | 3 credits each (pp. 15–16) |
| Physics II | Physics I prerequisite (p. 9) | Prerequisite cell blank (p. 14) |
| Physics laboratory | Two separate courses (p. 9) | One course with Physics II as corequisite (p. 14) |
| Internship | 2 credits and 240 hours (p. 5); at least 95 passed credits in a sample package (p. 11) | 2 credits and 300 hours, with at least 90 passed credits (p. 38) |
| Project | 3 credits and at least 95 passed credits (p. 11) | 3 credits and at least 95 passed credits (p. 17) |
| Soft skills and workplace observation | Different structure in the older version | Soft skills: 2 credits with a 65-credit requirement. Workplace observation: one credit split into 0.5 theory and 0.5 practice (p. 38) |

Page 2 of the newer reference records the 1403–1404 academic year as its starting period and the replacement of the 1400 approval. The newer local recommendation says 1404 onward. The actual local chart for the 1403 Science and Research Branch intake still needs confirmation. Approval year and local intake year are separate; never map by proximity.

### Model and rule engine requirements from the samples

- Keep stable course identity separate from versioned chart attributes: name, code, total/theory/practical credits, contact hours, category, prerequisite, corequisite and minimum passed credits can differ by chart/version and, if needed, track. A change must not alter earlier transcripts or credits. A course merger or split, as in the Physics labs, does not confer automatic equivalency.
- Support fractional values such as 0.5 theory and 0.5 practical credits, with exact arithmetic at a suitable scale. An unknown value is not zero or unrestricted.
- Model elective groups and quotas in addition to required/elective status: number or credits, minimum/maximum/exact requirement, theory/lab type, permitted set, priority and no double counting. REF-EE-1403 pp. 19–20 shows three out of seven theory courses and three out of six labs, with 12 specialty elective credits for electronics. REF-EE-1400 p. 11 shows three labs from a list. These are version-specific examples, not defaults.
- REF-EE-1403 p. 8 discusses choosing one or a combination of specialty packages. Mandatory single-track selection may not fit every approved model. Support combination and credit allocation only after confirming local scope, not as permission for every student.
- Keep AND/OR expressions, passed prerequisites, passed or concurrent corequisites, minimum earned credits, term conditions, elective-package rules, and sourced scoped exceptions distinct. Both versions show combinations of prerequisites and corequisites. Do not conflate the two.
- Course classification, delivery type and accounting are independent axes. Elective and Islamic studies groups, credits beyond the cap, skills courses, practical hours and equivalencies require reasons and source evidence. Do not activate local Islamic studies rules or caps without independent approval.

### Department-recommended plans

The first five pages in both local plans show semesters 1–8 by track. Generic slots for a general course, Islamic studies, an elective specialty course, or labs from a set are not unique courses. A proposed plan can reference a course, a choice group, or a resolvable placeholder. For example, PLAN-SRB-1402 p. 2 mentions an antenna-related special-topics recommendation for the telecommunications track; keep it as a local proposal or condition pending approval, not a Ministry rule for all majors.

Allow an authorized manager to define a complete, partial, multiple or absent suggested plan. A proposed plan never guarantees next-term offerings. The student and cohort planners still use the verified chart, applicable rules and actual offerings if a recommendation is absent. Show divergences next to both sources and page numbers for review. Never overwrite one source automatically. Use these examples for synthetic tests and design, not as official seed data.

### Additional acceptance criteria

- Two intakes in one major and two versions receive different credits and conditions where appropriate, without access crossing scopes or later versions changing prior calculations.
- Separate 95- and 90-credit fixtures cover below, at and above the threshold. Count only passed credits under that version's rules.
- Reject invalid or duplicate combinations for three theory courses and three labs; sufficient capacity or overall credits do not substitute for group quotas.
- Support half-credit theory/practice, no suggested semester, placeholders and incomplete plans without inventing values.
- Keep the approval date, reference effective date and local intake independent. If the mapping is missing, show **chart assignment pending**, not the nearest chart.
- Require manager role, source and page recording, comparison, draft and human approval. Do not change active rule behavior before approval.

## Second review: all academic structures, not only Electrical Engineering

The owner identified the four files as structural examples, not binding templates. Degree level, major, track, course length, university and intake vary. The two Electrical Engineering references describe a four-year degree with eight regular semesters and 16 teaching weeks per semester (REF-EE-1400 p. 5; REF-EE-1403 p. 8). Do not apply those defaults to other programs. Support continuous and non-continuous degrees, shorter or longer programs, research-based programs, track or no track, internships, theses and non-semester calendars. Number of regular terms, term length, summer sessions and maximum study duration are separate settings.

### More detailed reference structure

- REF-EE-1400 p. 8 includes limits by general-course category and at least two sessions weekly for Persian language and general technical English. Pages 11–13 list packages and three-lab selections, p. 14 shows adviser approval for elective specialty courses, and p. 15 records allowed outside-major or graduate electives with approval and no overlapping content. Category membership, outside-major permission and human approval are distinct from simple prerequisites.
- REF-EE-1403 pp. 5–6 list version changes: removals/mergers, titles/credits, category shifts, employability skills and mission or regional assignments. Pages 9–10 cover credit distribution and 12 marked credits, pp. 18–35 six specialty packages and separate theory/lab quotas, pp. 36–37 electives, and p. 38 skills. Chapter 3 starts at p. 39 and keeps characteristics and syllabi separate from the summary. Marked credits are not another 12 on top of 140; do not double count.
- REF-EE-1403 p. 5 describes Artificial Intelligence and Digital Transformation as an added elective, while p. 17 lists ELE-325 in the main table. Flag the apparent discrepancy for review; do not choose a section automatically.
- The two local plans, pp. 1–5, each describe five proposed paths; the reference version has six packages. Approved packages are not necessarily tracks offered at the campus. Official enrollment track, student preference and elective package can be distinct.
- Department recommendations may include summer guidance, project and internship conditions, generic Islamic studies/elective slots, specialty appendices and local rules. Record the provenance and type of each row rather than treating the entire PDF as a single chart.

### Islamic Azad University appendices and regulations

- PLAN-SRB-1404 pp. 21–22 has older Islamic studies guidance (16 credits in the first table, one two-credit title per term, and a separate second table). Pages 23–24 include a 1403/11/07 letter about curriculum trees and a continuous bachelor's table with 17 credits. Page 24 includes exceptions by program, intake, prior courses, special cap, grade accounting and approval from the Islamic Studies department chair. Explain scope and included/excluded items; 16 and 17 must not be declared contradictory or unified without verification. The letter mentions associate and non-continuous bachelor's trees, but only the continuous bachelor's table is in this file.
- PLAN-SRB-1404 p. 25 and PLAN-SRB-1402 p. 12 show examples of enrollment conditions: passed prerequisites; passed or concurrent corequisites; exceptions if the prerequisite was previously failed or dropped; minimum and maximum credits, previous-term GPA, probation, final term, summer and over-cap courses. This is evidence of rule types, not universal values or verified current regulations. Review the formal and plain-language wording of clause 2 about withdrawing the dependent course before inferring transcript behavior.
- PLAN-SRB-1404 p. 24 discusses Islamic studies limits even in the final term or summer and approved exceptions. A prerequisite waiver or overall cap override from p. 25 does not automatically override an Islamic studies limit. Cap counting, graduation credits, GPA accounting and course count can be independent. Keep sensitive exception evidence out of public fixtures and GitHub; the engine receives only the necessary verified authorization state.
- Department rules, university regulations, Islamic studies curriculum trees and the Ministry reference are separate authorities with their own scope, effective date and approval. Document precedence explicitly; a newer date or narrower scope alone does not permit overwriting a source.

### Implementation sequence

1. Define adjustable program and optional suggested-plan models, including independent summer terms and choice placeholders, without fixed duration.
2. Separate course identity and versioned credits and accounting.
3. Separate enrollment eligibility from completion rules, elective quotas and approved exceptions.
4. Map references and appendices to drafts and report conflicts for review.
5. Implement manager and student workflows; test multiple academic structures with distinct synthetic data, not official Electrical Engineering seeds.

The second review examined structure and educational appendices, not every syllabus or independent authenticity and currency. No rule from the appendices was activated.

### Code status recorded during the second review

Study plan draft domain code in `src/domain/study-plan-draft.ts` established a separate contract with identifiable regular, summer and other terms, absent or partial plans, course and choice rows, and scope validation. Its `tests/study-plan-draft.test.ts` covered ten cases, including five synthetic term counts. At that checkpoint it was not connected to the database, API, interface, quotas or duration rules. Validate and scope real input at the server. CI was not yet confirmed at the time of this record.


## Current implementation boundary — December 9, 2026

At main revision 33a44fda86c45869094929630fcfc57d98118db2, the [course-assignment route](../server/routes/curriculum.ts) still validates suggested semesters as integers from 1 through 16 and defaults a missing value to 1. A stored 1 cannot, on its own, distinguish an explicit recommendation from a default. Do not recast these historical values as source-verified or automatically clear them.

To replace the default safely, accept an explicit unspecified state through the assignment API, stored chart and editor together. Trace every reader of the field before migrating it, including planner rankings, demo fixtures, export, clone and publishing. Prove a chart without recommendations can still be published, deliberate semester-one guidance remains intact, and no existing student plan or rule changes. The independent study-plan draft contract has no production caller in this revision. The [department offering planner](DEPARTMENT_OFFERING_PLANNER.md) is a separate capability: academic chart membership does not establish department ownership or an actual offering.

## Assignment deletion safety — December 5, 2026

The accepted main snapshot `ab680b8aa5633f81275386c15a3dd6eb0e36c690` still cascaded rule removal on the last course assignment. This port of the previously tested integration-branch guard makes common and exact-track deletion explicit, checks affected prerequisite and corequisite references before mutation, preserves rules, and restores in-memory assignments on a failed write. The browser-only demo uses the same reference check. Four regression cases cover shared versus track scope, ambiguous query input, write failure, and demo behavior. Existing survey protection remains intact. Full published-version immutability, version-specific credits, historical rule migration, and live deployment remain separate work. The previous integration branch is 152 commits behind main and is not being merged wholesale. No real student data or production settings are used. This new PR requires its own gate.

## Current catalog and curriculum persistence boundary

The current application has no persisted historical study-plan-draft endpoint from #163. Do not copy that obsolete storage path implicitly. Current student-plan wishlist and priority references (including legacy numeric rank maps), historical demand course/track references, and pinned or historically referenced chart IDs prevent destructive deletion. Draft-only and published academic constraints remain unchanged. All direct curriculum writes and academic catalogue mutations use the existing single-process visible-replacement contract: roll back only before file replacement; keep visible state after an uncertain directory flush, return 503 and require a fresh read before retrying. This is not a guarantee of persistence through power loss. Reject non-string/non-null track values instead of treating falsy values as common scope. Synthetic tests cover early and late failure, no duplicate attachment, preserved references and invalid track inputs. No real data, academic policy, role changes or production actions. #163 remains open for its unintegrated historical feature.

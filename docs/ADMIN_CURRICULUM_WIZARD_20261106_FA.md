# Explicit curriculum chart creation by major and intake

Historical implementation record, November 6, 2026.

## Problem

The admin creation form previously took the first university, degree level, major, campus, and intake from existing data without asking the administrator. This could create a chart for the wrong cohort or major. The editor also listed tracks from all majors and allowed any course as a prerequisite source. The form held `suggestedSemester` without a visible control, and the desktop table required horizontal scrolling on a phone.

## Changes in the original implementation

1. Creation has two sections: explicitly choose the university and campus, degree level and major, and intake; then enter the title, version, and reference. No identifier is taken from the first seeded record. Missing or incompatible selections block creation. Changing the university clears the prior campus; changing the degree level clears the prior major. A network or API error leaves the entries intact.
2. Creation submits `status: 'draft'`. Activation follows the existing safe publishing path after courses have been assigned. The form does not infer a university policy, a general-education rule, or a degree-specific rule.
3. The list is searchable by title, major, and intake. Filtering does not clear the selected chart.
4. Only tracks in the chart's major are listed. Prerequisite and corequisite sources must be active courses in that chart, and a course cannot reference itself. Server-side validation remains required.
5. The form exposes a suggested semester from 1 to 16 for each course, and the course list displays that value.
6. On phones, cards show relationship and removal controls at least 44 pixels tall. The desktop table remains available.
7. A late detail response for a previous chart must not replace the chart most recently selected.

## Scope at the time

- This work did not finish semester-by-semester planning through graduation. That work and using real instructor assessment were later P0/P1 priorities.
- This part of the application had no independent faculty data model. Design the relationship among university, campus, faculty, and major across the API and data, and review it with the owner before introducing a real faculty field. Do not add a cosmetic field.
- The original change left the publication language as then configured, and did not change the temporary demo, landing page or palette, current VPS, or Tekin. Follow the [current GitHub publication language](GITHUB_PUBLICATION_LANGUAGE.md) for new repository prose.
- Do not change the general-education curriculum rules for non-medical continuous bachelor's programs at Islamic Azad University without a precise specification and owner approval.

## Acceptance criteria

- The five scope choices start empty, and creation requires explicit selection.
- Changing the university or degree clears the child choice. Incompatible or inactive choices are not displayed.
- In the chart list, search across multiple charts and confirm that titles and intakes are readable and the current selection persists.
- In an electrical engineering chart, no other major's track or out-of-chart prerequisite source appears.
- Each course's suggested semester is visible, and the server validates the range from 1 through 16.
- TypeScript, Vitest, and the build pass on the exact PR commit. Visual acceptance on an iPhone and desktop and separately publishing the demo come after code tests.

## Rollback

Revert the original PR. It did not require a migration or conversion of existing records.

## Design clarification, November 27, 2026

This document covers the base creation workflow only. The distinction between an approved Ministry of Science source, a university implementation chart, and an optional suggested plan, along with import and versioning, is defined in the [curriculum source and import reference](MINISTRY_CURRICULUM_SOURCE_AND_IMPORT_FA.md) and [issue #141](https://github.com/mohammadrezamie/DarsChin/issues/141). A suggested plan must not be a condition for publishing a chart.

Four owner-provided samples had received an initial review. The chart form needs to cover units associated with the version, minimum completed credits, elective groups and quotas, fractional credits, and a placeholder for a suggested plan. The [reference document](MINISTRY_CURRICULUM_SOURCE_AND_IMPORT_FA.md) records the comparison and acceptance criteria; the note was not evidence that the operational form had changed.

# Mobile-first redesign of the manual registration queue

October 28, 2026 (1405/08/06). Write scope: `mohammadrezamie/DarsChin` only.

## Owner priority

Balance frontend, backend, UI, and UX development, with a polished real student workflow on mobile first and desktop next. Repeated infrastructure or security work cannot replace product usability. When continuing development, fix an observable UX or user-flow defect where possible, and couple backend changes to the flow they support. Existing security and privacy constraints still apply.

## Observed problem

Each row always showed up, down, copy, and mark-done controls. On phones the actions wrapped and made the list needlessly tall. Quick copying and editing order competed visually. Cutting full course or instructor names to save space was not acceptable.

## Implemented design

- In the default fast-registration mode, show copy and manual mark-done actions with touch targets of at least 44 px.
- Provide a separate reorder mode for queues with multiple courses. Move controls replace copy and marking, and an explicit finish action exits. Use `aria-pressed` and `aria-controls`. Existing callbacks and server results determine save success.
- Keep course names in full without line clamp or ellipsis; allow natural wrapping. Show instructor, day/time, group, and code in the row metadata.
- Preserve fail-closed handling for synthetic DEMO codes, unverified academic conditions, and incomplete rule or student-history loading. Group details and warnings remain expandable rather than another permanent button.
- This UI change required no new API, academic policy, or other repository.

## Recorded verification and limits

- A sandbox checkout built from GitHub source passed `bun run qa:full`: frozen install, TypeScript, 327 tests in 60 files, extension/Vite/Express builds, and synthetic API smoke.
- Chromium tested the production build at `/demo/student` with at least two courses at 320/360/390/430/768/1440 px. Row copy/mark actions, hidden reorder controls in normal mode, entry and exit, visible up/down controls in reorder mode, zero document-wide overflow, and no JS errors passed.
- Real Safari/iOS, real students, actual permissions and offering codes, and VPS deployment needed independent checks. No live Educationalyar test was executed.

Next: continue student and administration UI refinement, unify navigation/font/theme across mobile and desktop, document visible before/after checks, and improve APIs only as needed for those flows. Keep existing security and persistence work protected without allowing it to displace all product development.

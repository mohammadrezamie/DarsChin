# Temporary demo, student UX, and landing rollback

November 2, 2026.

## Owner decisions

- The demo is a **temporary review and testing tool** for the owner, not a permanent public feature of the finished product.
- Preserve the completely synthetic student and administrator demo links and data in GitHub Pages and existing builds until the owner explicitly decides otherwise. Do not remove the demo while it is needed for debugging.
- The owner preferred the landing design before the color changes in PR #117. Revert that PR's strong purple/pink treatment and hero changes to the earlier turquoise/jade presentation while retaining its course, instructor, and registration queue behavior. This is a dated design decision, not a claim about the current palette.
- Prioritize usability over subjective color changes. Tie each change to a real user problem, a test, and explicit acceptance.

## Future demo retirement

The Vite build flag `VITE_PUBLIC_DEMO` stays enabled by default. After the owner's explicit decision to retire the demo, set `VITE_PUBLIC_DEMO=false` at build time for the public app. That removes public demo links and the `/demo`, `/demo/student`, and `/demo/admin` routes; the hero leads to registration instead. The independent Pages build with `VITE_STATIC_PREVIEW=true` remains a synthetic-only test site unless the owner explicitly changes that scope.

Front-end route hiding is not authentication. Static JavaScript can still contain demo code. Complete removal from the product requires separate packaging and builds plus tests that the retired surface cannot be accessed. Do not toggle this flag on the live service without authorization.

## Student UX changes recorded here

- Resume course or instructor selection from the actual student's progress after returning or refreshing.
- After selecting the primary instructor, a server refresh must not send the student back to course selection.
- A different account or term must not inherit the previous student's step.
- The first step clearly asks for courses only. Instructor and group choices belong to step two.
- The change does not modify academic rules, transcripts, personal information, the VPS, or the Tekin repository.

## Acceptance checklist

1. Compare iPhone and desktop landing layouts to the pre-PR #117 version. Visual confirmation was not available at recording time.
2. Open the student demo without signing in; choose courses, enter instructor selection, change the primary group, reorder an alternative, copy a code, go back, and refresh.
3. Preserve the previous account's data, prevent demo data from reaching the production API, and keep administrator controls hidden for real students.
4. Run TypeScript, Vitest, and build checks on the exact commit. Verify the live deployment independently of CI and the merge.

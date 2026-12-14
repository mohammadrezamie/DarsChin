---
name: vahedchi-visual-qa
description: Qualify real VAHEDCHI product UI in browsers; distinguish visual review, task usability, accessibility and functional CI.
---

# Visual and task QA

- Use the exact candidate and actual rendered browser screenshots, not generated mockups, CSS-only claims or fabricated scores.
- Test 320/390/768/1440 CSS px where applicable; light and dark; keyboard, touch, reduced motion and forced colors. Check actual overflow, focus, contrast, readable Persian, hierarchy, one primary CTA, alignment, spacing, and no accidental legacy identity or mascot engineering controls.
- Trace a real task from home to a student workspace and from management entry to an authorized action. Verify no changed permissions, real API access from static builds, or mutation on navigation. Check loading/empty/error states and safe demo disclosure.
- Preserve preexisting functional regression suites. A rejected experiment can be tested using a dedicated build-only internal switch, never a customer route, query parameter or hidden user setting. Test the default public build separately, including Pages path.
- Record artifact IDs, exact commit, browser matrix and findings. Review screenshots visually, not just automated geometry. State what is untested. Request actual human visual acceptance before calling design finished; do not self-certify taste from test counts.

- Check exact approved SVG and stable VACHI name against docs/design/APPROVED_IDENTITY.md. Read local Vercel interface guidelines and relevant modern web guides first. Public GitHub Actions are owner-authorized for full multi-browser coverage; report failures and preserve original assertions.


Owner's December 14 rebuild rejects the previous visual baseline even though it passed CI. Explicitly labelled synthetic owner-review candidates may show the developing VACHI without research controls; do not publish that render operationally until accepted. Compare actual route screenshots to the rejected baseline, not just the preceding commit.

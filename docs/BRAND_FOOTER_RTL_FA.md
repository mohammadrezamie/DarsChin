# DarsChin official footer and Persian layout rules

Owner decisions [OWN-031 and OWN-032](OWNER_DECISIONS_FA.md), October 26, 2026.

## Branding and attribution

- DarsChin is a project of Tekin Novavaran Ayandeh. The footer links the company name to [its HTTPS website](https://tnacompany.ir/) in a new tab using `rel="noopener noreferrer"`.
- The approved display text states that all material and intellectual rights in DarsChin belong to Tekin Novavaran Ayandeh. Keep that text Persian in the product.
- Display © and the current year, preferably the Solar Hijri year appropriate for the visitor. The copyright symbol does not claim trademark registration.
- This decision applies to the DarsChin product only. The company site and repository remain unchanged unless the owner makes a separate request.
- Do not add a company registration number, registered-mark symbol, university license, or suggestion of university endorsement without official evidence.

## Component and layout

- Use one `src/components/SiteFooter.tsx` across the landing page, demo, student and administration workspaces, login, and password recovery.
- Avoid duplicate semantic footers. Local demo notes can remain separate in text or an aside.
- The mobile footer is centered and readable; wide layouts should stay balanced. Persian remains RTL. Only an inherently left-to-right value such as a URL or code uses LTR.
- The company link must work in the demo independently of the DarsChin production backend.
- Remove forced right alignment from `.darschin-page :where(h1, h2, h3, h4, p)`. Keep RTL and right alignment as defaults, while preserving intentional centering and component-specific alignment.
- Using `dir=ltr` for a code, phone number, URL, or clock value does not make surrounding Persian copy left-aligned.

## Acceptance

1. A single correct footer appears on every route, with no fabricated or unrelated company claims.
2. Check attribution copy, dynamic year, and both themes.
3. Intentional centering for the hero, empty states, and calls to action works while Persian tables and forms remain RTL.
4. Execute SSR, CSS, and mobile 320/390/430 px QA on the exact candidate before merging. Do not equate an unrun check with a pass.

Initial status: the owner decision was recorded on main; implementation used a separate review branch to avoid overlapping course-demand work.

## Recorded implementation, October 28, 2026

- `SiteFooter` was moved into the React shell so the landing, demo, guide, authentication, and real workspaces display exactly one footer. Demo-specific information remains in an `aside role=note`.
- The approved Persian attribution, accessible HTTPS company link, and dynamic Solar Hijri copyright year were implemented without invented registration or license details.
- Routes with the mobile dock add `pb-28` to prevent overlap; desktop spacing remains unchanged. The forced right-alignment rule was removed without losing the Persian RTL default.
- Source provenance: 327 nonbinary files matched the GitHub hashes at `94466ca576d0feb858a4bc2cec7d31e81543e31e`; the generated extension ZIP was excluded from that audit. Full QA passed, including 354 tests in 65 files, TypeScript, Vite and Express builds, and API smoke.
- Chromium completed 70 visits: seven routes at 320/390/430/768/1440 px in two themes. A single footer, attribution, company link, theme colors, no horizontal overflow, and no page errors all passed. Student demo bottom spacing was 112 px at 390 px and 24 px on desktop.
- Physical Safari/iPhone and live VPS were not tested. A GitHub merge does not publish to the VPS; other repositories were unchanged.

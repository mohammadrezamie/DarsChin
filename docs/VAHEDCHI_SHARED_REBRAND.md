# VAHEDCHI shared-surface rebrand and release map

The existing two-flag synthetic preview now selects the brand across shared navigation, authentication, demo, help, planner, footer, loading state, browser title and favicon. The new calendar mark is stored as one reusable SVG. Existing production name, install manifest, domain, account/role checks, routes, storage keys, API contracts and academic logic are unchanged. The preview removes the production manifest link rather than claiming installability. Scoped CSS introduces brand tokens; semantic safety/warning colors stay unchanged. Local anchor clicks in the hash-routed preview focus and scroll to section IDs without changing the route; external and modified clicks retain default browser handling.

## Release migration checklist

| Area | Candidate action | Gate |
| --- | --- | --- |
| Shared UI and preview metadata | Current batch | exact-head CI plus opt-in browser review |
| Production title, PWA identity and icons | Keep old until cutover | installed-app compatibility and scope review |
| Repo slug and Pages | Proposed Vahedchi | audit build base paths, links, actions, preview artifacts and Graphify reindex |
| Domain and hosting | vahedchi.ir | owner registration, DNS/TLS, CORS/cookie origin checks, old-host redirect and rollback |
| Software license | AGPL-3.0-only proposal | verify contributor rights and dependency notices; preserve historical MIT |
| Mascot | VACHI provisional, actual 3D | owner name review, motion/performance and visual acceptance |

Graphify index d6e34d3fdde79d3d81d838c43605e8f4bc86c3e4 remains behind main ea1364abcbe8d79d6ca2c87a3d75e7791765e261; BrandMark/BrandWordmark impact identifies navbar, landing, auth pages and HeroSection, with mobile-first-student-conversion linked. Exact branch sources checked. Prior head ab019c66f3d9403f54c1b36e998f17e2ef55d20b passed all four gates. New tests cover brand selection and fragment recognition; actual candidate and opt-in browser verification pending. No new images, merge, rename, license activation or deployment. Rollback: disable the preview flag.

Owner subsequently approved VACHI as the final creative name. Trademark and production gates remain pending. A fresh IRNIC query on December 13 returned no entries for vahedchi.ir.


### Keep the student guide attached to the current task

Opening Help from the student demo header or the student mobile sheet now offers a return to the same workspace and an applicable registration subview. Router state contains only an allowlisted surface, tab and review/edit mode; it never includes user data, an arbitrary URL or authority to access a route. Public Help still opens without a return shortcut. The guide now includes the existing wishlist instructions alongside all other student destinations. No API, official registration, demo state write or deployment behavior changes.

# Landing redesign and a clearer student journey — November 27, 2026

**Current authority:** [OWN-DESIGN-AUTONOMY-20261212](DESIGN_AUTONOMY_20261212.md) supersedes every fixed color, material and visual style preference in this historical record. The product and verified usability requirements remain applicable.

**OWN-LANDING-024 · P0 · Design and acceptance criteria; awaiting owner visual review.** Tracking: [Issue #142](https://github.com/mohammadrezamie/DarsChin/issues/142).

## Problem reported by the owner

The landing page did not make its student context clear or explain at a glance what students could do with DarsChin. The design should feel professional, modern, technology-focused, minimal, and calm. At this checkpoint, heavy multicolor gradients and the jade/saffron palette were rejected in favor of white and gray with restrained university blue, plus navy for the dark theme. The approved colors at that time were `#2455A6`, `#FFFFFF`, `#F5F7FA`, and `#17253C`. Educationalyar is the legacy path; Me'yar is the current university portal. DarsChin must not be tied to the name, URL, or API of any one portal.

## Primary message

Proposed copy for owner review: **“Know your plan before course registration.”**

DarsChin helps students find the curriculum for their program and entry cohort, understand course status and prerequisites, submit course demand, check scheduling conflicts, and build a personal plan. DarsChin does not complete official enrollment on behalf of the university. A future integration would need separate evidence of official authorization and functionality.

## Three questions the page should answer in ten seconds

1. Who is it for? Students, department heads, and academic administrators.
2. What problem does it solve? Uncertainty about curriculum, eligible courses, course demand, and schedule conflicts.
3. Where do I start? Clear student sign-in and account creation, separate department-head sign-in, and any demo explicitly labeled as sample data.

## Proposed landing structure

1. **Simple header:** Brand, student and department-head sections, guide, theme, sign-in, and the primary action.
2. **Hero:** One factual promise, two lines of explanation, primary and secondary actions, and a real product-flow image rather than unrelated decorative art. Label demos and sample data clearly.
3. **Student journey, five steps:** Select university, campus, degree, program, and intake; see the verified curriculum and track; check course status and prerequisites and submit course demand; build and compare conflict-free schedules; produce a personal registration queue and finish in the official university portal.
4. **Department journey:** Define or import approved curricula with versioning, add track branches, optionally publish a recommended term, survey multiple cohorts, work with real class groups, and generate patterns that minimize attendance days.
5. **Product views:** Show understandable student and department screenshots using synthetic data, with an explicit demo label. Visually distinguish recommended sample terms from approved curricula.
6. **Trust and transparency:** Show the curriculum source, edition or cohort year, last review, origin of group data, portal connection status, known limitations, and privacy.
7. **Short FAQ:** DarsChin does not replace Me'yar or complete official enrollment without a verified integration. The curriculum and other functions still work without a recommended term. Real groups are guaranteed only when authoritative data is available for that term.
8. **Footer:** About, guide, privacy, contact, service status, and configurable official links.

## Configurable university portal

The current portal is Me'yar. Use one provider configuration rather than hardcoding its name across components: display name, official URL, status (`manual`, `unverified`, `verified`, `disabled`), authorized input methods (`manual`, `file`, `connector`), student guidance, and last verification date. Configuration governs copy and permitted navigation; it does not imply an API or automatic integration. A future portal change should not require rewriting the curriculum or scheduling engines.

## Design and wording

- The recorded palette used university blue `#2455A6` for the main action, white `#FFFFFF` and light gray `#F5F7FA` for backgrounds, and navy `#17253C` in dark mode. Avoid multicolor gradients and stacks of saturated cards. Calculated ratios: blue/white 7.18:1, blue/gray 6.69:1, navy/white 15.37:1. These combinations do not establish contrast for the entire interface.
- Use one hero, one dominant action, short headings, and enough space. Tell the student journey in order instead of showing the entire feature set together.
- Write in student terms such as “My curriculum,” “Which courses can I take?” and “Which classes conflict?” rather than using engine terminology. Product copy stays Persian.
- Department heads should have a separate, professional path; administrative features should not confuse students.
- Design for mobile first, correct RTL, local fonts, 200% zoom, WCAG 2.2 AA contrast, and reduced motion.
- Do not claim user or university counts, intelligence, or a live integration without evidence.

## Acceptance

- In a five-second test, a student unfamiliar with DarsChin can explain what it does and where to start.
- Students can follow the five steps on mobile and distinguish verified, recommended, and sample material.
- Department heads can find curriculum management and pattern generation from the landing page without exposing unnecessary detail to students.
- Every call to action reaches a legitimate and authorized destination; demos and synthetic data are clearly labeled.
- Current copy does not refer to Educationalyar. The Me'yar name and URL come from provider configuration only.
- Review the exact-SHA preview at 320, 390, 768, and 1440 px, in both themes, in a mobile browser, and with reduced motion. Obtain owner visual approval before claiming completion.

**Boundary at this checkpoint:** This was a requirements and content-design record. The original PR had not changed the landing page or received the owner's reference files.

## December 6, 2026 — visual comfort correction

Owner feedback (#294) supersedes the earlier strict palette requirement: university blue is an accent, not a restriction. The proposed implementation uses a neutral light canvas `#F5F7FA`, white surfaces, graphite dark canvas `#171C24`, elevated dark surfaces `#222A36`, subdued text and a muted blue accent. Remove the conflicting jade/saffron gradients and unnecessary glow. Semantic success, warning and error colors remain independent. Existing legacy teal brand utilities map to blue to keep shared screens coherent; review any exceptional categorical uses. Browser chrome, app shell and PWA metadata use the same palette. Core text contrast and rendered theme checks are included; full component-level visual/contrast review and owner acceptance remain open. No live deployment is claimed.


### Liquid Glass refinement

The owner explicitly requested a richer visual language and Apple-inspired Liquid Glass. This iteration uses bounded translucent navigation and landing panels, inset highlights, restrained optical shadows, blue/violet/aqua accents and a shared original vector logo representing a book and arranged course tiles. Data-heavy cards remain opaque. Reduced-transparency, higher-contrast, print and mobile fallbacks are included. The bundled variable Persian font remains in use with a refined heading hierarchy; a distinct licensed display typeface and optional text-free illustration are future review items. This is a web approximation, not Apple's native rendering engine. Previous CI failure details: four tests pinned the old palette and the browser compared `#fff` to `#ffffff`; assertions now verify the new palette and normalize short hex notation. New-head CI and actual visual review remain pending.


### Preferred concept and text-free artwork policy

The owner prefers the second brand concept: layered course/term tiles topped with a graduation cap, blue/violet/aqua glass and a small gold accent. The initial production-friendly vector reinterpretation replaces the provisional icon on this review branch; the owner has not yet approved the final logo. The Persian wordmark is real Unicode text with locally hosted type, not image-generated lettering. All future generated imagery must be free of text; overlay labels, headings, numbers and controls as live text. Reuse local scalable assets, provide reduced-motion alternatives, and keep interactive controls semantic. No generated raster assets or new typeface binaries are introduced in this slice.


### Product positioning correction and tactile glass controls

Owner clarification: demand is an urgent departmental delivery milestone, not the main product story. The public landing now leads with the academic planning suite (curriculum, rules, recommendations, schedule, records and registration preparation) and places demand as a compact supporting module after the main showcases. Demand functionality and access control are unchanged. Shared action controls use tinted translucent fills, capsule geometry, rim reflection, depth and restrained press feedback, with solid contrast fallbacks. This is an optical CSS web approximation rather than Apple's native refraction engine. No new raster art or typeface in this change. Exact-head CI and live visual review remain pending; do not promote to production.


## December 13, 2026 — approved identity clarification

The approved VAHEDCHI / واحدچی product name, original logo, and VACHI / واچی character are final and must not be replaced or reinterpreted as a new brand. The visual autonomy charter delegates the wider product visual language and frontend architecture, not the approved brand identity. All color, Liquid Glass, Apple-style, and artwork proposals in this document are historical proposals superseded by the current owner decisions. See [the current design autonomy charter](DESIGN_AUTONOMY_20261212.md) and [approved identity](design/APPROVED_IDENTITY.md).

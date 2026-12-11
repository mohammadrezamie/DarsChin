# DarsChin visual identity overhaul — November 2, 2026

> Historical design record. The [later landing and visual-comfort decisions](LANDING_STUDENT_JOURNEY_REDESIGN_FA.md) supersede this palette. The [current GitHub publication policy](GITHUB_PUBLICATION_LANGUAGE.md) supersedes its historical repository language rule.

## Owner decision and goal

The owner wanted a substantial, visible redesign, especially of the color system. The change established shared design tokens rather than recoloring an isolated control. Persian product copy, RTL layout, app-like mobile navigation, and locally served fonts without external requests were retained.

## Palette and implementation at this checkpoint

- **Primary: deep turquoise and jade.** A visual reference to Iranian design and a consistent brand accent, with darker shades for readable text and primary actions.
- **Accent: warm saffron.** Used for details, secondary gradients, and emphasis without competing with error or success states.
- **Light:** A pale-green paper-like background, warm near-white cards, green-charcoal text, and subtle jade borders.
- **Dark:** A green-charcoal background, deep teal cards, light text, brighter turquoise and saffron; not a simple inversion of the light theme.
- **Forms and cards:** Soft borders, modest shadows, uncluttered reading areas, and a visible focus ring, using tokens from `src/index.css`.
- **Landing:** Light radial background, subtle geometry, turquoise/saffron gradient heading, a distinctive preview, a demo card, and a coordinated dark final section.
- **Application:** Shared header and visual language across navigation, controls, planner, recommendations, records, curriculum administration, rules, and sign-in. The mobile student dock retained translucency and Safe Area support.

### Key tokens at this checkpoint

| Role | Light | Dark |
| --- | --- | --- |
| Background | `#f4faf7` | `#0a1b1d` |
| Card surface | `#fffefa` | `#112c2c` |
| Main text | `#173b37` | `#edfaf4` |
| Brand | `#0f766e` | `#5de0c7` |
| Accent | `#945916` | `#f4be72` |
| Border | `#d4e8dc` | `#315450` |

## Scope and acceptance gate

- Added semantic light/dark styles for the header, brand mark, primary actions, cards, hero, demo, forms, both workspaces, and mobile dock.
- Replaced blue, indigo, and violet brand colors across primary pages and frequently used panels. Semantic red errors, green success, orange warnings, and capacity limits were largely independent of the brand palette.
- Aligned `index.html` and `ThemeContext` so browser/PWA chrome used a consistent color during startup.
- `tests/persian-design-identity.test.ts` checked contrast for main text and brand colors in both themes, tokens and entry routes, and continued coverage for Reduced Motion, Safe Area, and Forced Colors.
- `bun run verify` was required on the exact PR SHA and the merged `main` revision. It was not a screenshot test or proof of rendering on a physical phone.

## Physical-device visual acceptance

Review 320, 375, 390, 768, 1024, and 1440 px widths in both themes. Check the right-side Persian menu; dock clearance above the iPhone Home Indicator; login and profile forms; landing page, timetable, registration queue, and department curriculum; error and success fields; focus visibility; long Persian strings; and reduced motion. Code checks do not replace this inspection.

## Boundaries of the recorded change

- No new role, permission, feature or menu; no real data, academic policy, or general-education rules changed.
- The active VPS connection, public deployment, and Tekin repository were untouched.
- The historical policy called for Persian GitHub documentation; technical commands and the MIT license remained unchanged.
- The public-repository security review, key rotation, and GitHub Support case remained separate and open at that time.

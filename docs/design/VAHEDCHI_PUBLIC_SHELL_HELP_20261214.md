# Public shell and help integration — December 14, 2026

Parent 486b550aa8006a4c794c07f49a8fb8352a09d5d8 had five successful independent checks and browser preview in progress at initial inspection. The previous slice already addressed hero, tactile controls and accurate weekly geometry. This slice deliberately avoids duplicating that work: migrate remaining public help to the same semantic day/night system, simplify the public footer, and refine mobile navigation. No new pages or dependencies, no Vercel deployment.

## Implemented
- One Persian public help page using the existing canonical section-help content, progressive disclosure and real role-aware landing entry links. No legacy header/theme in VAHEDCHI. Search supports Persian/Arabic letter variants, half-spaces, digits, diacritics and multiword matching; meaningful no-results, count and clear/focus recovery. Demo-only questions excluded in operational mode; existing academic boundary and no automatic official registration retained.
- Header uses real account resolution on help; mobile drawer guards against desktop/repeated opening, closes on Escape or genuine backdrop click and restores focus to desktop navigation on resize. Finite RTL opening and reduced-motion behavior; native modal semantics retained.
- Public footer removes redundant home/account links and Latin URL label, uses canonical navigation labels with one company section, and reduces decorative chrome. Other workspace footer remains compatible. Company URL and legal boundary unchanged.
- Browser checks exercise search variants, empty/reset, keyboard disclosure, actual task link, 390/1280 layout and closing an open drawer at desktop breakpoint. Unit tests cover normalization and literal matching.

## Study and limits
Full 37-entry catalog is unchanged from the preceding study context. Apply information architecture, content design, international typography, component contracts, layout composition, responsive navigation, interaction feedback, native motion, accessibility and browser QA. Graphify 13280a3 main index, exact current sources checked; no new renderer, assets, sync, font, API or dependency. No claim of independent visual acceptance, physical device performance, or completed exact-head CI. Stable-only Vercel policy retained.

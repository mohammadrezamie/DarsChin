# Editorial Campus — visual design research and implementation

Owner autonomy OWN-DESIGN-AUTONOMY-20261212 (#503). Research reviewed December 12, 2026. No copying of reference assets, code, palette or identity.

| Reference | Local design decision |
| --- | --- |
| [Linear March 2026 refresh](https://linear.app/now/behind-the-latest-design-refresh) and [design reset](https://linear.app/now/a-design-reset) | Quiet opaque navigation, cohesive visual foundations, visible task content |
| [Vercel Geist](https://vercel.com/geist/typography) | Consistent hierarchy; retain Persian Estedad/Vazirmatn |
| [Atlassian foundations](https://atlassian.design/foundations) and [tokens](https://atlassian.design/foundations/design-tokens) | Semantic paper/panel/ink/line/action tokens |
| [Carbon disclosures](https://www.carbondesignsystem.com/building-blocks/core/patterns/disclosures) and [NN/g complex applications](https://www.nngroup.com/articles/complex-application-design/) | Reduce simultaneous detail and emphasize primary task |
| [NN/g progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/) | Three concise journey stages, real interactive demo |
| [Canvas dashboard](https://community.instructure.com/en/instructure/kb/articles/664620-how-do-i-use-the-dashboard) | Distinguish agenda and course workbench |
| [GOV.UK multiple tasks](https://design-system.service.gov.uk/patterns/complete-multiple-tasks/) | Clear task status, no mandatory secondary tasks |
| [WCAG 2.2](https://www.w3.org/TR/wcag/) | Reflow, focus, 44px action targets, forced colors |
| [MDN container queries](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Containment/Container_queries) | Demo splits at container width 540px, one-column fallback |
| [Web Vitals](https://web.dev/articles/vitals) | Remove entrance opacity/transform from first content; measure later, not claim a score |

Editorial Campus: warm paper, deep evergreen, readable dark counterpart, natural Persian typography, restrained elevation and original task sequence. Brand unchanged. Public landing experiment only; preserve authenticated design, routes, navigation, official-system boundary, synthetic data and native menu behavior. No new dependencies, fonts or remote images. Show interactive choice and time preview side-by-side when width permits, stacked otherwise. Refine feature hierarchy, honest demo availability, CTA and final band. Exact-head tests and actual screenshot/human visual review outstanding. No claim of WCAG conformance or design acceptance.

Graphify exact main b027589 (2786 nodes,7549 edges), landing/HeroSection/test edges inspected. Previous head 55c125e passed main with 1594 tests in 213 files, auth/demand passed; all browser preview jobs failed at teacher search assertion because saved groups remain visible by design. Keep saved groups, expose reset whenever search/filter active; browser checks unmatched candidate and retained saved counts separately. Research gate pending at inspection. No production deployment.

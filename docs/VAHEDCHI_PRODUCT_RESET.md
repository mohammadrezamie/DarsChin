# VAHEDCHI commercial product redesign — owner reset

December 13, 2026. Owner rejects prior hybrid design (roughly 10% of desired visual quality), mascot appearance and technical controls. This supersedes previous visual acceptance assumptions, not functional or security requirements. Goal: complete original, coherent product across all routes, not another landing-only skin.

## Design research and decisions
Research reviewed December 13:
- https://linear.app/now/behind-the-latest-design-refresh — predictable placement, pruning and alignment of interface and design system. Adopt consistent task hierarchy, not Linear's appearance.
- https://vercel.com/geist/introduction and https://vercel.com/geist/typography — structured palette and typography. Adopt semantic tokens, readable Persian scale and one accent.
- https://www.nngroup.com/articles/aesthetic-minimalist-design/ and https://www.nngroup.com/articles/progressive-disclosure/ — minimize irrelevant information and reveal complexity only when needed. Remove developer/renderer controls, not user-critical academic actions.
- https://developer.apple.com/design/human-interface-guidelines/design-principles and https://developer.apple.com/design/human-interface-guidelines/motion — familiar behavior and purposeful, accessible motion. Avoid ornamental loops as task requirements.
- https://designsystem.digital.gov/design-principles/ — begin with user needs and consistency. Preserve professional workflows and real role permissions.
- https://www.w3.org/TR/WCAG22/ — use AA criteria as acceptance target; keyboard, contrast, focus and target size need evidence, not automatic compliance claims.

Original direction for this slice: warm neutral canvas, ink/plum surface, one violet accent, clear Persian hierarchy, generous spacing, flat practical workspace components. The owner subsequently confirmed the original calendar mark and VACHI character are final; the alternate mark is reverted. The palette is refined to the approved navy/teal family. Do not introduce multiple design languages. The rejected rendering is absent from the default customer build; improve the same approved character, not its identity, and do not restore engineering controls. No hardware restriction imposed; native efficient functionality preferred over gratuitous manual switches. This is not a copy of any reference product.

## First implemented replacement slice
- New default React landing replaces entire previous experimental public landing, rather than overlaying colors on it. Uses actual sample selections and derived units/conflicts, clear demo boundary, real student links and separate education entry. No fabricated marketing claims.
- Shared product token file maps existing color aliases and shared workspace surfaces to one palette, updates mark and shell; retains existing safe academic routes. Replaces duplicate student greeting/cockpit panels with a single responsive header, exposes all eight existing destinations through desktop and mobile navigation, removes the redundant management cockpit while keeping role-filtered search/sidebar, and replaces auth frame with a focused original layout. Individual task screens and tables still require structural migration.
- Previous experiment accessible only in explicit build-time research mode under both synthetic preview flags, not a public route or UI switch. Existing functional research browser assertions retained. Public Pages packaging and Vercel explicit configuration do not enable research; new actual public-build suite tests distinct default experience.
- No new third-party dependencies. No production activation; existing static opt-in boundary remains. No server, API, authorization, curriculum or data changes.

## Full-site migration inventory
| Surface | State in this candidate | Next required work |
| --- | --- | --- |
| Public home / common identity | Replaced, pending CI and screenshot review | Validate typography, mark, light/dark and mobile with owner |
| Student workspaces and registration | Unified responsive header and actual navigation, shared tokens | Redesign task flows, forms, timetable, recommendations, passed, support and all states |
| Department / education / admin | Removed duplicate demo cockpit; shared professional shell, actual sidebar/search, existing permissions | Rebuild tables, filtering, demand, curriculum, offerings and reports |
| Auth / recovery / onboarding | New shared auth layout; login demo disclosure after the form | Review individual forms, onboarding and validation states |
| Help / demo planner / footer | Shared tokens, existing content | Migrate structure, remove duplication and align content |
| VACHI | Rejected prior version excluded from default | Improve the existing approved VACHI execution, art direction, motion and only relevant cues; no technical UI |
| Commercial acceptance | Not accepted | Actual browser evidence, task usability, accessibility, human visual approval, safe integration |

Graphify stale d6e34d3 (2789 nodes, 7553 edges) vs main a96d28fa; Landing impact checked, exact source and current PR inspected. Automated PR review quota exhausted. Previous visual version rejected by owner irrespective of test count. New unit and real default browser checks pending; review actual screenshots before claiming success. No production merge/deployment.

Additional Graphify StudentDashboard and AdminDashboard impacts inspected at stale d6e34d3, exact source and auth frame reviewed. Product browser suite now exercises actual navigation and management search, distinct auth layout, no duplicated experiment controls; preserved archived lab suite. All new checks pending.

Public Pages and Vercel builders explicitly force the internal research flag false; even an inherited environment value cannot select the rejected experiment. The new shared product header/auth layout uses one compact native theme picker. No public technical settings were added.

Owner clarification supersedes earlier ambiguity: name, logo and character final. [Approved identity](design/APPROVED_IDENTITY.md) and [licensed research library](design/LEARNING_SOURCES.md) are binding. The de327906 quality run 49052257225 failed two archived palette assertions (1630/1632 passed); keep both old assertions and explicitly distinguish the product palette. New candidate has not passed CI yet. Graphify d6e34d3 stale; exact Landing and product source inspected. No deployment.

## Student academic-record workspace — independent migration slice

A stacked candidate on the product redesign replaces the records screen's competing introductory blocks with a task-first catalogue: confirmed course/unit summary, visible search/category/completion controls, current result count, reset, and an accessible history table. Optional grade/absence/failed-attempt entry follows the primary checklist. Preserves the existing authenticated read/write/re-read flow, request payloads, eligibility calculation, existing status semantics, and legacy route names; no new dependencies or academic policy. The completion filter means recorded passing status, not an official claim. Course codes use bidi isolation, controls have visible labels, deletion has a specific accessible name, and narrow table overflow remains local. The product-only CSS uses existing navy/teal semantic tokens, explicit selection text and reduced-motion behavior. Existing synthetic browser suite now exercises filtering, reset, empty results, table access and RTL geometry, and captures both record views. Actual browser execution, light/dark visual inspection and human acceptance are still required.

Graphify index `6ced4ad9d50a2aea8cb02bd28b51fa2f17b1ae5c` (2,853 nodes / 7,668 edges) matched main at inspection. PassedCoursesManager neighbors: StudentDashboard, types, API and catalog-search; no directly linked tests in the static graph (weak test-name matches are not coverage). Exact design candidate `4d7ff00333697d9b4186af0129651c5fe8c6448d` source checked; record component does not differ from main in that candidate and #482 does not list it. The product base is five commits behind main, and #514 governance overlaps other base paths, so this slice is deliberately stacked and cannot bypass integrated-head validation. Roll back by reverting this slice without touching server code. No production deployment.

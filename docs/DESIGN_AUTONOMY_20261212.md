# Owner decision: full visual, UX and frontend architecture autonomy

**Decision:** OWN-DESIGN-AUTONOMY-20261212  
**Date:** December 12, 2026  
**Authority:** explicit owner instruction; binding across DarsChin development and future agents.  
**Status:** policy recorded; design and technology selections, implementation, testing and release remain separate evidence.

## 1. Decision and supersession

The owner grants complete discretion over the visual design, user experience, usability and frontend implementation. Choose the most effective original design without asking for approval of every palette, component, navigation, typography, animation, interaction or frontend technology choice. Rebuild the full appearance and interaction architecture from scratch if the resulting product is demonstrably better. There is no calendar deadline or requirement to preserve the existing visual shell. The quality objective is an exceptionally distinctive, internationally competitive academic companion, not a clone or a claim of being the world's best without evidence.

Liquid Glass, Apple aesthetics, previously preferred colors, optical effects, existing components and historical visual benchmarks are optional references. **OWN-LIQUID-GLASS-20261206 is superseded as a binding style instruction.** Prior design records are preserved; conflicting visual instructions anywhere in older documents are subordinate to this decision. Comfort, readability, accessibility, RTL, and functional requirements are not superseded. No design-specific preference is a reason to block a better solution.

## Subsequent owner clarification — December 13, 2026

The public product identity is now finalized: **VAHEDCHI / واحدچی**, the approved logo, and **VACHI / واچی** are locked. This supersedes the earlier statement in section 3 that visual autonomy did not itself select a public name. No alternate product name, logo, or mascot identity may be proposed or substituted. Improve the approved artwork's implementation and placement only. The product's wider visual language, UI/UX, and frontend architecture remain delegated. Domain registration, DNS, and production changes still require their own authorization. See [the approved identity record](design/APPROVED_IDENTITY.md).

## 2. Scope of delegated discretion

- Original visual language, adaptive layouts, iconography, type hierarchy, tokens, component architecture, navigation, interaction model, responsive behavior, animation, and visual identity artwork.
- Evaluate maintained modern libraries, rendering approaches, frontend frameworks, state and data-fetch architecture, bundling and test tooling. Reuse, refactor or replace the current stack based on evidence. Do not select technology merely for being newer or introduce dependencies without a demonstrated benefit.
- Use coherent end-to-end transformation packages with one canonical workflow per task. Remove redundant steps or screens only after preserving capabilities, deep links, permissions and data.
- Prefer evidence-led, accessible, fast and maintainable solutions; benchmark credible alternatives, verify current official documentation and licensing before dependency decisions. Preserve migration, parity and rollback plans for large changes.

## 3. Unchanged product and safety boundaries

The application is a decision-support companion to the official university system, not a replacement for Me'yar. Student and department-head pilot first; delegates primarily read and propose; major-specialist data stewardship and hidden future education workspace remain subject to scoped server authorization. No expansion of real privileges by UI, new academic policy, automatic enrollment, payment, official class creation or unverified provider integration. Keep Persian-first RTL and appropriate LTR handling, privacy, security, source licensing, audit and data durability. Preserve saved plans and academic contracts. GitHub documentation stays English. Do not modify other repositories or deploy production without separate authorization. Public name/domain changes remain separate product decisions; visual design autonomy does not itself choose a new public name.

## 4. Quality evidence, not style or hype

The following are proposed engineering acceptance targets carried forward from #423, not measured achievement or new owner deadlines.

| Dimension | Evidence / target |
| --- | --- |
| Real usability | Baseline and representative pilot tasks; at least 90% unassisted completion target, fewer errors, redundant inputs and steps; record sample size and limitations. |
| Visual coherence | One semantic design system, purposeful typography, hierarchy and states; real screenshots of both themes, all core screens, small mobile and desktop, no clipping or inaccessible controls. |
| Accessibility | WCAG 2.2 AA target; automated and manual keyboard, screen reader, contrast, zoom, reduced-motion and forced-colors review. |
| Speed | Measure production bundle and representative runtime; p75 LCP <= 2.5 s, INP <= 200 ms, CLS <= 0.1 where representative field data exists; distinguish lab and field. |
| Reliability | Exact-head typecheck, unit/domain and API parity, cross-browser Chromium/Firefox/WebKit, security and relevant data integrity gates; no regressions or concealed failures. |
| Technology | Document compatibility, maintenance, licensing, dependency footprint and measurable value; reversible migration, not framework novelty. |

Ordinary visual decisions are delegated, not subject to repeated owner confirmation. Before a stable release, present representative actual screenshots and test evidence for product acceptance; do not infer acceptance from green CI or the grant of autonomy. Do not claim global superiority without comparative evidence. The absence of a deadline is permission to prioritize quality, not to postpone useful delivery.

## 5. Implementation sequence

Start by inventorying current routes and user tasks, capturing baseline screenshots with synthetic data, mapping dependencies and testing coverage. Establish a coherent design direction and evaluate candidate frontend architecture on representative end-to-end slices (student profile/history, eligibility, course selection, teacher/time, weekly/exam output, course-code queue; department demand, instructor evaluation, offering planning and intake patterns). Consolidate shared patterns, then redesign landing/auth/settings/help, preserving hidden role boundaries. Use measurable acceptance and cohesive batches per OWN-BATCH-DEVELOPMENT-20261210. Continue domain work rather than discarding it for a cosmetic rewrite.

## 6. Repository traceability

Graphify main/index b027589f6e8e14d75b51cb70f9b7fea2930a2156 (2,786 nodes, 7,549 edges, 159 communities); ranked theme context/toggle, mobile dock, landing dashboard showcase, student dashboard and browser layout tests. Governing owner log, AGENTS, master contract, security and workflow docs inspected directly. Record via a separate documentation-only PR to avoid interrupting running feature candidate gates in #482; apply the latest owner instruction in both tracks and incorporate the canonical policy during next synchronization. Related #423, #481, #482, #294, #421. No frontend or backend behavior changed in this policy batch.

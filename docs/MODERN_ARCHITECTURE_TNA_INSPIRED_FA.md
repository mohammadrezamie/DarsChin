# DarsChin architecture modernization: October 26, 2026 design record

**Historical owner decision OWN-041.** Keep DarsChin independent, mobile-first and responsive. Borrow architectural patterns such as feature boundaries and reproducible verification, not another project's modules or framework. This record neither authorizes work on another repository nor confirms any deployment. For the current structure, start with [DarsChin architecture](ARCHITECTURE.md).

## Decision at the time

Keep React 19, TypeScript, Vite, Tailwind CSS 4, Bun/Vitest and Express. A version bump or framework migration was not worth disrupting charts, student history and registration planning without measured benefits. Use focused route loading, recoverable rendering errors, theme tokens, responsive container queries and reduced-motion behavior instead of permanent or heavy effects.

| Layer | Intended boundary |
| --- | --- |
| Design | DarsChin theme tokens, local Persian typography, responsive cards, reduced-motion loading states and a usable 320 px demo. |
| Client | Route-level Suspense and ErrorBoundary with recovery that does not erase student data. Handle asynchronous request errors separately. |
| API | Express routes, centralized authentication and authorization, HTTP safeguards, validated schemas and service contracts. Keep private operational data out of browser bundles. |
| Domain | Shared, independent academic rules, conflict checks, demand and planning; no dependency on a portal or browser extension. |
| Persistence | One process writing local JSON initially, with protected backup and restore checks. A transactional datastore was a future option requiring benchmarks, measured concurrency and an incremental migration plan. |
| Operations | Reproducible local checks, staging separation, exact release acceptance, health probes and a verified rollback. A healthy frontend is not evidence that Express or persistence is working. |

## Staged plan, not present-day status

- **Phase A, recorded branch:** baseline HTTP guards, conservative CSP and no-store for private responses; a recoverable render boundary, document landmark, loading skeleton, independent theme tokens, responsive demo and regression checks. No change to routes, accounts or academic rules was reported. Real production rollout was not performed. CSP maturity still depended on a review of the extension and external flows.
- **Phase B, planned before launch:** split larger student/admin components into features, improve typed request and validation contracts, and provide clear loading, empty and error states. Prioritize a dependable scoped demand survey and report, with server-side authorization and no private data in operational reporting.
- **Phase C, proposed after MVP:** real-browser matrix at 320, 360, 390, 430, 768, 1024 and 1440 px; LCP/INP/CLS budgets; evaluate React Compiler only after profiling; short cancelable motion; consider offline/PWA for nonsensitive data only, never cached tokens or student records. Measure concurrency before deciding on shared persistence.

The original plan did not authorize publishing real university data without verified sources, changing academic rules by inference, using real secrets in tests, or treating a preview as a complete production backend.

## Recorded regression coverage

- The API client kept requests on approved internal routes, handled timeout/cancellation, avoided browser cache for private data, and did not expose raw error bodies in logs or UI. Existing typed-response compatibility was retained.
- The eligibility output relayed the existing extra-unit flag without inventing policy. Admin logs used actual timestamps and administrator identifiers; the bug-report panel showed the supported closed state.
- The administrative search shortcut did not override normal keyboard input in form fields. Mobile users could open the same search from the menu.
- The dated checks included API client boundaries and typed display regressions; the acceptance plan also called for response headers, cache behavior, loading and error states, contrast, keyboard navigation, reduced motion and responsive overflow.

Use the [local QA guide](QA_WITHOUT_ACTIONS_FA.md) for the actual verification entry point. Record commands, exact source revision and failures or untested areas. For authorized deployments use [Deployment and rollback](DEPLOYMENT.md), not this archived plan.

## Reference patterns

- [React render error boundaries](https://react.dev/reference/react/Component#catching-rendering-errors-with-an-error-boundary)
- [CSS container size queries](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_containment/Container_size_and_style_queries)
- [Reduced motion media query](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/%40media/prefers-reduced-motion)

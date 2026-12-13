# Web product design and engineering handbook

**Purpose:** a practical, evidence-led reference for building a coherent, accessible, fast, Persian-first university product. This is an original project handbook that summarizes principles and links to primary references; it does not copy external design-system code or assets.

**Product identity:** VAHEDCHI / واحدچی, the approved logo, and VACHI / واچی are locked. Improve implementation, not identity. No customer-facing camera, orbit, pose, quality, pause, or other engineering controls. No decorative control without a real user task.

## 1. Start with the task, not the screen

For each role and workflow:

1. Name the user, their context, the task, and the real-world consequence of an error.
2. Map the current journey from entry to successful completion, including recovery and permission-denied paths.
3. Identify duplicate routes, repeated data entry, unclear terms, and decisions the user should not have to make.
4. Choose one canonical workflow per task. Preserve useful context across steps and navigation.
5. Define measurable acceptance: successful completion, time, error rate, comprehension, and the number of repeated inputs.
6. Validate with representative users and synthetic data. Separate observed results from assumptions.

A screen is not successful because it looks polished. The task must be easier, safer, and more understandable.

## 2. Information architecture and navigation

- Organize navigation around user goals and role permissions, not internal code modules or database tables.
- Keep the next useful action obvious. Reveal advanced options only when the current task needs them.
- Use one consistent navigation model across pages. Do not add a second navigation system for the same role.
- Preserve browser history, deep links, focus after route changes, and a clear return path.
- A UI role or hidden link never grants server authorization. The API remains the authority for access.
- Use names people understand; do not expose internal IDs, debug controls, or implementation vocabulary.
- On mobile, prioritize the active task and essential destinations. Do not compress a desktop sidebar into a cluttered strip.

## 3. Design system and visual language

Create semantic tokens for surfaces, text, borders, focus, interactive states, status colors, spacing, typography, radii, elevation, and motion. Components should consume semantic tokens rather than scattered literal values.

- Define a small, intentional hierarchy: page title, section title, field/row label, supporting text, and status.
- Keep primary actions visually distinct; secondary actions should not compete.
- Use status colors consistently and never rely on color alone.
- Prefer readable surfaces and clear contrast over decorative layers.
- Ensure the logo, typography, icon style, and product copy feel like one identity.
- Define component states once and reuse them. Avoid one-off styling unless a documented exception is justified.
- Do not copy a competitor's brand, layout, illustration, or proprietary component implementation. Learn from principles and validate against the product's needs.

## 4. Responsive layout and modern CSS

- Let content and task complexity determine layout changes; do not choose breakpoints solely by device labels.
- Use fluid sizing where it improves continuity, but preserve readable maximum line lengths and usable control sizes.
- Use CSS logical properties for RTL/LTR compatibility.
- Use container queries for components whose layout depends on their available container, with graceful fallback where needed.
- Keep overflow local to the table, timetable, or data region that needs it.
- Reflow complex multi-column forms and tables at narrow widths and large text sizes.
- Respect safe areas, virtual keyboards, browser zoom, and text scaling.
- Prefer native platform capabilities before adding a dependency. Check browser support, compatibility, accessibility, and maintenance cost before adopting a new API.

## 5. Forms and data entry

- Give every input a persistent visible label. A placeholder is not a label.
- Explain unusual formats with short hints linked programmatically to the field.
- Group related controls with fieldset and legend where appropriate.
- Use autocomplete for personal information fields when relevant.
- Prevent errors with good questions, flexible accepted formats, clear examples, and sensible defaults.
- Avoid interruptive validation on every keystroke. Choose validation timing that helps rather than distracts.
- On submit, show a clear summary and field-level errors; move focus appropriately and announce changes to assistive technology.
- Preserve valid entered data after recoverable errors. Make saving, unsaved changes, and completion states explicit.
- Avoid disabling a field without explaining why; when a value is read-only, present it as readable content where appropriate.

## 6. Tables, schedules, and dense workspaces

- Keep column headings, row context, sorting state, and accessible names available to assistive technology.
- Make the primary task visible before exposing optional filters or bulk actions.
- Do not truncate essential academic data without a way to inspect it.
- On mobile, use a task-appropriate compact representation or a locally scrollable table; do not create page-wide horizontal overflow.
- Distinguish no data, no matches, incomplete data, permission denial, and service failure.
- For schedules, expose day/time, course, instructor, location, and conflict meaning clearly. A visual chart must have a readable textual equivalent.
- Exports must preserve the same authorization scope and filters as the visible report.

## 7. Accessibility and interaction

Target WCAG 2.2 AA, with manual review in addition to automated checks.

- Keyboard: logical tab order, visible focus, correct arrow-key behavior for composite widgets, Escape to dismiss, and focus restoration.
- Semantics: native HTML first; use ARIA only when the chosen pattern requires it.
- Dialogs: manage focus, prevent background interaction where modal, support Escape when appropriate, and return focus to the opener.
- Comboboxes, menus, and tabs must follow the relevant WAI-ARIA Authoring Practices keyboard model; do not improvise widget behavior.
- Text: sufficient contrast, zoom/reflow, labels, accessible errors, status announcements, and no color-only information.
- Motion: respect prefers-reduced-motion. Motion must communicate state or feedback, remain brief, and never block the user's next action.
- Touch: controls should be comfortably targetable and separated to reduce accidental activation.

Automated axe or browser checks are useful but cannot certify a whole product. Test with keyboard and assistive technology.

## 8. Persian, RTL, and international text

- Treat Persian as a first-class language, not a translated afterthought.
- Set language and direction at the correct document and component boundaries.
- Use logical CSS properties. Do not mirror every icon or reverse strings blindly.
- Isolate Latin identifiers, URLs, course codes, numbers, and timestamps with bidi-safe markup.
- Test half-spaces, Persian/Arabic character variants, numerals, punctuation, long names, mixed-script text, and copy/paste.
- Verify local font coverage, actual weights, line-height, wrapping, and fallback behavior.
- Keep code, mathematical notation, and technical identifiers readable in their natural direction inside RTL interfaces.

## 9. Performance and perceived quality

Measure real user outcomes rather than optimizing by intuition.

- Core Web Vitals field targets: LCP at or below 2.5 seconds, INP at or below 200 milliseconds, and CLS at or below 0.1 at the 75th percentile, segmented by mobile and desktop.
- Distinguish field data from Lighthouse or lab results. If field data is unavailable, state that limitation.
- Prioritize the main content resource; avoid blocking the first useful view with decorative animation.
- Reserve image and media dimensions to prevent layout shifts. Defer heavy content that is not initially visible.
- Keep font preloads selective. A failed font request must not hide text.
- Break up expensive main-thread work and keep typing and direct interaction responsive.
- Use React transitions and deferred rendering only for measured non-urgent work; do not delay controlled text input.
- Avoid memoization as a reflex. Measure production behavior first and optimize the actual bottleneck.

## 10. React architecture and state

- Keep one source of truth for shared state. Lift state to the closest common owner when multiple components must stay synchronized.
- Avoid duplicate, contradictory, or derivable state.
- Give collections stable keys and use identity that matches the real domain entity.
- Keep server state, local UI state, and persisted user preferences distinct.
- Preserve state across navigation only when it represents a meaningful user draft; reset state when the context or identity changes.
- Use effects for synchronization with external systems, not to derive values that can be computed during render.
- Keep components focused on a coherent user task. Extract abstractions when they improve clarity, reuse, or testability, not to satisfy arbitrary file-size targets.

## 11. Verification and design acceptance

For every coherent UI batch:

1. Record the exact commit SHA, changed routes, roles, and design decisions.
2. Run type, unit, integration, API, security, and build gates relevant to the change.
3. Run browser journeys at narrow, medium, and wide widths in both themes.
4. Check keyboard, focus, screen-reader announcements, zoom, reduced motion, and mixed-script text.
5. Capture real browser screenshots without personal data; label route, role, theme, viewport, and SHA.
6. Compare task success and visual consistency with the previous baseline.
7. Record pass, fail, skipped, and blocked evidence. Automated green checks do not equal owner visual approval.
8. Never merge an unverified exact head or deploy without separate authorization.

## 12. Primary learning references

These sources were checked on December 13, 2026. They are references, not permission to copy proprietary artwork or implementation.

### Accessibility and interaction
- [W3C WCAG overview and WCAG 2.2 resources](https://www.w3.org/WAI/standards-guidelines/wcag/) — conformance model and supporting guidance.
- [W3C Design and Develop for Accessibility](https://www.w3.org/WAI/design-develop/) — writing, design, development, and tutorials.
- [WAI-ARIA Authoring Practices](https://www.w3.org/WAI/ARIA/apg/) — tested interaction patterns and keyboard models; use the specific [combobox](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/), [menu](https://www.w3.org/WAI/ARIA/apg/patterns/menubar/), and [tabs](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/) guidance where applicable.
- [GOV.UK Design System](https://design-system.service.gov.uk/) — research-backed styles, components, and service patterns.
- [Home Office User-Centred Design Manual: accessibility standard](https://design.homeoffice.gov.uk/accessibility/standard/) — labels, hints, autocomplete, and grouping.
- [UK Parliament Design System: designing forms](https://designsystem.parliament.uk/how-tos/designing-forms/) — form hierarchy, error timing, and progressive steps.

### Product design and motion
- [Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/) — principles, foundations, patterns, and components.
- [Apple design principles](https://developer.apple.com/design/human-interface-guidelines/design-principles) — familiarity, simplicity, flexibility, craft, and trust.
- [Apple motion guidance](https://developer.apple.com/design/human-interface-guidelines/motion) — purposeful, brief, optional, and cancellable motion.
- [Apple typography guidance](https://developer.apple.com/design/human-interface-guidelines/typography) — hierarchy, legibility, scaling, and contrast.
- [Nielsen Norman Group: aesthetic and minimalist design](https://www.nngroup.com/articles/aesthetic-minimalist-design/) and [progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/) — reduce irrelevant options and surface complexity when needed.
- [Vercel Geist Design System](https://vercel.com/geist/introduction) — reference for tokenized design-system organization; do not copy Vercel branding.

### Frontend engineering and performance
- [MDN CSS logical properties](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Logical_properties_and_values) — flow-relative layout for RTL/LTR.
- [MDN container queries](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Containment/Container_size_and_style_queries) — component-responsive layout.
- [MDN reduced-motion media queries](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Media_queries/Using_for_accessibility) — adapt non-essential motion.
- [React: managing state](https://react.dev/learn/managing-state) and [choosing state structure](https://react.dev/learn/choosing-the-state-structure) — avoid redundant state and synchronize shared workflows.
- [React useTransition](https://react.dev/reference/react/useTransition), [useDeferredValue](https://react.dev/reference/react/useDeferredValue), and [useMemo](https://react.dev/reference/react/useMemo) — measured rendering priorities and optimization.
- [web.dev Core Web Vitals](https://web.dev/articles/vitals) and [most effective optimizations](https://web.dev/articles/top-cwv) — field metrics and practical improvements.
- [web.dev LCP](https://web.dev/articles/lcp) — prioritize the main content resource.

## Source maintenance

Review source updates and browser compatibility before applying guidance. Prefer stable specifications and official documentation over old blog workarounds. Pin vendored skill sources and licenses; update them deliberately. Record retrieval dates and note where a source is historical, proprietary, or not redistributable.

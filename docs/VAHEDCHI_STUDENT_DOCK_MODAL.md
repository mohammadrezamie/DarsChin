# Student mobile navigation: focus isolation and route handoff

The student desktop navigation and mobile dock share the same typed destination registry. The older source gate looked for inline destination literals in StudentDashboard and failed after the extraction. It now verifies the real mobile primary order (offerings, timetable, registration) in both presentations and that the dashboard consumes the shared registry. The existing touch target, scroll and save-state checks stay intact.

The real mobile sheet also accepted focus on a background dock control despite its modal label and Tab handlers. It now uses the browser's [modal dialog mechanism](https://html.spec.whatwg.org/multipage/interactive-elements.html#dom-dialog-showmodal), which makes the remainder of the document inert. The first actionable element remains the close button, and Tab stays inside. Escape and backdrop dismissal return to the opener, resizing to desktop hands focus to the selected desktop route, and choosing a destination ends the modal before its navigation/focus effect. Body scroll state is restored on all exits. The existing labels, route registry, role gates, save policy and academic logic are unchanged.

The browser gate checks attempted background focus, both Tab boundaries, Escape, resize, and navigating to the actual wishlist. The local browser regression additionally checks backdrop dismissal and the absence of unexpected requests or page errors. Verification uses isolated student demo fixtures, not a physical device or student data; hosted Preview and visual approval remain separate.

## Keyboard handoff timing

The student dock's scroll lock follows the native open dialog at mobile
widths only. At the desktop breakpoint the stylesheet restores scrolling
immediately, independent of the order of native resize callbacks and React
cleanup. Escape and destination navigation remove the native dialog rather
than replacing unrelated body styles. The browser check measures actual
computed overflow at desktop entry, checks dismount independently of CSS
visibility, and still requires focus on the active desktop destination.

Public link navigation focuses the named main landmark in a layout effect,
before its first visible frame. Initial loads, browser history and
query-only changes retain their existing behavior. Browser verification
records the real focus event from the user's Enter key and checks the
destination independently, rather than relying solely on automation
polling. The existing 2.5-second limit remains, with an additional first
destination frame check for the route back to Home.

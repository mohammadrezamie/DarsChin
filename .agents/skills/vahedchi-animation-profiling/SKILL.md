---
name: vahedchi-animation-profiling
description: Measure frame pacing and interaction latency under real motion, not only static screenshots.
---

# vahedchi-animation-profiling

Extends the broader performance-review with animation traces, dropped frames and concurrent interaction evidence. Read the owner ledger and full catalog before development. Project rules override generic upstream suggestions.

## Measurement
- Record exact SHA, browser, viewport, hardware or software renderer, refresh rate, reduced-motion mode and trace scenario. Capture actual press, scroll, route transition and a 3D cue while interacting; compare to the unanimated baseline.
- Inspect input delay, event processing, presentation delay, long tasks, layout/paint, compositor activity and dropped frames. For 60 Hz a frame has about 16.7 ms; for 120 Hz about 8.3 ms. Measure rather than promise either frame rate. Avoid layout-heavy animation, huge layers and persistent will-change unless evidence warrants them.
- Use stable fixture and warm/cold state; record multiple runs and uncertainty. Treat INP field data separately from lab interaction timing. Target good Core Web Vitals without inventing production data.
- Prefer short transform/opacity animation, batching and cancellation; reduce GPU load when needed. Unlimited server resources do not remove mobile CPU, battery, memory or accessibility limits.
## Acceptance
Attach trace/recording and before/after values to exact-head evidence, identify any visible jank and blocked physical-device measurements. A static image, CI pass or assumed 60 fps is not proof.

## Sources

- https://web.dev/articles/animations-guide
- https://web.dev/articles/optimize-inp
- https://developer.chrome.com/docs/devtools/rendering/performance

Original project-specific guidance based on the referenced primary documents; no upstream code or remote installer execution.

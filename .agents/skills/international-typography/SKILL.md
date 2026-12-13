---
name: international-typography
description: Persian-first typography, right-to-left layout, mixed-script text, bidirectional isolation, and localized content quality.
---

# Persian and international typography

Read the pinned [upstream reference](UPSTREAM.md) and its MIT [license](LICENSE). This local guide adapts the principles to a Persian-first product.

- Set language and direction deliberately: Persian content uses appropriate fa language metadata and RTL direction; mixed-language spans receive their own language metadata.
- Prefer CSS logical properties such as margin-inline, padding-inline, inset-inline, and text-align: start. Avoid hard-coded left/right layout assumptions.
- Keep course codes, URLs, timestamps, identifiers, Latin brand names, and mathematical expressions isolated with bidi-safe markup such as bdi where appropriate. Never reverse strings manually.
- Test Persian and Arabic yeh/kaf variants, half-spaces, diacritics, punctuation, Persian and Latin digits, long names, mixed-direction strings, and copy/paste behavior.
- Do not apply Latin tracking, faux italics, or arbitrary line-height assumptions to Persian. Verify actual local font coverage and weight files.
- Test 200% zoom, narrow reflow, both themes, mobile and desktop. Inspect real rendered text; source-level CSS checks alone do not prove readability.

---
name: font-loading-and-performance
description: Audit local webfonts, Persian glyph coverage, font loading, fallback behavior, and layout shift.
---

# Font loading and performance

Read the pinned [upstream reference](UPSTREAM.md) and its MIT [license](LICENSE). This local guide adapts the principles to VAHEDCHI; the upstream source is preserved unchanged for attribution.

- Inventory the font files, families, weights, scripts, and actual CSS usage before adding or removing assets.
- Prefer appropriately subsetted local WOFF2 assets when licensing permits. Never remove Persian glyphs, ZWNJ, diacritics, Arabic/Persian letter variants, or numerals without real fixture coverage.
- Ensure readable fallback text appears immediately; failed font loading must never hide content.
- Preload only a critical, certain above-the-fold font. Excessive preloads compete with more important resources.
- Measure cold and warm cache behavior, font requests, FOUT/FOIT, layout shift, and text wrapping at mobile and desktop widths.
- Treat font metric overrides and variable-font consolidation as measured optimizations, not guesses. Record the exact SHA and before/after evidence.

# Compact registration selection workflow

November 2, 2026.

## Problem and change

The instructor list followed the wishlist order while the registration queue followed the plan's priorities. The instructor list now follows the same order as the queue, preserving courses without a selected group. The first step only adds or removes courses and does not repeat ordering controls. In the instructor step, each course has a compact collapsible card, and the first course without a primary instructor opens by default. Saving temporarily disables the next action, and errors are shown rather than silently ignored.

## Limits

Academic rules, eligibility, administrative roles, data, and server behavior were unchanged. The landing page and temporary demo were preserved. Do not claim a live-ready release before running `bun run verify` on the exact commit, reviewing mobile behavior, and independently publishing Pages. Roll back by reverting the PR.

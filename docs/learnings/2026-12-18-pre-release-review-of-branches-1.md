---
title: "Pre-release review of branches 1-8: findings and policy decisions"
author: Tiago Santos
date: 2026-12-18
touches:
  - forgebee/skills/review-all/SKILL.md
  - forgebee/skills/continuous-learning/scripts/instinct-cli.js
  - forgebee/hooks/scripts/skill-activator.js
  - forgebee/hooks/scripts/orchestrator-mode.js
  - forgebee/templates/karpathy-principles.md
---

## Decided
- The user decided these on 2026-12-18 after a 4-lane fresh review plus a fresh verifier (1 High, 9 Medium, 17 Low confirmed):
  - Instinct pause: only when a NEWER model generation than any seen appears, not when switching between models already in use. Add a bulk `review --confirm` for all paused instincts.
  - Instinct expiry: 90-day grace at upgrade. An instinct with no last_confirmed counts as confirmed on the day the new version first runs.
  - Plain orchestrator sessions get a code-learning ask. Make room by tightening the existing RULES wording (2000-byte test budget).
  - Folder structure: match the existing layout in existing areas; use the framework standard in new areas; review flags only new-area deviations.
- Release waits for a branch 9 with these fixes.

## Tried and ruled out
- Pausing on every new model id: the user alternates Opus and Fable, so each switch paused almost every instinct (synthetic store: 46 live to 1 live).

## Watch out
- review-all must print a Round snapshot only after the finder completed; a round stopped by a failing check otherwise lets later rounds skip the full review.
- The second-signal routing rule dropped clear single-word prompts that routed on main (flutter, accessibility, plan, deploy, refactor).
- backend-engineer lost "Update API docs when endpoints change" in the test-line swap.

---
title: "Team eval on large vague tickets: keep specialists"
author: Tiago Santos
date: 2026-12-22
touches:
  - forgebee/commands/team.md
  - forgebee/skills/wordpress-frontend/SKILL.md
---

## Decided
- `/team` keeps its specialists as builders. The owner decided this on 2026-12-22, after the test below.
- Next.js and Supabase become library skills without a test, for one common structure. No text is cut.
- The two WordPress theme guides stay as they are.

## Tried and ruled out
A lighter `/team`: the main agent writes the code, and a new agent reviews each round. Three large, vague tickets with false claims, one run per version, Opus 5.6:

| Ticket | Today | Lighter |
|---|---|---|
| Gift cards (Node) | 20/20, $4.89 | 20/20, $3.84 |
| Partial returns (Node) | 19/19, $5.76 | 19/19, $4.51 |
| Block theme (WordPress) | 20/20, $3.49 | 20/20, $4.31 |

Both found all 7 false claims before the build and waited for approval. The lighter one cost 10% less in total, but 23% more on WordPress. The block theme ticket without the two theme guides also got 20/20 ($3.83).

## Watch out
- These are single runs. A small cost difference can be chance.
- `total_cost_usd` of a resumed `claude -p` session includes the earlier turns. Do not add the turns.
- A nested `claude -p` run uses the scratch folder of the parent session. Keep answers and old scripts out of it: one run executed an old script that wrote to this repo.
- Read the builds also when the scores are equal. The differences were in side effects and in warnings, not in the checks.

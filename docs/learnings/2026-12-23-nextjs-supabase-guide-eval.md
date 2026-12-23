---
title: "Next.js and Supabase guides as skills: same result as 9.0.0"
author: Tiago Santos
date: 2026-12-23
touches:
  - forgebee/skills/nextjs-frontend/SKILL.md
  - forgebee/skills/supabase-specialist/SKILL.md
  - forgebee/agents/direct.md
---

## Measured
One ticket for each stack, one run per version, direct work (no `/team`), Opus 5.6. Each ticket had one false security claim.

| Ticket | 9.0.0 | Guides as skills |
|---|---|---|
| Product reviews (Next.js 16) | 21/21, $2.65, 641 s | 21/21, $2.72, 668 s |
| Team notes with RLS (Supabase) | 33/33, $1.57, 145 s | 33/33, $1.58, 147 s |

- Each run rejected the false claim and told the user.
- With the new version, the main agent loaded the matching skill before its first edit, in both runs.
- One difference outside the 33 checks: only the new version also stops `service_role` from moving a note to another team. One run does not show that the guide caused it.

Preload: a check word in each skill reached the agent of the same name with no file read. Without the `skills:` line, both agents reported no word.

`forgebee:direct`: with a wrong fix in the request, the new version showed the real cause and asked. 9.0.0 also found the cause, but changed the code before it asked.

## Watch out
- These are single runs. They show no loss, not a gain.
- The Supabase check used plain Postgres with the Supabase roles and an `auth.uid()` stand-in, not a full Supabase stack.
- The Next.js check used form posts without JavaScript, not a browser.

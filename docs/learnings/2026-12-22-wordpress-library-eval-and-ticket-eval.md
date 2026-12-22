---
title: WordPress library eval and ticket eval
author: Tiago Santos
date: 2026-12-22
touches:
  - forgebee/hooks/scripts/orchestrator-mode.js
  - forgebee/hooks/scripts/skill-activator.js
  - forgebee/skills/wordpress-backend/SKILL.md
---

## Decided

- Four WordPress build guides are skills. The agent with the same name preloads the skill through `skills:`, so each guide exists once.
- Every ticket goes through `/team` or `/workflow`. This is the owner's workflow choice, not a measured quality gain.
- Every agent checks the request before it works (`templates/check-the-request.md`). A specialist got the same wrong brief with and without the rule, one run each. Without it, the agent found the wrong cause but chose its own approach and removed a key from a second file. With it, the agent stopped, showed the evidence, and asked. A clear request got no question.
- Cut guide text only where a test covers it. Only `wordpress-backend` was tested, so only that guide is shorter.

## Tried and ruled out

- Tickets with wrong claims: a plain request and `/team` both caught 4 of 4. `/team` cost 1.6 times as much.
- One WordPress plugin task, 17 hidden checks. Opus 5.6 and Sonnet 5.6 pass all checks with the skill and with no build guide. Opus also passes with the agent file. The task does not show that a guide improves the result.
- Not tested: themes, blocks, design tokens, PHPUnit, large or vague tickets.

## Watch out

- A skill does not carry the agents' defense block. A rule that the main agent needs on every stack belongs in `orchestrator-mode.js`.
- A cache file outlives a plugin update. When the shape of its entries changes, change the file name. An 8.2.1 routing cache made the new hint hook fail.
- `update_field()` in ACF and SCF does not slash the value, and `update_metadata()` removes slashes. The caller passes `wp_slash()` data. A test stub that slashes for the caller reports correct code as wrong.
- More than about eight throwaway WordPress containers at once stop each other. Rerun a check that has no result; do not count it as a failure.

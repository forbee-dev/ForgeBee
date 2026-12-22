---
title: "Job-challenge feedback: idiom gaps and the planned ForgeBee fixes"
author: Tiago Santos
date: 2026-12-18
touches:
  - forgebee/skills/review-all/SKILL.md
  - forgebee/commands/team.md
  - forgebee/hooks/scripts/project-triage.js
  - forgebee/agents/frontend-specialist.md
---

## Decided
- The user approved branch 6, after the current five, with 4 parts:
  1. Idiom-first rules: implementers write the stack's idiomatic form and then explain it. They check the framework and installed libraries before they write their own helper, table, formatter or style override.
  2. review-all idiom check: rebuilt platform features; resources never released (High); domain values with weak types; global or library-internal style overrides; a non-standard folder structure.
  3. A stack brief for stacks with no ForgeBee specialist: triage detects the framework, and /team research makes an idiom checklist from the official style guide.
  4. A web CSS rule: relative units except for borders, max-width and the base font size; component styles stay in the component.
- All rules stay platform-neutral.

## Tried and ruled out
- Blaming the model: the project agent text caused most of the issues ("plain subscribe", "simple code first, explain every line", "no UI library", "shared rules in styles.css").

## Watch out
- An "explainable to a non-expert" rule makes agents write code below the framework's idiom. Explain the idiom; never replace it.
- A time-boxed "fix High only" review leaves every idiom finding open. A resource leak must rate High.
- Triage did not detect Angular or Java (the challenge repo's CLAUDE.md rule 7).

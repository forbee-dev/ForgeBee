---
title: "Lean surface: descriptions, routing rule and the pick eval"
author: Tiago Santos
date: 2026-12-18
touches:
  - forgebee/hooks/scripts/skill-activator.js
  - forgebee/eval/scenarios/skill-activator.test.js
  - forgebee/agents/tdd-enforcer.md
---

## Decided
- Descriptions use one "Use when" sentence but keep every concrete capability cue (user: output beats tokens). Final total 18,446 chars vs 18,892 before.
- Router: a name word routes only with a second signal; a long new prompt clears the carried route; an uppercase word that is part of a file name (CLAUDE.md, README.md) is not an acronym.
- The local agent/command mirror script (scripts/sync-local-install.js) is retired.

## Tried and ruled out
- Short descriptions for size alone: the pick eval showed no gain and the user ranks output above tokens.

## Watch out
- Pick eval method: headless `claude -p --model opus` with `--settings '{"disableAllHooks":true,"enabledPlugins":{"forgebee@forbee-dev":false}}'`, one request plus the full surface list, name-only answer. Old, short and final lists all scored 22/22 (scripts in the session scratchpad, not kept).
- Uppercase words in a description are acronyms to the router: "RED-GREEN-REFACTOR" routed "tests are red" to tdd-enforcer; "FOR" in the debate skills matched every "for".
- A single name token is weak: "system" matched design-system, "status" matched instinct-status.

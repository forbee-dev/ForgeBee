---
title: "Setup checks and guards: probe results and a check-run trap"
author: Tiago Santos
date: 2026-12-18
touches:
  - forgebee/skills/forgebee-setup/SKILL.md
  - forgebee/skills/forgebee-setup/references/on-stop.sh
  - forgebee/skills/forgebee-setup/references/settings-template.json
  - forgebee/eval/scenarios/brief-gate.test.js
---

## Decided
- The Stop hook uses the shell form `bash "${CLAUDE_PROJECT_DIR}/.claude/hooks/on-stop.sh"`. The docs also allow an exec form with `args`, but they do not say which version added it.
- Docs (2026-12-18): a bare `Read(.env)` matches at any depth; `/x` is relative to the project, `//x` is the filesystem root; an Edit deny also blocks Write. Stop exit 2 sends Claude back to work; any other non-zero lets it stop. CLAUDE_CODE_REMOTE=true in cloud sessions only.
- Branches 1-3 are stacked: main -> feat/test-policy-v2 -> feat/claude-md-template-trim -> feat/setup-checks-and-guards. Merge them in order.

## Tried and ruled out
- A description with "check", "hook" or "session" for forgebee-setup: skill-activator then routes hook prompts to setup (skill-activator.test.js:48). An uppercase "REVIEW.md" in a description becomes a strong acronym and catches every review prompt.

## Watch out
- Two `npm run check` runs at the same time hang at brief-gate.test. Alone, the test takes 1.5 s and the full check about 85 s. Never start a second run while one is active, including one left in the background by a subagent.
- An empty check.sh must fail, or the Stop hook guards nothing.

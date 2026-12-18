---
title: "Full read of the Dec 2026 best-practices post: changes to the four fixes"
author: Tiago Santos
date: 2026-12-18
touches:
  - forgebee/hooks/scripts/done-gate.js
  - forgebee/skills/forgebee-setup/references/claude-md-template.md
  - forgebee/skills/review-all/SKILL.md
  - forgebee/hooks/scripts/learn-auto.js
  - forgebee/hooks/scripts/suggest-compact.js
---

## Decided
- The whole post is now read word for word (curl + HTML strip, 65 KB). This replaces the "half read" caveat in the earlier gap-audit learning.
- Fix 3 (Stop hook): the post runs the project's own scripts/check.sh from .claude/hooks/on-stop.sh. It runs only when CLAUDE_CODE_REMOTE=true, because hooks run outside the sandbox. It stops after 3 tries and uses exit 2 plus stderr. A plugin cannot know each project's check command, so forgebee-setup should write the script into the project.
- Fix 4 (review): the post's shape is one fresh subagent with the task and the diff, reading REVIEW.md, then one more agent that checks those findings against the code. One round. Nits are capped at 5, because one PR went through 50+ fix rounds. A re-review looks only at what changed.

## Tried and ruled out
- Making done-gate a test runner: it cannot know the test command, and a local run escapes the sandbox.

## Watch out
- Project threads in the cloud do not load repo deny rules or hooks. Only CLAUDE.md and CI reach them, so ForgeBee hooks do not protect those runs.
- The post says context management is automatic now. suggest-compact.js may be noise.
- /code-review and Code Review read REVIEW.md. review-all does not.
- Add deny rules last, in one edit: they apply at once and block Claude's own edits.

---
title: "Big-task delegation eval: delegation becomes a choice"
author: Tiago Santos
date: 2026-12-22
touches:
  - forgebee/hooks/scripts/orchestrator-mode.js
  - forgebee/hooks/hooks.json
  - forgebee/templates/implementer-handoff.md
---

## Decided
- 2026-12-22: the main thread edits directly by default; the edit block is removed. Specialists stay for parallel work, work that would fill the conversation, a fresh view, or a user request. For stack work the main thread reads the leaf agent's file once and follows its rules.
- `/team`, `/workflow` and `/growth` keep their steps.

## Tried and ruled out
- Forced delegation on four big tasks (Opus 5.6, one run per setup, Node fixture, 8 to 14 files): direct, orchestrator and `/team` all got 84/84 hidden tests, 5/5 planted bugs and a judge mean of 4.47. Cost: $5.17, $6.07, $11.51. Time: 10, 25 and 24 minutes.

## Watch out
- Every run got full marks, so the eval cannot show a small quality difference. Long sessions and WordPress were not measured.
- "Break the covered line once: the new test must fail" hung three delegated runs for 300 seconds each, because the new test waited forever instead of failing. That run needs a short time limit.
- Eval runs write to the real `~/.claude/forgebee-learning`. Point `LEARNING_DIR` in the plugin copy at a temporary folder first.

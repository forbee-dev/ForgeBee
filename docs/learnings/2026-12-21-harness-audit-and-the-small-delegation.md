---
title: Harness audit and the small delegation eval
author: Tiago Santos
date: 2026-12-21
touches:
  - forgebee/hooks/scripts/orchestrator-mode.js
  - forgebee/commands/team.md
  - forgebee/commands/workflow.md
---

## Decided
- 2026-12-21: no default-mode change yet. The user wants a big-task eval first (4 big tasks; setups orchestrator+/team, orchestrator plain, direct plain; 2 reps; /team spec pre-approved in the prompt).
- Audit fixes (34 findings from /claude-api prompt-audit + harness-audit) wait until after the big eval.

## Tried and ruled out
- Small-task eval (4 tasks, Node fixture, 2 reps): forced delegation gave no quality gain; +12% to +39% cost and 1.6x to 2.3x time. On a review task the edit-block hook still blocked 4 edits.

## Watch out
- Audit top findings: mandatory delegation in orchestrator-mode.js (block > 3 lines) and in "you do not write product code" lines; stacked review stages in /workflow; 48 fixed roles plus router agents; "300 words max" caps; forced "Route:" line and ambiguity block; regex intent banners; RULES re-sent every prompt; "ask the user" in 47 subagents that have no user.
- Eval harness: headless `claude -p --plugin-dir <repo>/forgebee --agent forgebee:orchestrator|forgebee:direct --settings '{"enabledPlugins":{"forgebee@forbee-dev":false}}' --output-format json --max-budget-usd N --permission-mode acceptEdits`; prompt on stdin; subagent counts from ~/.claude/projects/*/<session_id>.jsonl. Scripts live in the session scratchpad only.

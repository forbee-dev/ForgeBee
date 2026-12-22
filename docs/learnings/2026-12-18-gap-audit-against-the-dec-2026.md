---
title: Gap audit against the Dec 2026 Claude Code best-practices post
author: Tiago Santos
date: 2026-12-18
touches:
  - forgebee/hooks/scripts/done-gate.js
  - forgebee/hooks/scripts/_gate.js
  - forgebee/skills/forgebee-setup/references/claude-md-template.md
  - forgebee/skills/review-all/SKILL.md
  - forgebee/settings.json
---

## Decided
- The user picked four fixes to run through /team, as one branch each: (1) remove placeholders and fake commands from the CLAUDE.md template, (2) forgebee-setup writes native deny rules to .claude/settings.json, (3) a Stop hook that runs tests and exits 2 when they fail, (4) review-all sends the main review to a fresh agent and caps nits at 5.
- Nothing is applied yet (2026-12-18).

## Tried and ruled out
- The plugin settings.json cannot carry deny rules; it holds only "agent". Deny rules must go into the project's .claude/settings.json through forgebee-setup.

## Watch out
- done-gate.js defaults to shadow mode (_gate.js:22): it logs and never blocks. Do not count it as an enforced check.
- The project CLAUDE.md comes from forgebee-setup/references/claude-md-template.md. It lists commands that do not exist, such as npm run deploy:production, which Claude may try to run.
- permission-guard.js is regex-based and best effort. The post says Bash deny rules only match command text, so a sandbox is the real boundary.
- The post fetch was only half word for word; its Parts 3-4 (checks, review, orchestration) came from a summary. Check the Stop hook exit codes against the Claude Code docs before you build fix (3).

---
title: "Idiom-first branch: where the rule lives and two traps"
author: Tiago Santos
date: 2026-12-18
touches:
  - forgebee/templates/karpathy-principles.md
  - scripts/check-shared-blocks.js
  - forgebee/eval/scenarios/repo-checks.test.js
  - forgebee/skills/project-router/scripts/detect_project.js
  - forgebee/commands/team.md
---

## Decided
- The idiom-first rule lives in the shared Karpathy block (24 agents) and in an identical "Idiom first" handoff block in /team and /workflow. Only the handoff reaches project agents in .claude/agents/, and it says the idiom rule beats a project agent's "simple code" rule.
- contexts/dev.md and rules/common/general.md stay unchanged: PHP projects use 3151 of the 3200-byte inline budget.
- Triage adds `primary: {framework, specialist}`; specialist is true only for wordpress and nextjs. A stack brief (.claude/stack-brief.md, from the official style guide via deep-researcher, written by the orchestrator) is reused for 180 days per framework major.

## Tried and ruled out
- deep-researcher writing the brief itself: it has no Write tool.

## Watch out
- A new marker in scripts/check-shared-blocks.js MARKERS makes its template required; the blockTree fixture in repo-checks.test.js must write every template, or the checker exits 2.
- An Angular SSR app lists express: the Angular check must come before express in detect_project.js.
- Maven Kotlin projects are detected from kotlin-maven-plugin / kotlin-stdlib in pom.xml.

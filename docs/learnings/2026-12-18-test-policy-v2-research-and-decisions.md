---
title: "Test policy v2: research and decisions against test bloat"
author: Tiago Santos
date: 2026-12-18
touches:
  - forgebee/rules/common/testing.md
  - forgebee/commands/test.md
  - forgebee/agents/test-engineer.md
  - forgebee/agents/tdd-enforcer.md
  - forgebee/skills/review-tests/SKILL.md
  - forgebee/references/tdd-enforcer.md
  - forgebee/commands/review.md
---

## Decided
- The user approved these decisions on 2026-12-18. Nothing is applied yet.
- Write one test per behaviour, never one per function or per branch. Test only: complex logic, money/auth/stored-data writes, one regression test per bug fix, behaviour that broke before, or an explicit request.
- E2E: at most one acceptance or E2E test per changed user journey. Extend an existing spec first.
- Budgets: related tests while working. End-of-turn check about 2 min. Fast CI tier 10 min or less. Slow tests run in CI or nightly. Agents report how much time their new tests add.
- review-tests: a missing test is High only for a bug-fix regression or money/auth/stored-data writes. Everything else is Medium. A needless test is also Medium.
- Acceptance tests first, reviewed by the user: only for Medium+ tasks in /team.
- Mock only at process boundaries. The expected value comes from the spec, never from running the code. Each new test must fail when the line it covers is broken.
- Flaky test: fix the root cause, or delete it with a written reason. No retry, no sleep.
- Rules stay platform-neutral. Stack details go only in stack agents.

## Tried and ruled out
- A test-to-code ratio rule: no credible source gives one. Agent PR median test churn ratio is 0.42-0.87.

## Watch out
- The bloat drivers are outside rules/common/testing.md:
  - commands/test.md:59 ("comprehensive"), commands/test.md:73 (happy path per public function), commands/test.md:74 (edge-case checklist)
  - agents/test-engineer.md:63 (edge-case checklist)
  - agents/tdd-enforcer.md:74 (spec per edge case), agents/tdd-enforcer.md:112 ("one assertion per test")
  - references/tdd-enforcer.md:83 and :89
  - skills/review-tests/SKILL.md:33 (edge cases rated High)
  - commands/review.md:59 (edge-case checklist)
  - rules/common/testing.md:10 ("branch" = non-trivial)
- load-context-rules.js has a 3200-byte budget. Measure the rules files after each edit.

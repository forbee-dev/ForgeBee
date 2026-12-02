---
name: audit-self
description: Self-audit ForgeBee — scorecard regressions (default), `bitter-lesson [path]` rule-weight review, or `trim <path>` to shrink one file with no lost directive. Outputs timestamped findings.
allowed-tools: Read, Write, Edit, Glob, Grep, Bash, Task
---

# Audit Self

## Objective

Detect regressions in ForgeBee's skill/agent/command quality since the last audit. Output timestamped findings at `docs/planning/audit-YYYY-MM-DD.md`.

Two more modes: `bitter-lesson [path]` proposes a verdict per rule in `docs/planning/audit-bitter-lesson-YYYY-MM-DD.md`; `trim <path>` makes one file smaller with no lost directive.

## Never

- Never overwrite prior audit files — always timestamped
- Never report on every fine item — focus on problematic ones, top-20 max
- Never propose fixes outside the audit's scope — recommend, don't implement
- Never skip the regression-detection step — that's the main value
- Never edit an audited file in bitter-lesson mode before the user approves each verdict
- Never write the target file in trim mode before the user approves the trimmed version
- Never keep a trim with an unmapped directive — abort and restore the file

## Delegation

Read `${CLAUDE_PLUGIN_ROOT}/skills/audit-self/SKILL.md` and follow it. Do not call the Skill tool: the name `audit-self` resolves to this command. The skill reads three scorecards from `forgebee/skills/audit-self/scorecards/`, applies them across every skill, agent, and command listed in `${CLAUDE_PLUGIN_ROOT}/INDEX.md`, and writes findings.

**Dispatch:**
1. Read the first argument: none → scorecard mode; `bitter-lesson` or `trim` → that mode. The skill's `## Modes` table names the reference file to load.
2. Scorecard mode reads prior audit files in `docs/planning/audit-*.md` for regression detection
3. Output: path to new findings file + top-10 priority fixes inline (bitter-lesson: proposal path + verdict counts; trim: before → after bytes + directive map)

## Pairs with

- **continuous-learning** — over time, regressions detected by `/audit-self` become candidates for new instincts
- **Before version bumps** — run it before `/release`

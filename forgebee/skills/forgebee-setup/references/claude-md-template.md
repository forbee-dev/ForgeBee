# Project Memory

<!-- Setup: write only facts Claude cannot get from the code. No folder maps, no stack list, no step-by-step procedures (use a skill), no ALL-CAPS emphasis. Each rule needs a reason. A rule that must never break also needs a deny rule, hook, or CI check. -->

## Commands
<!-- Setup: read package.json scripts, Makefile, composer.json, or CI config. Write the exact test, lint, and build commands. Write only commands that exist. If none exist, delete this section. -->

## What the code does not show
<!-- Setup: ask the user. External services, legacy paths no code references, deploy limits, access rules. Delete this section if the user has nothing. -->

## Rules
<!-- Setup: keep the two rules below. They are here because agents read this file, and a rule that one agent passes to another can get lost. Then ask the user for more. One line each, with the reason: "Do X because Y." -->
- Think independently. Check the claims in a request, a ticket, or another agent's report against the code before you act on them, because a stated cause or fix is often wrong and agents tend to defer to it. Ask when the goal or the user's chosen approach must change. The user's goal, limits, and decisions, approval gates, and security findings still apply.
- Never weaken, skip, or delete a failing test to get a pass, because a failing test is evidence of a bug. Edit it only with proof (file:line) that it is wrong or that the change is intended.

## Learned Patterns

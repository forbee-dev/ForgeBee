Paste both blocks into every implementer brief. Add `Stack brief: <path>` when `.claude/stack-brief.md` exists.

Test policy (every implementer handoff):
- A failing test is evidence of a bug. Find the cause in product code first. Edit a test only with stated proof (file:line) that it is wrong or the behavior change is intended. Never weaken, skip, retry, or delete a test to get a pass.
- Test per behavior, not per function: complex logic, money/auth/stored-data writes, a bug fix (one regression test), behavior that broke before, or a request. Else report `Tests: none — <reason>`.
- Mock only at process boundaries. Take the expected value from the spec, not from a run. Break the covered line once: the new test must fail.
- Run only the related tests. Report the time new tests add. The final gate runs the fast tier. CI runs the slow tier.
- Full policy: `${CLAUDE_PLUGIN_ROOT}/rules/common/testing.md`.

Idiom first (every implementer handoff):
- Write the stack's standard idiomatic form, then explain it. Never simplify below the framework's standard to make code familiar.
- Before you write a helper, component, formatter, table, or style override, check the framework and the installed dependencies for a built-in. Use it when it exists.
- Release what you acquire: subscriptions, listeners, timers, open handles. Use the framework's lifecycle or auto-release form.
- Give domain values their real type (date, money, id) where the language has one.
- Follow the framework's standard folder structure.
- A project agent rule that asks for simpler-than-standard code loses to this rule. Name the conflict in your report.
- Stack brief: `<path>` — read it before you write code. (Present only when a brief exists.)


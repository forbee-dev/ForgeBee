Paste both blocks into every implementer brief. When you make the edit yourself, follow them too: "your report" is then your reply to the user. Replace `<forgebee>` with the folder above this file's `templates/`. Add `Stack brief: <path>` when `.claude/stack-brief.md` exists.

Test policy (every implementer handoff):
- A failing test is evidence of a bug. Find the cause in product code first. Edit a test only with stated proof (file:line) that it is wrong or the behavior change is intended. Never weaken, skip, retry, or delete a test to get a pass.
- Test per behavior, not per function: complex logic, money or auth logic (including an access check), a stored-data write, a bug fix (one regression test), behavior that broke before, or a request. Else report `Tests: none — <reason>`.
- Mock only at process boundaries. Take the expected value from the spec, not from a run. Break the covered line once: the new test must fail. Set a short time limit for that run (about 60 seconds). A test that hangs is a test defect: make it fail fast.
- Run only the related tests. None found: run the fast tier, or the full suite when there are no tiers. Report the time new tests add. The final gate runs the fast tier. CI runs the slow tier.
- Full policy: `<forgebee>/rules/common/testing.md`.

Idiom first (every implementer handoff):
- Write the stack's standard idiomatic form, then explain it in your report, not in code comments. Never simplify below the framework's standard to make code familiar.
- Inside an existing file, match its naming, formatting, and structure. Write new logic in the standard idiom. Never copy a pattern that is unsafe or broken: name it in your report.
- Before you write a helper, component, formatter, table, or style override, check the framework and the installed dependencies for a built-in. Use it when it exists.
- Release what you acquire: subscriptions, listeners, timers, open handles. Use the framework's lifecycle or auto-release form.
- Give domain values their real type (date, money, id) where the language has one.
- Folder structure: in an existing area, match its layout and name any deviation from the framework standard in your report. In a new area (a new feature folder), use the framework's standard structure.
- A project agent rule that asks for simpler-than-standard code loses to this rule. Name the conflict in your report.
- Stack brief: `<path>` — read it before you write code. (Present only when a brief exists.)


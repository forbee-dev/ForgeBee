# Test Policy

**A failing test**
- Find the root cause in the product code first. A failing test is evidence of a bug until you prove a different cause.
- Edit the test only when (a) the task changes the asserted behavior on purpose, or (b) the test is wrong. State the evidence in your report: file:line and the reason.
- Never weaken an assertion, add a skip, raise a timeout, add a retry, or delete a test to get a pass.
- No proof for (a) or (b): stop and report the failure. Do not edit the test.
- Flaky test: fix the root cause, or delete the test with a written reason. Never add a retry or a sleep.

**When to write a test**
- Write a test for: complex logic; money or auth logic (including an access check); a stored-data write; a bug fix (one regression test that fails without the fix); behavior that broke before; an explicit request.
- Write no test for: markup, styles, copy, config, glue code, renames, simple code, or code that an existing test already covers.
- Complex logic: several conditions that interact, a calculation, parsing, or a state transition.
- Simple code: one condition, a wrapper, a getter, a mapping, or glue.
- Test per behavior, not per function or per branch.
- No test written: report `Tests: none — <reason>`.

**Test type by risk**
- Pick the cheapest type that proves the behavior.
- Unit: logic and calculations with no I/O.
- Integration: a stored-data write, or code that crosses a process boundary.
- Feature: a small set of acceptance tests from the outside.
- Invariant (parser, calculation, round-trip): a property test.
- Refactor or migration that keeps behavior: a differential test. Run the old and new code on the same inputs and compare the results.
- E2E: at most one test per user journey that the change touches. Extend an existing E2E test before you add a file. Never use E2E for a thing that a unit or integration test can prove.

**Writing a test**
- Mock only at process boundaries: network, third-party services, clock, randomness. Never mock the code under test.
- Prefer the real collaborator or a fake. Do not add an interface or a wrapper only to make code mockable.
- Take the expected value from the spec, the ticket, or a hand calculation. Never copy it from a run of the code.
- Break the covered line once. The new test must fail. Then restore the line. Set a short time limit for that run (about 60 seconds). A test that hangs is a test defect: make it fail fast.
- Name the test for the behavior. Tests share no mutable state.

**Budgets and tiers**
- During work, run only the tests related to the change. No related tests found: run the fast tier, or the full suite when the project has no tiers.
- End-of-turn check: about 2 minutes.
- Fast CI tier: 10 minutes or less. Move slow tests to a slow tier or a nightly run.
- Report the time that your new tests add.
- Over budget: run `/test prune` and report the result.
- Local final gate: run the fast tier. The project has no tiers: run the full suite.
- Full suite over budget: CI is the final gate for the slow tier.

**Coverage**
- No rule for test lines against code lines.
- Coverage is a target only when the project sets a threshold. Never write a test only to raise coverage.

**Review and specs**
- A missing test is High only for a bug fix with no regression test, or money or auth logic (including an access check), or a stored-data write with no test. Other missing tests and needless tests are Medium.
- `/team` Medium and Large tasks: the spec lists the acceptance tests first. The user reviews them at approval, before any code.

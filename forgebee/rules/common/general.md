# Common Rules — Always Apply

## Check the Request First

- The goal, the user's limits, and approvals bind. A cause, premise, named file, or suggested fix is a claim: before you start, check it against the code, and ask if the suggested way reaches the goal without damage.
- A claim is wrong: say so with evidence. Stop and ask before you build when the goal, the risk, or the user's chosen approach must change, or when you cannot verify a claim that the work depends on.

## Code Quality

- Every function that can fail handles the error path
- Never swallow errors silently — log them
- Use early returns
- Keep functions under 50 lines; extract when longer
- Name variables for what they represent, not how they're computed

## Git Hygiene

- Commit messages: imperative, explain WHY not WHAT
- Never commit secrets, credentials, or API keys
- Never force-push to shared branches (main, develop, staging)
- One concern per commit — don't mix refactoring with features

## Security Baseline

- Validate all user input at the boundary (API handlers, form processors)
- Use parameterized queries — never concatenate SQL
- Sanitize output to prevent XSS
- Never log sensitive data (passwords, tokens, PII)
- Check file paths for traversal before operations

## Testing

- A failing test is evidence of a bug. Find the cause in product code first. Edit a test only with proof (file:line) that it is wrong or the change is intended. Never weaken, skip, retry, or delete a test to get a pass.
- Test per behavior, not per function: complex logic, money or auth logic (including an access check), a stored-data write, a bug fix, behavior that broke before, or a request. Else report `Tests: none — <reason>`.
- No coverage target unless the project sets one. One E2E per changed journey at most.
- Run related tests while you work. None found: run the fast tier, or the full suite if no tiers. The final gate runs the fast tier. CI runs the slow tier.
- Full policy: `rules/common/testing.md`

## Documentation

- Update README and API docs when commands, endpoints, or config change
- Docs: no preamble, no recap, no restating the heading

## Comments and Docblocks

- Comment only WHY: a constraint, a workaround, a non-obvious decision. Skip it when the name says it.
- No changelog, ticket, author, or "added by" notes in code. Git keeps history.
- Docblocks only where the language standard requires them. Write the minimum the linter accepts.
- Never restate a name in prose.
- Language forms: see "Comments and Docblocks" in `rules/php`, `rules/typescript`, `rules/python`.

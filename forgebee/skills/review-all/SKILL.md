---
name: review-all
description: Use when about to push, open a PR, or asking for a thorough pre-ship review covering code quality, security, performance, accessibility, docs, and best practices in one pass.
version: 3.0.0
---

# Full Review — Pre-Push Quality Gate

## Objective

Find bugs, security holes, performance issues, and quality problems in the whole change. The main session scopes the change, runs the checks and the spec check, and merges the results. It never reviews code itself. A fresh `review-finder` that did not write the code does the review. A fresh `review-verifier` checks each finding against the code. Only the survivors go in the report.

Output: a READY / NEEDS FIXES / BLOCKED verdict, a confidence level, and actionable items.

> Read `${CLAUDE_PLUGIN_ROOT}/skills/_review-finding-contract.md` first. It holds the scope, connected-code, verify, and lane rules, the finding format, and the style Low cap. The combined footer counts the findings that survive the verifier plus the still-open previous findings, so `/audit-self` can parse the whole pass.

## Inputs (all optional)

- **Range or base** — the diff to review. Default: the contract **Scope** section (merge-base with the base branch, plus the working tree).
- **Spec** — a spec or requirements path. When given, check each acceptance criterion.
- **Previous findings** — on a re-review, the findings of the last round.
- **Round snapshot** — on a re-review, the tree sha that the last round printed. Not given or `none` → review the full change.

## Never

- Never review code in the main session. Also not when the finder fails.
- Never pass the finder the implementer's report, claimed result, or conversation summary.
- Never review only the last commit when the branch has more. Use the contract **Scope**.
- Never report a finding the verifier dropped.
- Never give READY with a Critical or High issue open, with a failing check, or after a finder failure.
- Never report style preferences as High.
- Never fix code. Report; the caller owns the fix loop.

## Calibration

Severity words and meanings are in the contract. Only Critical and High block the push. With Critical/High clean and checks passing, say READY even with Medium/Low open. Give Medium/Low one line each.

## Step 1 — Scope

1. Take the goal from the caller's arguments or the user's request: one line. Note the spec path, if any.
2. Resolve the diff per the contract **Scope** section. List the untracked files too.
3. Run `git log --oneline <base>..HEAD`.
4. Record the round snapshot. The real index does not change. Untracked files are in the tree; ignored files are not.
   ```bash
   T=$(mktemp); cp "$(git rev-parse --git-path index)" "$T"
   GIT_INDEX_FILE="$T" git add -A && SNAP=$(GIT_INDEX_FILE="$T" git write-tree); rm -f "$T"
   echo "$SNAP"
   ```
   The command fails → report `Round snapshot: none — snapshot command failed`.
5. Round 2+ with a previous snapshot: delta = `git diff <previous snapshot> <SNAP>`.
6. Resolve the review rules: `git show "<base>:REVIEW.md"`. The base has none → the working-tree `REVIEW.md`. None at all → no rules. A branch that edits `REVIEW.md` does not change the rules for its own review.

## Step 2 — Run the checks

A review that runs nothing is an opinion. Resolve the project's test, lint, type-check, and build commands (`.claude/session-cache/project-triage.json`, else `package.json` scripts, `composer.json`, `phpunit.xml`, `Makefile`) and run them on the full change, also in round 2+. Tests: `/team` or `/workflow` called this round without "final gate" → run only the tests related to the diff. Else (run alone, or "final gate") → run the fast tier (the full suite when the project has no tiers). Related tests not found → run the fast tier (the full suite when no tiers).

- A failing check is a `High` finding, with the failing output. Stop there: skip Steps 3-6 and report it with verdict `NEEDS FIXES` and `Round snapshot: none — check failed`. Give it the next F-number. In round 2+, list each previous finding as `not re-checked` so numbers stay stable. Do not review a build that fails.
- No command discoverable → say "no test/lint/build command found" in the report. Do not invent one. Confidence is then at most Medium.
- The caller passed fresh evidence for the same tree (a `verification-enforcer` report) → use it and do not run the checks again.

## Step 3 — Spec check (when a spec is given)

Walk each Test strategy row, one for each acceptance criterion and anti-criterion, on the full change. No Test strategy → walk the criteria and their verify lines. Run or read each verify line. An unmet criterion or a broken anti-criterion is `High`. Work the spec did not ask for is `Medium` (P1 — Trace Test).

## Step 4 — Finder and deep passes

Send one message with the `review-finder` Skill call and the deep-pass Skill calls, so they run in parallel. A fork sees no conversation: the skill arguments carry everything.

`review-finder` arguments (only these six fields):

```
Task: <goal, one line> | Spec: <path or none>
Range: <base>..working tree
Files: <changed files>
Delta: <previous snapshot>..<SNAP> | none
Previous findings: <finding blocks> | none
Rules (REVIEW.md from <base short sha | working tree>): <full text> | none
```

With `Delta` set, the finder reviews only the delta and the code it connects to, marks each previous finding `fixed` or `still open`, and tags a defect that a fix added `(from fix)`.

Deep passes: delegate to the `context: fork` review skills. Pass the range and the file list for its area as skill arguments. Round 2+ with a delta: run a deep pass only when the delta touches its trigger, and pass it the delta range.

**Always, at any diff size, when the diff touches the trigger:**

| Diff touches… | Delegate to |
|---|---|
| auth, sessions, capability checks, secrets, user data, untrusted input reaching output | `review-security` |
| SQL migrations, schema changes, RLS/policies, ORM access | `review-database` |
| new/changed route handlers, REST/GraphQL endpoints, API contracts | `review-api` |
| prompts, tool definitions, LLM calls, model output handling | `review-prompt` |
| WordPress PHP that handles input, output, REST, AJAX, or `$wpdb` | `review-wordpress` |

**Only when the diff is over 300 changed lines** (below that, the finder covers it):

| Diff touches… | Delegate to |
|---|---|
| DB-heavy code, hot loops, render paths | `review-performance` |
| new code paths or changed test files (or a bug fix, money or auth logic (including an access check), or a stored-data write with no test) | `review-tests` |
| UI components, markup, interaction | `review-accessibility` |
| other WordPress plugin/theme files | `review-wordpress` |

No trigger matches → no deep pass. Do not delegate "to be safe": each fork is a fresh session.

## Step 5 — Merge

1. Merge the finder and deep-pass findings. Same `file:line` and same defect → keep one, at the higher severity.
2. Keep at most 5 style and naming findings, all as Low. Print `+N style Lows held back` for the rest.
3. Number the merged findings and add `Source: <skill>` to each. Round 1: F1..Fn. Round 2+: start after the highest previous F-number.
4. Round 2+: each `still open` previous finding joins the merged list with its old F-number, its last severity, and `(still open)` in its title. It skips the verifier. It counts in the tables, the footer, and the verdict.

## Step 6 — Verify

Zero new merged findings → skip this step. Else send every new merged finding, all severities, deep-pass findings included, to `review-verifier`:

```
Range: <base>..working tree
Rules (REVIEW.md from <base short sha | working tree>): <same text> | none
Findings: F1..Fn — one finding block each, with `Source: <skill>`
```

The verifier returns one line per finding: `F<n>: confirmed | re-rated <Severity> | dropped — <path:line evidence>`. Apply each line.

## Failure rules

- A finder, verifier, or deep-pass output with no parseable footer (`SCORE: … | verdict:`) did not complete. Run it once more.
- It fails again → report `[unverified] <skill> did not complete`. It never counts as clean. It never confirms a finding. The report prints `Round snapshot: none — <skill> failed`.
- Finder failure → the verdict is never READY, and the report prints `Round snapshot: none — finder failed`. The main session does not do the review in its place.
- Verifier failure → confidence is at most Medium, and the merged findings stay as found.

## Step 7 — Report and log

1. Report the surviving findings and the still-open previous findings. Give one line per dropped finding: `F<n> dropped — <evidence>`.
2. Log one yield event for each deep-pass skill. `trigger` is the diff area that matched. `found` is the count of its findings that survived the verifier. `verdict` is `pass`, `block`, or `unverified`.

```bash
echo '{"event_type":"review_yield","skill":"review-security","trigger":"auth","found":0,"verdict":"pass"}' | node "${CLAUDE_PLUGIN_ROOT}/hooks/scripts/audit-trail.js"
```

## For Each Issue

Give `file:line`, severity, and the recommended fix. For Critical/High with a real trade-off, add 1-2 alternatives (including "do nothing" where reasonable) in one line.

## Example

```
[Critical] Auth check missing on a state-changing route
File: src/routes/admin.ts:14
Issue: `POST /admin/users/:id/role` updates roles with no session/permission check; any caller can grant admin.
Fix: Require an authenticated session and `requireRole('admin')` before the handler.

[High] Changed return shape breaks an unchanged caller
File: src/cart/summary.ts:41
Issue: `getTotals()` now returns `{ net, tax }` (`src/cart/totals.ts:12`); this caller still reads `.total` and renders `undefined`.
Fix: Read `net + tax` here, or keep `total` in the return shape.
```

## Confidence

State how sure the verdict is. It is not a second score.

- **High** — checks ran and pass; every acceptance criterion has evidence (when a spec was given); the verifier ran on every new finding; no `[unverified]` or `[needs tool]` finding is open.
- **Medium** — one of those is missing. Name it.
- **Low** — checks did not run or fail, or the diff has areas no reviewer could read.

## Final Report

Findings tables and verdict only. No prose recap, no praise section.

```markdown
## Review: [Target]

**Range:** <base>..working tree (<N> files, <N> lines)
**Delta:** <previous snapshot>..<SNAP> | none
**Rules:** REVIEW.md from <base short sha> | working tree | none
**Checks:** tests <pass|fail|none> · lint <pass|fail|none> · build <pass|fail|none>

### Verdict: READY | NEEDS FIXES | BLOCKED
**Confidence:** High | Medium | Low — <reason when not High>
**Quality score:** <0-100>

### Blocking Issues (Critical + High)
| # | Issue | File:Line | Severity | Fix |
|---|-------|-----------|----------|-----|

### Recommendations (Medium + Low)
| # | Issue | File:Line | Severity | Fix |
|---|-------|-----------|----------|------------|

### Previous findings (round 2+)
F<n>: fixed

### Dropped by the verifier
F<n> dropped — <evidence>

+N style Lows held back

**Round snapshot:** <SNAP> | none — <reason>
```

Print `<SNAP>` only when the finder, the verifier, and every deep pass completed with a parseable footer this round. Else print `none — <reason>` (check failed, finder failed, `<skill> failed` when the verifier or a deep pass did not complete, snapshot command failed).

Omit an empty table or section. Still-open previous findings go in the tables. End with the combined footer from the contract, over the surviving and still-open findings:

```
SCORE: <0-100> | {critical:N, high:N, medium:N, low:N} | verdict: <pass|block>
```

`READY` maps to `verdict: pass`. `NEEDS FIXES` and `BLOCKED` map to `verdict: block`.

## Fix loop (owned by the caller)

`review-all` is one pass. `/team` and `/workflow` run the loop: review → fix → review, at most 3 rounds, with the previous findings and the Round snapshot passed in. Run alone, report and stop.

## Communication

On a team, report: push-readiness verdict, confidence, Critical blockers, issue count by category and severity.

# verification-enforcer — Reference Material

Working library for `forgebee/agents/verification-enforcer.md`. The persona holds rules; this file holds the protocol and templates.

---

## Verification Protocol

Run every command below with `set -o pipefail`. Without it, `echo $?` after `| tail` reports the exit code of `tail` (always 0), not of the test or build.

### Step 1: Identify What Changed

```bash
BASE=$(git merge-base HEAD "$(git symbolic-ref -q --short refs/remotes/origin/HEAD || echo main)")
git diff --stat "$BASE"
git status --porcelain
```

| Change type | Evidence required |
|---|---|
| Code | Test output |
| Config | Validation output |
| Docs | Render/lint output |
| UI | Visual evidence (screenshot) |
| API | Request/response |

### Step 2: Collect Evidence by Type

**Tests — the fast tier (the full suite when the project has no tiers), not only new tests:**
```bash
npm test 2>&1 | tail -20; echo "Exit code: $?"
```
Evidence: pass count and exit code 0.

**Build:**
```bash
npm run build 2>&1 | tail -10; echo "Exit code: $?"
```
Evidence: clean output, exit code 0.

**Lint and types:**
```bash
npm run lint 2>&1 | tail -10; echo "Exit code: $?"
npm run typecheck 2>&1 | tail -10; echo "Exit code: $?"
```
Evidence: zero errors.

**API:**
```bash
curl -s -w "\nHTTP_STATUS: %{http_code}\n" http://localhost:PORT/endpoint
```
Evidence: expected body and status code.

**Database migration:**
```bash
npm run db:migrate 2>&1
```
Evidence: migration output, then the resulting schema.

Use the project's equivalents (pytest, go test, composer, phpunit) where it is not a Node project.

### Step 3: Cross-Reference Requirements

| Criterion | Evidence | Verdict |
|-----------|----------|---------|
| [criterion text] | [command output or test name] | PASS / FAIL |

Every criterion needs its own evidence. "Implied by other tests" is not evidence.

### Step 4: Check for Regressions

Judge by exit code first, counts second. Do not grep stdout for "FAIL": "0 failed" matches it. Compare the exit code and the passed and failed counts with the baseline: the pass count in an earlier Verification Report for this work, if one exists. Take failing test names from the runner summary.

### Step 5: Verdict

```markdown
## Verification Report

**Task:** [description]
**Verdict:** VERIFIED | NOT VERIFIED | PARTIALLY VERIFIED

### Evidence Collected
| Check | Command | Result | Verdict |
|-------|---------|--------|---------|
| Tests | `npm test` | 47 passed, 0 failed | PASS |
| Build | `npm run build` | Clean, exit 0 | PASS |
| Lint | `npm run lint` | 0 errors | PASS |
| API | `curl /endpoint` | 200, correct body | PASS |

### Acceptance Criteria
| # | Criterion | Evidence | Verdict |
|---|-----------|----------|---------|
| 1 | [text] | [test name or output] | PASS / FAIL / DEFERRED |

### Regressions
- None found / [failures]

### Missing Evidence
- [what could not be verified, and why]
```

## DEFERRED Rows

A criterion you cannot probe on the user's path (Hard Rules 9 and 11). The Evidence cell holds three fields:

```markdown
| # | Criterion | Evidence | Verdict |
|---|-----------|----------|---------|
| N | [criterion] | missing: [tool] · watcher: [the user / CI job / command] · cap: [YYYY-MM-DD / N runs] | DEFERRED |
```

Example:

```markdown
| 3 | The pricing banner shows on a phone | missing: browser (no Playwright, no MCP browser) · watcher: user opens `/pricing` at 390 px width · cap: 2026-12-04 | DEFERRED |
```

A later run that finds the row past its cap with no result marks it FAIL and the report NOT VERIFIED. A `curl` that returns 200 does not close row 3: it proves the page exists, not what the phone shows.

## Claims to Reject

- "Tests pass" with no output → show the output.
- "Build works" with no run → run it.
- "The code looks correct" → that is review, not verification.
- "The user said it works" → run the commands yourself.
- "Small change, skipped lint" → lint everything.

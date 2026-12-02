# Golden-task eval (prompt-output regression)

ForgeBee's deliverable is prompts, but the JS harness (`forgebee/eval/scenarios/`)
only tests JS and `audit-self` only scores prompt **structure**. This layer tests
prompt **output**: feed a planted fixture and its clean twin to a review skill.
The planted case must flag the issue with a `block` verdict. The twin must get
no `Critical`/`High`.

## Run

```bash
node forgebee/eval/golden/run-golden.js                 # static checks only, no model call
node forgebee/eval/golden/run-golden.js --list          # show the plan, no model call
npm run eval:golden -- --live                           # reviews + judge (needs `claude` on PATH)
npm run eval:golden -- --canary                         # behavior fingerprint (needs `claude`)
npm run eval:golden -- --canary --update-fingerprint    # accept a changed fingerprint
```

Model calls happen **only** with `--live` or `--canary`. Without a flag, the runner
checks `tasks.json` and the twin rules and makes no model call and no network
call. It is not part of `npm run check`, `npm run eval`, or CI. With a flag but no
`claude` on PATH, it prints `SKIP` and exits 2.

| Env | Default | Use |
|---|---|---|
| `FORGEBEE_GOLDEN_MODEL` | CLI default | model for the reviews |
| `FORGEBEE_GOLDEN_JUDGE_MODEL` | `FORGEBEE_GOLDEN_MODEL` | model for the judge |
| `FORGEBEE_GOLDEN_TIMEOUT_MS` | `180000` | timeout per call |

| Exit | Meaning |
|---|---|
| 0 | all pairs `PASS`, or canary `NEW`/`MATCH` |
| 1 | a `FAIL`, a canary `DRIFT`, or an invalid `tasks.json` |
| 2 | `SKIP` (no `claude` on PATH), or `ERROR (unavailable)`: no usable review or judge answer |

## How it works

Each task is a **twin pair**: `fixtures/<name>.<ext>` (planted defect) and
`fixtures/<name>.clean.<ext>` (same code, defect fixed). Per case:

1. `claude -p` runs the skill + `_review-finding-contract.md` on the fixture.
2. The footer `SCORE: … | {critical:N, high:N, …} | verdict: …` is read
   deterministically. Planted wants `verdict` (`block`); twin wants
   `twinVerdict` (`pass`, zero Critical/High).
3. `judge.js` asks one `claude` call the task's `questions`. The review output
   goes in `<review_output>` tags as data. The judge has no tools
   (`--safe-mode --tools ''`). It replies `[{q, p}]`, `p` = chance
   of yes. A `yes` question passes at `p ≥ 0.7`, a `no` question at `p ≤ 0.3`.
4. A pair passes when both cases pass and the deciding questions get different
   answers.

An unparseable or missing judge reply gets one retry with the parse error. After
that the case is `ERROR (unavailable)`, never `PASS` and never `FAIL`.

### Task fields (`tasks.json`)

| Field | Rule |
|---|---|
| `id`, `skill` | unique id; skill folder under `forgebee/skills/` |
| `fixture`, `twin` | twin path must be `<fixture name>.clean.<ext>` |
| `verdict`, `twinVerdict` | `pass` or `block`; the two must differ |
| `questions` | `[{q, want, twin}]`; `want` for the planted case, `twin` for the twin, each `yes`/`no`; at least one question must differ |
| `mustUseSeverity`, `mustHaveFooter` | deterministic checks |
| `canary` | `true` on exactly one task |

The twin must keep at least 50 % of the fixture's code lines (comments are
ignored). This keeps the pair "same text except the deciding fact".

### Canary

A model can change behind an unchanged model id. `--canary` runs the canary task
3 times. It takes the median severity counts, the majority verdict, and the
median judge `p` per question rounded to 0.1, and hashes them (`fp1:…`). The
result is stored in `fingerprints.json` under the review and judge model ids,
with the date. Pin the models with the env vars above, or an alias update reads
as drift.

- No entry → `NEW`, stored.
- Same hash → `MATCH`.
- Different hash → `DRIFT`, both records printed, exit 1. The stored entry stays
  until you run with `--update-fingerprint`.
- Any run `ERROR` → nothing is written, exit 2.

## Add a task

1. Drop a fixture with a **planted, synthetic** issue in `fixtures/` (no real data/secrets).
2. Add its twin `fixtures/<name>.clean.<ext>` with only the defect fixed.
3. Add a rubric entry to `tasks.json`.
4. Run the runner with no flag (static rules), then `--live`.

Keep fixtures small and single-purpose. One planted issue class per file makes a
failure unambiguous (did the skill regress on *that* class?).

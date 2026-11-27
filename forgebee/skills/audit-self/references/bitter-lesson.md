# Bitter-Lesson Mode

Find instruction text that a capable model does not need, and propose a verdict for each rule. The test for each rule: does a stronger model make this rule unnecessary? A rule that is not necessary takes attention from the rules that are necessary.

## Scope

- `[path]` given: that file, or every `.md` file under that directory.
- No path: the always-loaded text. This is the project `CLAUDE.md`, `forgebee/rules/**`, `forgebee/contexts/*.md`, the text that SessionStart and prompt hooks inject (`orchestrator-mode.js`, `learn-digest.js`, `load-index.js`, `load-context-rules.js`), and every skill, agent, and command `description` (the listing loads in each session).

Always-loaded text costs tokens in each session. On-demand text costs tokens only when it is used. Audit always-loaded text first.

## Step 1: Sort each rule by kind

Sort before you ask the questions. The kind sets the default verdict.

| Kind | What it states | Default verdict |
|------|----------------|-----------------|
| Preference | What the owner wants: an outcome, a taste, a term, a trusted tool | `KEEP`. Never `CUT`. `MERGE`, `RESOLVE`, or `SHARPEN` is permitted |
| Move guard | What must be true before a move: evidence before a fix, approval before a deploy, a second reviewer before a verdict | `KEEP`. It protects accountability or an irreversible action, and model strength does not remove author bias |
| Prescriptive step | How to do the work: an order of actions, a method, a chain of reasoning | `CUT`, or `SHARPEN` into the outcome it protects |
| Verified gotcha | A failure that is not obvious, with a date, an incident, or a test behind it | `KEEP` where it fires before the mistake. `MOVE` to a script when a check can make the mistake impossible |
| Tool contract | An exact command, path, flag, or API shape | `KEEP` |
| Safety gate / output-format contract | An approval, a guard on a destructive action, a required output shape (for example the `Status:` line) | `KEEP` |

Facts that a model cannot find (environment facts, domain rules, API shapes, worked examples) are not steps. Keep them.

## Step 2: Ask six questions of each rule

| # | Question | A yes points to |
|---|----------|-----------------|
| 1 | Does the model do this unasked? | `CUT` |
| 2 | Is there a dated incident or test behind it? | `KEEP`. A no on a step or a vague rule points to `CUT` or `SHARPEN` |
| 3 | Is it a step where an outcome would do? | `SHARPEN` (state the outcome) or `CUT` |
| 4 | Does it repeat a rule elsewhere, or conflict with one? | `MERGE` (repeat) or `RESOLVE` (conflict) |
| 5 | Does it load always, but apply only sometimes? | `MOVE` to an on-demand file |
| 6 | Does a check enforce it? | `MOVE` to the check; keep a one-line pointer |

The kind from Step 1 wins over a question. A safety gate, a tool contract, and an output-format contract stay `KEEP` when a question points elsewhere.

## Verdicts

| Verdict | Meaning |
|---------|---------|
| `CUT` | Remove the rule |
| `MERGE` | Keep one statement in one place; remove the copies |
| `RESOLVE` | Two rules conflict; keep one and remove the other |
| `SHARPEN` | Rewrite as a specific outcome or a specific do/do-not |
| `MOVE` | Put the text in an on-demand file or a script; leave a pointer |
| `KEEP` | The rule is specific, not default behavior, and does work |

Saved tokens per verdict = characters removed from always-loaded or invoked text ÷ 4.

## Candidate finder

`node scripts/check-drift.js [root]` lists phrase drift (forced order, shouted mandates, shame wording) and reference drift (dead paths, unknown names, pinned model ids). Each hit is a candidate, not a verdict. A hit inside a code fence, a blockquote, or backticks cites the pattern and is `Low`. A human judges each hit with Step 1 and Step 2.

## Judgment traps

- A process rule can look like a step but be a guard. "Reproduce before fixing" and "a fresh reviewer after two failed fixes" protect evidence and independence. Ask what the rule protects before you call it method.
- File length alone is not a finding. Sort the rules first. A long file of preferences and tool contracts has no drift.
- An ablation (run with and without the rule) measures steps, not preferences. Most tasks do not touch a given preference, so the ablation scores it as unused.
- Domain content cut as "method" lowers output quality. Facts and worked examples stay.

## Output

Write `docs/planning/audit-bitter-lesson-YYYY-MM-DD.md`. Never overwrite an earlier file; add `-2`, `-3` when the name exists.

```markdown
# Bitter-Lesson Audit (YYYY-MM-DD)

Scope: <paths> · Files: N · Rules: N
By kind: N preference · N move guard · N step · N gotcha · N tool contract · N safety/output contract
Verdicts: N CUT · N MERGE · N RESOLVE · N SHARPEN · N MOVE · N KEEP
Saved: ~N tokens always-loaded · ~N tokens on demand

| # | File:line | Rule (short) | Kind | Verdict | Reason | Tokens saved |
|---|-----------|--------------|------|---------|--------|--------------|

## Approval
- [ ] #1 … (the user marks each verdict approved or rejected)
```

## Approval rule

The proposal is the only file this mode writes. Edit no audited file until the user approves each verdict. Apply approved verdicts one file at a time with trim mode (`${CLAUDE_PLUGIN_ROOT}/skills/audit-self/references/trim.md`), which checks that no directive is lost.

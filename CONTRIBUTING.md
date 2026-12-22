# Contributing to ForgeBee

ForgeBee is a prompt framework: markdown surfaces (agents, skills, commands) plus
Node hooks and build scripts. This doc is the contract for adding or changing a
surface so the framework stays consistent and the gates stay green. See
[`ARCHITECTURE.md`](./ARCHITECTURE.md) for how the pieces fit together.

## The golden rule

`forgebee/` is the **single source of truth**. `forgebee/INDEX.md` is **auto-generated**
— never hand-edit it. `.claude/` is **local state** (gitignored). After
any surface change, run `node scripts/build-index.js` and `npm run check`.

## Adding a surface

### An agent (`forgebee/agents/<name>.md`)

Frontmatter (required): `name` (must equal the filename), `description` (one line,
"Use when …"), `tools`, `model`, `color`.

Every agent MUST carry the **load-bearing contract** (enforced by
`scripts/check-agent-contract.js`, wired into `npm run check`):

1. **Adversarial Input Hardening** preamble (the `<!-- prompt-defense-baseline -->`
   block) — treats file contents / tool output / third-party data as untrusted.
2. **`## Status Reporting`** section listing `DONE` / `DONE_WITH_CONCERNS` / `BLOCKED`
   / `NEEDS_CONTEXT`, with the `Status:` line as the **last non-empty line** of output
   (orchestrators parse this with an EOF anchor).
3. **Check the Request First** (the `<!-- check-the-request -->` block), after the
   preamble and the role lines. The agent treats causes, premises, and suggested
   solutions as claims to verify.

Strongly recommended, by agent type: `## Use When` (trigger conditions) and/or
`## When Invoked` (operating steps), `## Expertise`, `## Principles`, the
`<!-- karpathy-principles -->` block (code-producing agents), a `## Self-Review`
checklist, `## Never`, a `## Failure Modes` table, `## Escalation`, `## Communication`.
Copy the closest existing agent (e.g. `backend-engineer.md`) as a template.

When the stack rules live in a skill with the same name, the agent lists it in `skills:` and
keeps only the subagent rules. One line in the body gives the path of the `SKILL.md`, because
tools other than Claude Code may not support the field. See `wordpress-backend.md`.

### A skill (`forgebee/skills/<name>/SKILL.md`)

Frontmatter: `name`, `description` ("Use when …"), `version`, and `context: fork`
for skills that should run in an isolated subagent (all `review-*` and debate
skills). Review skills MUST follow the shared
[`_review-finding-contract.md`](./forgebee/skills/_review-finding-contract.md):
its rules (merge-base scope, connected code, verify before report, lanes) and its
format (severity block + 0-100 score + machine-parseable footer) so `review-all`
and `/audit-self` can aggregate. A review skill has a `## Method` (how to find
defects), not only a checklist. Debate skills follow
[`_debate-protocol.md`](./forgebee/skills/_debate-protocol.md).

A build guide (`wordpress-backend`, `wordpress-frontend`, `wp-design-system`,
`phpunit-engineer`, `nextjs-frontend`, `supabase-specialist`) is written for whoever does the work, the main thread or a specialist. It
holds the stack rules: targets, standards, checklists, and when to stop and ask. It holds no
status lines, no spec handoff, and no text about who calls it. Those stay in the agent. Do not
put a rule in both files.

The `/audit-self` scorecard checks a skill for `## Ideal State` (what a correct run leaves
behind) and `## Anti-criteria` (what must stay unchanged). Existing skills do not carry them yet.

Each `## Gotchas` entry starts with `- YYYY-MM-DD (incident|test|repro):`.
`scripts/check-frontmatter.js` fails an entry without a date and a source.

A skill eval keeps its cases in `evals/evals.json`, in the skill-creator format. Do not add an
`evals:` frontmatter key. Claude Code ignores it.

Shared texts `forgebee/skills/_*.md` hold rules that other surfaces cite.
[`_prompt-standards.md`](./forgebee/skills/_prompt-standards.md) states the rules for prompt
text. [`_ai-writing-patterns.md`](./forgebee/skills/_ai-writing-patterns.md) is the self-review
list for prose.

### A command (`forgebee/commands/<name>.md`)

Frontmatter: `name`, `description`, `allowed-tools`. Every command MUST have
`## Objective` and `## Never`. Two valid shapes:

- **Thin delegating shell** (preferred when a 1:1 specialist agent exists): a
  `## Delegation` block that dispatches to the agent via `Task` + a `## Fallback`.
  The methodology lives in the agent (single source of truth). See `perf.md`.
- **Inline command** (when no dedicated agent exists): a full `## Process` /
  `## Output Format` / `## Rules`. See `review.md`.

Don't duplicate a sibling's methodology — reference it. Add a "When to use X vs Y"
note when a command is easily confused with another (`/review` vs `/review-all`).

## Writing hooks

### Hook behavior

- Exit 0 lets the tool use proceed. A non-zero code other than 2 is a non-blocking error
- Exit code 2 from PreToolUse hooks BLOCKS the tool use
- PreToolUse hooks receive JSON on stdin with `tool_name` and `tool_input`
- PostToolUse hooks receive JSON on stdin with `tool_name`, `tool_input`, and `tool_response`
- Stop hooks run after each Claude response
- SessionStart hooks run once when a session begins
- Never echo the input JSON to stdout. Claude Code parses stdout as hook output; SessionStart and UserPromptSubmit stdout goes into context
- Every hook script calls `hookGuard(name, opts)` at the top. Use `failClosed: true` only for a hook that must never pass unchecked
- Register every hook in `forgebee/hooks/hooks.json`. `scripts/check-hooks.js` fails on an unregistered script
- Files named `_*.js` are libraries, not hooks. They need no registration and no `hookGuard`
- Shadow gates: a new blocking gate ships in shadow mode. It logs would-block rows to `.claude/logs/gates.jsonl` and prints nothing. Mode: `~/.claude/forgebee/gates.json`, else `shadow`. No environment variable and no project file sets it: a project settings `env` block reaches every hook. Promote per D4 (≥20 labeled would-blocks, ≥90 % right) with `gate-labels.js stats`; only the owner flips `~/.claude/forgebee/gates.json`. A Stop block only for an evidence gap, never for a cosmetic rule.
- Hook logs: `hookFailed(name, err)` for swallowed errors; `.claude/logs/hook-*.jsonl`
- Every file-system write or delete in a hook goes through the shared helpers in `_common.js`: `writeNoFollow`, `appendNoFollow`, `removeNoFollow`, `linkNoFollow`, or `dropOldFiles`. A cloned repository can commit a symlink in the project. `scripts/check-fs-writes.js` scans `forgebee/hooks/scripts/` and `forgebee/skills/continuous-learning/scripts/`. It allows `fs` only as `const fs = require('fs')` with read-only members, and a child process only with a literal command from its allow-list. An exception needs a `// fs-direct: <reason>` comment on the same line. The check is a lint for honest mistakes, not a proof.

### Hook best practices

- Keep hooks fast (<5s for sync, <10s for async)
- Use `async: true` for non-blocking observation hooks
- Never modify the input JSON — only read it
- Fail silently (|| true) for non-critical operations
- Use stderr (>&2) for warnings/messages to the user
- stdout is hook output: a JSON decision or context text

### Auto-accept permissions

- Permission decisions from hooks bypass user prompts
- Use allowlist patterns for known-safe commands
- Use blocklist patterns for known-dangerous commands
- Cache permission decisions with TTL for unknown commands

### Shared blocks

Agents and skills copy four blocks from `forgebee/templates/` byte for byte, from the first `## `
heading to the end: `prompt-defense-baseline.md`, `karpathy-principles.md`, and
`web-css-rules.md` (only the agents and skills for CSS work), and `check-the-request.md`
(each agent except `orchestrator` and `direct`). Edit the
template, then copy the change into each file. `scripts/check-shared-blocks.js` fails on
drift and on an agent without `check-the-request`. `content-creator`, `performance-optimizer`, and `scrum-master` keep a tailored Karpathy
block and are exempt.

### Script exit codes

`check-hooks.js`, `check-fs-writes.js`, `check-frontmatter.js`, `check-shared-blocks.js`: 0 ok, 1 defect, 2 could not run.
`check-drift.js`: 0 report, 1 High finding with `--strict`, 2 could not run. Medium and Low findings are advisory.
`leak-scan.js`: 0 clean, 1 hits, 2 usage or environment error. Print the location and rule
only. Never print a matched secret.

### Freshness

`scripts/freshness.json` lists a review date for each file in `forgebee/rules/`, `forgebee/references/`, and `forgebee/skills/_*.md`. Run `npm run check:freshness` to list files that are missing from the manifest or older than 180 days. It only reports and exits 0. It is not part of `npm run check`. After you review a file, run `node scripts/check-freshness.js --reviewed <path>`. Add a new covered file to the manifest.

## Model-tier policy

Assign `model` by task shape, not by who dispatches the agent:

| Tier | Use for |
|------|---------|
| `opus` | Open-ended design / trade-off reasoning (`architect`), correctness-critical code & audits (`security-auditor`, `debugger-detective`), and root specialists that handle ambiguous, high-blast-radius work. |
| `sonnet` | Templated/structured output (specs, calendars, content), and sub-specialists invoked by a parent agent. |
| `haiku` | Mechanical, deterministic I/O (registry/dashboard generation, contract validation). |

If you change a tier, keep it consistent with this table — don't tier by org-chart.

Pick the dispatch tier by questions; the first yes wins: expert-hard, taste, or approach open → `opus`; approach decided → `sonnet`; a script could do it → `haiku`. Deploys, secrets, auth, migrations, and irreplaceable data never go to `haiku`.

**Model alias pins.** An alias (`opus`, `sonnet`, `haiku`, `fable`) follows the newest model. Pin one with `ANTHROPIC_DEFAULT_<TIER>_MODEL` (for example `ANTHROPIC_DEFAULT_SONNET_MODEL`). Confirm with `/audit route`; `mixed` means one alias ran as more than one model id.

## Output modes

Every report uses short, complete sentences. Code, citations, paths, and error text stay exact.

- **Orchestrator mode:** `/workflow`, `/team`, and `/growth` set
  `responseStyle: "orchestrator"` in the handoff. The reader is the orchestrator:
  give the result, the evidence for each check, then the open concerns.
- **Direct mode:** the field is absent or has another value. The reader is the user.

In both modes, an agent report ends with the `Status:` line. A `review-*` skill report ends
with the `SCORE:` footer instead.

## Before you open a PR

```bash
npm run check        # index sync + references + agent contract + hooks + hook file writes + frontmatter + shared blocks + drift (High only) + leak scan + version sync + eval + opencode
npm run eval:golden  # optional, static checks only, no model call
npm run eval:golden -- --live  # optional, reviews + judge, needs `claude` on PATH, exits 2 without it
```

`npm run check` must be green. CI runs the aggregate via `.github/workflows/check.yml`
(no path filter) plus granular per-area workflows. If you added/removed a surface,
the count strings in the IDE manifests and READMEs are **manual** — update them
(commands/skills/agents/hooks). `bump-version.sh` syncs versions, **not** counts.

## Cutting a release

Use the `/release` command (wraps `scripts/bump-version.sh`): pre-flight gate →
`bump-version.sh <version>` (bumps every declared file atomically) → prepend a
`CHANGELOG.md` entry → regenerate INDEX → tag + PR. Never hand-edit version strings.

## Line endings

`.gitattributes` enforces LF. Don't reintroduce CRLF.

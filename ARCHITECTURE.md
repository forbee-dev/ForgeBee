# ForgeBee Architecture

How the framework fits together, for maintainers. For the contribution contract
see [`CONTRIBUTING.md`](./CONTRIBUTING.md).

## Source of truth & mirrors

- **`forgebee/`** is the canonical plugin source — agents, skills, commands, hooks,
  rules, contexts, templates, eval.
- **`forgebee/INDEX.md`** is **auto-generated** by `scripts/build-index.js` from the
  frontmatter of every surface. It is loaded on `SessionStart` so the model routes
  intent in one read instead of scanning every block. Never hand-edit it; regenerate.
- **`.claude/`** is gitignored local state (settings, sessions, logs, caches). It holds
  no copy of the plugin, which comes from the installed plugin.
- **`forgebee.plugin`** is a build artifact and is gitignored — generate at release
  time, never commit.

## Surfaces

| Surface | Location | Loaded |
|---------|----------|--------|
| Main-thread agent | `forgebee/settings.json` → `agents/orchestrator.md` | runs the main conversation every turn; `orchestrator-mode.js` adds the rules each prompt. It blocks nothing. Opt out of the rules: `agents/direct.md` |
| Agents (46) | `forgebee/agents/*.md` | dispatched via `Agent` (formerly `Task`) as `forgebee:<name>` |
| References | `forgebee/references/*.md` | read by agents and skills on demand via `${CLAUDE_PLUGIN_ROOT}/references/` |
| Skills (41) | `forgebee/skills/*/SKILL.md` | activated by name / `skill-activator`; preloaded by an agent that names them in `skills:` |
| Commands (39) | `forgebee/commands/*.md` | `/name` slash invocation |
| Shared contracts | `forgebee/skills/_review-finding-contract.md`, `_debate-protocol.md` | imported by review/debate skills |

**Build guides.** `wordpress-backend`, `wordpress-frontend`, `wp-design-system`,
`phpunit-engineer`, `nextjs-frontend`, and `supabase-specialist` exist as a skill and as an agent. The skill holds the stack rules. The agent
preloads it (`skills:`) and holds only the subagent rules: spec handoff, test policy, escalation,
and status. The main thread loads the skill with the Skill tool. All other stacks keep their
rules in the agent file.

## Hooks (Claude Code only)

`forgebee/hooks/hooks.json` wires 28 Node lifecycle hooks (`forgebee/hooks/scripts/`,
plus `skills/continuous-learning/scripts/observe.js`) to Claude Code events (SessionStart,
UserPromptSubmit, PreToolUse, PostToolUse, PreCompact, Stop, SubagentStop, PermissionDenied,
Notification).
`_common.js` is the shared helper library (not itself a hook). `_shapes.js` is a
library too. These are the framework's enforcement backbone — permission-guard,
secret-scan, audit-trail, project-triage, observe (continuous learning), the
post-edit quality hooks.

**Hook logging.** Each hook calls `hookGuard(name, opts)` at the top. It catches
uncaught crashes and appends run time to `.claude/logs/hook-timing.jsonl`. It logs
every run when `every: true`, when a run takes 100 ms or more, or on a 10% sample.
`hookFailed(name, err)` appends swallowed errors to `.claude/logs/hook-errors.jsonl`.
A crash exits 0, or exits 2 when `failClosed: true` (permission-guard only).

**Health report.** `forgebee/tools/hooks-health.js` reads `hooks.json` and both logs.
It reports which hooks run, fail, or run slow. Usage: `node forgebee/tools/hooks-health.js [--json] [--logs <dir>] [--hooks <hooks.json>]`.

**Shadow gates.** `done-gate.js` (Stop, SubagentStop) and `brief-gate.js` (PreToolUse on
`Task|Agent`) ship in shadow mode. Mode per gate: `~/.claude/forgebee/gates.json`, else `shadow`.
No environment variable and no project file sets it: a project `.claude/settings.json` `env` block reaches every hook. A shadow gate appends would-block rows to
`.claude/logs/gates.jsonl` and prints nothing. `forgebee/tools/gate-labels.js` labels rows
(`list`, `label`, `stats`). `stats` shows `promote` when the D4 rule holds.

**Symlink check.** A cloned repository can commit a symlink at `.claude`, below it, or anywhere in its tree.
`assertNoSymlink` in `_common.js` refuses a path when its root or a part below the root is a symlink, or when its
real path leaves the root. Every write and delete in `forgebee/hooks/scripts/` goes through a helper that uses it:
`writeNoFollow` (temp file and rename), `appendNoFollow`, `removeNoFollow` (deletes one file; a symlink at the file
is removed, not followed), `linkNoFollow` (the `sessions/latest.json` link; its target must be a file name in the same
folder), and `dropOldFiles` (deletes only regular files whose name the hook writes, older than an age, and spares the
newest N when asked: 20 sessions, seven-day done checkpoints, old correction state). `initializeProjectDirs` skips a
refused folder. `TASKS.md` uses the real project folder as its root. `compress-learnings.js`, `learning-cli.js add`
(`docs/learnings`), and instinct auto-activation (`pending-instincts.jsonl`) use the same check. A hook logs a refusal
once through `hookFailed` to `.claude/logs/hook-errors.jsonl` (when that folder is not refused too) and prints
nothing to the model. When `.claude` or `.claude/logs` is a symlink, `session-load.js` tells the user in a
`systemMessage` at startup and on resume. Each helper normalizes the path once and uses that one value for the check
and for the file operation. `appendNoFollow` refuses a FIFO or a file with a second hard link. `checkpoint.js` strips
`/` and `..` from the pipeline name, which comes from stdin or `docs/pm/state.yaml`. `scripts/check-fs-writes.js`
(in `npm run check`) is a lint, not a proof: in the hook and continuous-learning scripts outside `_common.js`, it
fails on an `fs` member that is not read-only, a destructured or aliased `fs`, and a child-process command that is
not on its allow-list. User-scope writes under `~/.claude/forgebee-learning` use a project id that is a SHA-256
prefix or a registry key, never a project-supplied string, and instinct ids pass `validateInstinctId`.

**Parity caveat:** the Codex/Cursor/Gemini manifests re-point at the same
`forgebee/` skills/agents/commands, but they have no hook runtime — so the hooks,
governance trail, and learning loop are Claude-Code-only. See the parity matrix in
the README.

## Governance & learning

- **Audit trail** — `audit-trail.js` appends permission decisions, debate rulings,
  verification verdicts, dispatches, `subagent_end` rows (`model_ran`), and `review_yield`
  rows to `.claude/audit/*.jsonl`; query via `/audit`. Computed views: `route` (requested
  alias vs model id that ran) and `yield` (findings per review skill and trigger).
- **Continuous learning** — `observe.js` (PreToolUse/PostToolUse) records tool-use
  observations; `self-improve.js` (Stop) flags repeated patterns as pending instincts;
  `learn-digest.js` (SessionStart) auto-activates ≥0.7 and
  injects active instincts, skipping dormant and paused ones. `learn-recall.js` (UserPromptSubmit) injects matching code
  learnings from `docs/learnings/`. `/learn` and `/evolve` are the manual entry points. Scoring/scope/conflict rules live in
  `forgebee/skills/continuous-learning/references/scope-and-confidence.md`.
- **Correction capture** — `correction-capture.js` (UserPromptSubmit) runs no model call. `_signals.js` matches a correction, frustration, or re-ask in the words the user typed. It skips subagent prompts, machine text, and pasted blocks. It appends `.claude/learnings/corrections.jsonl` (kind, signals, words, up to three recent tools, turn) and the outcome of the previous turn to `.claude/learnings/turn-outcomes.jsonl` (`corrected`, `re-asked`, or `accepted`). Files rotate at 1 MB to `.1`. The session cache holds unsalted SHA-256 hashes of the last prompt's words, not the words. A dictionary reverses them, so they are not secret. The cache drops its files after 3 days.
- **Correction replay** — `learn-digest.js` (SessionStart) adds up to 10 corrections from the last 30 days, at most 1,200 chars. It reads `corrections.jsonl` and `.1`. It quotes each line as data, not as an instruction, and drops lines that match instruction shapes.
- **Instinct pre-save check** — `instinct-cli.js add` needs a `## Check` section with `Covered: no — <reason>`, `Changes:`, and `Explains:` lines. `Covered: yes` refuses the save, because a loaded rule already covers the lapse.
- **Reject reason** — `instinct-cli.js review --reject <id> --reason "<text>"` stores `{id, reason, date}` in `.claude/learnings/rejected-instincts.json`. The reason is redacted and capped at 300 chars.
- **Recall log** — `learn-recall.js` (UserPromptSubmit) appends one row per prompt to `.claude/logs/recall.jsonl`: `ts`, `session`, a 12-character SHA-256 query hash, a term count, hit file names, and the injected files. It stores no prompt words. `FORGEBEE_HOOK_LOG=0` turns it off. The file rotates at 256 KB.

## Build & quality scripts (`scripts/`)

| Script | Role | In `npm run check`? |
|--------|------|:---:|
| `build-index.js` | Generates INDEX.md from frontmatter (`--check` validates sync; also surfaces injection-scan rejections) | ✅ |
| `check-references.js` | Validates persona ↔ reference pairs, reference links in skills, and the skill names in an agent's `skills:` field | ✅ |
| `check-agent-contract.js` | Enforces the load-bearing agent contract (hardening + Status protocol) | ✅ |
| `check-hooks.js` | Every `command` in `hooks.json` points to an existing script; every non-`_` hook script is registered | ✅ |
| `check-frontmatter.js` | Agent `model`/`effort` values and allowed keys; skill keys; skill Gotchas entries carry a date and source | ✅ |
| `check-shared-blocks.js` | Agents and skills carry `prompt-defense-baseline`, `karpathy-principles`, `web-css-rules`, and `check-the-request` byte for byte from `forgebee/templates/`; each dispatchable agent must carry `check-the-request` | ✅ |
| `check-drift.js` | Advisory phrase and reference drift in agents, skills, commands. `--strict` fails only on High (a broken `${CLAUDE_PLUGIN_ROOT}` path or `forgebee:` name) | ✅ (`--strict`) |
| `leak-scan.js` | Scans tracked text files for secrets, home paths, private IPs, and `SENSITIVE_TERMS`; `scripts/leak-scan-allow.json` lists exceptions | ✅ |
| `bump-version.sh` | Syncs the version string across all declared files (`--check`, `--audit`); does **not** sync counts | ✅ (`--check`) |

## Testing

- **Eval harness** — `forgebee/eval/harness/run.js` runs every `forgebee/eval/scenarios/*.js`
  (deterministic JS: permission-guard, build-scripts, project-router). Part of `npm run check`.
- **Golden tasks** — `forgebee/eval/golden/` tests prompt **output** (does a review
  skill flag a planted issue, in the P6 vocabulary?). Opt-in (`npm run eval:golden`),
  needs the `claude` CLI, SKIPs cleanly without it. This is the prompt-regression layer.

## CI (`.github/workflows/`)

- `check.yml` — runs the full `npm run check` on every PR (no path filter). The merge gate.
- `eval.yml`, `index-check.yml`, `references-check.yml`, `version-check.yml` — granular,
  path-filtered jobs for fast targeted feedback.
- `sync-manifests.yml` — keeps the IDE manifests aligned.

## Multi-IDE packaging

One source, four manifests: `.claude-plugin/marketplace.json` (+ `forgebee/.claude-plugin/plugin.json`),
`.codex-plugin/plugin.json`, `.cursor-plugin/plugin.json`, `gemini-extension.json`,
plus `openclaw/install-openclaw.js` (converts agents/commands to OpenClaw skills; a build guide is added to the text of its agent)
and `opencode/install-opencode.js` (converts skills, agents, commands to OpenCode format).
All version-bearing files are listed in `.version-bump.json` and kept in sync by
`bump-version.sh`. Surface **counts** in manifest/README prose are maintained by hand.

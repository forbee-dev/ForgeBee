---
name: continuous-learning
description: Use when reviewing learned patterns, processing pending observations, or evolving repeated behaviors into reusable skills, commands, or agents.
version: 1.2.0
---

# Continuous Learning — Instinct-Based Architecture

## Objective

Turn session observations into atomic instincts: small learned behaviors with confidence scores that persist across sessions. Project-scoped by default, so React patterns stay in React projects and Python conventions in Python projects.

## When to Activate

- Review pending instincts after a work session.
- Turn recent observations into named patterns.
- Evolve repeated behaviors into skills, commands, or agents.
- Tune confidence thresholds, or promote a project instinct to global.

## The Instinct Model

```yaml
---
id: prefer-functional-style
trigger: "when writing new functions"
confidence: 0.7
domain: "code-style"
source: "session-observation"
scope: project
project_id: "a1b2c3d4e5f6"
project_name: "my-react-app"
---

# Prefer Functional Style

## Action
Use functional patterns over classes when appropriate.

## Evidence
- Observed 5 instances of functional pattern preference
- User corrected class-based approach to functional

## Check
Covered: no — no loaded rule names a paradigm
Changes: new functions use functions, not classes
Explains: both Evidence lines
```

`add` refuses a body without the `## Check` section, or with `Covered: yes`.

One trigger, one action. Confidence 0.3 (tentative) to 0.9 (near certain). Domains: code-style, testing, git, debugging, workflow. Scope: `project` (default) or `global`.

## Process — Extracting an Instinct (the `/learn` loop)

Run this in-session. The references explain storage; these thresholds decide what becomes an instinct.

1. **Read the pool.** The project's `observations.jsonl` (paths in `references/architecture.md`). Each row is a tool call with inputs, outputs, timestamps.
2. **Cluster** observations that share a trigger ("editing a test file", "before a commit").
3. **Threshold.** A cluster becomes an instinct only when both hold:
   - **≥3 observations** support the same action, and
   - they span **≥2 distinct event types** (for example a tool-use pattern and a user correction). Repetition in one event type is a tooling habit, not a preference.
   - **Exception:** an explicit user correction ("no, always do X") counts as ~3 observations and can seed a tentative instinct alone.
4. **Confidence tier** (mirrors `references/scope-and-confidence.md`):
   - **0.3 (tentative)** — 3 observations of one event type, or one user correction. Suggested, not enforced.
   - **0.5 (moderate)** — 3-4 observations across ≥2 event types. Applied when relevant.
   - **0.7 (strong)** — 5+ observations across ≥2 event types, no contradiction. Auto-approved for application.
   - **0.9 (near-certain)** — 8+ consistent observations, or 0.7 plus explicit user confirmation. Core behavior.
   - Each contradicting observation drops one tier. Two contradictions in a row retire the instinct.
5. **Scope.** Default `project`. Promote to `global` only per the Scope Decision Guide in the reference. Security, git, and tool-workflow patterns are global; language, framework, file-structure, and style patterns stay project-scoped.
6. **Write the instinct** in the model shape. The `Evidence` block cites the observation count and the distinct event types.
7. **Surface for approval.** Below 0.7, present as a suggestion. At/above 0.7, present as auto-approvable but confirm on first activation.

Below threshold (1-2 observations, or one event type), leave it in the pool. Filtering thin evidence is the point of this loop.

## Where a lesson belongs

| Lesson | Goes to |
|--------|---------|
| One repo fact or trap | Code learning |
| A repeated behavior | Instinct |
| A standing team rule | The project `CLAUDE.md` |
| A language or framework rule | `rules/` |
| A skill gap | That skill's `## Gotchas` |
| A lapse on a rule already loaded | Nothing new. The rule exists; a second copy adds load, not force. |

## Automatic loop

The loop runs without `/learn`. Set `auto_learn.enabled: false` in `config.json` to stop it.

1. **Report ask.** No Stop hook requests learnings. The orchestrator rules ask for one code learning after decision, dead-end, or trap work. `/team` and `/workflow` ask in their Report step. Instinct patterns come from `/learn` and the heuristic hooks.
2. **Save.** Claude runs `instinct-cli.js add` once per pattern, with the body on stdin (`## Action`, `## Evidence`, `## Check`).
3. **Auto-activate.** `add` saves an instinct at 0.7 or higher as `active`, else as `pending`. At session start, `learn-digest.js` also activates heuristic candidates at 0.7 or higher.
4. **Apply.** The session-start digest injects all active instincts. It lists new activations with the veto command `review --reject <id> --reason "<text>"`.
5. **Evolve.** Once per 24 h, with 3+ active instincts, the digest lists evolve candidates.

## Freshness

- **Dormant.** An instinct not confirmed for `auto_learn.expiry_days` (default 90) stops loading. It stays on disk. `/learn` revives it.
- **Upgrade grace.** An instinct with no `last_confirmed` counts as confirmed at the later of its `created` date and `freshness_epoch`. `model-state.json` stores the epoch once, at the first run after the upgrade. So these instincts go dormant 90 days after the epoch, not at once.
- **Newer version.** The model id gives a family and a version (`claude-<family>-5-6` is version 5.6). A non-`general` instinct pauses only when the current version is newer than every version of the same family seen at or before its confirmed date. Version parts compare as numbers, a missing minor is 0, and a trailing date does not count. A change of family or a return to an older version pauses nothing. An id with no family or version never pauses. `review --confirm --all-paused` confirms every paused instinct at once.
- **General.** The `general` domain keeps loading after a model change.

## Code learnings

Instincts store how the user works. Code learnings store what a session worked out about the code, so the next session does not explore it again.

- **Store.** `<project>/docs/learnings/YYYY-MM-DD-<slug>.md`. Frontmatter: `title`, `author`, `date`, optional `standing: true`, and `touches:` (repo-relative paths). The body uses `## Decided`, `## Tried and ruled out`, and `## Watch out`.
- **Capture.** `/team` and `/workflow` ask for one code learning in their Report step when the work found a decision, a dead end, or a trap. Claude runs `learning-cli.js add --title "..." [--touches a,b] [--standing]` with the body on stdin. Without `--touches`, the CLI uses paths named in the body plus files changed in the working tree.
- **Recall.** `learn-recall.js` (UserPromptSubmit) injects up to 3 learnings that share a file or words with the prompt. Files this session edited also count. Each learning is injected once per session.
- **Standing.** Use `--standing` when the user corrects how something is done in this repo. The session-start digest lists standing learnings.
- **Commit.** Commit `docs/learnings/` with the change it explains.
- Set `auto_learn.code_learnings: false` to turn this layer off. When `<project>/.trail/learnings` exists, Trail owns learnings and these hooks stay silent.

## Commands

| Command | Purpose |
|---------|---------|
| `/learn` | Analyze current session and extract patterns as instincts |
| `/evolve` | Cluster related instincts into skills/commands/agents |
| `/instinct-status` | Show all instincts (project + global) with confidence |
| `/instinct-export` | Export instincts (filterable by scope/domain) |
| `/instinct-import` | Import instincts with scope control |

`/learn` and `/evolve` are manual entry points for the same loop.

## References

- `references/architecture.md` — observation flow, project detection, hooks, file structure. Read for paths and storage.
- `references/scope-and-confidence.md` — confidence tiers, scope guide, promotion rules, privacy. Read before a global promotion.

## Never

- Never activate an instinct below 0.7 without explicit user approval. Instincts at or above 0.7 activate automatically and the next session start lists them with the veto command.
- Never mix project-scoped instincts across projects.
- Never create instincts from one-time events (API outages, typos).
- Never export raw observations. Export instincts only.
- Never edit or delete an existing code learning. A change gets a new file.

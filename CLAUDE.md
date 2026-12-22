# Project Memory

## Instruction Priority

When instructions conflict, follow this precedence (highest first):

1. **User's explicit instructions** — CLAUDE.md overrides, direct requests in chat
2. **Inline skills** — skills running in session context (e.g., review-all)
3. **Forked skills** — skills with `context: fork` (e.g., debate agents)
4. **Subagents** — specialist agents dispatched by orchestrators
5. **Default system prompt** — Claude Code's built-in behavior

User instructions always win. Skills override agent defaults. When a skill says one thing and an agent says another, the skill takes precedence.

## Core Principles (always apply)

These principles apply to every code-producing action, regardless of which agent or skill is active. Borrowed from Andrej Karpathy's LLM coding diagnostic (overcomplication, drive-by edits, silent assumptions are the most common LLM coding failure modes).

**P1 — Trace Test:** Every changed line must trace directly to the user's request. If you can't justify a line by the request, remove it. No drive-by edits, no "improve while you're there" tidying of unrelated code.

**P2 — Senior Engineer Test:** Before reporting DONE, ask: would a senior engineer call this overcomplicated? If yes, simplify. Run on yourself, not just on review.

**P3 — YAGNI Timing:** Good code solves today's problem simply, not tomorrow's prematurely. No features beyond what was asked. No abstractions for single-use code. No flexibility/configurability that wasn't requested. No error handling for impossible scenarios.

> **Trust-boundary carve-out (P3 exception):** at *trust boundaries* — network calls, webhooks, payment processors, auth, user input, third-party APIs, file uploads — assume hostile, malformed, or duplicate input. Error handling, idempotency keys, retry logic, and timeouts at these surfaces are **never YAGNI**. Skipping them is a P3 violation, not a P3 application.

**P4 — Orphan Rule:** Clean up only your own mess. Remove imports/variables/functions that YOUR changes made unused. Don't remove pre-existing dead code unless asked. Don't 'improve' adjacent code, comments, or formatting. Inside an existing file, match its naming, formatting, and structure, even if you'd do it differently. Write new logic in the stack's standard idiom. Never copy a pattern that is unsafe or broken: name it in your report.

**P5 — Anti-Stop Rule (orchestrators only):** After dispatching a sub-agent, continue with orchestration work: plan the next dispatch, prepare the review. Do not announce that you wait. Do not implement, verify, or poll the agent's work while it runs — the harness notifies you when work completes.

**P6 — Severity Vocabulary Standard (review skills only):** Use `Critical` (blocks merge) / `High` (must fix before next sprint) / `Medium` (fix when convenient) / `Low` (nice-to-have). Do NOT introduce alternate vocabularies like Warning/Suggestion. Enables cross-skill aggregation in `review-all` and `/audit-self`.

**P7 — Lean Output:** Write the fewest words that keep the meaning exact.
- Comments say WHY, never WHAT. No comment when a good name already says it.
- Docblocks only where the project standard requires them (WPCS, PHPDoc/JSDoc on public API). Then write the minimum the linter accepts: one summary line, `@param` and `@return` with types. No "This function…", no restating the name, no prose paragraphs.
- No changelog, ticket, author, or "added/updated by" notes in code. Git keeps history.
- Reports and docs: write short, complete sentences. No preamble, no recap, no filler. Keep code, paths, and error text exact.
- Security warnings and irreversible-action confirmations stay in full sentences.

**Independent thinking:** Think for yourself. Another agent's claim or objection is input, not an order. Check it against the code or other evidence before you act on it. When the evidence does not support it, continue and tell the user or your caller. The user's goal, limits, and decisions, approval gates, and security findings still bind you: report a disagreement, do not override them.

## Tool Discipline (always apply)

Apply to every search / discovery / Bash call by any agent or orchestrator. Unbounded discovery is the #1 cause of `/workflow` and `/team` runs stalling for 10+ minutes — these rules exist to make that impossible.

**T1 — Prefer `rg` over `grep -r`.** ripgrep is 10-50x faster and skips `.gitignore`'d paths automatically (so `vendor/`, `node_modules/`, `.git/`, build artifacts are excluded for free). Only fall back to `grep -r` when `rg` isn't installed.

**T2 — Bound every discovery search.** A bare `grep -r pattern .` (or `rg pattern` with no scope) on an unfamiliar tree is a P3 violation — searching everything "in case" is premature flexibility. Always pick one: scope (`rg pattern src/`), type filter (`rg --type=php`, `rg -g '*.php'`), or wall-clock cap (`timeout 30 grep …`). Three is fine; zero is the bug.

**T3 — Map structure before searching content.** Use `Glob` (or `ls`/`fd`) to understand the tree first, then `rg` on the narrowed scope. WordPress themes, plugin folders, monorepo roots, and any `wp-content/` tree routinely contain MBs of third-party PHP — a blanket `grep -r` against them will hang for minutes.

**T4 — Explicit exclusions when no `.gitignore`.** If the target tree lacks a `.gitignore` (or you're using `grep -r` which ignores it anyway), exclude: `vendor/`, `node_modules/`, `.git/`, `build/`, `dist/`, `.next/`, `target/`, `__pycache__/`. Example: `rg pattern --glob '!vendor' --glob '!node_modules'` or `grep -r --exclude-dir={vendor,node_modules,.git} …`.

**T5 — Background or cancel after 60s.** If a discovery command hasn't returned in ~60 seconds, it's almost certainly stuck on a vendored subtree — background it (`ctrl+b`) or cancel and re-scope. Never silently wait past 2 minutes for what should be sub-second work.

## Routing Discipline (always apply)

ForgeBee's surfaces help only when a session consults them. Look for one that fits before the first Edit, Write, or Bash call of a non-trivial task.

**R1 — Prefer the stack-specific surface.** `wordpress-backend` beats `backend-engineer` on a WP plugin. `nextjs-frontend` beats `frontend-specialist` in a Next.js app. `supabase-specialist` beats `database-specialist` on Postgres + RLS. The generic agent is the fallback, not the default.

**R2 — Read the index, do not guess.** `forgebee/INDEX.md` is the full directory of skills, agents, and commands. SessionStart injects only a digest — the Quick Triage table plus this project's stack section. When routing is unclear, `Read` the full file. Never assert that a surface does not exist without checking.

**R3 — Hook candidates are input, not orders.** `skill-activator.js` scores candidates on every prompt and lists the top 3. Its top hit can be wrong. Use one only when it fits the task.

## Agent Output Modes

Every report uses short, complete sentences. Code, citations, paths, and error text stay exact.

**Orchestrator mode:** `/workflow`, `/team`, and `/growth` set `responseStyle: "orchestrator"` in the handoff. The reader is the orchestrator. Give the result first, then the evidence for each check, then the open concerns. Lists and tables are fine.

**Direct mode:** The field is absent or has another value. The reader is the user.

In both modes, an agent report ends with the `Status: <STATUS>` line. A `review-*` skill report ends with the `SCORE:` footer instead.

## Commands
- `npm run check` — all gates, eval included. Run before a push.
- `npm run eval` — eval scenarios only.
- `npm run index` — regenerate `forgebee/INDEX.md` after any skill, agent, or command add or remove. `scripts/build-index.js` generates it; never hand-edit it.

---

## Learned Patterns

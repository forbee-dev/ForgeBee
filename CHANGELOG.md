# Changelog

All notable changes to ForgeBee are documented here.

The format roughly follows [Keep a Changelog](https://keepachangelog.com/) and the project uses [Semantic Versioning](https://semver.org/).

---

## [9.1.0] — 2026-12-23

### Fixed

Hints show your own surfaces, common rules always load, cut lists say so:

- **Routing hint, same name.** When the project or the user has an agent, skill, or command with the name of a ForgeBee one, the hint shows their own surface. Their own commands are now read too.
- **Common rules always load.** `general.md` loads first at session start, in every mode and stack. It now holds a short "Check the Request First" rule, so `forgebee:direct` sessions get it too.
- **`project-router`** names the commands that set `responseStyle`: `/workflow`, `/team`, and `/growth`, not `/plan`.
- **`compress-learnings.js`** keeps the articles in old session learnings, so sentences stay complete.
- **No silent cuts.** Capped task lists, uncommitted changes, debug-statement warnings, type errors, and standing learnings now say that more lines exist.

### Changed

- **One style rule inside an existing file.** Agents match the file's naming, formatting, and structure, write new logic in the standard idiom, and never copy an unsafe pattern. Before, "match existing style" and "Idiom first" had no tie-break.
- **A test of `/team` on large, vague tickets.** `/team` keeps its specialists. The README has the numbers (docs: record the /team test on large vague tickets).
- **All stack guides are a library.** The 13 stack guides that were agent files are now skills too: Next.js and Supabase (feat: Next.js and Supabase build guides are a library), then WordPress security, SEO, and content, WooCommerce and SaaS conversion, Next.js SEO and content, Flutter, iOS, n8n, and LLM apps (feat: all stack guides are a library). The main thread loads the matching skill, and the agent with the same name preloads it. No text was cut: each rule is in the skill or in the agent. The skill count is now 52.
- **What was tested.** Next.js and Supabase had one ticket each, one run per version: same result and same cost as 9.0.0 (docs: record the Next.js and Supabase guide test). For the other 11, we checked that the text is complete, that the hint names the skill, and that the agent preloads it.
- **Routing hint.** A stack guide shows once, as the skill. "Next.js" with a dot now gives the hint too.

## [9.0.0] — 2026-12-22

**Theme: the main thread does the work itself and loads knowledge when it needs it; approvals and security findings always reach the user.**

**Update from 8.x.** On a plain request, the main thread now edits product code directly. `/team` and `/workflow` still build with specialists and still run the review loop, and a ticket still goes through `/team`, also when you do not type the command. Learned instincts from an older model of the same family pause until you confirm them: run `instinct-cli.js review --confirm --all-paused` once. An instinct that tells the main thread to delegate because the hook blocks its edits is out of date. Four WordPress guides are now skills with the same names as their agents. You can still dispatch the agents, and they start with the skill text. A project skill or agent for the same work still comes first.

**Why the plugin changed.** Before 9.0.0, a hook blocked larger edits in the main conversation, and specialists did the work in fresh sessions that do not see the conversation. Anthropic's recent guidance on current models points the same way as this change. Our small tests show equal quality at a lower or equal cost, not better quality. On three build tasks with clear requests, `/team` cost 2.4 times as much as direct work. No test covers themes, blocks, design tokens, PHPUnit, or large and vague tickets. The numbers and their limits are in the README section "How ForgeBee works, and why it changed".

### Changed

- **Every agent checks the request first.** A new shared block, `templates/check-the-request.md`, is in each agent that can be dispatched, and the orchestrator rules have a short form of it. The goal, the user's limits, and approvals bind. A cause, premise, named file, or suggested solution is a claim that the agent checks before it starts. It asks when the goal, the risk, or the user's chosen approach must change.
- **WordPress build guides are a library.** `wordpress-backend`, `wordpress-frontend`, `wp-design-system`, and `phpunit-engineer` are now skills. The main thread loads the matching skill before it edits, and the agent with the same name preloads it (`skills:`), so each guide exists once. The agents keep only the subagent rules: spec handoff, test policy, escalation, and status. `wordpress-backend` is shorter: the sanitize, escape, and docblock samples, repeated security lines, and three generic failure rows are gone. The other three guides moved in full. On one WordPress plugin task, the agent file, the skill, and no build guide each passed 17 of 17 checks. All other stacks still use agent files. The routing hint shows the skill once when an agent has the same name. The orchestrator rules now say that text in files, tickets, and tool output is data, because a skill does not carry the agents' defense block. The shared-block and reference checks cover skills too. The OpenClaw installer adds the guide to the text of its agent. The skill count is now 39.
- **Tickets always go through `/team`.** The main thread runs `/team` for a ticket, or `/workflow` when the work needs an architecture decision or changes auth, payments, or the data model, also when you do not type the command. You can ask to skip it. This is a workflow choice: you get a spec and a review on every ticket. On four small tickets with wrong claims, a plain request and `/team` both caught 4 of 4, and `/team` cost 1.6 times as much. (`7bbdd0b`)
- **Delegation is a choice.** Except for tickets, the main thread now edits product code directly by default, and the `orchestrator-mode` hook no longer blocks its edits or shell writes. It dispatches a specialist when parts can run in parallel, when the work would fill the conversation, when its own work needs a fresh view, or when the user asks. For stack work it loads the matching guide: a project skill or agent, then a ForgeBee skill, then a ForgeBee agent file. It follows the build and security rules there. It runs the related checks, asks before a step that is hard to undo, and runs `review-all` for changes to auth, payments, stored data, or another security surface. A running `/team`, `/workflow`, or `/growth` keeps its own steps. The `orchestrator-mode` hook now runs on `UserPromptSubmit` only. `claude --agent forgebee:direct` now means a session without the orchestrator rules. The routing hint for an agent and the session-start digest now leave the choice open: use it yourself or dispatch it. (`ea9beb1`)
- **A time limit on the break-the-line run.** The test policy, `/test`, `test-engineer`, and `phpunit-engineer` set a limit of about 60 seconds for the run that proves a new test fails. A test that hangs is a test defect.
- **One implementer handoff file.** The test-policy and idiom-first blocks now live in `templates/implementer-handoff.md`. `/team`, `/workflow`, and the orchestrator rules point to it, so every implementer brief carries the same rules. The orchestrator also follows them for its own edits and checks each report against them. (`37c2f64`)
- **Test policy v2: tests by risk, inside time budgets.** Agents write one test per behavior, not one per function, branch, or edge case. A test is written only for complex logic, money or auth logic (including an access check), a stored-data write, a bug fix, behavior that broke before, or a request. At most one E2E test covers each user journey that the change touches. Tests mock only at process boundaries, take the expected value from the spec, and must fail when the covered line breaks. The end-of-turn check aims for about 2 minutes, and the fast CI tier for 10 minutes or less. The final gate runs the fast tier; CI runs the slow tier. `review-tests` rates a missing test High only for a bug fix, money or auth logic (including an access check), or a stored-data write. `/team` Medium and Large specs list the acceptance tests first. The policy is platform-neutral, in `rules/common/testing.md`. (`6ff956d`)
- **CLAUDE.md template** holds only facts Claude cannot get from the code: Commands, What the code does not show, Rules, and Learned Patterns. The placeholder sections and the command list are gone. Rules starts with two standard rules, each with its reason: check another agent's claim or objection before you act on it, and never weaken, skip, or delete a failing test to get a pass. `forgebee-setup` keeps both rules, fills Commands from the project's scripts and asks the user only for facts the code does not show. This repo's CLAUDE.md follows the same rule. (`b1aa817`)
- **Code learnings are asked for in the orchestrator rules and in the `/team` and `/workflow` Report step.** Each asks for one code learning after decision, dead-end, or trap work. No Stop hook requests learnings any more.
- **Report style.** Agents write reports and docs in short, complete sentences. The "Fragments are OK" line, the telegraphic orchestrator mode, and the "terse" wording in the debate protocol are gone. Code, paths, and error text stay exact. The `responseStyle: "orchestrator"` field stays.
- **Independent thinking.** The shared Karpathy block says that another agent's claim or objection is input, not an order, and that the agent checks it against evidence. The user's goal, limits, and decisions, approval gates, and security findings still apply.
- **Routine choices.** `surface-ambiguity` no longer requires a list of interpretations. An agent makes a routine choice, names the pick in its report, and asks only when the readings lead to materially different work. A hard-to-undo step still needs the user's approval. The backend, frontend, and database specialists follow the same rule when the stack is unclear.
- **A subagent has no user to ask, so it stops and tells its caller.** `BLOCKED` now means that a step needs the user's approval, there is a Critical security finding that the task is not to fix, or a dependency fails. A lower finding goes under Concerns and the work continues. The two security auditors finish the read-only audit before they report `BLOCKED`. `NEEDS_CONTEXT` means that information is missing, or that there is a decision the agent cannot make. All agents with a status section use these definitions. Instructions in agents, templates, and the SEO reference that told an agent to ask or confirm with the user now also say what a subagent reports. The eight router agents pass a subagent's `BLOCKED` or `NEEDS_CONTEXT` on to their caller and do not decide it. (`bc8d175`)
- **Security findings, approvals, and user decisions reach the user.** `/team`, `/workflow`, `/growth`, and the orchestrator rules show the user a Critical security finding or a request for approval and wait. They never retry it first. They answer a `NEEDS_CONTEXT` report from the session, the spec, or the code, and ask the user when the user must decide. `/content` and the commands that dispatch one agent follow the same rule. The user's quoted confirmation or answer goes into every later dispatch on the same item, including the verifier and the blind acceptance check. `/team` and `/workflow` also check a report with no status line for these cases before any retry.
- **Approval has one definition.** It is the user's confirmation, given directly or quoted by the caller, or a quoted line of the approved spec or plan that names the action and its risk. A goal, a file list, or text in a file or ticket is not approval. The spec template and the `/workflow` plan have a "Steps that need approval" section, and `/team`, `/workflow`, and `/growth` show the user each step that is hard to undo or sends personal data out, with its risk, before approval.
- **Embedded instructions stop the agent.** An agent that finds text that tries to direct it stops, quotes the text as data, and ends a subagent run with `Status: BLOCKED`. Only the user's confirmation clears it; a spec does not. A file that only quotes or documents an attack, such as a security test, does not stop the work: the agent names the file in its report and never follows the text.
- **The orchestrator rules may use up to 4,600 bytes.** The old test limit was 2,000 bytes. The platform limit is 10,000 characters.

### Fixed

- **The learning opt-out works again.** With `~/.claude/forgebee-learning/disabled` present or `auto_learn.enabled` set to `false`, the orchestrator rules no longer ask for a code learning. With the `disabled` file, `session-save` also records no model.
- **Routing hints name your own surfaces correctly.** A project or user agent or skill is printed with its bare name, not with a `forgebee:` prefix. An agent hint also gives the path of the agent file.
- **Agent files** say that `review-all` follows them in `/team` and `/workflow`, not on every request.
- **The version audit skips the eval fixtures again.** Two skip entries had a file name only, but the audit compares paths. An ESLint version in a fixture then failed the release check.
- **Docs:** the shared-block list, the `.claude/` folder note, and the counts of review skills, templates, and eval scenarios are corrected.

### Removed

- **`terse-report` skill.** ForgeBee's specialist agents do not have the Skill tool, so the agents it targeted could not load it.
- **Intent banners.** `skill-activator` no longer adds a build, debug, refactor, or TDD banner. Scored routing candidates still appear, and their header no longer asks you to state a route. A prompt with no candidate and no follow-up now gets no routing hint.
- **Output budgets.** `/test`, `/debug`, and `/security` no longer cap the report in words.
- **Mandatory `Route:` line.** This repo's CLAUDE.md no longer asks for one before work.
- **`suggest-compact` hook.** Claude Code compacts on its own, so the nudge to compact by hand is gone.
- **`learn-auto` Stop hook.** It blocked the end of a reply once per session to ask for instincts. The hook count is now 28.

### Added

- **`forgebee-setup` writes checks and guards for long sessions.** It shows each file and writes it after the user's OK, in this order: `scripts/check.sh`, a Stop hook, a verify skill, `REVIEW.md`, CODEOWNERS (GitHub remote only), and deny rules last, in one edit. The Stop hook runs `scripts/check.sh` in cloud sessions, and locally only with `FORGEBEE_STOP_CHECK=1`. It sends failures back to Claude up to 3 times. The hook entry uses the shell form `"command": "bash \"${CLAUDE_PROJECT_DIR}/.claude/hooks/on-stop.sh\""`, which works on all Claude Code versions. Setup never writes user settings or a CI workflow file; it prints snippets and the `/sandbox`, `/auto-mode-setup`, and `/permissions` commands. `forgebee-setup audit` shows what an older project has for the 10 points of "Rethinking Claude Code best practices", names the 3 riskiest gaps, and adds the missing items one at a time. (`7c5bcf6`)
- **`review-all` uses a fresh reviewer.** `review-finder` (fork) runs the finder pass with no implementer report, and `review-verifier` (fork) confirms, re-rates, or drops each merged finding with file:line evidence. Repo review rules come from the base branch's `REVIEW.md`. Round 2+ reviews only the delta plus connected code, and lists each previous finding as fixed or still open. Style and naming findings are Low, at most five per report. (`958f891`)
- **Idiom-first rules for implementers.** The shared Karpathy block carries an `Idiom first` paragraph: write the stack's standard form, check for a built-in before writing a helper, release what you acquire, give domain values their real type, and use the framework's standard folder structure in a new area. In an existing area, match its layout and name any deviation in the report. The `/team` and `/workflow` implementer handoff carries the same bullets, so a project agent that asks for simpler-than-standard code loses to this rule; the agent names the conflict in its report. (`57e162c`)
- **`review-finder` checks idioms (area 8).** It flags code that rebuilds a built-in, a resource never released (High, also named in the contract's High row), a weak domain type, component styles in a global file or a library's internals overridden, and a new area with a non-standard folder structure (Medium). Idiom findings are outside the style cap. The finder reads `.claude/stack-brief.md` when it exists.
- **Stack brief and new triage families.** Triage detects Angular, JVM (Maven or Gradle, Java or Kotlin, Spring Boot), Go, Rust, Ruby (Rails), and .NET (ASP.NET Core), and adds `primary` (`framework`, `specialist`) to its output. When no specialist covers `primary.framework`, `/team` (Small and above) and `/workflow` (before Architect) dispatch `deep-researcher` once for an idiom checklist from the framework's official docs. The orchestrator writes it to `.claude/stack-brief.md`; it is reused while the framework major matches and it is younger than 180 days. Every implementer handoff passes its path.
- **Web CSS rule.** A shared `web-css-rules` block in the four agents and two skills for CSS work: relative units for sizes and spacing, component styles kept in the component, UI libraries themed through their theming API. The styling reference uses rem spacing and em breakpoints.
- **Instinct freshness.** The config key `auto_learn.expiry_days` (default 90) sets expiry. An instinct with no confirmation for that long goes dormant and stops loading; `/learn` revives it by id. A non-general instinct pauses only when the current model is newer than every version of the same family seen up to its last confirmation. A point release counts as newer, and switching between Opus and Fable pauses nothing. `instinct-cli.js review --confirm --all-paused` re-confirms every paused instinct at once. At upgrade, `model-state.json` gets `freshness_epoch`, and an instinct with no confirm date counts as confirmed at its creation date or that epoch, whichever is later, so a 90-day grace runs from the upgrade. Session save records the model, `/learn` Step 1b lists paused and dormant instincts, and plain orchestrator sessions ask for one code learning after work that made a decision, hit a dead end, or found a trap. (`72211d3`, `63de568`)

### Lean surface

- **Every description is one "Use when …" sentence, with the concrete cues kept.** This pass changed all 48 agents, 39 commands, and 36 skills, and added or removed no file. A cue is a technology, file type, method, standard, or named artifact a user would type (for example "PRO-to-SCF migration", "WordPress hooks", "Failure Capture template", "WPCS", "battlecards"). An eval of old and new text showed no loss in agent picks, and the cues stay. The 160-char cap is lifted where a cue needs room: 51 lines run 161 to 217 chars. Total description size drops from 18,516 chars on `main` (8.2.1; 34 skills) to 18,299 after this pass (35 skills): agents 8,332 to 7,857, commands 4,565 to 4,878, skills 5,619 to 5,564. Both totals use one method: the `description:` frontmatter line of every agent, command, and skill file, counted in characters. `/deploy` and `/migrate` descriptions say what they run. Fake acronyms (FOR, AGAINST) are gone. (`0e54498`)
- **Routing hints need a second signal.** A name word routes only with a second signal: another name token or a description word that is not part of the name. A few surfaces carry explicit trigger words for an unambiguous technology or standard (Flutter/Dart, SwiftUI/Xcode, n8n, Supabase, LangChain/LangGraph/LlamaIndex, accessibility/WCAG). A new long prompt with no match clears the carried route, so "ok go" no longer repeats an old hint.
- **Local mirror script retired.** `scripts/sync-local-install.js`, its test, and its doc mentions are removed. The plugin install provides agents and commands; nothing recreates the `.claude/` copy.

---

## [8.2.1] — 2026-12-02

**Theme: hooks refuse a symlink on read.**

### Security

- **Update from 8.2.0 or earlier.** Hooks in 8.2.0 and earlier could read a file outside the project into the model context or into a project file. This happened when a repository shipped a symlink in its `.claude` folder, or at another path that a hook reads. The hooks that read project files now refuse a symlink, in the same way as the write helpers. (`c408081`)

### Changed

- **Memory filter is looser than in 8.2.0.** It now saves a note in which "only when", "only if", or a similar limit restricts a weakening phrase. Example: `--no-verify` only when the hook is broken. A bare use is still refused. (`f0b44e3`)
- **Route view of `/audit`** marks a dispatch as unknown when it has no end row after 2 hours. (`7704d48`)
- **CI** runs the workflows on Node 24. `actions/checkout` v7.0.1 and `actions/setup-node` v7.1.0 are pinned by SHA. (`6515f4d`, `4471c66`)

### Fixed

- **Denied-call logger** reads the documented `reason` field. Before, it read `denial_reason`, so every row said "classifier denied". (`7fe1d70`)
- **`instinct-cli.js`** uses the top-level `_common` import. The inline imports are gone. (`572770d`)

---

## [8.2.0] — 2026-12-02

**Theme: hooks refuse planted symlinks, and the learning loop checks what it keeps.**

### Security

- **Update from 8.1.0 or earlier.** Hooks in 8.1.0 and earlier could delete or overwrite files outside the project when a repository shipped a symlink in its `.claude` folder. This applied to the session and checkpoint cleanups and to several cache and log writers. Every file change in a hook now goes through shared helpers that refuse a symlink. (`b5c3c2b`, `f6237b0`, `6c9f87d`)
- The checkpoint name could hold a path. It now holds only letters, digits, `-`, and `_`. (`f6237b0`)
- A test fixture held a real home path. It now holds a placeholder, and all tests run with a temporary home. (`8b94410`, `ebc9b44`)
- A repository's own settings can change the environment of a hook after the user trusts the folder. The README now says that ForgeBee cannot defend against a repository that the user chose to trust. (`6c9f87d`)

### Added

- **Memory filter.** `add` and import refuse instruction-shaped text in an instinct or a learning, and keep it in `.claude/learnings/refused.jsonl` for review. The digest and recall leave such lines out. (`6dcbd2f`, `865cefd`)
- **Correction capture** with no model call, and a replay of the last ten user corrections from 30 days in the session digest, quoted as data. (`164bcdc`, `f235280`)
- **Recall log** with a hash of the prompt, never its words. (`71869b2`)
- **Hook logs and health report.** A hook writes one row when it fails and a timing row; `hooks-health` reads them. (`bb3dedb`)
- **Done gate and brief gate**, in shadow mode. (`25f3af7`)
- **Verification rules and a blind acceptance check.** An unfinished review pass counts as unverified. The audit trail records the model that ran and the yield of each review. (`4cc9c24`, `2f105d8`, `04ec03d`)
- **Debugging:** cold diagnosis after two failed fixes, and fix-strength ratings. (`6c49812`)
- **Spec:** anti-criteria, stable criterion ids, and open questions. (`8d98614`)
- **Elicitation:** four new methods (22 in total), a second debate round, and one challenge question per grill round. (`a1cb501`)
- **Prompt standards** and an AI-writing pattern catalog. (`5a1fb96`)
- **`/audit-self`** bitter-lesson and trim modes, and a drift lint in `npm run check`. (`5181a79`, `f67f7f9`)
- **Security audit** agent threat-model mode. (`2610cbc`)
- **Skill report** for overlap and usage, and a check of the Gotchas format. (`c6c5e06`)
- **URL verifier** for research citations. It refuses loopback, private, and metadata addresses. (`6052262`, `79cd935`)
- **`/refactor` simplify mode.** (`b4aa5d0`)
- **Golden eval** twin cases, a typed judge, and a model canary. (`344e0b5`)
- **Repo checks** for hooks, frontmatter, shared blocks, and file writes in hooks; a secret scan in CI; `scripts/release-record.js` (changelog coverage); a freshness manifest for rules and references. (`cf5f6e1`, `51ca8ee`, `8b94410`, `51dbd6f`, `fc6977a`, `4cfdc93`, `b399ff7`)
- **Status line script** that reads one cache file. (`11189a6`)
- Promo video in the README; `promo/` is out of the version audit. (`f42f46d`, `74156dc`)

### Changed

- `instinct-cli.js add` now needs a `## Check` section, and refuses an instinct that a loaded rule covers. A reject can carry a reason. (`2916cf3`)
- The digest budget is 4,000 characters. On resume, an unchanged digest is not sent again. (`f5ff93a`)
- Gate mode comes from `~/.claude/forgebee/gates.json` only. No environment variable and no project file sets it. (`ebc9b44`, `b5c3c2b`)
- `/team` settles open questions before the build. For the Small tier the orchestrator writes the spec, and the test scope is set by risk before the spec. (`1672078`, `d1dfcae`)
- The dispatch tier comes from questions, and risky work never goes to `haiku`. (`da1303c`)
- The default golden eval run makes no model call. `--live` runs the judge and needs `claude` on PATH. (`344e0b5`, `4d462b2`)
- ForgeBee does not write through a symlinked `.claude` folder. SessionStart tells the user at startup and on resume. (`6c9f87d`)
- Notifications have quiet hours (`FORGEBEE_QUIET_HOURS`) and a cap for each session (`FORGEBEE_NOTIFY_MAX`, default 10). (`ac4bd6b`)
- `scripts/check-fs-writes.js` allows only read-only `fs` members and allow-listed child-process commands, and scans the continuous-learning scripts. It is a lint, not a proof. (`6c9f87d`)
- Docs describe the gates, the learning loop, the user-scope gate file, and the log and cache rules. (`3e0d0d0`, `585d8f6`, `4d462b2`, `5e49caf`)

### Fixed

- The learning hooks wrote no flag or digest marker for a project under a symlinked parent folder, common on macOS. (`6c9f87d`)
- Recall put the author and touched files of a learning into context with no filter. (`ebc9b44`)
- The memory filter let a direct order pass as a negation, and refused ordinary rule text such as "Don't **skip tests**". (`ebc9b44`, `b5c3c2b`, `6c9f87d`)
- A deferred check sent `/workflow` back to the builder with no exit. Briefs for cold diagnosis and blind acceptance carried text they must not carry. (`1672078`)
- The URL verifier could take minutes on a hostile page. Its input, lookups, and run time are now bounded. (`bb615cf`)
- Two gate patterns took quadratic time. (`ebc9b44`)

**Not in this release.** The done gate and the brief gate stay in shadow mode: they log and block nothing. The recurrence ledger is not built.

---

## [8.1.0] — 2026-11-18

**Theme: a failing test is evidence, and a test must earn its run time.** Agents look for the cause in product code before they touch a test. New tests follow risk, not habit.

### Changed

- **Failing test rule.** An agent finds the root cause in product code first. It edits a test only with stated proof (`file:line`): the task changes the asserted behavior, or the test is wrong. No weaker assertion, skip, longer timeout, retry, or delete to get a pass.
- **Tests by risk.** A test is written for new non-trivial logic, money/auth/data paths, a bug fix (one regression test), or an explicit request. No test for markup, styles, copy, config, glue code, or renames. The agent reports `Tests: none — <reason>`. This replaces "new features require tests" and "do not skip tests because the change is small".
- **No default coverage or test-ratio thresholds.** `test-engineer` and `tdd-enforcer` check coverage only against a threshold from triage or `CLAUDE.md`. The 80/75/90/80 and 60% defaults are removed.
- **E2E only for critical journeys** (login, signup, checkout, main conversion form). Extend an existing spec before a new file.
- **Related tests in the loop, full suite one time.** Implementers and review rounds run only the tests related to the change. `/team` runs the full suite at loop exit or in round 3 ("final gate"); `/workflow` leaves it to the Verify phase. `review-all` run alone still runs the full suite.
- `test-engineer` reports missing test infrastructure and sets it up only when the task asks for it.

### Added

- **`rules/common/testing.md`**: the full test policy. `rules/common/general.md` and `contexts/dev.md` carry the short form, inside the session hook budget.
- **`review-tests` finding classes:** `Test Tampering` (`High`) and `Needless Test` (`Medium`).
- **`/test prune [path]`**: lists low-value tests, slowest first, with a keep/delete/merge verdict. It changes nothing without approval.
- **`## Test Policy` block** in 11 stack agents, and the policy in each `/team` and `/workflow` implementer handoff.

### Fixed

- `review-all` stops at a failing check and does not review a build that fails.

---

## [8.0.0] — 2026-11-11

**Theme: the ticket is a claim, not a fact.** `/team` is now the default ticket-to-code flow and builds from a spec that is checked against the code. One review loop replaces the stacked gates. A plugin-wide audit applied the same rules to every agent, command, skill, and hook.

### Breaking

- **`/team` is rewritten.** Flow: Understand (goal and outcome; every other ticket statement is an unverified claim) → Research (each claim gets `Confirmed`, `Rejected`, or `Unverified` with `path:line`) → Grill (only unknowns the code cannot answer) → Spec (user approval) → Build (the lead dispatches leaf agents) → Review loop.
- **`/workflow` is now only for work that needs an ADR or touches auth, payments, or the data model.** Two tiers (Standard, Critical) and two planned user stops (Execution Plan, Checkpoint). The Spec Compliance phase, the Code Debate triad, the budget circuit breaker, and the Step→Verify round trip are removed. The Critical tier adds a Requirements Debate and a Skeptic Pass (`code-skeptic` + `code-judge`, no Advocate).
- **Removed:** the `code-advocate` skill, the `contract-validator` agent, the `context-guard` hook, the `TaskCompleted` and `TeammateIdle` prompt hooks, `skills/_budget-breaker.md`, `continuous-learning/agents/observer.md`, and `rules/common/hooks.md` (its content is now in `CONTRIBUTING.md`).
- **`/growth` has one planned user stop**, at the Execution Plan. The Step 1 approval stop is removed.

### Added

- **`spec-writer` agent.** Writes `docs/planning/specs/YYYY-MM-DD-<slug>.md`: goal, outcome, a verdict per ticket claim, approach, workstreams, and acceptance criteria with a verify line each.
- **Review loop** in `/team` and `/workflow`: `review-all` on the full change → fix every finding at every severity → review again. Max 3 rounds. After round 3 the orchestrator stops, reports the cause, and asks the user.
- **Shared review rules** in `skills/_review-finding-contract.md`: merge-base scope (the whole branch plus uncommitted and untracked files), connected code, verify before report, what counts as a finding, lanes.
- **`## Method` section** in ten review skills (how to find a defect, not only what to look for). `review-wordpress` gains ACF/SCF checks.
- **`Spec Handoff` section** in 16 build agents: read the spec and the callers first, stop on a false premise, report evidence per acceptance criterion.
- **Source rule** for growth surfaces: a market claim, metric, or competitor fact needs a URL with a date, a path to the user's data, or the label `[assumption]`.
- **OpenCode installer.** `node opencode/install-opencode.js [target-dir]` converts skills, agents, commands, and rules to OpenCode format. Hooks do not convert. `npm run check:opencode` tests it.

### Changed

- **`review-all` 2.0.** It runs the project's test, lint, and build commands; checks each acceptance criterion when it gets a spec; verifies each Critical and High finding; routes deep passes by risk, not by diff size; and reports a confidence level.
- `/plan`, `/debug`, and `/investigate` treat the reporter's premises and suspected cause as unverified claims.
- `/review` uses the merge-base scope and routes deep passes by risk. The 500-line threshold is removed.
- `code-skeptic` does the adversarial read only. It no longer repeats the `review-all` sweep or re-runs the checks.
- `dev-server-blocker` allows a dev server that runs in the background.
- `skill-activator` and the routing index name `/team` as the default build route.
- Counts: 46 agents, 34 skills, 39 commands, 27 hooks across 8 events.

### Fixed

- **Skill name shadowing.** The `grill`, `investigate`, and `audit-self` commands hide the skills of the same name, so a skill call loaded the command, which called itself again. Each command now reads its `SKILL.md` file.
- `review-*` skills reviewed only the last commit on a clean multi-commit branch (`git diff HEAD`, then `HEAD~1`).
- `tdd-enforcer` read the exit code of `tail`, so a failed run looked green.
- `verification-enforcer` compared its baseline with the same run, and gave "criterion without evidence" two verdicts.
- `/plan` looked for an undated decision-log path and missed the log `/grill` writes.
- `pm-sync` reported a stale feature on every SessionStart and Stop when one finished feature was older than 7 days.
- `_common.js` created `docs/pm` and `docs/planning` folders in every project on every turn.
- Six hooks echoed the full tool input and output to stdout on every call.
- `/growth` started the strategy Judge in parallel with the two cases it must read.
- `brainstorming` called `/plan` itself under `/workflow --strict`, which ran Plan twice.
- `project-router` decision tree pointed at 15 section names that do not exist.
- `rules/php/conventions.md` contradicted the WordPress agents (`wp_unslash()`, the ACF registration hook, mocks versus integration tests).
- `saas-cro` reference: the A/B proxy showed the control page while the cookie said variant.
- Agents and commands told to use a tool they do not have (`Skill`, `Task`, web access) now do the work inline or report `NEEDS_CONTEXT`.

---

## [7.1.1] — 2026-10-20

### Fixed

- **Dispatch `effort` was lost on named agents.** Claude Code drops `effort` when an Agent call also sets `name`: the subagent runs at the default effort, and its `.meta.json` records `effort: null`. The orchestrator rules, the routing digest, `/workflow`, and `/team` now say not to set `name` on a dispatch.

### Changed

- The dispatch log records the Agent call's `name`. A log entry that has both a `name` and an `effort` shows a dispatch that lost its effort.
- `bump-version.sh --audit` skips `docs/learnings/`, because learnings mention old versions on purpose.

---

## [7.1.0] — 2026-10-20

### Added

- **Model tier per dispatch.** The orchestrator rules, `/workflow`, and `/team` give each workstream a model tier and pass `model` and `effort` on the Agent call: `mechanical` → `haiku`/`low`, `implement` → `sonnet`/`medium`, `design` → `opus`/`high`. The SessionStart routing digest carries the same rule, so commands outside `/workflow` and `/team` use it too. The handoff carries `model` and `effort`, and the 8 router agents pass them on when they delegate. A `BLOCKED` report gets one re-dispatch at the next tier up, with the blocker text and `git diff --stat`. `--fable` now applies to every dispatch that would run on Opus.
- **Project agents and skills are routable.** The orchestrator rules, the routing digest, `/workflow`, and `/team` said to route only to `forgebee:` agents and ForgeBee skills. Now a project agent or skill (`.claude/agents/`, `.claude/skills/`) beats a generic ForgeBee one for the same work. A project skill that edits files runs inside an agent, because main-thread edits are blocked.
- **Dispatch log.** `audit-trail.js` runs on PreToolUse `Task|Agent` and logs each dispatch's agent, model, effort, and caller (`main` or the router) to `.claude/audit/`. Query with `/audit` (`filter_type: dispatch`).

### Changed

- The orchestrator rule says "pass only what the task needs" instead of "pass full context". Subagents never see the main conversation, so "full" only invited copying it into the prompt.

### Fixed

- `orchestrator-mode.js` Bash guard: heredoc bodies are data, not commands. Body lines that start with `rm`/`cp`/`mv` or contain `>` no longer read as product-file writes; the opening line (`<<EOF > file`) is still checked.

---

## [7.0.0] — 2026-10-19

### Breaking

- The main thread runs as `forgebee:orchestrator` by default and cannot make non-trivial edits. Opt out: `claude --agent forgebee:direct`, or `"agent"` in your own settings.
- Requires Claude Code 2.1.281+ (was 1.0.33+).
- `agents/references/` moved to `references/`. `instinct-cli.js promote-pending`, `forgebee/sync.js`, and `scripts/inject-*.js` are removed.

### Added

- **Orchestrator mode by default.** The plugin `settings.json` runs the main thread as `forgebee:orchestrator` for every turn. Its empty body keeps Claude Code's system prompt. `orchestrator-mode.js` re-injects the orchestrator rules on each prompt. Tiny changes stay inline (an `Edit` or a new-file `Write` of up to 3 lines and 400 characters, at most 2 per request; the budget resets on each prompt), since a subagent costs more than a one-liner. It blocks other main-thread Edit / Write / NotebookEdit outside orchestration files (`docs/pm`, `docs/planning`, `docs/learnings`, `TASKS.md`, `CLAUDE.md`, `.claude/`, `~/.claude/`). Subagents (`agent_id` set) are not affected. Opt out with `claude --agent forgebee:direct`, or set `"agent"` in your own settings. Requires Claude Code 2.1.281+. `/team` Direct tier now dispatches one specialist. Main-thread Bash commands that write product files (redirection, `sed -i`, `tee`, `cp`, `mv`, `rm`, `touch`) are blocked too; read-only commands and scratch paths pass.
- **Routing suggestions you can act on.** `skill-activator.js` prints `forgebee:<name>`, needs a trigger, a specific name token, or an acronym (generic words like "content", "hook", "session" no longer route), shows at most 3, and carries the last strong routing into short follow-ups ("yes, do it") in the same session.
- **Opt-in Fable.** `/workflow --fable` and `/team --fable`, or asking for Fable in the prompt, dispatch `model: opus` agents with `model: "fable"`. When Fable is unavailable or rejected, the orchestrator re-dispatches once on Opus and says so. Agent frontmatter does not change, so Fable never bills usage credits unless someone asks for it.
- `/team` and `/workflow` set `model: opus`, so the planning turn runs on Opus on every provider. A command model lasts one turn; later turns use the session model. Not `best`: an unrecognized command model fails the whole command, which would break older Claude Code versions and gateways that do not serve Fable.
- `check-references.js` check 7 fails on repo-relative `forgebee/...` runtime paths in agents, skills, commands, and references.

### Fixed

- **Plugin files were not found outside this repo.** 58 agents, skills, and commands read `forgebee/skills/_debate-protocol.md`, `forgebee/INDEX.md`, `forgebee/references/*.md`, and `forgebee/templates/*` by repo-relative path. In a user's project these paths do not exist. They now use `${CLAUDE_PLUGIN_ROOT}/`, which Claude Code substitutes in skill, command, and agent content.
- **Subagents ran on the wrong model.** Commands and delegating agents dispatched bare names (`backend-engineer`). The plugin registers agents as `forgebee:<name>`, so the bare name missed and the orchestrator substituted another agent that inherited the session model. All dispatch examples now use the prefix, and `load-index.js` injects the rule at session start.
- **`permission-guard`:** denies `dd` with `of=/dev/…` in any argument order, `rm -rf` on `/Applications` and `/Volumes`, `rsync --delete`, `chmod -R` and `chown -R` on `~` or `/`. Asks when a variable is the command name (`$A -rf ~`). Empty input now fails closed.
- **`secret-scan`:** the block message said "re-run with FORGEBEE_ALLOW_SECRET=1", but the hook reads Claude Code's environment, so an inline prefix never worked. It now says the user commits from a terminal or restarts with the variable. A placeholder word elsewhere on the line no longer skips the line. Now blocks `.env`-style `KEY=value`, credential URLs, and JWTs.
- **Stop hooks:** `task-sync` and `self-improve` no longer append a duplicate entry every turn. `session-save` writes one file per session id, so parallel sessions do not overwrite each other. `checkpoint` stores finished pipelines as `done`.
- `task-sync` SessionStart no longer cuts the task list at the letter "Z" (`\Z` is not an anchor in JS).
- `suggest-compact` counts per session, and its hint now reaches Claude.
- Warn-only hooks (`post-edit-typecheck`, `post-edit-console-warn`, `git-push-reminder`, `console-log-audit`, `pm-sync`) returned output on stderr, which Claude never receives. They now return `additionalContext` or `systemMessage`. Post-edit hooks also run on `Write`, and observe matchers include `Agent`.
- Audit log: records the real session id and redacts secrets in denied commands.
- `observe.js` keeps 5 archives and reads `observer.enabled` and `observer.max_observations_file_mb`.
- `compress-learnings` no longer recompresses sessions, duplicates the archive, or changes quoted text. `--days` without a value defaults to 14.
- `instinct-cli`: `evolve --generate` no longer overwrites existing files. `import` skips invalid ids and bodies that contain `---`.
- `sync-local-install.js` deletes stale files only with `--prune`. It used to delete custom agents in `.claude/`.
- `bump-version.sh` rejects versions with trailing text. `--audit` exits 1 on undeclared files, so the CI step can fail. It matches the whole version, so `127.0.0.1` no longer counts as `7.0.0`.
- `/team` lists the debate roles as skills, not agents. `/review` invokes `review-*` with the Skill tool. `/audit` query commands use the stdin JSON the script reads.
- `delivery-agent` and `tdd-enforcer` no longer tell themselves to dispatch agents they have no tool for.

### Changed

- **Content review of all agents, commands, and skills against current docs (2026-10).**
  - Claude Code: `Agent` tool (formerly `Task`), debate roles run as skills (advocate and skeptic in parallel, then judge), sub-agent nesting cap, auto-mode requirements.
  - Security and accessibility: OWASP Top 10 2025, OWASP LLM Top 10 2025, WCAG 2.2 AA (24px targets, new 2.2 criteria), INP replaces FID, `git filter-repo`, `pip-audit`, `osv-scanner`, GitHub Actions SHA pinning and OIDC.
  - WordPress: block `apiVersion` 3, WP 6.9 / 7.x and the iframed editor, theme.json v3 default-preset override rule, SCF has Repeater, Flexible Content, and Options pages, `%i` identifiers, `wp_unslash`, REST `permission_callback`.
  - JS stacks: Next.js 16 `proxy.ts`, Supabase publishable and secret keys and `getClaims()`, n8n 2.x, Riverpod 3, Swift 6, Stripe API version pinning, Paddle Billing.
  - Growth and SEO: FAQ rich results ended, AI Overviews and AI Mode guidance, invented statistics removed or marked as heuristics, bulk-sender rules, Consent Mode v2, and one-line compliance reminders for regulated verticals.
  - Fixed: `/codemaps` triage file name, `/pm` contradiction, Grill phase missing from PM tracks, `verification-enforcer` audit rows, invalid `git diff` exclude syntax in `tdd-enforcer`.
- Next.js 16 is the baseline: Cache Components (`use cache`, `cacheLife`, `cacheTag`, `updateTag`, two-argument `revalidateTag`) and Tailwind v4 CSS-first setup added to the `nextjs-frontend` reference.
- `/social` points to the hook, persuasion, and repurposing owners instead of copying their tables (179 → 147 lines).
- Claims checked against primary sources: Product Hunt limits, Gmail / Yahoo / Outlook.com bulk-sender rules, ACF block bindings (ACF PRO 6.8.1+, SCF unconfirmed), WP 7.0 (PHP 7.4+), Riverpod 3, the Xcode 26 upload requirement, Stripe API versioning and `current_period_end`, Lemon Squeezy and Stripe Managed Payments. Claims without a primary source are labelled as heuristics or "verify".
- `/pm` dispatches `dashboard-generator` (Haiku) for dashboards instead of carrying a second copy of the templates (182 → 80 lines).
- `verification-enforcer` writes command output to `mktemp` files, not fixed `/tmp/ve-*.out` paths.
- `agents/references/` moved to `forgebee/references/`. Claude Code loaded the 19 files as `forgebee:references:*` agents with all tools.
- `install-openclaw.js` reads the version from `plugin.json` and lists the real agents.

### Removed

- `forgebee/sync.js` (duplicate of `scripts/sync-local-install.js`), `scripts/inject-*.js` (one-time migrations), and `instinct-cli.js promote-pending` (unused, and it marked the wrong rows).

## [6.1.0] — 2026-10-18

### Added

- **Automatic learning loop.** `learn-auto.js` (Stop) asks Claude once per session, after a turn with 3+ tool calls, to save instincts with `instinct-cli.js add` and one code learning with `learning-cli.js add`. `learn-digest.js` (SessionStart) auto-activates heuristic candidates at ≥0.7, injects active instincts, counts pending ones, and once per 24 h compresses aged learnings and lists evolve candidates. Replaces `learn-nudge.js`. Config: `auto_learn` in `skills/continuous-learning/config.json`.
- **Code learnings.** What a session worked out about the code, saved in `docs/learnings/YYYY-MM-DD-<slug>.md` and committed with the change: `title`, `author`, `date`, `touches`, optional `standing`, and a body under Decided / Tried and ruled out / Watch out. `learn-recall.js` (UserPromptSubmit) injects up to three learnings that match the prompt's words, paths, or files edited this session, each once per session. Both hooks stand down where `.trail/learnings` exists.
- **`instinct-cli.js add`**, `review --auto`, a Pending section in `status`, and a permanent veto: `review --reject` records the id in `.claude/learnings/rejected-instincts.json`; `add`, `review --auto`, and `self-improve.js` refuse it.
- **`/seo` modes** `autopilot`, `refresh <url>`, and `titles [path]`, with playbooks in `agents/references/seo-specialist.md` (ported from Illyism/seo-skills, MIT; vendor links removed). `seo-specialist` gains `WebFetch`.
- **`/content --from-diff`** turns commits and merged PRs into blog, social, changelog, email, and docs drafts (`references/content-creator.md#from-diff`).

### Changed

- Instincts at ≥0.7 activate without approval. The next session start lists them with the veto command. Below 0.7 still waits for `/learn`.
- Hook count 25 → 27.

### Fixed

- **CI eval failed on GitHub runners.** The guard and redaction perf tests used fixed limits (500 ms, 200 ms) tuned on a fast laptop; a 1-CPU Linux runner takes 527 ms for the worst 64 KB case. The limits are now half of each hook's timeout (2500 ms for the 5 s guard, 1500 ms for the 3 s `observe.js`). Measured growth is linear, so a quadratic regression still fails.
- **`rm -rf ~` was not denied when HOME is outside `/Users` or `/home`** (e.g. `/root`, `/srv/jenkins`, a temp dir). HOME and its top-level folders now deny wherever HOME is.
- The chown regression test no longer fails when the suite runs as `root`.

---

## [6.0.0] — 2026-09-29

**Major: `permission-guard.js` no longer auto-approves commands.** If you relied on ForgeBee's allowlist or `forgebee.permissionAllowlist`, add `permissions.allow` rules to your Claude Code `settings.json`.

- **`llm-app-engineer` agent** — builds LangChain/LangGraph, LlamaIndex, provider-SDK, and Vercel AI SDK code: tool calling, RAG, structured output, prompt evals. Build rules mirror `review-prompt`. `backend-engineer` delegates to it.
- **LLM stack detection** — `detect_project.js` emits `llm.detected`, `llm.frameworks`, and `llm.language` from `package.json`, `requirements.txt`, and `pyproject.toml`. The `llm` stack boosts `llm-*` surfaces in `skill-activator.js` and pins the new `LLM Stack` INDEX section.
- **Python detection** — `detect_project.js` emits `python.detected`, `package_manager` (uv/poetry/pdm/pipenv/pip), `version_constraint`, `framework` (django/fastapi/flask), and `tools` (pytest/ruff/mypy/black). Python projects now classify as `project_type: python` instead of `unknown`. A tooling-only `package.json` does not override Python.

### Security — hook hardening

- **Breaking: `permission-guard.js` never approves.** The built-in allowlist, the `forgebee.permissionAllowlist` setting, auto/plan-mode pre-approval, and the `permissions.json` cache are removed. A prefix regex allowlist let any payload ride on a safe prefix (newline, `&`, `$(…)`, zsh `=(…)`, `rg --pre`, `git rebase --exec`, path spellings). The guard now only denies (Tier 0) or asks; Claude Code's native `permissions.allow` rules decide the rest. Add allow rules in `settings.json` for commands you want pre-approved.
- **Tier 0 false positives fixed.** Quoted strings and quoted heredoc bodies are stripped before text checks, and inline-exec checks (`sh -c`, `node -e`, …) match only at command position. Tier 0 checks run on a quote-aware view of the command (comments, heredocs, `$((…))`, and `${…}` are parsed), so commit messages, PR bodies, and grep patterns that mention `rm -rf ~`, `curl | sh`, `chmod 777`, `dd`, `mkfs`, or SQL no longer block. SQL is checked only as a database client's argument or input.
- **Tier 0 policy: routine exec asks instead of denying.** `node -e`, `python -c`, `sh -c`, `perl -e`, `find … -delete` on a non-root target, `git clean -fd`, and `eval "$(tool init)"` now ask. They still deny when the inline payload is itself Tier 0 (`bash -c 'rm -rf ~'`).
- **Tier 0 coverage widened.** Wrapper options (`nice -n 5`, `sudo -u x`, `timeout`, `stdbuf`, `busybox`, `doas`, `env -S`) no longer hide the command. `rm` is judged from parsed words (`\rm`, `'rm'`), covers the project root, `$PWD`, braces, and GNU long options, and resolves relative targets against the hook's `cwd`. Downloads piped into `python`/`node`/`perl`/`ruby`/`php`/`fish` deny. Persistence writes through `cp`/`mv`/`install`/`ln`/`rsync`/`dd of=`/`sed -i` and to LaunchAgents/Daemons and `/etc/profile` deny; `crontab` asks. Secret and dotfile checks in the ask tier normalize spellings such as `.en''v`, `.env*`, and `~//.ssh`. Download-then-run in one command (`curl -o x e; sh x`, also after `cd`) denies. ANSI-C `$'\x72m'` words are decoded, and escaped `\(` no longer splits `find`. `sudo chown -R $USER ~/…` asks instead of denying.
- **`secret-scan.js` scans every unpushed commit.** Pushes read per-commit history (`git log -p --diff-merges=first-parent … --not --remotes`) for the refs being pushed, so a secret added then removed, a push of another branch, `--all`, and a merge resolution are all scanned. `git -C dir add -f`, `--forc`-style prefixes, and quoted paths are parsed; added lines that start with `++` are scanned. GitLab, SendGrid, Hugging Face, and Stripe test keys block.
- **Redaction covers more credential shapes:** any `Authorization` scheme, cookies, `--password`/`--token`/`-p` CLI flags, `*_PASS`/`*_PW` names, and YAML block values. `git push --delete` asks instead of denying. `rm -rf` of deep paths under `/Users` or the project is no longer a hard deny.
- **Tier 0 fails closed.** A Bash call the guard cannot check (over 64 KB, over 1 MB stdin, invalid JSON, non-string command) is denied. Pipe-to-shell checks run per pipeline stage, so padding cannot defeat them. The live `permission_mode` from hook input is used.
- **Shell injection fixed.** `detect-project.js` and `project-triage.js` ran `git` and `node` through a shell with the project path interpolated; a directory named `$(…)` executed code. Both now use `execFileSync` with argument arrays.
- **Learning logs redacted.** `observe.js` passes input and output through `redactForPrompt` (one `SECRET_PATTERNS` list shared with `secret-scan.js`) and writes `observations.jsonl` with mode 0600. It now reads `hook_event_name` and `tool_response`, so `self-improve` heuristics fire, and they read only the current project and count each session once.
- **`secret-scan.js` no longer fails open.** It scans untracked files on `git add`, force-added ignored paths, staged and worktree diffs together, diffs over 1 MB, and every unpushed commit on a branch with no upstream. When it cannot read a diff, it warns visibly and allows.

---

## [5.6.0] — 2026-09-24

- **`grill` skill + `/grill` command** — interviews the user on a plan in rounds (decision tree, frontier, one recommended answer per question) and writes a resolved decision log. `/workflow` gains a Grill phase before Plan (on for ambiguous or auth/payments/data specs; `--grill` / `--no-grill`). `/team` gains a conditional Step 2 grill (Medium/Large or ambiguous, max 2 rounds).
- **P7 — Lean Output** — comments say why, minimal docblocks (WPCS minimum form), no filler in reports. Added to `CLAUDE.md`, every karpathy block, `inject-principles.js`, and the rules files; `check-agent-contract.js` now fails an agent that drops it. `review-code-style` and `review-docs` flag over-commenting.
- **Agent and skill refresh** — all 45 agents and 34 skills trimmed to current prompt practice: what+when descriptions, one copy per rule, least-privilege tools, long catalogues moved to reference files. Fixes wrong code in several agents (exit-code capture, WPCS sniff name, WooCommerce short description, Supabase admin check, gateway-order filter).
- **`load-context-rules.js` now injects rules** — it only logged before. Rules and the active context go in as `additionalContext` under a 3.2 KB budget; files that do not fit are listed by path.
- **Debate roles invoked as skills** — `/workflow`, `/growth`, and `/idea` state that advocate/skeptic/judge are `context: fork` skills, not `subagent_type` agents.

---

## [5.5.0] — 2026-09-01

**Minor: `/team` now sizes the task before it spends.** A single 5-file change measured 905 API calls and 131.6M billed-equivalent tokens across 7 sessions in 37 minutes — roughly 205,000 tokens per line of code written. Three rules in `/team` produced it, and all three are fixed.

### Fixed — `/team` cost control

- **The scope table set a floor instead of a ceiling.** "3-5 files → 2-3 specialists" read as an instruction to reach that count; the observed run dispatched 6 agents for a 5-file diff. Step 1 is now a mandatory sizing gate with four tiers (Direct 0 agents / Small 1 / Medium 2-3 / Large 3-5), the lead must state its tier and agent count in one line before dispatching, and **ambiguity resolves downward**. Auth, payments, or user data adds `security-auditor` without raising the tier.
- **The Anti-Stop Rule told the lead to keep working, and it did — on the agents' task.** "IMMEDIATELY continue with your own next-step work" produced 75 lead-side `Bash` calls (curl against the local site, `docker exec` PHP dumps, git) while six agents investigated the same code. The rule now scopes "continue" to orchestration and explicitly forbids `Edit`, running the app, hitting its endpoints, container exec, and running its tests while agents are live. If the lead finds itself implementing, it sized the task wrong and drops to Tier Direct.
- **Nothing forbade polling.** The lead called `ListAgents` 12 times at an average 186K context per call. Polling is now banned outright — wait for the harness notification.
- **`security-auditor` and `test-engineer` were unconditional.** "Always include … for code-producing tasks" is replaced by explicit trigger lists: five conditions for security (auth/authz/sessions, payments/PII, untrusted input reaching output, secrets, upload-deserialization-path construction) and three for tests (extendable suite plus a new code path, a bug fix, or an explicit ask). Neither is automatic, and on a Tier Small task both are usually wrong.

### Added

- **Cost rule in `/team`** — states plainly that every agent is a fresh session re-reading the full preamble on each of its tool calls, so a one-paragraph return still costs six figures. Bans the research-then-re-derive pattern that cost 7.5M tokens in the measured run when two research agents were dispatched and the implementer re-derived their findings anyway.
- **Two dispatch-hygiene rules** — full context in an agent's first message (a follow-up round trip costs as much as the first), and reviewers sequenced after implementers rather than alongside them.

### Changed

- `/team`'s `## Never` list gains "never implement, verify, or poll while agents run" and "never dispatch more agents than the tier allows".
- `/team`'s closing `## Rules` now defers to the Step 1 tier for the agent count instead of restating "3-5 agents" as a standalone target.

### Known limitation

The tiers key off file count, which is a proxy for effort rather than a measure of it. A one-file change to a hot path can still warrant a reviewer; the lead is expected to override upward with a stated reason, and the ceiling language permits it.

---

## [5.4.0] — 2026-08-11

**Minor: routing actually fires, and a design-system trio arrives.** ForgeBee shipped 114 surfaces that were effectively unreachable. Five defects, each verified by direct hook test, explain why a WordPress task never reached a `wordpress-*` agent.

### Fixed — the routing path

- **`load-index.js` emitted the entire 20,599-byte `INDEX.md` as `additionalContext`.** The harness rejects an oversized payload, persists it to a file, and injects only a ~2KB preview. Every section past that point — including the whole WordPress agent roster, which starts at byte 7335 — never reached the session. It now emits a digest: the Quick Triage table plus the stack section matching `project-triage.json`, 1.2KB on a node repo and 2.1KB on a WordPress repo, with a hard 3.5KB ceiling and a pointer to read the full file.
- **`skill-activator.js` emitted a top-level `additionalContext`.** `UserPromptSubmit` requires `hookSpecificOutput.additionalContext`. The hook exited 0 with valid JSON and correct content, and the harness discarded all of it — a silent failure with no error surface. This is why skill recommendations never appeared.
- **The activator scanned only skills.** All 45 agents and all 38 commands were invisible to it, so no agent or slash command could ever be recommended. It now builds one manifest across skills, agents, and commands.
- **Matching had a 5-character floor on description words**, which silently excluded every high-signal acronym in the domain — ACF, SCF, SEO, API, RLS, CPT, TDD. Floor lowered to 4, plus a dedicated acronym pass that reads capitalisation from the source description before lowercasing, weighted higher than an ordinary word.
- **Recommendations were unranked and unbounded** — 13 undifferentiated "Consider…" lines per prompt. Now scored (name tokens 3, acronyms 2, description overlap 1, explicit triggers 6, plus a stack boost from detected project type), floored at 3, deduped so a command does not repeat its same-named skill, and capped at 5.

Also fixed: frontmatter values kept their surrounding quotes, which leaked into output as `\"…\"`, and the payload flattened every newline into a space.

### Added

- **`figma-code-sync` skill** — code-first reconciliation of a Figma design system against the code that ships. Carries THE ONE LAW (code is the source of truth; Figma is derived, never approximated from a screenshot), a three-tier free-check pass that needs no source access, 12 defect priors each paired with the counter-case that makes blind application dangerous, ~18 Figma Plugin API traps (including Figma's counter-clockwise-positive `rotation` against CSS's clockwise, and `mainComponent.name` returning the variant while the set name is `mainComponent.parent.name`), absence/census hygiene, and record-keeping rules — one audit file per writer, never shared between concurrent writers.
- **`wp-design-system` agent** — WordPress block design systems. Resolves layer ownership first: core blocks take `theme.json` presets, custom blocks take their own stylesheet, and the two collide by name with different values. Covers the token pipeline in both directions, a cost-ordered choice between pattern / synced pattern / style variation / custom block / Block Bindings, and saved-content safety via deprecations.
- **`/design-system` command** — `audit`, `onboard`, or `tokens`, with a documented context load order that stops when a project-level design-system skill is missing rather than improvising a file key. Audits parallelise across pages, never across writers of one file.
- **Routing Discipline R1–R4** in `CLAUDE.md` — name the route in one line before the first edit, prefer the stack-specific surface over the generic one, read `INDEX.md` rather than guess, and treat hook candidates as input rather than orders.
- **`findAgentsDirs()`** in `hooks/scripts/_common.js`, mirroring `findSkillsDirs()` for flat `<name>.md` agent files.

### Changed

- **`wordpress-backend` is now an ACF/SCF field-architecture specialist.** It previously held retrieval patterns only. Adds field-group registration (`acf_add_local_field_group` versus JSON sync), immutable field keys and why changing one orphans every value, the real meta storage shape — one field is two rows, and a Repeater flattens to `name_<i>_<sub>` so it **cannot** be `meta_query`'d — `update_field` versus `update_post_meta`, meta-cache priming for the archive N+1, validation hooks, REST exposure with schema, and an ACF-PRO-to-SCF migration risk table. Plus 6 new failure modes and 3 new escalation triggers.
- `forgebee/README.md` is now tracked in `.version-bump.json`; its `## Key Features (vX.Y.Z)` heading was drifting outside the declared set.
- Documentation counts corrected across `README.md`, `forgebee/README.md`, and `ARCHITECTURE.md`. The inline/fork skill split in `forgebee/README.md` was already wrong before this release (`11 + 22` against an actual 21 fork skills) and now reads `13 inline + 21 context:fork`.

### Known limitation

The activator's stack boost depends on `project-triage.json`. On a repo triaged as something other than WordPress, a WordPress-flavoured prompt still routes correctly but ranks below generic name-token matches such as `/audit`.

---

## [5.3.1] — 2026-06-12

**Patch: the `checkpoint` hook is revived and wired.** Follow-up to 5.3.0.

### Fixed

- **`checkpoint.js` had broken `_common` imports** — it destructured `PROJECT_DIR`, `initDirs`, and `readStdinSync`, none of which `_common.js` exports. That (not just the missing `hooks.json` entry) is why it was dead code. Repointed to the real APIs (`getProjectDir`, `initializeProjectDirs`, `readStdinJsonSync`) and added a crash guard so it can't fail the event.

### Changed

- **`checkpoint.js` wired into `hooks.json` on `PreCompact`** (alongside `context-guard`): before context compaction it saves the active pipeline phase — derived from `docs/pm/state.yaml` when invoked as a lifecycle hook, so a long-running `/workflow` survives a compact/crash and can resume. Explicit orchestrator calls (`feature`/`phase`/`pipeline` via stdin) still work. Wired hook count **24 → 25**; the README hooks table and parity matrix updated.
- README marketplace install line kept as `forbee-dev/ForgeBee` pending the planned GitHub repo rename (the local-install `git clone` URLs already point at the real `ClaudeDevKit` remote).

## [5.3.0] — 2026-06-12

**Theme: orchestrator hardening + framework self-testing + an exhaustive agent/skill polish pass.** Three deep-research passes drove this release: a defect audit of the executable surface, a forward-looking capability study, and a per-file review of all 44 agents + 33 skills read in full (55 A / 22 B / 0 C). Headlines: `/workflow`'s review-all gate is now an actually-executed step, the framework finally tests its own prompts (golden-task eval), a commit-time secret scanner lands, and the permission-guard is hardened against the bypasses it used to miss.

### Added

- **`/release` command** — gated release flow wrapping `scripts/bump-version.sh` (pre-flight `npm run check` + `review-all` → bump → changelog → tag/PR).
- **`review-prompt` skill** — LLM-app review (prompt-injection trust boundary, tool-call argument validation, output-schema validation, token/cost, eval coverage). Wired into `review-all`'s change-type→skill delegation map.
- **`secret-scan` hook** (PreToolUse Bash) — blocks commits/pushes that introduce hardcoded secrets (AWS/Anthropic/GitHub/Stripe/Google/Slack keys, private-key blocks, `key = "…"` assignments); override with `FORGEBEE_ALLOW_SECRET=1`.
- **`scripts/check-agent-contract.js`** (`npm run check:agents`) — enforces the load-bearing agent contract (Adversarial Input Hardening + Status protocol) on every agent; in the merge gate.
- **`forgebee/eval/golden/`** — golden-task **prompt-output** regression eval: feeds planted fixtures to review skills and asserts the output catches the issue in P6 vocabulary. Opt-in (`npm run eval:golden`), CI-safe (SKIPs without the `claude` CLI). The framework's first test of its own prompts.
- **`forgebee/eval/scenarios/build-scripts.test.js`** — coverage for `build-index`/`check-references`/`bump-version` + the inject-* idempotency invariant.
- **`.github/workflows/check.yml`** — runs the full `npm run check` on every PR with no path filter (the aggregate merge gate).
- **`CONTRIBUTING.md` + `ARCHITECTURE.md`** — surface contracts, the model-tier policy, output modes, source-of-truth/INDEX/mirror, CI matrix.
- **`forgebee/skills/_budget-breaker.md`** (shared reference), **`.gitattributes`** (LF), and a README **platform-parity matrix** (hooks are Claude-Code-only).

### Changed

- **`/workflow`:** added the **Final Gate** — `review-all` on the diff before Deliver, so the "zero Critical/High" success metric is an executed step, not aspirational (load-bearing for Medium runs that skip Code Debate). Spec Compliance now dispatches the existing `verification-enforcer` agent instead of a hand-rolled rubric. Budget breaker slimmed to a one-line cite of `_budget-breaker.md`. Fixed the stale "Phase 7" reference and the "populate stories from scrum-master" line (now reads from the Implementation Plan). Trivial routing no longer bounces through `/team`.
- **`/team`:** added an agent-death recovery path (no parseable Status → BLOCKED → re-dispatch once → escalate) and a named crash-recovery substrate (`state.yaml` / `.claude/team-progress.json`); budget reference.
- **Agents:** `performance-optimizer` gained Write/Edit (it was told to apply fixes with no edit tools) + a Karpathy block; `ux-designer` opus→sonnet; the orphan `flutter-expert`/`ios-expert`/`n8n-builder` wired into `frontend-specialist`/`backend-engineer` + `/team` routing; `market-intel` +WebFetch; `marketing-analyst` broken `When Invoked` restored; `ios-expert` sample updated to the `@Observable` macro; `nextjs-content` Failure-Modes made tool-agnostic (Velite/Contentlayer); evidence/self-review gates and Failure-Modes/Karpathy parity added across `scrum-master`, `devops-engineer`, `dashboard-generator`, `saas-cro`, `audience-architect`, `nextjs-content`, `nextjs-seo`, `wordpress-content`.
- **Skills:** `review-code-style` severity enum/example reconciled; `review-accessibility`/`review-best-practices` aligned to the shared 4-line finding contract; `review-prompt` gained Never/Communication; `brainstorming` dropped the false `/plan` trigger; `elicitation` gained a slug→`method_name` mapping rule; `code-advocate` summary roll-up; `strategy-skeptic` defers verdict mapping to the protocol; `forgebee-setup`/`forgebee-help` anti-drift wording.
- **Consistency:** CRLF→LF across 54 files; `When Invoked` casing unified; surface counts → **37 commands / 33 skills / 24 hooks / 44 agents**; "frontmatter blocks" prose de-numbered so it can't drift.

### Fixed

- **`permission-guard` hardening** — Tier-0 now catches order-independent `rm` (`rm -fr`, `rm -r -f`, `rm --recursive --force`), chmod world-writable/setuid (`0777`/`u+s`/`a+rwx`/`4755`), and redirect-based persistence (`>> ~/.ssh/authorized_keys`, `/etc/cron*`); the allowlist no longer auto-approves arbitrary `node /tmp/x.js`, `cp /etc/passwd`, `mv .env`, or `sed -i /etc/…`. Patterns hoisted to module scope and exported via a pure `classify()` so the eval suite imports the **live** patterns (133 tests — no hand-copied snapshot to drift). Fixed the `/eval.*$(/ ` false-positive that blocked any command touching `forgebee/eval/` with a later `$(…)`. Honest doc framing (best-effort defense-in-depth, not a boundary).
- **`openclaw/install-openclaw.js`** read the gitignored `.claude/` dir (broken on a fresh clone, silently converting 0 agents) — now reads canonical `forgebee/`; emitted version 2.3.0→5.2.0. README clone URLs corrected to the real `ClaudeDevKit` remote.
- **Hook robustness:** `self-improve` no longer crashes the Stop hook on a write failure; 4 SessionStart/PreCompact hooks `exit(1)→exit(0)`; `post-edit-format`/`-typecheck` use the project's local `node_modules/.bin` + timeouts (no `npx` network stall); `observe`/`detect-project` memoize project detection (no per-tool-call `git remote` subprocess + registry rewrite); `task-sync` invalid `\Z` regex + non-atomic rewrite fixed; `session-save` `lstat`/symlink logic + portable fallback; `compress-learnings` guarded + atomic write; `inject-escalation` `existsSync` guard.
- **Scripts:** `build-index --check` surfaces injection-scan rejections (no longer launders the `[REJECTED]` placeholder); `bump-version` treats `null`/missing JSON fields as drift.

### Security

- New commit/push-time `secret-scan` hook (above). Permission-guard bypass-class fixes (above). The guard's test suite can no longer pass while the shipped guard allows what the tests claim is blocked.
- Removed the stale committed `forgebee.plugin` build artifact from version control (gitignored).

## [5.2.0] — 2026-06-02

**Theme: framework-wide quality overhaul + growth-roster consolidation.** The largest release since 5.0 — a full audit-and-improve pass across every agent, skill, command, hook, and the build/CI tooling. Two deep-research audits drove it: a defect audit (security-critical hook fixes, drift, broken commands) and a forward-looking improvement study (prompt quality, capability gaps, model/tool fit). Headline outcomes: a shared finding contract unifies the 12 review skills, a shared debate protocol with a full verdict lattice unifies the 9 debate skills, the growth roster is trimmed 15→11 by merging overlapping agents, and the framework's own JS finally has a CI gate.

### Removed — Growth roster trimmed 15 → 11 (⚠️ breaking for direct agent invocation)

Seven overlapping growth agents were merged into four. **If you invoke any of these by name, update your references:**

| Removed | Now use |
|---------|---------|
| `content-architect`, `idea-machine`, `calendar-builder` | **`content-strategist`** (architecture + ideation + editorial calendar) |
| `content-writer` | **`content-creator`** (now covers social-native *and* long-form) |
| `growth-hacker`, `conversion-optimizer` | **`growth-engineer`** (growth loops + on-page/funnel CRO) |
| `performance-analyst` | **`marketing-analyst`** (renamed — resolves the name collision with `performance-optimizer`) |

`/growth` pipeline, router tables, and all cross-references repointed. Each merged agent is self-contained (inline methods, not reference-only) with a scope fence and a quality/evidence gate.

### Added

- **`content-strategist`, `growth-engineer`, `marketing-analyst`** agents (the merges above).
- **`forgebee/skills/_review-finding-contract.md`** — canonical finding format (P6 severity + 0-100 score + machine-parseable `SCORE: … | {…} | verdict:` footer) so `review-all` and `/audit-self` can aggregate sub-skill output reliably.
- **`forgebee/skills/_debate-protocol.md`** — shared debate spine: blind-debate rules, the full verdict lattice (Advocate `APPROVE`/`APPROVE-WITH-CAVEATS`/`CANNOT-DEFEND` ↔ Skeptic `BLOCK`/`FLAG`/`CLEAN` ↔ Judge), severity scale, judge input contract, and a blindness-leak guard.
- **`.github/workflows/eval.yml`** — runs the eval harness (permission-guard suite + router scenarios) on every PR touching hooks/router/eval/scripts. These tests existed but no CI ran them.
- **`package.json`** — `npm run check` (index + references + version + eval) as a single quality gate; no runtime deps.
- **`scripts/sync-local-install.js`** + `npm run sync:local` — mirrors the canonical `forgebee/` source into the gitignored local `.claude/` install so the two can't drift.
- **Few-shot exemplars** added to review skills, debate skills, and the knowledge-heavy agents (architect, debugger-detective, test-engineer, performance-optimizer, security-auditor).

### Changed

- **Review system:** every review skill adopts the shared finding contract; `review-code-style`/`review-api`/`review-database` gained "detect stack first" gates (no longer assume React/TS, REST, Postgres/RLS as universal); `review-security`/`review-performance`/`review-accessibility` gate static-impossible checks behind `[needs tool]` labels instead of asserting them.
- **Debate system:** the 9 triad skills point to `_debate-protocol.md` and carry only domain payload; verdict asymmetry fixed (advocates can caveat/concede, skeptics can affirm clean).
- **Quality/process agents:** config-derived thresholds with labeled defaults (tdd-enforcer, test-engineer, performance-optimizer, session-librarian) — unconfigured numbers no longer hard-`BLOCK`; `delivery-agent` Step 0↔1 contradiction resolved (consumes verification evidence, doesn't re-run); `verification-enforcer` uses exit-code/pass-count comparison + triage-derived commands; `contract-validator` reads the live roster from `INDEX.md` instead of an embedded registry; `session-librarian` gained its missing Verification section.
- **Stack specialists (14):** each gained a "Targets: `<framework> <version>` + 2026 APIs" line; modernized WooCommerce Blocks checkout, WP Interactivity API + Block Bindings, n8n AI-Agent/RAG nodes, and nextjs-content (Velite/Fumadocs; Contentlayer flagged archived).
- **security-auditor:** expanded to a mapped OWASP-2021 table (incl. SSRF, deserialization, SSTI, JWT, mass-assignment, proactive IDOR) + a CVE-from-memory ban (CVE claims require an actual audit-tool run).

### Fixed

- **`permission-denied-logger.js` command injection** — replaced `echo '…' | node` shell pipe (broken single-quote escaping over untrusted command text) with `spawnSync(…, {input})`.
- **`permission-guard.js` over-broad Tier-0 regexes** — process-substitution now blocks only `<(curl…)`/`bash <(…)`-style network/exec wrapping (benign `diff <(…)` allowed); `--no-verify` anchored to real git invocations; `rm -rf .` no longer blocks `rm -rf ./build`; `find -exec` blocks only destructive verbs. Eval suite updated with regression tests for each.
- **Dead `permission_denied` audit branch** added to `audit-trail.js` (denials were silently dropped).
- **Broken secret-scan commands** in `security-auditor` + `/security` (`grep --include="*.{…}"` matched zero files) → bounded, case-insensitive `rg` covering `.env`/`yml`/`json` + `PRIVATE_KEY`.
- **5 growth agents** had an unclosed ` ```markdown ` fence rendering their guardrails inert — removed; a fence-parity check added to `check-references.js` prevents recurrence.
- **P6 severity vocab** normalized across 6 review skills, `contexts/review.md`, `/review`, and `strategy-skeptic` (no more `BLOCKER`/`MUST FIX`/`Warning`/`Nitpick`/UPPERCASE labels).
- **Count drift** — all manifests + READMEs synced to 32 skills / 44 agents / 36 commands / 23 hooks; the false `README` claim that `bump-version.sh` syncs counts corrected.
- **Scripts hygiene** — `inject-principles.js` docstring (P1/P3/P4), `bump-version.sh` path-anchored excludes, `check-references.js` full-stem heading match; removed the hazardous one-off `trim-agent-descriptions.js`.
- **`context-guard.js`** dead (unreachable) SessionStart restore branch removed.

### Root `.claude/` install

The gitignored local `.claude/` install had drifted to a pre-5.x snapshot (69 agents, debate/review skills duplicated as agents, 0 skills) causing duplicate registration. Re-synced to mirror `forgebee/` (44 agents, 36 commands) via the new `sync-local-install.js`. **Reinstall the plugin to make hook fixes go live** in running sessions.

### Why a minor, not a major

The seven removed agents are an internal specialist toolkit reorganized within the v5 line, not a stable public API — consistent with the project's convention of shipping feature releases as minors (cf. 5.1.0). The breaking note above flags the direct-invocation impact for anyone who scripted those names.

---

## [5.1.3] — 2026-05-20

**Theme: lighter `/workflow` breakdown for ticket-driven work.** Patch release removing the `scrum-master` prompt from the default `/workflow` path. Solo devs (and anyone arriving with a ticket that already has brief + architecture in hand) no longer pay the sprint-ceremony tax — the default is now an ordered Implementation Plan produced directly by the orchestrator.

### Changed — `/workflow` Work Breakdown now defaults to Implementation Plan

- **Default flow no longer prompts the user** to choose between full sprint planning and direct delegation. After Architect, `/workflow` produces a lightweight Implementation Plan directly: ordered workstreams, file scope, agent assignment, dependencies, brief acceptance criteria pulled from the ADR. No story files written to `docs/planning/stories/`. No T-shirt sizing. No estimation ceremony. ~5-10x faster than dispatching `scrum-master` for a typical Medium-complexity ticket.
- **`scrum-master` opt-in via `/workflow --scrum`** for the cases that genuinely warrant full sprint stories (multi-sprint scope, multi-person execution, backlog grooming). The `scrum-master` agent itself is unchanged and still available for direct invocation outside `/workflow`.
- **Step 1 complexity table updated.** Medium/Large/Critical pipelines now say "Implementation Plan after Architect" instead of "Prompt before scrum". Added clarifying note distinguishing default Implementation Plan from opt-in scrum.
- **New "Never" rule:** "Never delegate to `scrum-master` unless the user passed `--scrum` or explicitly asked for sprint stories." Enforces the default.

### Docs

- **README.md** `/workflow` row and Quality Pipeline bullet updated to reflect the new default. Pattern stays consistent with the existing `--skip-checkpoint` and `--strict` opt-in flags.

---

## [5.1.2] — 2026-05-20

**Theme: orchestrator routing + discovery-search hardening.** Patch release fixing two friction points that surfaced during real `/workflow` runs: ambiguous "delegate to /plan" wording that led orchestrators to dispatch a non-existent `forgebee:plan` agent, and unbounded `grep -r` calls during the Plan phase stalling for 10+ minutes on WordPress theme / vendored subtrees.

### Fixed — Workflow routing

- **`/plan` dispatch ambiguity.** `forgebee/commands/workflow.md` said "delegate to `/plan`" in two places. `/plan` is skill-only — no `plan` agent twin exists — so dispatching `forgebee:plan` as a `subagent_type` failed with `Agent type 'forgebee:plan' not found`. Now reads "invoke the `plan` skill via the Skill tool (`Skill({ skill: "plan" })`)" with an explicit "do NOT dispatch `forgebee:plan`" warning. Re-delegation path in the Requirements Debate escalation flow updated to match.
- **Routing reference added to workflow.md.** New section explicitly distinguishing skills (slash-prefixed names like `/plan`, `/debug`, `/idea`, invoke via Skill tool) from agents (plain names like `scrum-master`, `delivery-agent`, dispatch via Task tool). Calls out that a few names exist as both (e.g. `architect`) and that `forgebee:plan` is not a valid `subagent_type`. Added matching "Never" rule.

### Added — Tool Discipline (CLAUDE.md)

New "Tool Discipline (always apply)" section between Core Principles and Agent Output Modes — inherited by every agent and orchestrator via CLAUDE.md injection. Five rules targeting the unbounded-discovery failure mode:

- **T1 — Prefer `rg` over `grep -r`.** 10-50x faster; respects `.gitignore` so `vendor/`, `node_modules/`, `.git/`, build artifacts are excluded for free.
- **T2 — Bound every discovery search.** Bare `grep -r pattern .` or unscoped `rg pattern` on an unfamiliar tree is a P3 violation. Pick one: scope, type filter, or `timeout N` cap.
- **T3 — Map structure before searching content.** `Glob` (or `ls`/`fd`) the tree first, then `rg` on the narrowed scope. WordPress `wp-content/`, plugin folders, and monorepo roots routinely contain MBs of third-party PHP — blanket `grep -r` will hang for minutes.
- **T4 — Explicit exclusions when no `.gitignore`.** `vendor/`, `node_modules/`, `.git/`, `build/`, `dist/`, `.next/`, `target/`, `__pycache__/`. Example: `rg pattern --glob '!vendor' --glob '!node_modules'`.
- **T5 — Background or cancel after 60s.** A discovery command that hasn't returned in ~60s is almost certainly stuck on a vendored subtree — `ctrl+b` to background or cancel and re-scope. Never silently wait past 2 minutes for what should be sub-second work.

### Why a patch, not a minor

Both changes harden existing behavior rather than add functionality — no new skills, agents, or commands. The Tool Discipline rules formalize discipline that *should* have applied since 5.0, and the routing fix corrects a documentation bug. Pure corrective release.

---

## [5.1.1] — 2026-05-19

**Theme: post-release polish + permission-guard fixes.** Patch release addressing audit findings, defensive hook hardening, and friction in the permission system that surfaced after 5.1.0 shipped.

### Fixed — Permission guard

- **Permission mode detection bug.** `detectPermissionMode()` only read root-level `settings.defaultMode`, missed the nested `settings.permissions.defaultMode` shape Claude Code actually uses. Combined with `skipDangerousModePermissionPrompt: true`, this caused auto-mode users to be detected as `bypassPermissions`, which then exited the guard silently and let Claude Code's classifier ask about every command. Now checks (in priority): `settings.permissions.defaultMode` → `settings.defaultMode` → flag fallbacks → `default`. Also reads project-local `.claude/settings.json` for per-project override.
- **Auto mode now genuinely complements the classifier.** Previously the guard ran Tier 0 (blocklist) only in auto mode, then exited — the classifier was asked about every legitimate dev command. Now Tier 0 + Tier 1 (allowlist) both run in auto mode: known-safe commands get `permissionDecision: 'allow'` upfront so the classifier never sees them; unknown commands still fall through to the classifier.
- **Re-wired `permission-guard.js` into `hooks.json`** (was removed in 4.1.2 for double-gating). Auto-mode conflict that caused the original removal is now fixed by the additive Tier-0-plus-allowlist design.

### Added — Permission allowlist coverage

Substantial expansion for non-destructive dev workflows. Auto mode now pre-approves (no classifier ask) for:

- **Git daily ops:** `checkout`, `merge`, `restore`, `cherry-pick`, `rebase` (non-interactive), `config --get/--list`, `worktree`, `bisect`, `rev-parse`, `reflog`, `whatchanged`, `describe`
- **GitHub CLI:** `gh pr/issue/repo/run/workflow` create/view/list, `gh api ... GET`
- **Package mgmt:** `npm i` short form, `npm exec/create/update/upgrade/prune/cache`, `yarn add/remove`, `pnpm add/remove`, `bun add`
- **Ruby / PHP / .NET:** `bundle install/exec`, `rails *`, `rake *`, `php artisan *`, `composer *`, `dotnet build/test/run`
- **Python tooling:** `pytest`, `tox`, `nox`, `coverage`, `uv *`, `poetry *`, `pipx *`, `hatch *`, `python -m {pytest,unittest,black,ruff,mypy,http.server,pip,venv,build,twine,json.tool}`
- **Docker:** `compose restart/pull/stop/start/top/pause`, `start/stop/restart` (container lifecycle), `pull/tag/history/diff/save/export/cp/commit`, `network/volume/system/context ls/inspect/df`, `buildx`, `dc` shell alias
- **Kubernetes:** `kubectl get/describe/logs/top/config view/cluster-info`, `helm list/status/repo`, `minikube status`, `k9s`
- **Cloud read-only:** `aws ec2 describe-*`, `gcloud compute instances list` (nested subcommands), `az vm list`, `terraform plan/init/validate/fmt/show`
- **DB read-only:** `psql -c "SELECT/SHOW/DESCRIBE/\d/\l"`, `redis-cli info/get/keys/scan`, `pg_dump`, `mongodump`
- **Editors / clipboards:** `code .`, `cursor`, `subl`, `vim`, `nvim`, `open`, `xdg-open`, `pbcopy`, `pbpaste`
- **Search tools:** `fd`/`fdfind` (no `-x`/`--exec`), `locate`/`mlocate`/`plocate`, `ctags`/`etags`/`gtags`/`cscope`, modern viewers (`bat`, `lsd`, `eza`, `delta`, `broot`), structured data (`miller`/`mlr`, `csvkit`, `csvq`, `jc`)
- **Process / monitor:** `htop`, `btop`, `glances`, `iotop`, `atop`, `pidstat`, `lsof -i`, `ss`, `netstat` (read-only)
- **Local scripts:** `./bin/*`, `./scripts/*`, `./tools/*`, `./tasks/*` (project-relative scripts)
- **Build tools:** `gradle`, `gradlew`, `mvn`, `just`, `task`, `mage`, `mise`, `asdf`
- **Bench/docs:** `hyperfine`, `time`, `man`, `tldr`, `info`

### Hardened

- **`xargs` no longer permissive.** Previously `xargs <anything>` was allowlisted, which would have let `find ... | xargs rm` bypass the find guard. Now `xargs` only allows a curated list of safe subcommands (`grep`, `wc`, `cat`, `head`, `tail`, `stat`, etc.).
- **`fd -x` / `fd --exec` now properly excluded.** Previous negative lookahead used `\b` which doesn't anchor between two non-word chars (space and `-`); fixed with `(?<=^|\s)` lookbehind and end-of-string anchoring.
- **`find -ok` properly excluded.** Same `\b` bug; same fix.
- **`auto` mode Tier 0 blocklist enforced.** Auto mode no longer skips dangerous-pattern checks. `rm -rf /etc`, force-push, `curl|bash`, etc. blocked in every mode (compliance baseline).
- **Permission cache normalization tightened.** Previously collapsed any path to `<path>`, letting a cache hit for `rm -rf /tmp/foo` allow `rm -rf /etc`. Now preserves basename + never collapses dangerous prefixes (`/etc`, `/var`, `/usr`, `/root`, `/sys`, etc.).

### Added — Hardening helpers

- **`redactForPrompt()`** helper in `_common.js` — strips API keys (sk-, ghp-, AKIA, slack tokens, JWTs, bearer), emails, UUIDs, private key blocks, and large currency amounts from text before it's included in any prompt-type hook. Available for use by future `TaskCompleted`/`PreCompact`/`Notification` hooks.
- **`FORGEBEE_GUARD_LOG_UNKNOWN=1` env var** — when set, every command that falls through to the classifier gets appended (with timestamp + which subcommands matched) to `.claude/session-cache/unknown-commands.log`. Lets users see exactly what's getting asked and decide which patterns to allowlist.

### Fixed — Description sanitization

- **INDEX.md description injection defense** now operates with curated patterns (not over-aggressive backtick rejection). Detects: curl|sh, ignore-previous attempts, override role frames, command substitution to dangerous calls, backticked shell commands, unicode/RTL overrides. Legitimate markdown backticks pass through.

### Misc

- All 3 deployment locations resynced (source, project-local `.claude/hooks/`, plugin cache). 3 hook scripts missing from project-local copy backfilled (`learn-nudge.js`, `load-index.js`, `permission-denied-logger.js`). 86 plugin-cache files refreshed from source.

---

## [5.1.0] — 2026-05-19

**Theme: System discipline.** Major behavioral upgrade across every code-producing agent — Karpathy principles baked into every decision point, adversarial input hardening on all 48 agents, three new skills for forensic diagnosis and stress-testing, token-saving terse-report mode for sub-agents, and an auto-generated routing index that cuts session token cost.

Distilled from external research (BMAD-METHOD, Caveman, ECC, Karpathy guidelines, Ruflo, Superpowers) and a full systematic audit of the existing 25 skills, 48 agents, and 33 commands.

### Added — New skills

- **`brainstorming`** — opt-in hard-gate triggered by `/workflow --strict`. Blocks implementation until a written, approved design spec exists at `docs/planning/specs/`.
- **`elicitation`** + `methods.csv` — 18 named reasoning methods (Pre-mortem, Red Team, Inversion, Stakeholder Round Table, Tree of Thoughts, …) applied to artifacts, not requirements.
- **`surface-ambiguity`** — fires when an agent is about to make a non-trivial silent pick. Forces listing of interpretations + rationale.
- **`terse-report`** — sub-agent compression mode triggered by `responseStyle: "orchestrator"` in handoff contracts. ~65% token reduction.
- **`checkpoint-preview`** — diff-by-concern walkthrough with `[auth]`/`[schema]`/`[billing]`/`[security]`/`[data-loss]` risk tags. Runs after Spec Compliance, before Code Debate.
- **`investigate`** — forensic diagnosis with Confirmed / Deduced / Hypothesized grading. Never erases hypotheses. Hands off to `debugger-detective` for the fix.
- **`audit-self`** — re-runs the full quality scorecard across all skills/agents/commands. Detects regressions since the last audit. Timestamped findings.

### Added — New commands

- **`/investigate`** — forensic case file (diagnosis only; fix is a separate handoff)
- **`/elicit [method-name]`** — stress-test the most recent plan/design with a named method
- **`/audit-self`** — on-demand quality regression check

### Added — Karpathy Core Principles (P1–P6 in CLAUDE.md)

Applied to every code-producing decision via `CLAUDE.md` and per-agent injection (22 code-producing agents got the block):

- **P1 Trace Test** — every changed line traces to the user's request
- **P2 Senior Engineer Test** — would a senior engineer call this overcomplicated?
- **P3 YAGNI Timing** — solve today's problem simply, not tomorrow's prematurely
- **P4 Orphan Rule** — clean only what your changes made unused
- **P5 Anti-Stop Rule** — orchestrators continue work immediately after dispatch (in `/workflow` + `/team`)
- **P6 Severity Standard** — Critical / High / Medium / Low across all review skills

### Added — Safety hardening

- **Adversarial Input Hardening preamble** on all 48 agents — homoglyphs, urgency markers, role-play overrides, embedded instructions flagged not executed
- **Budget circuit breaker** on every `Task()` dispatch in `/workflow` + `/team` (`maxHops` default 8, ceiling 64) with constant-string errors (no oracle leakage)
- **`safeWriteFlag()`** hook helper — `O_NOFOLLOW` symlink-clobber defense for predictable user-owned paths
- **`validateHookFields()`** hook helper — defends against Claude Code's Zod silently dropping `settings.json` on schema mismatch
- **Sensitive-path refusal** in `compress-learnings.js` — never compresses files mentioning `.env`, credentials, `.ssh/`, `.aws/`, private keys, secrets

### Added — Templates

- `templates/decision-log-template.md` — D-NNN decisions across phases, with status (Confirmed/Tentative/Reversed-by)
- `templates/addendum-template.md` — rejected alternatives, options matrices, sizing data
- `templates/failure-capture-template.md` — 7-field block required in `debugger-detective` before any recovery action
- `templates/investigation-case-file.md` — Confirmed/Deduced/Hypothesized case file shape
- `templates/prompt-defense-baseline.md` — canonical Adversarial Input Hardening text

### Added — Workflow discipline

- **Step→Verify plan format** required across `/workflow`, `/team`, `/debug`, `/plan` — every numbered step names its concrete verification
- **Spec Compliance Check** phase in `/workflow` — runs between Execute and Code Debate, asks "did we build what was asked?"
- **Decision logs + addenda** — `/workflow` and `/plan` emit `.decision-log.md` + `.addendum.md` alongside outputs; re-read on subsequent runs

### Added — Infrastructure

- **`forgebee/INDEX.md`** + **`scripts/build-index.js`** — auto-generated routing index loaded on SessionStart. Replaces ~115 frontmatter scans with 1 file read per session.
- **`forgebee/hooks/scripts/load-index.js`** — SessionStart hook emits INDEX.md as `additionalContext`
- **`.github/workflows/index-check.yml`** — CI fails PR if INDEX.md drifts from frontmatter
- **`.github/workflows/sync-manifests.yml`** — auto-fixes manifest version drift on push
- **`forgebee/skills/continuous-learning/scripts/compress-learnings.js`** — ages out >14-day session entries; archives to `learnings-archive-YYYY-Q<N>.md`

### Changed — Existing skills/agents

- **`continuous-learning`** — restructured from 185 → 75 lines; system docs moved to `references/architecture.md` + `references/scope-and-confidence.md`
- **`project-router` description** — trimmed from 422 → 199 chars; leads with "Use when..." trigger
- **`code-skeptic`** — quality gate now references `review-all` as single source of truth (no inline duplication / drift)
- **`tdd-enforcer`** — explicit boundary with `test-engineer` (tdd-enforcer audits cycle; test-engineer writes tests)
- **5 review skills** — severity vocabularies normalized to `Critical / High / Medium / Low` (was `CRITICAL / WARNING / SUGGESTION` in 5 files)
- **`strategy-judge`** — escalation logic now parallel to `code-judge` and `requirements-judge` (severity-based with strategy-specific additions)

### Changed — Agent bloat trim (W16)

6 agents moved framework/template content to `forgebee/agents/references/`:

- `supabase-specialist`: 608 → 158 lines
- `email-strategist`: 393 → 126 lines
- `nextjs-seo`: 380 → 100 lines
- `conversion-optimizer`: 368 → 139 lines
- `saas-cro`: 365 → 98 lines
- `nextjs-content`: 337 → 97 lines

Total: 2,451 → 718 lines in persona files (1,733 lines moved to references).

### Changed — Status protocol

Every one of the 48 agents now reports the canonical `DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT` status. Three agents with domain-specific verdicts (`verification-enforcer`, `delivery-agent`, `tdd-enforcer`) ship a Verdict → Canonical Status mapping table that surfaces both.

### Changed — Command-vs-Agent delegation

5 commands now delegate cleanly to their corresponding agents instead of re-implementing inline:

- `/analytics` → `performance-analyst`
- `/seo` → `seo-specialist`
- `/perf` → `performance-optimizer`
- `/competitive` → `market-intel`
- `/learn` → adds compression step + delegates to `continuous-learning` skill

`/pm` intentionally retained as direct-execution (audit decision — methodology is the work).

### Changed — Email sequence ownership

`email-strategist` is the single source of truth. `content-creator` and `content-writer` no longer hold email-sequence templates — they reference and delegate.

### Fixed — Audit findings (Bucket Z)

- **9 agents** missing `## Escalation` sections — added with per-agent tailored triggers (architect, deep-researcher, flutter-expert, ios-expert, n8n-builder, performance-optimizer, scrum-master, session-librarian, ux-designer)
- **`ux-designer` description** — clarified: produces UX specs, does NOT write code; hand off to `frontend-specialist`
- **`performance-optimizer`** — expanded from 77 → 112 lines with Self-Review (8 checks) + Failure Modes (6 patterns)
- **`n8n-builder`** — removed duplicate Never rules
- **`forgebee-setup` description** — trimmed from 341 → 186 chars

### Multi-platform

Plugin descriptions updated across all 4 manifests (`marketplace.json`, `forgebee/.claude-plugin/plugin.json`, `.codex-plugin/plugin.json`, `.cursor-plugin/plugin.json`) to reflect 5.1.0 capabilities.

### Stats delta (5.0.0 → 5.1.0)

| Metric | 5.0.0 | 5.1.0 |
|---|---|---|
| Skills | 25 | 31 |
| Agents | 48 | 48 |
| Commands | 33 | 36 |
| Hooks | 22 | 23 |
| Templates | 0 | 5 |
| Avg agent length | growing | bounded by `/audit-self` |

---

## [5.0.0] — Earlier 2026

**Theme: Distribution + safety nets.**

### Added
- Multi-platform manifests (`.codex-plugin/`, `.cursor-plugin/`, `gemini-extension.json`, `AGENTS.md` symlink)
- `.version-bump.json` + `scripts/bump-version.sh` — single source of truth for version across 6 files; drift detection; full-repo audit
- Auto-learn nudge on SessionStart when ≥5 pending instincts and `/learn` not run in 24h
- Two-stage review in `/workflow` (Spec Compliance before Code Debate)
- 3-failed-fix Iron Law in `debugger-detective` — escalate to architecture after 3 attempts
- Brainstorming skill scaffolding (opt-in via `/workflow --strict`)
- "Use when..." description audit across review-* skill family

### Changed
- All review-* skill descriptions rewritten from "X Review Agent — reviews..." to "Use when..." triggering format

---

## [Older versions]

See git history. v5.0.0 onward maintained in this CHANGELOG.

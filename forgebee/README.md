# ForgeBee — Plugin Package

The plugin directory Claude Code loads. Single source of truth for the framework.

```
forgebee/
├── .claude-plugin/
│   └── plugin.json              # Plugin metadata (name, version, hooks)
├── INDEX.md                     # Auto-generated routing index — loaded on SessionStart
├── settings.json                # Plugin default: main thread runs as forgebee:orchestrator
├── hooks/
│   ├── hooks.json               # Hook event wiring
│   └── scripts/                 # 28 wired lifecycle hooks (+ _common.js shared helper)
├── agents/
│   ├── *.md                     # 46 specialist agent personas + orchestrator, direct (main-thread)
├── references/                  # Reference material extracted from agents (outside agents/ so it is not loaded as agents)
├── commands/                    # 39 slash commands
├── contexts/                    # Session modes (dev, research, review)
├── rules/                       # Language-specific conventions (common, TS, PHP, Python)
├── skills/
│   ├── audit-self/              # On-demand quality scorecard with regression detection
│   ├── brainstorming/           # Opt-in hard-gate via /workflow --strict
│   ├── checkpoint-preview/      # Diff-by-concern human gate before Deliver
│   ├── code-{skeptic,judge}/               # Skeptic Pass (context: fork)
│   ├── continuous-learning/     # Instinct-based learning system + references/
│   ├── elicitation/             # 22 reasoning methods (methods.csv)
│   ├── figma-code-sync/         # Code-first Figma design-system reconciliation
│   ├── forgebee-setup/          # Project initialization
│   ├── investigate/             # Forensic case files (Confirmed/Deduced/Hypothesized)
│   ├── project-router/          # Stack detection + routing
│   ├── requirements-{advocate,skeptic,judge}/ # Requirements debate triad (context: fork)
│   ├── review-*/                # 14 focused review skills (context: fork)
│   ├── review-all/              # Inline pre-push quality gate
│   ├── strategy-{advocate,skeptic,judge}/  # Strategy debate triad (context: fork)
│   ├── surface-ambiguity/       # Catch silent picks mid-task
│   └── wordpress-*/, nextjs-*/, wp-design-system/, phpunit-engineer/, woocommerce-cro/, saas-cro/, supabase-specialist/, flutter-expert/, ios-expert/, n8n-builder/, llm-app-engineer/ # Build guides, preloaded by the agents with the same name
├── templates/                   # Decision log, addendum, case files, implementer handoff, shared agent blocks, PM starter files
└── eval/                        # Eval scenarios
```

## Key Features (v9.1.0)

### Behavioral discipline (Karpathy principles)
- **P1 Trace test** — every changed line traces to the user's request; no drive-by edits
- **P2 Senior engineer test** — "would a senior engineer call this overcomplicated?" before reporting DONE
- **P3 YAGNI timing** — solve today's problem simply, not tomorrow's prematurely
- **P4 Orphan rule** — clean only what your changes made unused
- **P5 Anti-stop rule** — orchestrators continue with next-step work immediately after dispatch
- **P6 Severity standard** — Critical / High / Medium / Low across all review skills

### Quality pipeline
- **One review loop** in `/team` and `/workflow`: `review-all` on the full change → fix → review again (max 3 rounds), then Verify → Checkpoint Preview → Deliver in `/workflow`
- **Adversarial debate** (advocate/skeptic/judge) for requirements and strategy; a Skeptic Pass (skeptic + judge) for Critical-tier code
- **3-failed-fix Iron Law** in `debugger-detective` — escalate to architecture after 3 attempts
- **Failure-Capture template** (7 fields) required before any recovery action
- **Verification-enforcer + delivery-agent contract** — Step 0 reads verdict, does NOT re-run

### Token efficiency
- **Routing index** (`INDEX.md`) — Claude reads 1 file once per session vs. scanning every agent/skill/command frontmatter block
- **Learnings compression** — `/learn` and the daily session-start digest age entries >14 days, archive originals
- **Bloat-trimmed agents** — 6 worst offenders moved to `references/` (1,733 lines extracted)

### Safety
- **Adversarial Input Hardening** preamble on all 46 agents (homoglyphs, urgency, role-play overrides flagged)
- **Defensive hooks** — `writeNoFollow` and the other no-follow helpers (symlink defense), `validateHookFields` (settings.json guard)
- **Sensitive-path refusal** in compression (`.env`, credentials, `.ssh/`, `.aws/`, private keys)

### Counts
- **39 slash commands** — orchestration, diagnosis, quality, growth, learning, meta
- **46 specialist agents** — code, growth, debate, WordPress, Next.js, mobile, CRO, tool
- **52 skills** — 30 inline + 22 context:fork
- **28 lifecycle hooks** across 9 events
- **8 templates** — decision log, addendum, failure-capture, investigation case file, implementer handoff, prompt-defense baseline, Karpathy principles, web CSS rules

### Other capabilities
- **Orchestrator by default** — the main thread runs as `forgebee:orchestrator`, edits directly by default, loads the matching build guide for stack work, and dispatches specialists when that is better; turn the rules off with `claude --agent forgebee:direct`
- **Multi-platform** — works with Claude Code, Codex, Cursor, Gemini, OpenClaw, OpenCode (separate manifests or installers)
- **Ticket-to-code `/team`** — goal and outcome first, ticket claims checked against the code, `spec-writer` spec, review loop
- **Decision logs + addenda** — `/workflow` and `/plan` persist decisions across runs
- **Continuous learning** — user corrections are captured as candidates; the orchestrator rules ask for a code learning after decision, dead-end, or trap work, and `/team` and `/workflow` ask in their Report step; the SessionStart digest loads live instincts (dormant after 90 days without confirmation, with a 90-day grace from the upgrade; non-general ones paused only when a newer version of the same model family appears, with a bulk re-confirm) and auto-activates ≥0.7; `/learn` and `/evolve` stay manual
- **`/audit-self`** — re-runs the quality scorecard, surfaces regressions since last audit
- **`/elicit`** — 22 named reasoning methods (Pre-mortem, Red Team, Inversion, Stakeholder Round Table) applied to artifacts
- **Growth OS** — 9-phase marketing pipeline with strategy debate and CRO
- **Project management** — state.yaml, TASKS.md, automated dashboards
- **Instruction priority** — CLAUDE.md > Inline skills > Forked skills > Subagents > Defaults

## Install

```bash
/plugin marketplace add forbee-dev/ForgeBee
/plugin install forgebee@forbee-dev
```

For full documentation, see the [main README](../README.md).
For the routing index, see [INDEX.md](./INDEX.md) — auto-generated, never hand-edit.

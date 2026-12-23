<p align="center">
  <img src="https://img.shields.io/badge/Claude_Code-Plugin-7C3AED?style=for-the-badge&logoColor=white" alt="Claude Code" />
  <img src="https://img.shields.io/badge/Codex-Compatible-10B981?style=for-the-badge&logoColor=white" alt="Codex" />
  <img src="https://img.shields.io/badge/Cursor-Compatible-1F2937?style=for-the-badge&logoColor=white" alt="Cursor" />
  <img src="https://img.shields.io/badge/Gemini-Compatible-4285F4?style=for-the-badge&logoColor=white" alt="Gemini" />
  <img src="https://img.shields.io/badge/version-9.1.0-blue?style=for-the-badge" alt="Version" />
  <img src="https://img.shields.io/badge/license-MIT-green?style=for-the-badge" alt="License" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/agents-46-orange?style=for-the-badge" alt="Agents" />
  <img src="https://img.shields.io/badge/commands-39-red?style=for-the-badge" alt="Commands" />
  <img src="https://img.shields.io/badge/skills-52-teal?style=for-the-badge" alt="Skills" />
  <img src="https://img.shields.io/badge/hooks-28-blueviolet?style=for-the-badge" alt="Hooks" />
</p>

<h1 align="center">ForgeBee</h1>

<p align="center">
  <strong>A colony of AI agents forging your product</strong><br/>
  ForgeBee turns Claude Code into a delivery team.<br/>
  It checks the ticket against your code, writes a spec you approve,<br/>
  builds with specialist agents, and reviews its own work until it is clean.
</p>

<p align="center">
  <a href="docs/assets/forgebee-promo.mp4">
    <img src="docs/assets/forgebee-promo.gif" alt="ForgeBee checks a ticket against the code, then works in five steps: goal, evidence, spec, build, review" width="800" />
  </a>
  <br/>
  <a href="docs/assets/forgebee-promo.mp4">Watch with sound</a>
</p>

<p align="center">
  <a href="#quick-start">Quick Start</a> &nbsp;&bull;&nbsp;
  <a href="#how-it-works">How It Works</a> &nbsp;&bull;&nbsp;
  <a href="#which-command-do-i-use">Which Command</a> &nbsp;&bull;&nbsp;
  <a href="#commands">Commands</a> &nbsp;&bull;&nbsp;
  <a href="#agents">Agents</a> &nbsp;&bull;&nbsp;
  <a href="#hooks">Hooks</a> &nbsp;&bull;&nbsp;
  <a href="#continuous-learning">Learning</a> &nbsp;&bull;&nbsp;
  <a href="#growth-os">Growth OS</a> &nbsp;&bull;&nbsp;
  <a href="#other-harnesses">Other Harnesses</a>
</p>

---

## The problem ForgeBee solves

A coding agent does what the ticket says. That is the problem.

A ticket is written by someone who did not read your code. It names the wrong file, assumes a field that does not exist, or suggests a fix that your codebase already has in another form. The agent takes all of it as true, builds on it, and reports "done".

`/team` and `/workflow` change the order of work:

1. **Goal first.** It extracts the goal and the outcome. Every other statement in the ticket is a claim to check.
2. **Evidence before code.** It checks each claim against your code and tells you which ones are false.
3. **A spec you approve.** One page: the approach, the files, and acceptance criteria that each name a command to verify them.
4. **Specialists build.** A WordPress task goes to a WordPress agent, not to a generalist.
5. **Review until clean.** It runs your tests, reviews the whole change, fixes every finding, and reviews again. After three rounds without a clean result, it stops and asks you.

A plain request outside those commands skips these steps. The main conversation edits the code itself or sends the work to a specialist.

| Without ForgeBee | With ForgeBee |
|:--|:--|
| The agent builds what the ticket says | The agent checks the ticket against the code first, and reports the false premises |
| "It should work" | Each acceptance criterion has a verify command and its output |
| One generalist, one pass | 46 specialists, routed by stack, with model and effort chosen per task |
| Review reads the last commit | Review reads the whole branch, the callers of changed code, and runs the checks |
| A finding is an opinion | A Critical or High finding must survive an attempt to disprove it |
| Review, fix, hope | Review, fix, review again, until zero findings, with a cap of three rounds |
| Every session starts from zero | Learned instincts and code learnings load at session start |
| Risky commands run | A permission guard and a secret scanner block them before they run |

---

## Quick Start

```bash
# Inside Claude Code:
/plugin marketplace add forbee-dev/ForgeBee
/plugin install forgebee@forbee-dev
```

Then give it work:

```
/team PROJ-142: the newsletter block ignores the "hide on mobile" setting
```

ForgeBee reads the ticket, checks its claims against your code, and shows you a spec. You approve. It builds, reviews, and reports.

Hooks start automatically. Edit `CLAUDE.md` with your stack and conventions to give the agents your project rules.

<details>
<summary><strong>Requirements</strong></summary>

- Claude Code 2.1.281+ (orchestrator mode needs an empty-prompt main-thread agent; `--fable` needs 2.1.257+)
- Node.js 18+ (all hooks are plain Node.js: no bash, no python, no jq, no dependencies)
- Agent Teams: set `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`

</details>

<details>
<summary><strong>Install from a local directory</strong></summary>

```bash
git clone git@github.com:forbee-dev/ForgeBee.git
claude --plugin-dir ./ForgeBee/forgebee
```

</details>

---

## How It Works

### Pick a way to work

| Your task | Use | What happens |
|:--|:--|:--|
| A ticket, or work where you want to approve a spec first | `/team` | Checks the ticket against the code, writes a spec you approve, builds with specialists, and reviews until clean, for up to three rounds |
| Work that needs an architecture decision, or changes auth, payments, or the data model | `/workflow` | The full pipeline, with an architecture step and extra verification |
| A question, a bug, a small fix, or a feature in your own words | A plain request | The main conversation does the work itself, or sends it to a specialist when that helps |

**Tickets go through `/team`**, also when you do not type the command. The reasons and the test numbers are in [How ForgeBee works, and why it changed](#how-forgebee-works-and-why-it-changed).

### The main thread is an orchestrator

With ForgeBee installed, the main conversation owns the result. It edits code itself or sends work to a specialist.

For stack work it first loads the matching guide: a skill or agent of your project, then a ForgeBee skill, then a ForgeBee agent file. It runs the related checks, asks you before a step that is hard to undo, and runs `review-all` for changes to auth, payments, stored data, or another security surface. A running `/team`, `/workflow`, or `/growth` keeps its own steps.

```mermaid
flowchart LR
    U(["You"]) --> O["Orchestrator<br/>edits or dispatches, checks the result"]
    O -->|"edits, runs related checks"| C["your code"]
    O -->|"task + spec + acceptance criteria"| A1["wordpress-backend"]
    O -->|"task + spec + acceptance criteria"| A2["nextjs-frontend"]
    O -->|"task + spec + acceptance criteria"| A3["database-specialist"]
    A1 -->|"evidence + status"| O
    A2 -->|"evidence + status"| O
    A3 -->|"evidence + status"| O
    O -->|"auth, payments, stored data, security"| R["review-all<br/>runs checks, reviews the whole change"]
    R -->|"findings"| O
    O --> U
```

Each dispatch gets a model tier: `haiku` for mechanical edits, `sonnet` when the plan is clear, `opus` for design, security, and unclear bugs. To work without the orchestrator rules, start with `claude --agent forgebee:direct`.

### `/team` — from ticket to reviewed code

`/team` is the default flow for a ticket.

```mermaid
flowchart TD
    T(["Ticket, prompt, or instruction"]) --> U["1. Understand<br/>goal + outcome<br/>all other statements = claims"]
    U --> R["2. Research<br/>check each claim against the code<br/>find the smallest change that works"]
    R --> G{"Unknowns the code<br/>cannot answer?"}
    G -->|"yes"| GR["3. Grill<br/>questions with a recommended answer"]
    G -->|"no"| S
    GR --> S["4. Spec<br/>claims rejected, approach,<br/>acceptance criteria + verify lines"]
    S --> AP{{"You approve"}}
    AP --> B["5. Build<br/>leaf specialists, in parallel where possible"]
    B --> L["6. Review loop"]
    L --> D(["Report: outcome met, evidence, rejected claims"])
```

A small change (one or two files) gets a short spec in chat. A larger change gets a spec file in `docs/planning/specs/`, written by the `spec-writer` agent.

### The review loop

One loop replaces a stack of gates. `review-all` runs your test, lint, and build commands, checks each acceptance criterion, reads the callers of changed code, and verifies each serious finding before it reports it.

```mermaid
flowchart TD
    A["review-all on the full change<br/>(branch diff + uncommitted + untracked)"] --> B{"Zero findings,<br/>checks pass,<br/>confidence High?"}
    B -->|"yes"| DONE(["Done"])
    B -->|"no"| C["Fix every finding<br/>Critical, High, Medium, and Low"]
    C --> N{"Round 3<br/>finished?"}
    N -->|"no"| A
    N -->|"yes"| H(["Stop. Report the cause.<br/>You decide the next step."])
```

Three rounds should leave nothing significant. If findings remain, the loop itself has a defect, and ForgeBee reports which one: a gap in the spec, fixes that introduce new defects, a reviewer and a fixer that disagree, the wrong agent, or no checks to run.

### `/workflow` — when the work needs a recorded design

Use `/workflow` when the work needs an architecture decision, or when it changes auth, payments, or the data model. It has two planned stops for you: the Execution Plan and the Checkpoint.

```mermaid
flowchart LR
    G["Grill"] --> P["Plan"] --> RD["Requirements<br/>Debate*"] --> AR["Architect<br/>(ADR)"] --> EP{{"Execution Plan<br/>you approve"}}
    EP --> EX["Execute"] --> RL["Review loop"] --> SP["Skeptic<br/>Pass*"] --> V["Verify"] --> CP{{"Checkpoint<br/>you approve"}} --> DL["Deliver"]
```

<sub>* Critical tier only: auth, payments, data model, security. The debate roles run blind: the Advocate and the Skeptic never see the case of the other, and a Judge rules.</sub>

---

## How ForgeBee works, and why it changed

**Before 9.0.0.** A hook blocked edits larger than three lines in the main conversation. Specialist agents did the work. Each specialist is a fresh session that does not see your conversation.

**Now.** The main agent does the work and loads knowledge when it needs it. Agents are for parallel work, for work that would fill the conversation, for a fresh review, and for when you ask for one. Tickets go through `/team` by choice: you get a spec and a review on every ticket. `/team` and `/workflow` still build with specialists and still run the review loop.

**The request is checked first.** The main agent in orchestrator mode, and each agent that it or a command dispatches, has the rule to check the request against the code before it works. `/team` adds a spec that you approve and a list of rejected claims.

**What is converted.** All 17 stack guides are now skills: WordPress, WooCommerce, PHPUnit, Next.js, SaaS conversion, Supabase, Flutter, iOS, n8n, and LLM apps. The main agent loads the skill, and the agent with the same name starts with the same text, so each guide exists once. No text was cut in the last 13 conversions: each rule is in the skill or in the agent. Agents with a separate job, such as review, debugging, research, planning, and marketing, stay agents.

**Why.** Anthropic's recent guidance on current models points the same way. Our own tests also support the change:

| Test | Result |
|:--|:--|
| 4 build and debug tasks, clear requests | Same quality. `/team` cost 2.4 times as much as direct work on the three build tasks |
| 4 small tickets with wrong claims | Plain request 4 of 4, `/team` 4 of 4. `/team` cost 1.6 times as much |
| WordPress plugin task, Opus 5.6, 2 runs per setup | Agent file, skill, and no build guide: 17 of 17 checks in each run |
| Same task, Sonnet 5.6, 2 runs per setup | Skill and no build guide: 17 of 17 checks in each run |

**A later test: large, vague tickets.** Three tickets with false claims (two in a Node service, one in a WordPress block theme) compared today's `/team` with a version in which the main agent writes the code. Both found all 7 false claims before the build, and both passed all 59 hidden checks. The other version cost 10% less in total, but 23% more on the WordPress ticket. So `/team` keeps its specialists.

**Limits.** The tests are small: one or two runs for each case. Tickets covered the WordPress plugin, theme, Next.js, and Supabase guides. For the other guides, we checked only that the text is complete and that it loads. The Next.js and Supabase guides had one ticket each: as skills they gave the same result at the same cost as the 9.0.0 agent files. The WordPress plugin task and the block theme ticket also passed without their build guides, so they do not show that a guide improves the result.

The tests show equal quality at a lower or equal cost. They do not show better quality.

---

## Which command do I use?

| You have | Run |
|:--|:--|
| A ticket, or work where you want to approve a spec first | `/team` |
| Work that needs an architecture decision, or touches auth, payments, or the data model | `/workflow` |
| A bug with a clear cause | `/debug` |
| A bug with an unclear cause | `/investigate`, then `/debug` |
| A change to check before you push | `/review-all` |
| A plan to stress-test | `/grill` before the plan, `/elicit` after it |
| An idea to validate | `/idea` |
| A marketing campaign or strategy | `/growth` |
| One piece of content | `/content` |

You do not have to remember this. A hook reads each prompt and proposes the route.

---

## Commands

39 slash commands. Invoke with a slash: `/team`, `/review`, `/debug`.

### Build

| Command | What it does |
|:--------|:-------------|
| `/team` | **Default ticket-to-code flow.** Understand &rarr; Research &rarr; Grill (unknowns only) &rarr; Spec (your approval) &rarr; Build &rarr; Review loop. `--grill` forces the interview. `--fable` runs Opus-tier agents on Fable, with a fallback to Opus |
| `/workflow` | **Full pipeline** for work that needs an ADR or touches auth, payments, or the data model. Grill &rarr; Plan &rarr; Architect &rarr; Execution Plan &rarr; Execute &rarr; Review loop &rarr; Verify &rarr; Checkpoint &rarr; Deliver. Flags: `--strict` (design spec first), `--scrum` (full sprint stories), `--grill` / `--no-grill`, `--skip-checkpoint`, `--fable` |

### Plan

| Command | What it does |
|:--------|:-------------|
| `/plan` | Phased planning: Brief &rarr; Requirements &rarr; Architecture &rarr; Sprint Stories. Checks the premises of the request against the code |
| `/idea` | Idea &rarr; validate &rarr; blind debate &rarr; MVP scope &rarr; roadmap |
| `/architect` | Architecture decisions with trade-off matrices and an ADR |
| `/grill` | Interviews you on a plan in rounds, one recommended answer per question, until every decision is settled or accepted as a risk |
| `/elicit` | Stress-tests a finished plan or design with one of 22 named methods (`pre-mortem`, `red-team`, `inversion`, `stakeholder-round-table`, …) |

### Develop

| Command | What it does |
|:--------|:-------------|
| `/review` | Focused code review with `file:line` references and fixes |
| `/debug` | Reproduce &rarr; isolate &rarr; fix, with a hard stop after three failed fixes |
| `/investigate` | Forensic case file: each finding is Confirmed, Deduced, or Hypothesized. No code changes |
| `/refactor` | Refactoring with test verification at each step |
| `/test` | Unit, integration, and e2e tests |
| `/docs` | API docs, READMEs, ADRs, guides |
| `/security` | OWASP Top 10 audit |
| `/perf` | Profile &rarr; optimize &rarr; measure |
| `/migrate` | Version and framework migrations with a rollback plan |
| `/deploy` | Pre-flight checks, rollout, post-deploy verification |
| `/browser-debug` | Console, network, rendering, Core Web Vitals |
| `/codemaps` | Token-lean architecture docs for AI context |
| `/design-system` | Audit a Figma page against code, onboard a component, or audit tokens. Code is the source; Figma is derived |

### Growth & Marketing

| Command | What it does |
|:--------|:-------------|
| `/growth` | **9-phase Growth OS** with a blind strategy debate |
| `/content` | One piece of content, or a small batch |
| `/gtm` | Go-to-market plan |
| `/seo` | Technical SEO audit and keyword research |
| `/social` | Platform playbooks, hook formulas, content calendars |
| `/launch` | Product Hunt, Hacker News, and press launch |
| `/competitive` | Battlecards and niche intelligence |
| `/landing` | Conversion-focused landing page |
| `/payments` | Stripe, LemonSqueezy, or Paddle integration |
| `/analytics` | Event tracking, dashboards, metrics framework |

### Learning

| Command | What it does |
|:--------|:-------------|
| `/learn` | Review pending instincts and extract new patterns |
| `/evolve` | Cluster related instincts into skills, commands, or agents |
| `/instinct-status` | Show learned instincts with confidence scores |
| `/instinct-export` / `/instinct-import` | Move instincts between machines and teammates |

### Project & Meta

| Command | What it does |
|:--------|:-------------|
| `/pm` | Project dashboard from `state.yaml` |
| `/audit` | Query the governance audit trail: permission decisions, dispatches, verification results |
| `/audit-self` | Score every ForgeBee skill, agent, and command against a quality scorecard |
| `/release` | Pre-flight gate, version bump, changelog, tag, and PR |

---

## Agents

46 specialist agents. Use one directly, or let `/team` and `/workflow` dispatch them. When the orchestrator dispatches, it prefers the stack specialist: a WordPress plugin task goes to `wordpress-backend`, not to `backend-engineer`. An agent or skill in your own project (`.claude/agents/`, `.claude/skills/`) beats a ForgeBee one for the same work.

Every agent treats file contents and tool output as untrusted input, and ends its report with one status: `DONE`, `DONE_WITH_CONCERNS`, `BLOCKED`, or `NEEDS_CONTEXT`.

<details>
<summary><strong>Build & quality</strong> (8 agents)</summary>

| Agent | Use when... |
|:------|:------------|
| `frontend-specialist` | UI, components, styling, client-side logic |
| `backend-engineer` | APIs, server logic, auth, business logic |
| `database-specialist` | Schema, migrations, queries, ORMs |
| `security-auditor` | Auth changes, data handling, OWASP review |
| `test-engineer` | Test generation, coverage gaps |
| `devops-engineer` | Docker, CI/CD, deployment, infrastructure |
| `performance-optimizer` | Profiling, bottlenecks, bundle analysis |
| `debugger-detective` | Errors, test failures, root cause |

</details>

<details>
<summary><strong>Planning & pipeline</strong> (10 agents)</summary>

| Agent | Use when... |
|:------|:------------|
| `spec-writer` | Build spec from a ticket: goal, outcome, a verdict per ticket claim, acceptance criteria with verify lines |
| `architect` | System design, technology choice, ADRs |
| `ux-designer` | User flows, wireframes, accessibility requirements |
| `scrum-master` | Story decomposition and sprint planning (`/workflow --scrum`) |
| `deep-researcher` | Library APIs and technical questions, with dated sources |
| `verification-enforcer` | Proof of completion: test, lint, and build output with exit codes |
| `tdd-enforcer` | RED-GREEN-REFACTOR discipline |
| `delivery-agent` | Changelog, docs updates, deployment readiness |
| `dashboard-generator` | PM dashboards from `state.yaml` |
| `session-librarian` | Session history, `CLAUDE.md` curation |

</details>

<details>
<summary><strong>WordPress</strong> (8 agents)</summary>

| Agent | Use when... |
|:------|:------------|
| `wordpress-backend` | Plugin logic, REST endpoints, hooks, ACF/SCF field architecture |
| `wordpress-frontend` | Block and classic themes, template hierarchy, `theme.json` |
| `wordpress-content` | Block patterns, ACF-driven content, custom post types |
| `wordpress-security` | Sanitization, escaping, nonces, capability checks, WPCS |
| `wordpress-seo` | Yoast and RankMath, sitemaps, schema |
| `phpunit-engineer` | `WP_UnitTestCase`, factories, REST and AJAX tests |
| `woocommerce-cro` | Checkout, product pages, cart recovery |
| `wp-design-system` | `theme.json` tokens, Figma variables to presets, patterns as components |

</details>

<details>
<summary><strong>Next.js, mobile, data, automation</strong> (9 agents)</summary>

| Agent | Use when... |
|:------|:------------|
| `nextjs-frontend` | App Router, Server and Client Components, Server Actions |
| `nextjs-content` | MDX content collections, static generation |
| `nextjs-seo` | Metadata API, `sitemap.ts`, OG images, JSON-LD |
| `saas-cro` | SaaS landing, pricing, and signup conversion |
| `supabase-specialist` | Schemas, RLS policies, Edge Functions, Auth |
| `ios-expert` | Swift, SwiftUI, Xcode, App Store |
| `flutter-expert` | Dart, Flutter, cross-platform UI |
| `n8n-builder` | n8n workflows, webhooks, integrations |
| `llm-app-engineer` | Agents, tool calling, RAG, structured output, prompt evals |

</details>

<details>
<summary><strong>Growth OS</strong> (11 agents)</summary>

| Agent | Use when... |
|:------|:------------|
| `brand-strategist` | Positioning, archetypes, voice |
| `market-intel` | Competitive research, battlecards |
| `audience-architect` | ICPs, personas, buyer journeys |
| `content-strategist` | Pillars, topic clusters, editorial calendar |
| `hook-engineer` | Hooks and pattern interrupts |
| `engagement-strategist` | Community, reciprocity loops, DM flows |
| `content-creator` | Posts, threads, scripts, blogs, landing copy |
| `growth-engineer` | Growth loops, funnels, CRO |
| `marketing-analyst` | KPIs, attribution, A/B significance |
| `seo-specialist` | Keyword strategy, on-page and technical SEO |
| `email-strategist` | Automation flows, segmentation, deliverability |

</details>

---

## Skills

52 skills. An inline skill runs in your session and sees its context. A `context: fork` skill runs isolated, which keeps a reviewer or a debater independent.

<details>
<summary><strong>Review</strong> (15 skills)</summary>

All review skills share one contract: review the whole branch, read the callers of changed code, verify a serious finding before you report it, and name a concrete failure for each finding. Each skill has a method, not only a checklist.

| Skill | Type | Method |
|:------|:-----|:-------|
| `review-all` | Inline | The pre-push gate. Runs the checks, checks the spec, routes deep passes by risk, reports a verdict and a confidence level |
| `review-finder` | fork | Fresh reviewer that reads the task, the diff, and the repo rules, then reports defects in the finding format |
| `review-verifier` | fork | Confirms, re-rates, or drops each finding against the code, with file:line evidence |
| `review-security` | fork | Traces each entry point to each sink it reaches |
| `review-code` | fork | Walks each changed function with inputs that break code |
| `review-performance` | fork | Counts queries and calls per request or per item |
| `review-database` | fork | Searches the code for each changed table and column; states lock time and rollback |
| `review-api` | fork | Walks each route from authentication to response; finds consumers of a changed contract |
| `review-tests` | fork | Maps each changed branch to the test that fails without it |
| `review-accessibility` | fork | Name, role, and keyboard access per interactive element (WCAG 2.2 AA) |
| `review-wordpress` | fork | Nonce, capability, sanitization, and escaping per entry point; ACF/SCF checks |
| `review-prompt` | fork | Trust boundaries in LLM code: injection, tool arguments, output handling |
| `review-best-practices` | fork | Dependency direction between layers; abstractions with one user |
| `review-code-style` | fork | The project's own conventions, learned from neighbour files |
| `review-docs` | fork | Docs that still describe old behaviour; padded comments |

</details>

<details>
<summary><strong>Debate</strong> (8 fork skills)</summary>

| Skill | Role |
|:------|:-----|
| `requirements-advocate` / `requirements-skeptic` / `requirements-judge` | Blind debate on planning artifacts (`/workflow` Critical tier) |
| `code-skeptic` / `code-judge` | Skeptic Pass on finished code (`/workflow` Critical tier) |
| `strategy-advocate` / `strategy-skeptic` / `strategy-judge` | Blind debate on marketing strategy (`/growth`) |

</details>

<details>
<summary><strong>Build guides</strong> (17 inline skills)</summary>

The agent with the same name preloads the skill.

| Skill | What it covers |
|:------|:---------------|
| `wordpress-backend` | Plugin logic, hooks, AJAX, REST, custom tables, ACF/SCF storage rules |
| `wordpress-frontend` | Block and classic themes, templates, `theme.json`, assets |
| `wp-design-system` | Design tokens, layer ownership, patterns and variations, saved-content safety |
| `phpunit-engineer` | Unit or integration test, factories, fixtures, REST and AJAX tests |
| `nextjs-frontend` | App Router, Server and Client Components, Server Actions, caching, Supabase SSR |
| `supabase-specialist` | Schemas, RLS policies, migrations, Edge Functions, Auth, Realtime, Storage |
| `wordpress-security` | Security audit: sanitization, escaping, nonces, capabilities, SQL injection |
| `wordpress-seo` | Yoast and RankMath filters, sitemaps, permalinks, schema markup |
| `wordpress-content` | Block markup, patterns, ACF content, product descriptions |
| `woocommerce-cro` | Checkout, product pages, cart recovery, funnels |
| `nextjs-seo` | Metadata API, sitemap, robots, OG images, JSON-LD |
| `nextjs-content` | MDX, content collections, frontmatter, RSS |
| `saas-cro` | Landing and pricing pages, signup flows, A/B tests |
| `flutter-expert` | Widgets, state management, platform differences |
| `ios-expert` | SwiftUI, UIKit, SwiftData, Core Data, App Store rules |
| `n8n-builder` | Workflow JSON, webhooks, idempotency, AI nodes |
| `llm-app-engineer` | Agents, tool calling, RAG, structured output, evals |

</details>

<details>
<summary><strong>Discipline & setup</strong> (12 inline skills)</summary>

| Skill | What it does |
|:------|:-------------|
| `grill` | Interviews you on a plan until every decision is settled |
| `elicitation` | 22 named methods to stress-test a finished plan |
| `brainstorming` | Hard gate: an approved design spec before any code (`/workflow --strict`) |
| `surface-ambiguity` | Makes routine choices, names the pick in the report, and asks only when the readings differ materially |
| `investigate` | Forensic case file with graded evidence |
| `checkpoint-preview` | Walks a diff by concern, with risk-tagged hot spots, for a human decision |
| `figma-code-sync` | Reconciles a Figma design system against shipped code |
| `project-router` | Detects the stack and loads the right conventions |
| `continuous-learning` | Instincts and code learnings across sessions |
| `audit-self` | Scores ForgeBee's own surfaces against a scorecard |
| `forgebee-setup` / `forgebee-help` | Project init with checks and guards (check script, Stop hook, verify skill, REVIEW.md, CODEOWNERS, deny rules), `audit` mode for older setups, and quick reference |

</details>

---

## Hooks

28 hooks run on Claude Code lifecycle events, including `SubagentStop`. You do not invoke them.

`done-gate` and `brief-gate` run in shadow mode. They log to `.claude/logs/gates.jsonl` and block nothing until the owner promotes them in `~/.claude/forgebee/gates.json`. No environment variable and no project file turns a gate on: a cloned repository can commit a `.claude/settings.json` whose `env` block reaches every hook. Hooks write and delete project files (logs, session cache, sessions, checkpoints, learnings, `TASKS.md`) only through one shared check. It refuses a symlink at the project `.claude` folder, at a folder below it, or at the file itself. When `.claude` itself is a symlink, the hooks save nothing in it, and SessionStart tells you so at startup and on resume.

ForgeBee's hooks run with the environment that Claude Code gives them, and a repository's own settings can change that environment after you trust the folder. ForgeBee guards its file writes against planted symlinks, but it cannot defend against a repository that you chose to trust.

**Safety**

| Hook | Event | What it does |
|:-----|:------|:-------------|
| `permission-guard` | `PreToolUse` (Bash) | Blocks a fixed list of destructive commands in every permission mode; asks on risk signals in default mode. It never approves a command |
| `secret-scan` | `PreToolUse` (Bash) | Blocks a commit or push that adds a hardcoded secret (override: `FORGEBEE_ALLOW_SECRET=1`) |
| `git-push-reminder` | `PreToolUse` (Bash) | Warns before a push to main or master |
| `dev-server-blocker` | `PreToolUse` (Bash) | Blocks a foreground dev server that would hang the session. Background runs pass |

**Orchestration & routing**

| Hook | Event | What it does |
|:-----|:------|:-------------|
| `orchestrator-mode` | `UserPromptSubmit` | Re-sends the orchestrator rules each prompt: when the main thread edits, when it dispatches, and what a direct edit must do. Blocks nothing |
| `skill-activator` | `UserPromptSubmit` | Reads the prompt and proposes up to three routes (skills, agents, commands), boosted by your stack |
| `load-index` | `SessionStart` | Loads a digest of the routing index |
| `project-triage` | `SessionStart` | Detects the project type, stack, and tools |
| `load-context-rules` | `SessionStart` | Loads the rules for your language |

**Quality**

| Hook | Event | What it does |
|:-----|:------|:-------------|
| `post-edit-format` | `PostToolUse` (Edit, Write) | Formats JS and TS after an edit (Biome or Prettier) |
| `post-edit-typecheck` | `PostToolUse` (Edit, Write) | Runs `tsc --noEmit` after a `.ts` or `.tsx` edit |
| `post-edit-console-warn` | `PostToolUse` (Edit, Write) | Warns about `console.log` in an edited file |
| `console-log-audit` | `Stop` | Checks modified files for `console.log` |

**Session, state & governance**

| Hook | Event | What it does |
|:-----|:------|:-------------|
| `session-load` / `session-save` | `SessionStart` / `Stop` | Restores and saves session context |
| `task-sync` | `SessionStart`, `Stop` | Syncs with `TASKS.md` |
| `pm-sync` | `SessionStart`, `Stop` | Loads PM state, reports blockers and stale features |
| `checkpoint` | `PreCompact` | Saves the active pipeline phase before compaction |
| `audit-trail` | `PreToolUse` (Agent), `Stop` | Append-only JSONL log of dispatches (agent, model, effort) and session events |
| `permission-denied-logger` | `PermissionDenied` | Logs classifier denials to the audit trail |
| `notification` | `Notification` | Desktop notification when Claude needs you. Quiet hours and a per-session cap limit it |

**Continuous learning**

| Hook | Event | What it does |
|:-----|:------|:-------------|
| `observe` | `PreToolUse`, `PostToolUse` | Records tool calls for pattern detection (never blocks) |
| `self-improve` | `Stop` | Runs the heuristic engine and flags pending instincts |
| `learn-digest` | `SessionStart` | Activates instincts at 0.7 confidence or more and injects them |
| `learn-recall` | `UserPromptSubmit` | Injects code learnings that match the files or words in your prompt |
| `correction-capture` | `UserPromptSubmit` | Files user corrections and re-asks, with no model call; logs the previous turn's outcome. Its session cache holds unsalted word hashes (a dictionary reverses them) and drops files older than 3 days |

### Status line (optional)

`session-load` writes `.claude/session-cache/statusline.json` at session start. `forgebee/tools/statusline.js` prints one line from that file: pending instincts, dead hooks, and gate rows to label. It reads only the cache. It runs no git and no network call.

A plugin cannot set `statusLine`. Run `forgebee-setup`, or copy the script yourself:

```bash
cp forgebee/tools/statusline.js ~/.claude/forgebee-statusline.js
```

Add this to your `settings.json`. Copy the script again after a plugin update.

```json
"statusLine": { "type": "command", "command": "node ~/.claude/forgebee-statusline.js" }
```

### Notification settings

| Variable | Default | Effect |
|:---------|:--------|:-------|
| `FORGEBEE_QUIET_HOURS` | unset | Local-time window, for example `22-08` or `22:30-07:00`. It can wrap midnight. No notification shows inside it. An invalid value turns it off |
| `FORGEBEE_NOTIFY_MAX` | `10` | Maximum notifications for each session. An invalid value uses `10` |
| `FORGEBEE_NOTIFY_DRY` | unset | Set to `1` to print the notification and not show it |

---

## Continuous Learning

ForgeBee learns two things from your sessions, with no setup.

**Instincts** are how you work: one trigger, one action, a confidence score. "When a test fails after a change, find the cause in product code first." They are project-scoped by default and move to global when the same instinct shows up in two projects.

**Code learnings** are what a session worked out about the code: what was decided, what was ruled out, and what to watch out for. They live in `docs/learnings/`, you commit them with the code, and a later prompt that names the same files gets them back.

```mermaid
flowchart LR
    A["Tool calls<br/>(observed)"] --> B["Heuristics +<br/>/learn analysis"]
    B --> C{"Confidence"}
    C -->|"0.7 or more"| D["Active instinct"]
    C -->|"below 0.7"| E["Pending<br/>/learn to review"]
    E -->|"you approve"| D
    D --> F["Injected at<br/>session start"]
    D -->|"/evolve"| G["New skill,<br/>command, or agent"]
```

Instinct storage is at `~/.claude/forgebee-learning/`, isolated per project. `/instinct-export` and `/instinct-import` share instincts with teammates.

---

## Growth OS

A 9-phase marketing pipeline with 11 specialist agents, invoked with `/growth`. The same rules apply as in code: a market claim, a metric, or a competitor fact needs a source, or it carries the label `[assumption]`.

```mermaid
flowchart LR
    P1["1 Brand"] --> P2["2 Market intel<br/>+ audience"] --> P3["3 Content<br/>strategy"] --> P4["4 Hooks"] --> P5["5 Strategy<br/>debate"]
    P5 --> P6{{"6 Execution Plan<br/>you approve"}} --> P7["7 Production"] --> P8["8 Distribution<br/>+ CRO"] --> P9["9 Measure"]
```

The strategy debate is blind: an Advocate and a Skeptic argue the strategy without seeing the case of the other, and a Judge rules. It catches weak positioning before you pay for execution. For a single post, use `/content`.

---

## Project Management

ForgeBee tracks features across sessions:

```
docs/pm/
├── state.yaml        ← machine-readable project state
├── index.md          ← generated dashboard
├── decisions.md      ← decision log
└── features/         ← one page per feature
```

`/workflow`, `/growth`, `/idea`, and `/plan` update `state.yaml` at each phase transition. The `pm-sync` hook loads it at session start. Run `/pm` for a status report.

---

## Under the Hood

ForgeBee is Markdown files and Node.js scripts. It has no runtime dependencies and no build step.

- **Commands** are `.md` files: structured prompts that start a workflow.
- **Agents** are `.md` files: a specialist definition with its tools and model.
- **Skills** are directories with a `SKILL.md`.
- **Hooks** are `.js` scripts wired to Claude Code events in `hooks.json`.
- **The routing index** (`forgebee/INDEX.md`) is generated from the frontmatter of all of the above.

It tests itself: `npm run check` runs the index, reference, agent-contract, hook, frontmatter, shared-block, drift, leak, and version checks, 39 eval scenarios, and the OpenCode install test. `npm run eval:golden` runs static checks on the golden tasks and makes no model call. `npm run eval:golden -- --live` feeds each planted defect and its clean twin to a review skill, then a judge scores the review. `-- --canary` runs a fingerprint that shows when a model changes behind the same id. Both need `claude` on PATH and exit 2 when it is missing. See `forgebee/eval/golden/README.md`.

<details>
<summary><strong>What ForgeBee writes in your project</strong></summary>

```
your-project/
├── CLAUDE.md                          # Project memory
├── TASKS.md                           # Task tracking
├── docs/
│   ├── pm/                            # Project state and dashboards
│   ├── planning/                      # Specs, briefs, requirements, decision logs
│   ├── learnings/                     # Code learnings (commit these)
│   └── marketing/                     # Growth OS outputs
└── .claude/
    ├── sessions/                      # Session snapshots
    ├── session-cache/                 # Triage result and session state
    ├── audit/                         # Governance audit trail (JSONL)
    └── learnings/                     # Pending instincts

~/.claude/forgebee-learning/           # Instincts (global, isolated per project)
```

</details>

---

## Other Harnesses

The skills, agents, and commands are portable. **The hooks are Claude Code only**, so the guardrails, orchestrator mode, and the learning loop do not run elsewhere.

| Capability | Claude Code | Codex / Cursor / Gemini | OpenCode / OpenClaw |
|:-----------|:-----------:|:-----------------------:|:-------------------:|
| Skills, agents, commands | ✅ | ✅ (manifest) | ✅ (installer) |
| Hooks: guards, routing, orchestrator mode | ✅ | ❌ | ❌ |
| Audit trail | ✅ | ❌ | ❌ |
| Continuous learning | ✅ | ❌ | ❌ |

<details>
<summary><strong>OpenCode</strong></summary>

```bash
# Global install (default target: ~/.config/opencode)
node ForgeBee/opencode/install-opencode.js

# Project install
node ForgeBee/opencode/install-opencode.js ./.opencode
```

- Each skill goes to `skills/forgebee-<name>/` with the whole skill directory.
- Each agent goes to `agents/forgebee-<name>.md` with `mode: subagent`. The `tools:` list becomes a `permission:` map.
- `orchestrator` and `direct` are skipped. They need Claude Code hooks.
- Each command goes to `commands/<name>.md`. Only `description`, `agent`, and `subtask` stay.
- The `forgebee/` tree (without `eval/`) goes to `<target>/forgebee/`. `${CLAUDE_PLUGIN_ROOT}` becomes that absolute path.
- `forgebee:<name>` references become `forgebee-<name>`.
- The installer writes `forgebee/.opencode-install.json`. A reinstall deletes only the paths in that file.

**Existing files.** The installer keeps your own files. If a skill, agent, or command already exists at the target, it skips that file and lists it in the summary.

**Rules.** The installer does not edit `opencode.json`. Add this entry yourself, with the absolute path the installer prints:

```json
{
  "instructions": ["/absolute/path/to/opencode/forgebee/rules/common/general.md"]
}
```

Add `rules/php/conventions.md`, `rules/python/conventions.md`, or `rules/typescript/conventions.md` for your stack. OpenCode reads `CLAUDE.md` when no `AGENTS.md` exists.

**Models.** The installer drops `model:` from agents, because Claude aliases such as `opus` are not valid in OpenCode. To pin a model, add `model: provider/model-id` to the agent file.

</details>

<details>
<summary><strong>OpenClaw</strong></summary>

```bash
git clone git@github.com:forbee-dev/ForgeBee.git
node ForgeBee/openclaw/install-openclaw.js
```

Each agent becomes `forgebee-<agent-name>/SKILL.md` and each command becomes `forgebee-cmd-<command-name>/SKILL.md` in `~/.openclaw/workspace/skills/`. OpenClaw selects the model through its own config.

OpenClaw does not get `templates/` or `rules/`, and `${CLAUDE_PLUGIN_ROOT}` paths stay unresolved. `/team` and `/workflow` need the handoff file (and the orchestrator rules): paste `forgebee/templates/implementer-handoff.md` into the prompt by hand.

</details>

---

## Contributing

ForgeBee is Markdown surfaces and Node.js scripts. See **[CONTRIBUTING.md](./CONTRIBUTING.md)** for the surface contracts and **[ARCHITECTURE.md](./ARCHITECTURE.md)** for how the pieces fit together.

1. Fork the repo.
2. Add your command (`forgebee/commands/`), agent (`forgebee/agents/`), or skill (`forgebee/skills/<name>/SKILL.md`). Follow the contract in CONTRIBUTING.md.
3. Run `node scripts/build-index.js` to regenerate the routing index.
4. Run `npm run check`. CI gates the PR on it.
5. If you added or removed a surface, update the counts in the manifests and READMEs.
6. Open a PR.

Release notes are in [`CHANGELOG.md`](./CHANGELOG.md).

---

## License

[MIT](LICENSE) &mdash; use it however you want.

<p align="center">
  <sub>Built by <a href="https://github.com/forbee-dev">Forbee Dev</a></sub>
</p>

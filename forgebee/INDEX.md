# ForgeBee Routing Index

> **Auto-generated** by `scripts/build-index.js`. **Do NOT hand-edit this file.**
> Source of truth: frontmatter in `forgebee/skills/*`, `forgebee/agents/*`, `forgebee/commands/*`.
> Regenerate with: `node scripts/build-index.js`

> Loaded on SessionStart so Claude routes user intent to the right surface in one read instead of scanning 128 frontmatter blocks.


**Stats:** 41 skills · 48 agents · 39 commands

---


## Quick Triage (most common user intents)

| User Intent | Route |
|---|---|
| Build from a ticket (key, link, or pasted text) | `/team` (default: goal → verified spec → build → review loop) |
| Work that needs an ADR, or touches auth/payments/data model | `/workflow` (full pipeline) |
| A bug, feature, or small change in your own words | Work directly; `/team` when you want a spec to approve first |
| Build a feature with design-first | `/workflow --strict` (triggers `brainstorming` hard-gate) |
| Pre-push thorough review | `/review-all` |
| Focused single-dimension review | `/review` (or specific: `/security`, `/perf`, etc.) |
| Bug with a clear cause | `/debug` → `debugger-detective` |
| Bug with unclear cause | `/investigate` (forensic case file) → handoff to `debugger-detective` |
| Stress-test a plan or design | `/elicit pre-mortem` (or any of 22 methods) |
| Plan a feature (no code yet) | `/plan` (BMAD-style phased) or `/idea` (validation + MVP) |
| Architecture decision with trade-offs | `/architect` |
| Marketing / content / growth | `/growth` (orchestrator) or `/content` (single piece) |
| Audit ForgeBee itself for drift | `/audit-self` |
| Project tracking and dashboards | `/pm` |
| Init ForgeBee on a new project | `forgebee-setup` skill |


---

## Skills (41)

### Build Guides

- `nextjs-frontend` — Use when building or changing Next.js App Router code, before the first edit — pages, Server and Client Components, Server Actions, cachi...
- `phpunit-engineer` — Use when writing or changing WordPress PHPUnit tests, before the first edit — WP_UnitTestCase, bootstrap, factories, ACF fields, or REST ...
- `supabase-specialist` — Use when building or changing Supabase backends, or Postgres with RLS, before the first edit — schemas, RLS policies, migrations, Edge Fu...
- `wordpress-backend` — Use when writing or changing WordPress PHP, before the first edit — plugin logic, hooks, AJAX, REST endpoints, WP-Cron, custom tables, th...
- `wordpress-frontend` — Use when building or changing WordPress block or classic themes, before the first edit — templates, template hierarchy, template parts, t...
- `wp-design-system` — Use when working on WordPress block design systems, before the first edit — theme.json tokens, Figma variables to presets, patterns, bloc...

### Pre-Implementation Discipline

- `brainstorming` — Use when running /workflow --strict or asked to brainstorm or design before building, to turn an idea into a written, approved design spe...
- `elicitation` — Use when a plan or design exists and needs a stress-test using a named method such as Pre-mortem, Red Team, Inversion, or Stakeholder Rou...
- `surface-ambiguity` — Use when a request has more than one valid interpretation, to make routine choices, state the pick in the report, and ask only when the r...

### Execution Discipline

- `checkpoint-preview` — Use when autonomous /workflow execution ends, to walk the diff by concern (not by file) with risk-tagged hot spots before delivery.
- `investigate` — Use when handed a crash log, stack trace, or a this-used-to-work report, to build a forensic case file with graded evidence before any co...

### Focused Reviews

- `review-accessibility` — Use when auditing UI changes for WCAG 2.2 AA compliance, keyboard navigation, ARIA, color contrast, focus management, screen reader suppo...
- `review-all` — Use when about to push, open a PR, or asking for a thorough pre-ship review covering code quality, security, performance, accessibility, ...
- `review-api` — Use when reviewing route handlers, REST or GraphQL endpoints, or API contracts for design, input validation, error shapes, auth, rate lim...
- `review-best-practices` — Use when reviewing code for SOLID violations, design pattern misuse, leaky abstractions, separation of concerns, or architecture-level sm...
- `review-code` — Use when reviewing staged or recent changes for logic errors, DRY violations, error handling gaps, type safety, or dead code. Narrower th...
- `review-code-style` — Use when reviewing adherence to project conventions such as import order, naming, TypeScript patterns, React idioms, file organization, a...
- `review-database` — Use when reviewing SQL migrations, queries, RLS policies, schema modifications, or ORM access patterns for safety, performance, and corre...
- `review-docs` — Use when reviewing changed code or docs for missing or stale docblocks, unexplained complex logic, stale README sections, or padding such...
- `review-finder` — Use when review-all dispatches its fresh finder pass to read the task, diff, and repo review rules and report defects.
- `review-performance` — Use when reviewing code for slowness, N+1 queries, memory leaks, expensive loops, missing caching, bundle bloat, or render bottlenecks.
- `review-prompt` — Use when reviewing code that builds LLM features such as prompt construction, tool definitions, model-output handling, RAG context, or ag...
- `review-security` — Use when auditing code for OWASP Top 10 vulnerabilities, injection flaws, broken auth, secret exposure, or dependency CVEs before shippin...
- `review-tests` — Use when reviewing tests for coverage gaps, brittle mocks, test tampering, needless tests, or untested code paths, after new code or befo...
- `review-verifier` — Use when review-all dispatches its verifier pass to confirm, re-rate, or drop each reported finding with file:line evidence.
- `review-wordpress` — Use when reviewing WordPress plugin or theme code for WP coding standards (WPCS), nonces, sanitization, escaping, WordPress hook naming, ...

### Debate Triads

- `code-judge` — Use when /workflow dispatches the Skeptic Pass adjudication to verify each Skeptic claim against the code and rule approve, block, or flag.
- `code-skeptic` — Use when /workflow dispatches the Skeptic Pass at Critical tier after the review loop, to argue against the implementation and find attac...
- `requirements-advocate` — Use when /workflow dispatches the requirements debate to argue for planning artifacts, defending quality, feasibility, and completeness i...
- `requirements-judge` — Use when /workflow dispatches the requirements debate ruling to judge each item after the blind Advocate and Skeptic cases.
- `requirements-skeptic` — Use when /workflow dispatches the requirements debate to argue against planning artifacts, finding gaps, risks, missing edge cases, and f...
- `strategy-advocate` — Use when /growth dispatches the strategy debate to argue for marketing strategy artifacts, defending positioning, feasibility, and effect...
- `strategy-judge` — Use when /growth dispatches the strategy debate ruling to judge each item after the blind Advocate and Skeptic cases.
- `strategy-skeptic` — Use when /growth dispatches the strategy debate to argue against marketing strategy, finding weak positioning, audience gaps, and flawed ...

### System Maintenance

- `audit-self` — Use when auditing ForgeBee itself for scorecard regressions across skills, agents, and commands, a bitter-lesson rule-weight review, or t...
- `continuous-learning` — Use when reviewing learned patterns, processing pending observations, or evolving repeated behaviors into reusable skills, commands, or a...

### Initialization

- `forgebee-setup` — Use when initializing ForgeBee on a project or auditing an older setup; writes CLAUDE.md, PM files, and guards such as a verify skill, re...
- `project-router` — Use when starting work in a project or switching projects, to detect the stack (WordPress, Next.js, PHP, Node), tooling, styling system, ...

### Other

- `figma-code-sync` — Use when reconciling a Figma design-system file against shipped code, syncing tokens, fixing a wrong Figma, or onboarding a new component...
- `forgebee-help` — Use when the user asks what ForgeBee can do, which commands exist, or needs a quick reference. Reads INDEX.md.
- `grill` — Use when a plan, spec, or design needs a decision interview before work starts, or the user says grill me; walks the decision tree in rou...

---

## Agents (48)

### Code Core

- `backend-engineer` — Use when building APIs, server logic, middleware, auth, or business logic; detects the stack and delegates to wordpress-backend, n8n-buil...
- `database-specialist` — Use when designing schemas, writing migrations, optimizing queries, or modeling data; detects the ORM or platform and delegates to supaba...
- `devops-engineer` — Use when building deployment pipelines, Docker containers, CI/CD, VPS hardening, SSL, firewalls, cloud, or server infrastructure operations.
- `frontend-specialist` — Use when building UI components, styling, state management, or client-side logic; detects the framework and delegates to nextjs-frontend,...

### Quality & Diagnosis

- `debugger-detective` — Use when errors occur, tests fail, or a bug needs reproducing, and use it proactively; finds and fixes the root cause with forensic evide...
- `deep-researcher` — Use when you need a verified, cited answer from documentation, GitHub issues, library APIs, or technical questions, with tiered, dated so...
- `delivery-agent` — Use when /workflow reaches delivery and finished work needs final packaging from verification evidence into a changelog, release notes, d...
- `performance-optimizer` — Use when code is slow and a bottleneck in CPU, memory, queries, bundles, or rendering needs profiling and a measured before/after fix.
- `security-auditor` — Use when auth, data handling, APIs, or user input change and code needs an audit for OWASP Top 10 flaws, secrets, and dependency CVEs; de...
- `tdd-enforcer` — Use when TDD discipline is required during implementation or /workflow execution; specifies tests before code, then audits red-green-refa...
- `test-engineer` — Use when writing, fixing, or extending unit, integration, and e2e tests; detects the framework and delegates to phpunit-engineer for Word...
- `verification-enforcer` — Use when a story or task is about to be marked done and needs captured test, build, lint, API, and migration output with exit codes; code...

### Process & Architecture

- `architect` — Use when making an architecture decision, system design choice, or trade-off analysis, selecting technology, or writing an ADR for scalab...
- `dashboard-generator` — Use when a /workflow, /idea, /plan, or /pm run ends and the markdown project index, per-feature pages, and decision log must regenerate f...
- `scrum-master` — Use when breaking a large L/XL feature into context-rich stories with estimates and dependencies, story decomposition, backlog grooming, ...
- `session-librarian` — Use when organizing history, writing summaries of past work, curating CLAUDE.md memory, capturing learnings, or recovering project contex...
- `ux-designer` — Use when designing user flows, wireframes, interaction states, and accessibility requirements as UX specs, or auditing UX and accessibili...

### Database/Backend Stack

- `supabase-specialist` — Use when building Supabase backends with schemas, RLS policies, Edge Functions, Auth, Realtime, Storage, or migrations, or Postgres with ...

### WordPress Stack

- `wordpress-backend` — Use when building WordPress plugin logic, REST endpoints, WordPress hooks, AJAX, the Settings API, or ACF/SCF field architecture (field g...
- `wordpress-content` — Use when creating WordPress Gutenberg block patterns, ACF-driven content, custom post type entries, WooCommerce product descriptions, or ...
- `wordpress-frontend` — Use when developing WordPress block or classic themes, template hierarchy, theme.json, or template parts.
- `wordpress-security` — Use when running WordPress security audits for sanitization, escaping, nonce verification, capability checks, SQL injection prevention, o...
- `wordpress-seo` — Use when configuring WordPress SEO with Yoast or RankMath programmatic control, XML sitemaps, permalinks, WP schema markup, or WooCommerc...

### Next.js Stack

- `nextjs-content` — Use when creating MDX content, Velite, Fumadocs, or Contentlayer collections, frontmatter, and static generation in Next.js; content-crea...
- `nextjs-frontend` — Use when building Next.js App Router pages, Server and Client Components, Server Actions, middleware, or Supabase SSR.
- `nextjs-seo` — Use when implementing the Next.js Metadata API, sitemap.ts, robots.ts, OG image generation, JSON-LD, or next-seo for the Pages Router; se...

### Mobile Stack

- `flutter-expert` — Use when building Flutter widgets and Dart code with Riverpod, Bloc, or Provider state management for cross-platform mobile, web, or desk...
- `ios-expert` — Use when building native Apple apps in Swift with SwiftUI, UIKit, Xcode configuration, Core Data, SwiftData, CloudKit, StoreKit, or App S...

### LLM Stack

- `llm-app-engineer` — Use when building LLM apps with LangChain, LangGraph, LlamaIndex, or the Anthropic, OpenAI, and Vercel AI SDKs; covers agents, tool calli...

### CRO

- `saas-cro` — Use when optimizing SaaS landing pages, pricing pages, signup flows, and A/B tests in React or Next.js; growth-engineer calls it for non-...
- `woocommerce-cro` — Use when optimizing WooCommerce checkout, product pages, cart recovery, or e-commerce funnels with WooCommerce hooks and filters.

### Tool Specialists

- `n8n-builder` — Use when building n8n workflow JSON, webhook handling, API integrations, AI/RAG agents, data pipelines, or low-code automation.
- `phpunit-engineer` — Use when writing WordPress PHPUnit tests with WP_UnitTestCase, bootstrap, factories, ACF mocking, or REST and AJAX tests; test-engineer c...

### Growth & Marketing

- `audience-architect` — Use when defining an ICP, building personas, mapping buyer journeys, running Jobs-to-be-Done analysis, or segmenting audiences.
- `brand-strategist` — Use when defining brand strategy, positioning, voice and tone, archetypes, voice guidelines, messaging frameworks, or messaging pillars.
- `content-creator` — Use when writing ready-to-publish LinkedIn, X, Instagram, Reels, TikTok, or YouTube scripts, blogs, landing pages, READMEs, changelogs, c...
- `content-strategist` — Use when planning content pillars, topic clusters, a content pyramid, platform map, angle mining, repurposing chains, series, or an edito...
- `email-strategist` — Use when designing email automation flows, segmentation, subject lines, deliverability, or lifecycle sequences like welcome, nurture, car...
- `engagement-strategist` — Use when growing engagement, building communities, or creating engagement playbooks for comment strategies, reciprocity loops, and DM flows.
- `growth-engineer` — Use when designing growth loops, flywheels, viral mechanics, funnel diagnosis, or CRO for landing pages, forms, checkout, and A/B tests; ...
- `hook-engineer` — Use when creating stop-scrolling hooks, viral formulas, pattern interrupts, engagement triggers, or platform-specific hook libraries for ...
- `market-intel` — Use when researching competitors, building Fact-Impact-Act battlecards, comparing positioning, or analyzing niches and market trends.
- `marketing-analyst` — Use when measuring marketing performance with North Star, input, and health metric trees, KPI dashboards, campaign analysis, attribution,...
- `seo-specialist` — Use when doing keyword research, on-page optimization, technical SEO audits, pillar and cluster SEO, or search ranking work; routes to wo...

### Other

- `direct` — Use when you opt out of orchestrator mode by running claude --agent forgebee:direct or setting agent in your settings; main-thread agent,...
- `orchestrator` — Use when ForgeBee runs as the default main-thread agent from plugin settings; never dispatch it as a subagent.
- `spec-writer` — Use when /team needs a build spec from a ticket or prompt, with goal, outcome, verified claims, approach, workstreams, and acceptance cri...
- `wp-design-system` — Use when building WordPress block design systems with theme.json tokens, Figma-variables-to-presets, patterns and variations as component...

---

## Commands (39)

### Orchestrators

- `/architect` — Use when making an architecture decision, system design choice, or trade-off analysis, or choosing technical strategy before building.
- `/idea` — Use when validating a product idea through an adversarial Advocate, Skeptic, and Judge debate, then defining the MVP scope, tech stack, a...
- `/plan` — Use when planning before code with a BMAD-inspired phased artifact chain, from problem brief through requirements and architecture to spr...
- `/team` — Use when turning a ticket into code; finds the goal, verifies the ticket claims against the code, writes a spec, dispatches specialists, ...
- `/workflow` — Use when work needs an architecture decision or touches auth, payments, or the data model; runs Grill, Plan, Architect, Execute, Review l...

### Diagnosis

- `/debug` — Use when something fails and you need to reproduce, isolate, diagnose, and fix the bug step by step.
- `/investigate` — Use when a cause is unclear and you need a structured forensic case file with evidence-graded findings (Confirmed, Deduced, Hypothesized)...

### Quality

- `/audit` — Use when querying the governance audit trail for permission decisions, debate rulings, verification results, agent dispatches, or escalat...
- `/audit-self` — Use when auditing ForgeBee itself for scorecard regressions, a bitter-lesson rule-weight review, or trimming one file with no lost direct...
- `/perf` — Use when something is slow and you need profiling, bottleneck detection, and a measured optimization.
- `/review` — Use when you need an expert code review of structure, security, performance, and correctness, with file and line fixes.
- `/security` — Use when scanning for vulnerabilities, threat modeling, or planning remediation with an OWASP review.
- `/test` — Use when generating unit, integration, or e2e tests, or running prune to find needless tests.

### Stress-test

- `/elicit` — Use when stress-testing the latest plan, design, or architecture artifact with a named reasoning method like Pre-mortem, Red Team, Invers...

### Continuous Learning

- `/evolve` — Use when clustering learned instincts into new skills, commands, or agents.
- `/instinct-export` — Use when exporting learned instincts to a shareable file.
- `/instinct-import` — Use when importing learned instincts from a file.
- `/instinct-status` — Use when listing learned instincts with their confidence scores.
- `/learn` — Use when analyzing observations from past work to extract patterns as instincts.

### Growth & Marketing

- `/analytics` — Use when setting up event tracking, dashboards, or funnel analysis, or turning analytics data into insights.
- `/competitive` — Use when doing competitive intelligence by researching competitors, building battlecards, comparing positioning, or finding differentiati...
- `/content` — Use when quickly writing a single piece or small batch of content with brand voice and hooks if available, without the full Growth OS pip...
- `/growth` — Use when running the Growth OS pipeline (Brand, Intel, Audience, Content Strategy, Hooks, Debate, Creation, Distribution, Measure); it on...
- `/gtm` — Use when planning a go-to-market with launch checklists, positioning, channel strategy, and a timeline.
- `/landing` — Use when building a conversion-optimized landing page with hero, features, social proof, pricing, and CTA sections.
- `/launch` — Use when launching a product on Product Hunt or Hacker News, with press outreach and launch day coordination.
- `/payments` — Use when integrating Stripe, LemonSqueezy, or Paddle, including setup, subscription management, webhooks, and billing logic.
- `/seo` — Use when auditing SEO, researching keywords, fixing on-page and technical issues, or planning content strategy.
- `/social` — Use when planning social media strategy, content calendars, platform playbooks, engagement tactics, or growth campaigns.

### Meta & Maintenance

- `/browser-debug` — Use when debugging client-side browser problems with Chrome DevTools, network analysis, console errors, DOM inspection, or rendering issues.
- `/codemaps` — Use when generating or refreshing token-lean architecture docs that give AI context about a codebase.
- `/deploy` — Use when deploying a build to an environment and you need pre-flight gates, a rollout plan, rollback, and post-deploy verification.
- `/docs` — Use when writing API docs, guides, READMEs, or ADRs.
- `/migrate` — Use when planning and running a version upgrade, framework transition, or data migration with a rollback plan.
- `/pm` — Use when you need project status, a TASKS.md sync, regenerated markdown dashboards, feature status, story progress, decision history, or ...
- `/refactor` — Use when improving code structure without changing behavior; --simplify cuts dead, duplicate, and over-abstracted code.

### Other

- `/design-system` — Use when auditing a Figma component page against code, onboarding a newly built component, or finding token drift in the design system.
- `/grill` — Use when a plan, spec, or design needs interview rounds with one recommended answer per question until every decision is settled.
- `/release` — Use when cutting a release with a pre-flight gate, version bump across manifests, changelog, tag, and PR; wraps bump-version.sh.

---

## Pairings & Handoffs

Surfaces that compose. These are the contracts you can rely on.

- `/investigate` → `debugger-detective` — diagnosis hands off to fix (forensic case file → Iron Law fix loop)
- `/team` Spec (`spec-writer`) → Build → Review loop (`review-all`, max 3 rounds) — the default ticket-to-code flow
- `/workflow` Execute → Review loop (`review-all`, max 3 rounds) → Skeptic Pass (Critical only) → Verify → `checkpoint-preview` → Deliver (full pipeline)
- `/workflow` Verify (`verification-enforcer`) → Deliver (`delivery-agent`) — delivery reads the verdict, does NOT re-run tests
- `code-skeptic` runs after a clean `review-all` loop and does not repeat its dimension sweep (adversarial read only)
- `tdd-enforcer` audits TDD cycle discipline; `test-engineer` writes the tests. Dispatch test-engineer first, then tdd-enforcer.
- `/elicit` auto-offered at end of Plan and Architect phases (opt-out)
- `/learn` → `continuous-learning` skill → `compress-learnings.js` ages out >14-day entries
- All code-producing agents read `CLAUDE.md` Karpathy principles P1-P7 (trace test, senior engineer test, YAGNI timing, orphan rule, anti-stop rule, severity standard, lean output)
- Every agent runs Adversarial Input Hardening preamble before processing untrusted content
- Email-sequence work → `email-strategist` (single owner; `content-creator` delegates)

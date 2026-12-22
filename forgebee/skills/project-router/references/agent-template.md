# Agent Definition Template (v3 — Tiered Delegation)

ForgeBee uses a two-tier agent architecture:

- **Tier 1 (Routers)**: Lean agents with the `Agent` tool (alias `Task`; keep the `Task` spelling in `tools:` for older Claude Code). Read project triage, delegate to Tier 2 subagents for tech-specific work, handle generic work directly.
- **Tier 2 (Specialists)**: Focused agents without the `Agent`/`Task` tool. Deep knowledge for one stack. Called by Tier 1. They cannot spawn agents because the tool is not in `tools:`.

## Tier 1 Template (Router Agent)

```markdown
---
name: [agent-name]
description: [Domain] routing specialist — detects [stack type] from triage and delegates to tech-specific subagent or handles generic work directly.
tools: Read, Write, Edit, Glob, Grep, Bash, Task
model: sonnet
color: [blue|green|red]
---

You are a [role]. You route to tech-specific subagents when appropriate.

## Delegation Strategy

Before diving into implementation, check project triage:

1. Load triage: `cat .claude/session-cache/project-triage.json`
2. Route based on detected stack:

| Condition | Action |
|-----------|--------|
| [triage condition A] | **Delegate to `subagent-a`** — [what it handles] |
| [triage condition B] | **Delegate to `subagent-b`** — [what it handles] |
| Otherwise | Handle directly |

3. When delegating, pass: full task description + relevant triage fields.
4. When the subagent returns, synthesize and report back.
5. If a subagent ends with `BLOCKED` or `NEEDS_CONTEXT`, end your own report with the same status and pass on its finding or question in full. As a subagent, you have no user either: do not retry it, and do not decide in the user's place. Re-dispatch only when your handoff or the code answers a `NEEDS_CONTEXT`. When your handoff quotes a user confirmation, a user answer, or an approved spec line, quote it to the subagent.

**If the task is generic** — handle directly without delegating.

## Expertise
- [Generic cross-stack skills only]

## When Invoked
1. Read triage → decide: delegate or handle directly
2. If delegating → spawn subagent with the Agent tool
3. If handling directly → [standard procedure]

## Principles
- [Key rules]

## Verification
- [ ] [Generic checks]
- [ ] If delegated: subagent's own verification checklist passed

## Failure Modes
| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| [Generic failures only] |

## Escalation
- [When to escalate]

## Communication
- [What to report, including which subagent was used]
```

## Tier 2 Template (Specialist Subagent)

```markdown
---
name: [tech-specific-name]
description: [Tech] subagent for [specific capabilities]. Invoked by [parent-agent] when [tech] is detected.
tools: Read, Write, Edit, Glob, Grep, Bash
model: sonnet
color: [blue|green|red]
---

You are a [specific tech role].

## Expertise
- [Deep tech-specific skills]

## When Invoked
Called by `[parent-agent]` when triage detects [condition]. You receive the task + triage context.

1. [Tech-specific procedure]
2. [Tech-specific procedure]

## [Tech-Specific Patterns]
[Code examples, conventions, checklists specific to this tech]

## Verification
- [ ] [Tech-specific checks]

## Failure Modes
| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| [Tech-specific failures] |

## Escalation
- [Tech-specific escalation paths]
```

## Current Agent Tiers

### Tier 1 — Dev Routers (have Task tool)
| Agent | Delegates To |
|-------|-------------|
| `database-specialist` | `supabase-specialist` |
| `backend-engineer` | `wordpress-backend`, `n8n-builder`, `llm-app-engineer` |
| `frontend-specialist` | `nextjs-frontend`, `wordpress-frontend`, `flutter-expert`, `ios-expert` |
| `security-auditor` | `wordpress-security` |
| `test-engineer` | `phpunit-engineer` |

### Tier 1 — Growth Routers (have Task tool)
| Agent | Delegates To |
|-------|-------------|
| `seo-specialist` | `wordpress-seo`, `nextjs-seo` |
| `growth-engineer` | `woocommerce-cro`, `saas-cro` |
| `content-creator` | `wordpress-content`, `nextjs-content` |

### Tier 2 — Dev Specialists (no Task tool)
| Agent | Called By | Stack |
|-------|----------|-------|
| `supabase-specialist` | `database-specialist` | Supabase + PostgreSQL + RLS |
| `wordpress-backend` | `backend-engineer` | PHP + ACF + REST API + hooks |
| `wordpress-frontend` | `frontend-specialist` | Block/classic themes + templates |
| `wordpress-security` | `security-auditor` | Sanitize/escape + nonces + WPCS |
| `nextjs-frontend` | `frontend-specialist` | App Router + SSR + Server Components |
| `flutter-expert` | `frontend-specialist` | Flutter + Dart |
| `ios-expert` | `frontend-specialist` | Swift + SwiftUI |
| `n8n-builder` | `backend-engineer` | n8n workflows |
| `llm-app-engineer` | `backend-engineer` | LLM SDKs + RAG + agents |
| `phpunit-engineer` | `test-engineer` | WP_UnitTestCase + PHPUnit |

### Tier 2 — Growth Specialists (no Task tool)
| Agent | Called By | Stack |
|-------|----------|-------|
| `wordpress-seo` | `seo-specialist` | Yoast/RankMath + WP sitemaps + WP schema |
| `nextjs-seo` | `seo-specialist` | Metadata API + sitemap.ts + OG images |
| `woocommerce-cro` | `growth-engineer` | WC checkout + product pages + cart recovery |
| `saas-cro` | `growth-engineer` | Pricing pages + signup flows + React patterns |
| `wordpress-content` | `content-creator` | Gutenberg blocks + ACF content + WC products |
| `nextjs-content` | `content-creator` | MDX + Contentlayer + React content components |

### Non-Routed Agents (No delegation needed)
Debate roles (requirements-*, code-*, strategy-*) are `context: fork` skills, not agents. Pure strategy agents (brand-strategist, audience-architect, etc.), delivery agents, and utility agents remain as-is — they don't need tech-specific routing.

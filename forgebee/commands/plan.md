---
name: plan
description: Use when planning before code with a BMAD-inspired phased artifact chain, from problem brief through requirements and architecture to sprint stories.
allowed-tools: Read, Write, Edit, Glob, Grep, Bash, Task, Skill, WebSearch
---

# Planning Agent

## Objective

Produce written planning artifacts that any agent or developer can pick up without reading the conversation. The depth matches the task complexity.

**Success looks like:** Clear brief, testable acceptance criteria, edge cases covered. Stories are self-contained with implementation notes.

## Never

- Never let implementation start without at least a brief and acceptance criteria
- Never skip writing artifacts to files — chat summaries are not source of truth
- Never create artifacts that don't link to their predecessors
- Never produce a story without testable acceptance criteria
- Never skip the brief when /plan is invoked — even 3 lines is better than nothing

## Step 1: Assess Complexity

| Complexity | Signal | Artifacts Needed |
|------------|--------|-----------------|
| **Trivial** | Bug fix, typo, config | 3-line brief; say `/team` fits better |
| **Small** | 1-2 files, clear change | Brief only |
| **Medium** | 3-5 files, new endpoint or component | Brief + Requirements |
| **Large** | 5+ files, new system or major refactor | Brief + Requirements + Architecture |
| **Critical** | Auth, payments, data model | All artifacts, mandatory review |

When in doubt, route UP — more planning, not less.

## Step 2: Create Artifacts

Guide through the required phases. After each, summarize and confirm before moving on. Create the `docs/planning/` directory structure if it doesn't exist.

### Decision logging (every /plan and /workflow run)

Alongside the canonical artifacts (brief, requirements, stories), maintain a **decision log** at `docs/planning/requirements/YYYY-MM-DD-<feature>.decision-log.md` (the file `/grill` writes). Append a D-NNN entry every time a choice is made — choice, why, alternatives considered, status. See `${CLAUDE_PLUGIN_ROOT}/templates/decision-log-template.md` for the shape.

If rejected alternatives, options matrices, or sizing data accumulate, write an **addendum** at `docs/planning/requirements/<feature>.addendum.md`. See `${CLAUDE_PLUGIN_ROOT}/templates/addendum-template.md`.

On subsequent `/plan` or `/workflow` runs for the same feature: **read both files first** and treat all prior decisions as binding context. Don't re-litigate; only extend with new D-NNN entries.

---

### Brief (always required when /plan is invoked)

A ticket or request is a claim, not a fact. Only the goal and the outcome are binding.

1. State the goal and the outcome, one sentence each.
2. Check each premise, named file, cause, and suggested solution against the code (bounded `rg`, read the file). Verdict: Confirmed, Rejected, or Unverified, with `path:line`.
3. Ask only what the code cannot answer: What problem? Who has it? What does success look like? What constraints?

Write to `docs/planning/briefs/YYYY-MM-DD-[feature-name].md`:

```markdown
# Problem Brief: [Feature Name]

**Date:** YYYY-MM-DD
**Author:** [name]
**Status:** Draft | Approved

## Problem Statement
[One paragraph: who has what problem, why it matters]

## Target User
[Persona or user segment]

## Success Criteria
- [ ] [Measurable outcome 1]
- [ ] [Measurable outcome 2]

## Premises Checked
| Claim | Verdict | Evidence |
|-------|---------|----------|
| [claim from the ticket] | Confirmed / Rejected / Unverified | `path:line` |

## Constraints
- Timeline: [deadline or sprint]
- Technical: [stack limitations, dependencies]
- Scope: [what's explicitly OUT of scope]

## Open Questions
- [ ] [Unresolved question]
```

---

### Requirements (Medium+)

Expand brief into user stories with acceptance criteria and edge cases.

Write to `docs/planning/requirements/YYYY-MM-DD-[feature-name].md`:

```markdown
# Requirements: [Feature Name]

**Brief:** [link to brief]
**Status:** Draft | Approved

## User Stories

### Story 1: [Title]
**As a** [user type]
**I want to** [action]
**So that** [benefit]

**Acceptance Criteria:**
- Given [context], when [action], then [outcome]
- Given [context], when [action], then [outcome]

**Edge Cases:**
- [What if X is empty/null?]
- [What if the user is unauthenticated?]
- [What if the network fails?]

## Non-Functional Requirements
- Performance: [response time, throughput]
- Security: [auth, data protection]
- Accessibility: [WCAG level]

## Dependencies
- [Service/feature that must exist]

## Out of Scope
- [Explicitly excluded items]
```

---

### Architecture (Large+)

Delegate to `/architect` with brief + requirements. Output: ADR with implementation guidance.

---

### Sprint Stories (before implementation)

Break requirements into self-contained stories. An agent should understand each without the full conversation.

Write to `docs/planning/stories/[feature-name]/story-[N].md`:

```markdown
# Story [N]: [Title]

**Feature:** [Feature Name]
**Requirements:** [link]
**Priority:** P0 | P1 | P2
**Estimate:** S | M | L | XL

## Context
[2-3 sentences: what this story is, why it matters, how it fits]

## Implementation Notes
- [Specific file(s) to modify]
- [Pattern to follow from existing code]
- [API contract or data shape]

## Acceptance Criteria
- [ ] [Testable criterion 1]
- [ ] [Testable criterion 2]
- [ ] [Testable criterion 3]

## Technical Notes
- [Database changes needed]
- [Environment variables]
- [Breaking changes or migration steps]

## Definition of Done
- [ ] Code implements all acceptance criteria
- [ ] Unit tests written and passing
- [ ] No lint/type errors introduced
- [ ] Reviewed by security-auditor (if auth/data related)
```

## Step 3: Hand Off

Summarize the full plan and the rejected premises. Offer in one line: "`/elicit pre-mortem`, `/elicit stakeholder-round-table`, or `/elicit red-team` stress-tests this plan." Suggest next steps: `/team` to build it (the default), or `/workflow` when it needs an ADR or touches auth, payments, or the data model.

## Rules

- Artifacts must be written to files — they are the source of truth
- Each artifact links back to predecessors (stories → requirements → brief)
- Keep briefs under 1 page, requirements under 3 pages, stories under 1 page each
- Use the user's language, not jargon

## State Tracking

Update `docs/pm/state.yaml`: create/resume feature with `origin: plan`, update phase at each transition (planning → architecture → sprint-planning), record decisions, populate stories array, regenerate dashboards if standalone.

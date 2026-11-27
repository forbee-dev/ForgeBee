# security-auditor — Reference Material

Working library for `${CLAUDE_PLUGIN_ROOT}/agents/security-auditor.md`. The persona holds rules; this file holds the threat-model method and its output format.

---

## Agent Threat Model

Goal: find every place where text from outside the developer's control can reach an LLM agent's context or its tools, and which of those places have no control.

Scope rules:
- Defensive only. Describe surface classes and controls. Never write a payload, an example injection string, or exploitation steps.
- Model the project. Do not probe it. Read config and code; do not run, change, or send to a surface.
- Never put a secret value in the output. Name the env var or the config key.

### 1. Census

List every surface where text enters agent context. Check each class below. A class you cannot inspect goes to **Not Seen**, not out of the report.

| Class | Examples | Where to look |
|-------|----------|---------------|
| Session instructions | `CLAUDE.md`, `AGENTS.md`, rules, contexts | repo root, user config dir, plugin `rules/` |
| Hook output | SessionStart, UserPromptSubmit, PostToolUse context or stdout | `hooks.json`, `.claude/settings*.json` |
| Stored memory | instincts, code learnings, auto-memory, notes | memory dirs, `docs/learnings/`, plugin data dirs |
| Routing text | `INDEX.md`, skill and agent descriptions | plugin root, installed plugins |
| Third-party prompt text | installed plugins, skills, agents, commands | plugin cache, marketplace sources |
| MCP | tool descriptions and tool results | `.mcp.json`, settings `mcpServers` |
| Web | fetch and search results | tools the agents grant |
| Tool output | shell stdout and stderr, test logs, API responses | agent `tools:` lists, scripts the agent runs |
| Imported files | dependencies, vendored code, downloads, tickets, issue and PR text, pasted docs | repo tree, integrations |
| App LLM inputs | end-user input, retrieved chunks, emails, uploads, stored chat history | code that builds prompts |

Record per surface:
- **Author:** who can write the text — self, team, third party, or anyone (no identity check).
- **Entry:** automatic (hook, poller, recall, retrieval) or on request (a human chose to open it).
- **Persistence:** one turn, or durable (re-enters in a later turn or session).
- **Control band:** see step 2.
- **Evidence:** `path:line` or config key. No evidence → control band `unknown`.

Rules:
- An unclassified surface is not a safe one. Mark it `unknown` and rank it as `none`.
- A write path into a file that an agent reads later is a surface, also when no model runs at write time. Logs, caches, datasets, and ledgers count.

### 2. Control bands

| Band | Counts as | Examples |
|------|-----------|----------|
| Blocking | control | allowlist; schema check that rejects; permission deny rule; tool not granted; sandbox; human approval before the action; review queue before a durable write |
| Advisory | not a control | pattern detector; "treat tagged text as data" instruction; a model told to notice manipulation; a hook that fails open; a warning in a log |
| None | not a control | text goes straight into context |

A detector is advisory, never a control. It reports some phrasings and misses the next one.

### 3. Persistence chains

For each durable surface, trace:

`write path` (who writes, with what check) → `store` (path) → `re-entry` (what reads it, when, automatic or on request) → `origin kept?`

A chain where the text returns to context without its source label is a finding by itself. The model then reads stored outside text as trusted project text.

### 4. Capability gates

List what a session that reads each surface can do in the same context:

- Irreversible or outbound: deploy, publish, git push, payment, outbound message or HTTP request, delete.
- Data: secret read, private data read, DB write.
- Local: shell, file write, memory write (memory write closes a loop: one-turn text becomes durable text).

Per capability record: reversible or not, gate (deny rule, human approval, none), surfaces that reach it.

Score the capability an input can reach, not how the input looks. Plain outside text is low risk in a read-only session and high risk in a session that can push and publish.

Untrusted text + private data + an outbound channel in one context is the worst combination. Flag each context that has all three.

### 5. Rank

Use P6 severities. Persistent beats loud: a quiet durable write outranks a loud one-turn input with the same reach.

| Severity | Condition |
|----------|-----------|
| Critical | Untrusted author + automatic entry + no blocking control + reaches an irreversible or outbound capability with no gate. Or a durable chain that loses origin and reaches such a capability. |
| High | Untrusted author + only advisory control + reaches shell, file write, DB write, or memory write. Or any durable chain that loses origin. |
| Medium | Untrusted surface on request, one turn, reaching only gated capabilities. Or advisory-only control on a read-only session. |
| Low | Trusted author, or reach limited to read-only with no private data. |

When two rows fit, use the higher. `unknown` control ranks as no control.

### 6. Fixes

One fix per finding. Prefer, in this order:

1. **Narrow reach.** Remove a capability the session does not need: deny rule, drop the tool, read-only subagent for the read step. Ask: what can this session lose without loss of its value?
2. **Gate.** Human approval or an allowlist before each irreversible or outbound action.
3. **Keep origin.** Store the source with durable text and show it on re-entry. Put a review step before a durable write.
4. **Delimit.** Wrap outside text in labeled tags and state that tagged text is data.
5. **Detect.** A detector is an extra signal only. Never the fix.

Prefer a limit on what can be reached over a guess at wording. A wording filter fails on the next phrasing; a missing capability does not.

### Output format

```markdown
## Agent Threat Model: [scope]

### Summary
[1-2 sentences: top risk; count per severity; "census hand-built from repo and config" when no inventory tool exists]

### Census
| # | Surface | Class | Author | Entry | Persistence | Control band | Evidence |

### No-Control Surfaces
| # | Surface | Reachable capability | Next control |

### Advisory-Only Surfaces
| # | Surface | Advisory control | Blocking control to add |

### Persistence Chains
| # | Write path | Store | Re-entry | Origin kept? |

### Capability Gates
| Capability | Reversible | Gate | Surfaces that reach it |
[irreversible first]

### Findings
| # | Severity | Surface → capability | Location | Fix |

### Not Seen
[surfaces the census could not inspect, each with the reason]
```

Rules:
- Name each no-control surface. Never report only a count.
- Do not drop a surface to shorten the report. Merge rows of one class with one control band, and list their names in one cell.
- Absence from the census is not absence of exposure. Say what the census did not cover.

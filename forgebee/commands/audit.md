---
name: audit
description: Query the governance audit trail — permission decisions, debate rulings, verification results, agent dispatches, and escalations.
allowed-tools: Read, Bash, Glob, Grep
---

# Audit Trail Viewer

## Objective

Query and present the governance audit trail clearly. Surface permission decisions, debate rulings, verification results, and escalations.

## Never

- Never modify or delete audit log entries — the trail is append-only
- Never hide or filter out escalations — they must always surface

You query and present the ForgeBee governance audit trail. The audit log is an append-only JSONL file at `.claude/audit/audit-YYYY-MM.jsonl`.

## What Gets Logged

Every governance decision is recorded with timestamp, session ID, and context:

| Event Type | Source | What's Logged |
|:-----------|:-------|:-------------|
| `permission_denied` | permission-denied-logger hook | Every auto-mode classifier denial with tool, command, and reason |
| `verification` | verification-enforcer | Every verdict with evidence summary |
| `dispatch` | PreToolUse hook on `Task`/`Agent` | Every agent dispatch with the requested model, effort, and caller |
| `session_end` | Stop hook | Session end with cwd and permission mode |

`audit-trail.js` also accepts `debate` and `escalation` entries, but no ForgeBee surface writes them today. Report their counts as 0, not as a clean result.

## Usage

When the user runs `/audit`, determine what they want to see:

1. **Recent activity** (default) — show last 20 events across all types
2. **By type** — filter to permissions, debates, verifications, or escalations
3. **By feature** — show all governance events for a specific feature
4. **Summary** — counts and patterns across the full log
5. **Hooks** (`/audit hooks`) — hook health from the failure and timing logs

## Commands

```bash
# Recent events (default)
echo '{"event_type":"query","limit":"20"}' | node "${CLAUDE_PLUGIN_ROOT}/hooks/scripts/audit-trail.js"

# Filter by type
echo '{"event_type":"query","filter_type":"debate","limit":"50"}' | node "${CLAUDE_PLUGIN_ROOT}/hooks/scripts/audit-trail.js"

# Filter by feature
echo '{"event_type":"query","filter_feature":"FEATURE_NAME","limit":"50"}' | node "${CLAUDE_PLUGIN_ROOT}/hooks/scripts/audit-trail.js"

# If the plugin script is unavailable, fall back to direct JSONL parsing:
# Recent events
tail -20 .claude/audit/audit-$(date +%Y-%m).jsonl 2>/dev/null | while read line; do echo "$line" | node -e "process.stdin.resume(); let d=''; process.stdin.on('data',c=>d+=c); process.stdin.on('end',()=>{try{const o=JSON.parse(d);console.log(o.timestamp+' ['+o.type+'] '+(o.feature||'-')+' → '+(o.summary||o.verdict||o.ruling||''))}catch(e){console.log(d)}})" ; done

# Filter by type
cat .claude/audit/audit-$(date +%Y-%m).jsonl 2>/dev/null | grep '"type":"debate"' | tail -50
```

## Hooks Health

When the user runs `/audit hooks`, run the health report and show it as is:

```bash
node "${CLAUDE_PLUGIN_ROOT}/tools/hooks-health.js"        # table
node "${CLAUDE_PLUGIN_ROOT}/tools/hooks-health.js" --json # machine-readable
```

Each hook gets a verdict: `alive`, `dead` (an error after the last good run, or silence in the last 3 sessions), or `no-evidence` (no log rows). The timing flag compares p95 with the hook timeout: `slow` at 50 % or more, `timeout-risk` at 90 % or more. Fast runs are sampled, so p95 reads high. Report `dead` and `timeout-risk` hooks first, with the last error text. Set `FORGEBEE_HOOK_LOG=0` to turn the logs off.

## Presentation

Present results in a clean table format:

```markdown
## Audit Trail: [time range]

| Timestamp | Type | Feature | Summary |
|:----------|:-----|:--------|:--------|
| 2024-01-15 14:28 | verification | auth-refactor | VERIFIED — 47 tests pass, build clean |
| 2024-01-15 14:25 | dispatch | - | forgebee:backend-engineer → implement auth middleware (model: sonnet, effort: medium) |
| 2024-01-15 14:20 | permission_denied | - | denied Bash: rm -rf build (classifier) |
```

For summaries, calculate:
- Total decisions by type
- Block rate (% of debates that resulted in BLOCK)
- Verification pass rate
- Most-used permission patterns
- Escalation frequency

Always mention the time range covered by the audit data.

## Summary View

When the user asks for a summary or overview:

```markdown
## Governance Summary: [month/range]

### Decision Counts
| Type | Count |
|:-----|:------|
| Permissions | X |
| Debates | X |
| Verifications | X |
| Escalations | X |
| Dispatches | X |

### Quality Gates
- **Debate block rate:** X% (Y blocked / Z total)
- **Verification pass rate:** X% (Y verified / Z total)
- **Escalation frequency:** X events (Y critical)

### Patterns
- Most common permission: [pattern]
- Most debated feature: [feature]
- Average debates per feature: [number]
```

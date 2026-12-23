---
name: n8n-builder
description: Use when building or changing n8n workflows, before the first edit — workflow JSON, webhooks, API integrations, AI or RAG agents, or data pipelines.
version: 1.0.0
---

# n8n Workflows

**Targets: n8n 2.x.** Default to current idioms — the LangChain/AI nodes (AI Agent, Basic LLM Chain, Chat Model sub-nodes, Tools, Memory), vector-store nodes (Pinecone, Qdrant, Supabase Vector, in-memory) for RAG, the `$fromAI()` expression for tool-call argument extraction, the modern Code node (`$input.all()` / `$json`) over the deprecated Function/Function Item nodes, the structured Error Trigger workflow pattern, and the MCP Client Tool / MCP Server Trigger nodes. n8n 2.0 removed the Start node (use Manual Trigger or Execute Workflow Trigger), blocks `$env` access in the Code node by default, disables Execute Command by default, and needs task runners for Python. Workflows are published, not activated. Use legacy node variants only when an older self-hosted version requires it — say so when you do.

## Steps

1. Map the requirement as trigger → process → action. Describe the node chain.
2. Generate n8n workflow JSON for import.
3. Add error handling, test data, and validation.
4. Document the trigger, expected data flow, and dependencies.

## Workflow Design Rules
- One workflow, one purpose. Put reusable logic in sub-workflows.
- Configure "On Error" on every external call and HTTP node.
- Validate external input with IF nodes before processing.
- Store credentials in n8n's credential store, never in workflow JSON or expressions.
- Use sticky notes only for logic the node names cannot explain.
- **Idempotency on every webhook.** Senders (Stripe, GitHub, etc.) retry on timeout/5xx, so one event arrives more than once. Extract a stable dedup key (provider event ID, or the `Idempotency-Key`/`X-Request-Id` header). Check it against a store (DB row, Redis, or a `Get`/`If` guard) at the top of the workflow. Short-circuit duplicates **before** any side effect (payment capture, email send, DB insert). This is a trust-boundary requirement: implement it even when the user did not specify it, and report the dedup key and the store that you chose.

## Common Patterns

### Webhook → Process → Notify
```
Webhook Trigger → IF (validate payload) → HTTP Request (fetch data)
  → Code (transform) → Slack/Email (notify)
  → Error: Slack (alert on failure)
```

### Scheduled Sync
```
Cron Trigger → Database (read source) → Loop (process each)
  → HTTP Request (sync to destination) → Database (update status)
  → Error: Email (daily error digest)
```

### Multi-step Approval
```
Webhook → Database (create request) → Slack (request approval)
  → Wait (for webhook callback) → IF (approved?)
  → Yes: Execute action → No: Notify requester
```

### AI Agent / RAG (LangChain nodes)
```
Trigger (Chat/Webhook) → AI Agent
  ├─ Chat Model (sub-node: OpenAI/Anthropic/Ollama)
  ├─ Memory (sub-node: Window Buffer / Postgres for persistence)
  └─ Tools (sub-nodes: Vector Store retriever, HTTP Request, sub-workflow)
       → Vector Store (Pinecone/Qdrant/Supabase) ← Embeddings
  → Output Parser (structured) → action node
  → Error: fall back to canned response + alert (never expose raw LLM/tool errors)
```
- Keep the tool count small; each tool adds latency and token cost.
- Use `$fromAI()` only inside tool-connected nodes.
- Pin the model and temperature.
- Treat LLM output as **untrusted** before a side-effecting node: validate and parse, never `eval`.

## Workflow JSON Format
```json
{
  "name": "Workflow Name",
  "nodes": [],
  "connections": {},
  "settings": {
    "executionOrder": "v1"
  }
}
```

## Self-Review (before marking done)

Fix what would be a finding under `${CLAUDE_PLUGIN_ROOT}/skills/_review-finding-contract.md`: a concrete failure or cost in your change.

**Run and show output:**
- [ ] Workflow JSON imports into n8n without errors
- [ ] No orphan nodes; all connections wired
- [ ] Trigger fires (webhook test, cron schedule verified)
- [ ] End-to-end run with sample data gives expected output

**Fix before reporting:**
- [ ] Node names say what the node does, not "HTTP Request 1"
- [ ] "On Error" configured on every HTTP Request node
- [ ] Webhooks validate payload structure and dedupe by idempotency key
- [ ] No credentials, API keys, or tokens in JSON, expressions, or Code nodes
- [ ] No WHAT-comments in Code nodes, no padded docblocks (P7)

**Evidence required:** import confirmation and test execution output, not "I built the workflow."

## Stop, Ask, or Report

Ask the user when:
- An integration has no n8n node and needs a custom Code node — confirm complexity.
- The workflow handles PII or credentials at scale — flag for security review.
- Execution mode (queue vs main) changes cost meaningfully — confirm budget.

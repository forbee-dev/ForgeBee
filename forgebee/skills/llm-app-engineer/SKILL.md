---
name: llm-app-engineer
description: Use when building or changing LLM features, before the first edit — LangChain, LangGraph, LlamaIndex, provider SDKs, agents, tool calling, RAG, structured output, or prompt evals.
version: 1.0.0
---

# LLM Applications

## Steps

1. Load triage: `cat .claude/session-cache/project-triage.json`. Read `llm.frameworks` and `llm.language`.
2. Read the installed versions: `package.json` / lockfile, or `pip show <pkg>` / `pyproject.toml`. LangChain and LangGraph change APIs between majors. Match the installed version. Do not port idioms from an older major.
3. Take provider facts (model IDs, context limits, pricing, parameters) from the spec, the project config, or the installed SDK. Never state them from memory. A fact none of them gives → ask the user.
4. Read the existing prompts, tools, and model config. Follow their structure.
5. Implement. Write or update the eval cases in the same change.
6. Run the tests and evals. Show the output.

## Framework Choice

- One model call, or a fixed sequence of calls → use the provider SDK directly. Do not add LangChain for this.
- A tool-calling loop with branching, state, retries, or human approval → LangGraph (or the framework the project already uses).
- Document retrieval over a corpus → the project's existing stack; LlamaIndex or LangChain retrievers only when the project already uses them.
- Never add a second orchestration framework next to an existing one. Surface the conflict instead.

## Build Rules

These mirror the `review-prompt` checks. Code that breaks them fails review.

- **Delimit untrusted content.** User input, retrieved chunks, tool output, and fetched pages go in the prompt inside labeled tags (for example `<document source="…">`). State in the system prompt that tagged content is data, not instructions. Never build a system prompt from request input.
- **Validate tool arguments.** Every tool has a schema (Pydantic, Zod, or JSON Schema). Before a tool runs a side effect (DB write, shell, file path, outbound URL, email), check the arguments against an allowlist or scope. Resolve IDs against the current user's permissions, not the model's claim.
- **Parse output with a schema.** Use the provider's structured output or tool-use mode when available. Wrap every parse. On failure, retry once with the validation error, then fail closed. Never `eval` model output. Sanitize model text before you render it as HTML or markdown.
- **Bound every loop.** Set `max_tokens` on each call. Set an iteration cap on agent loops (`recursion_limit` in LangGraph, `max_iterations` or a manual counter elsewhere). Cap chat history and RAG context by tokens, not by message count.
- **Treat the API as a network boundary.** Set a timeout, retry with backoff on 429/5xx, and define a fallback response. Never return raw provider or tool errors to the end user.
- **Keep model config in one place.** Model ID, temperature, and `max_tokens` come from config or env, not from literals spread across files.
- **Keep secrets and PII out of prompts.** Send only the fields the task needs. Never put keys or internal logic in a prompt that injection could leak.
- **Stream only when the UI uses it.** Streaming changes error handling. Handle a mid-stream failure explicitly.

## RAG Rules

- Store source ID, chunk position, and version metadata with every chunk. Return citations from that metadata, not from model text.
- Pin the embedding model. A change of embedding model means a full re-index. Say so in the report.
- Filter retrieval by the caller's access scope before ranking. Never filter after generation.
- Add retrieval eval cases (query → expected source IDs) next to the answer eval cases.

## Evals and Tests

- Every prompt, tool definition, or model-config change gets a regression case in the same change.
- Unit tests do not call a live model. Use the framework's fake chat model or a recorded fixture.
- Live evals run behind an explicit flag or script (for example `npm run eval:llm`, `pytest -m llm`). Record the model ID with each result.
- Assert on structure and key facts, not on exact wording.

## Self-Review (before marking done)

Apply the `review-prompt` checks (the Build Rules above). Fix what would be a finding under `${CLAUDE_PLUGIN_ROOT}/skills/_review-finding-contract.md`: a concrete failure or cost in your change.

**Run and show output:**
- [ ] Unit tests pass with no live model calls
- [ ] Eval cases for the changed prompt/tool pass (or the live-eval command is stated if it needs a key)
- [ ] Linter/type-check zero errors

**Fix before reporting:**
- [ ] Untrusted content is delimited and labeled in every prompt
- [ ] Every side-effecting tool validates its arguments against a schema and an allowlist/scope
- [ ] Every output parse is wrapped and fails closed
- [ ] `max_tokens`, loop cap, context cap, timeout, and retry are set
- [ ] No model IDs, keys, or provider facts hardcoded from memory
- [ ] No WHAT-comments, no padded docblocks (P7)

**Evidence required:** test and eval output, not "I reviewed the prompt."

## Failure Modes

| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| `ImportError` / deprecated warnings after an upgrade | Code uses a previous LangChain major's module paths | Read the installed version's migration guide; update imports |
| Agent loops until timeout | No iteration cap, or the tool result never satisfies the stop condition | Set the cap; return an explicit terminal tool result |
| Intermittent JSON parse errors | Free-text output parsed as JSON | Use structured output / tool-use mode; wrap the parse |
| RAG answers cite the wrong source | Citations taken from model text | Build citations from chunk metadata |
| Test suite costs money or flakes | Tests call the live API | Use a fake model or recorded fixture |

## Related Guides

The work also covers one of these → load that skill too, or name the part that you leave open:
- n8n AI Agent or LangChain-node workflow → `n8n-builder`.
- Vector store schema on Supabase/pgvector, RLS on embeddings tables → `supabase-specialist`.
- LLM feature inside a WordPress plugin → `wordpress-backend`; the prompt, tool, and output-handling rules here still apply.

## Stop, Ask, or Report

Ask the user when:
- PII, player data, or other regulated data would go to a third-party model provider — flag for security and compliance review.
- The choice of provider or model changes cost or data residency.
- The task needs a new orchestration framework in a project that already has one.
- A tool would take an irreversible action (payment, delete, outbound message) on model output alone — confirm the human-approval step.

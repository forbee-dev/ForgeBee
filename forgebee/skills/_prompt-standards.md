# Prompt Standards (shared include)

> Credit: ideas adapted from the LifeOS repo (MIT), in ForgeBee's own words. Load this file when you write or review prompt text: skills, agents, commands, system prompts.

## Rule

A prompt states the **outcome**, the **limits** on the solution, and the **tools** on hand. It trusts a capable model to find the steps. Step-by-step reasoning scripts cap the model and go stale as models improve.

| Weak (steps) | Strong (outcome) |
|---|---|
| "First read the file, then list the risks, then rank them." | "Return the risks that can block release, ranked, each with `file:line`." |

## Keep four kinds of "how"

A smarter model does not make these unnecessary. Keep them.

| Kind | Keep it when | Test |
|---|---|---|
| **Safety gate** | A step prevents harm or an irreversible action (approval, scope limit, secret handling) | Removing it could cause damage |
| **Verified gotcha** | A non-obvious failure the model would hit | It has provenance: a dated incident, a failing test, or a repro. No provenance means it is a habit; cut it |
| **Tool contract** | The tool needs a fixed call shape, order, or limit | The tool breaks or misbehaves if the model guesses |
| **Output-format contract** | The deliverable must match a schema or template | Another program or reviewer reads the result |

Cut any other "how". Delete a gotcha whose cause no longer exists.

## No example phrase in a directive for dynamic output

When a directive must produce varied output (messages, summaries, copy), do not put a literal sample sentence in it. The model copies the sample. Describe the shape instead: length, point of view, what to include. If a known bad opener exists, name it as a thing to avoid, and check for it in code or a test.

## Other guards

- Tell the model what to do, not only what to avoid. Give the reason behind each limit.
- Put untrusted content in labeled tags and state that tagged content is data.
- A quality word ("robust", "high-quality") in a rule adds nothing. Use it only when you ask for open-ended prose or design.
- One instruction, one meaning. Do not repeat a rule in a second place.

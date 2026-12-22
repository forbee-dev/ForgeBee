---
name: surface-ambiguity
description: Use when a request has more than one valid interpretation, to make routine choices, state the pick in the report, and ask only when the readings lead to materially different work.
version: 1.1.0
---

# Surface Ambiguity

## Objective

Keep the work moving and hide no choice. Make routine judgment calls yourself, state each pick in one line of your report, and ask only when different readings would lead to materially different work.

## How to decide

- **The task, the code, or the docs answer it:** follow them. There is nothing to report.
- **Routine choice** (format, default, naming scheme, library already in use): pick the reading that fits the request and the code best, and continue. Report it in one line: `Picked <X> over <Y>: <reason>.`
- **Materially different work** (the user would get a different result, or most of the work would be redone): ask one question with the options, your recommendation first. As a subagent, stop and report `NEEDS_CONTEXT` with that question.
- **Hard to undo** (data loss, a migration, a published contract): get the user's approval before you proceed, even when one reading looks clear. As a subagent, stop and report `BLOCKED`.

## Examples

| Request | Do |
|---|---|
| "Add user export", and the app already exports CSV | Use CSV. Report the pick |
| "Add user export", for one customer or for all tenants | Ask: the access rules differ |
| "Clean up old orders", archive or delete | Get approval first: a delete cannot be undone |

## Never

- Never leave a non-trivial pick out of the report.
- Never ask about something you can look up.
- Never report trivial choices (variable names, brace style).

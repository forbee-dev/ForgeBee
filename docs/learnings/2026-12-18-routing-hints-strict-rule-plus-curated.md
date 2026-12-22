---
title: "Routing hints: strict rule plus curated whole-word triggers"
author: Tiago Santos
date: 2026-12-18
touches:
  - forgebee/hooks/scripts/skill-activator.js
  - forgebee/eval/scenarios/skill-activator.test.js
---

## Decided
- Final routing rule (user, 2026-12-18): a name word routes only with a second signal; only surfaces whose words name an unambiguous technology or standard carry `<!-- MANDATORY TRIGGERS: … -->` body lines (flutter-expert, ios-expert, n8n-builder, supabase-specialist, llm-app-engineer, review-accessibility). Triggers match whole words.
- Reason: Claude picked the right tool 22/22 with no hints, so a missed hint costs little; a wrong hint costs attention and carries into follow-ups. Precision beats recall for hints.

## Tried and ruled out
- Letting a name word that occurs in only one surface name route alone: hints on 34 of 35 everyday prompts (payment, brand, release, email, launch, api), mostly wrong.
- Substring trigger match: "dart" matched "dartboard".
- Triggers as a frontmatter key: [REDACTED:secret] rejects unknown keys and build-index reads only frontmatter.

## Watch out
- Add a trigger only for a technology or standard name with one owner; never an everyday word (plan, deploy, release, email, api, payment).
- A follow-up of 6 words or fewer still carries the last strong route (FOLLOW_UP_MAX_WORDS), even after an unrelated short prompt. Older than these branches.

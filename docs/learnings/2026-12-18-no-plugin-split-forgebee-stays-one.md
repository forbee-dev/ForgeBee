---
title: "No plugin split: ForgeBee stays one plugin"
author: Tiago Santos
date: 2026-12-18
standing: true
touches:
  - ".claude-plugin/marketplace.json"
  - forgebee/INDEX.md
---

## Decided
- 2026-12-18: the user decided ForgeBee is never split into a core plugin and optional packs. It stays one plugin with all agents, commands and skills.
- The always-listed surface (about 19,200 description chars) is cut by cheaper means: remove the duplicate local agent list in this repo, stop weak routing hints, shorten long descriptions.

## Tried and ruled out
- Optional growth/marketing pack: saves about 4,500 chars, but doubles release work across 5 ports and needs "pack not installed" fallbacks for core files that name pack agents.

## Watch out
- Do not propose a pack split again unless the user asks.

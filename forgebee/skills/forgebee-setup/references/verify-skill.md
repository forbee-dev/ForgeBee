---
name: verify
description: Run the app from a fresh clone and check the changed part by hand. Use after a change, before saying it is done.
---

# Verify

Prove the change works by using the app, not only by reading code.

## Setup

Fill these from the project. Ask the owner for any that are missing.

- Install: `<command>`
- Start: `<command>`
- Seed test data: `<command>`

## Rules

- Start from a fresh clone state: install clean, no leftover local data.
- Run headless (no window, no prompts).
- Use test data only. Never touch real data or real accounts.

## For each change

1. Go through the changed part the way a user would.
2. Try one thing that should fail (bad input, missing permission, empty state). Confirm it fails the right way.
3. Show the output or a screenshot. Do not say it works without showing it.

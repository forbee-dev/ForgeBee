---
name: forgebee-setup
description: Use when initializing ForgeBee on a project or auditing an older setup; writes CLAUDE.md, PM files, and guards such as a verify skill, review guide, CODEOWNERS, and deny rules; for command lists use forgebee-help.
version: 1.3.0
---

# ForgeBee Setup & Configuration

## Objective

Initialize ForgeBee for a project: CLAUDE.md, TASKS.md, PM system, session directories. Then add the checks and guards that let a long session run without the user. `forgebee-setup audit` does the same for a project that has a setup already.

## Never

- Never overwrite an existing CLAUDE.md. Merge, or confirm with the user first.
- Never write a stack list, folder map, or command you did not find in the project.
- Never create a directory without checking what already exists.
- Never write a file before the user's OK. Never commit or push.
- Never write `~/.claude/settings.json`, `~/.claude.json`, or `.claude/settings.local.json`. Print the snippet instead.
- Never open `.env*` files or `~/.claude.json`. Read `~/.claude/settings.json` and `.claude/settings.local.json` only with `jq`, for keys and rule counts.
- Never write a file in `.github/workflows/`. CI is advice only.
- Never remove or loosen an existing permission rule or hook.

## First-Time Setup

1. **CLAUDE.md** — from `${CLAUDE_PLUGIN_ROOT}/skills/forgebee-setup/references/claude-md-template.md`. Fill Commands from the project's scripts and CI config. Ask the user only for what the code does not show: external services, legacy paths, deploy limits, and rules with their reasons. Do not ask for the stack; `project-triage` detects it. Keep the template's two rules. When you merge into an existing CLAUDE.md, add a rule only if the file does not cover it already. Write to the project root.
2. **TASKS.md** — if absent, create it with empty Active / Waiting On / Done sections.
3. **PM system** — copy templates:
   - `docs/pm/state.yaml` from `${CLAUDE_PLUGIN_ROOT}/templates/docs/pm/state.yaml`
   - `docs/pm/index.md` from `${CLAUDE_PLUGIN_ROOT}/templates/docs/pm/index.md`
   - `docs/pm/decisions.md` from `${CLAUDE_PLUGIN_ROOT}/templates/docs/pm/decisions.md`
   - Create `docs/pm/features/`, `docs/planning/briefs/`, `docs/planning/requirements/`, `docs/planning/stories/`.
4. **Session directories** — `.claude/sessions/`, `.claude/session-cache/`, `.claude/learnings/learnings.md`.

Steps 1-4 are the base. Then offer steps 5-10.

## Checks and Guards

Do steps 5-10 in this order. For each step: say in two sentences what the file protects against, show the full content, and write it only after the user's OK. Skip a step that the user declines. The deny rules come last because they apply at once and block setup's own edits.

5. **`scripts/check.sh`** — from `${CLAUDE_PLUGIN_ROOT}/skills/forgebee-setup/references/check.sh`. Add one `run <name> <command>` line per check that the project's own scripts show: package manifests, `Makefile`, CI config, README. Keep the fast tier only; the full run aims for about 2 minutes. List the slower checks for CI. The script must work from a fresh clone on Linux and start the services it needs. If you find no check command, ask the user. After the write, run it once and show the output and the exit code.
6. **Stop hook** — Skip this step when `scripts/check.sh` does not exist. Copy `${CLAUDE_PLUGIN_ROOT}/skills/forgebee-setup/references/on-stop.sh` as is to `.claude/hooks/on-stop.sh`. Merge the `hooks.Stop` entry from `${CLAUDE_PLUGIN_ROOT}/skills/forgebee-setup/references/settings-template.json` into `.claude/settings.json`; keep every other key and hook. Tell the user:
   - Exit 0 lets Claude stop. Exit 2 sends the check output to Claude, and Claude keeps working. Another exit code does not block.
   - After 3 failed tries in a row, the hook lets Claude stop with a message. So failing code can still stop: CI must run `scripts/check.sh` before merge.
   - Cloud sessions run it (`CLAUDE_CODE_REMOTE=true`). On a local machine it runs only with `FORGEBEE_STOP_CHECK=1`, because it runs at the end of every reply.
   - The entry uses the shell form `"command": "bash \"${CLAUDE_PROJECT_DIR}/.claude/hooks/on-stop.sh\""`, which works on all Claude Code versions. The docs also allow an exec form with `args`.
   - The hook keeps its try count outside the project, so `git status` stays clean.

   Offer to run it once and show the exit code: `CLAUDE_CODE_REMOTE=true CLAUDE_PROJECT_DIR="$PWD" bash .claude/hooks/on-stop.sh; echo "exit $?"`.
7. **Verify skill** — `.claude/skills/verify/SKILL.md` from `${CLAUDE_PLUGIN_ROOT}/skills/forgebee-setup/references/verify-skill.md`. Fill the install, start, and test data commands from what the project shows. Ask the user for what is missing.
8. **`REVIEW.md`** — at the project root, from `${CLAUDE_PLUGIN_ROOT}/skills/forgebee-setup/references/review-template.md`. Ask the owner what failure means here, and for the "when X changes, check Y" lines.
9. **CODEOWNERS** — only when `git remote -v` shows `github.com`. `.github/CODEOWNERS` from `${CLAUDE_PLUGIN_ROOT}/skills/forgebee-setup/references/codeowners-template.txt`. Ask for the owner handle. Keep only the paths that exist. If the file exists, add only the missing lines.
10. **Deny rules — last, in one edit to `.claude/settings.json`.**
    - Start from `permissions.deny` in `${CLAUDE_PLUGIN_ROOT}/skills/forgebee-setup/references/settings-template.json`: the base list and the Edit rules for the hook folder, the settings files, and `scripts/check.sh`. Add `Edit(/<acceptance test folder>/**)` when the project has one.
    - Read rules for ignored files with secrets: list the names with `git ls-files --others --ignored --exclude-standard --directory`. Never open these files. The user confirms the list.
    - Bash rules for commands in the project's scripts that publish, deploy, or delete data. Show them; never run them. Say which other forms of the same command do not match.
    - Merge: keep every existing key, rule, and hook. Never remove or loosen a rule. Show the full merged file, then write it in one edit.
    - Tell the user the limits:
      - `/path` is relative to the project root. `//path` is the filesystem root. A bare `Read(.env)` matches at any depth; `Read(/.env)` matches the root file only.
      - A Read deny also blocks Edit and Write on that path. An Edit deny also blocks Write.
      - Bash rules match the command text only. A script or another form of the command is not blocked; the sandbox and CI must catch it.
      - Start Claude from the project root. Local settings anchor at the primary working directory.
      - `Edit(/.claude/settings*.json)` also blocks later setup or audit edits to the settings. Then the user edits the file.
      - Open a new session and run `/permissions` to see the rules that loaded.

## User-Level Settings (print only)

Setup never edits these files. Print the snippet and the command; the user applies them. Cloud sessions do not read `~/.claude/settings.json`.

- **Sandbox** — run `/sandbox`. Settings for `~/.claude/settings.json`:

  ```json
  "sandbox": { "enabled": true, "failIfUnavailable": true, "allowUnsandboxedCommands": false, "autoAllowBashIfSandboxed": false }
  ```

  Add a deny entry in `sandbox.credentials.envVars` for each token in the shell. Tests need their own env file with fake values first. Never put the test runner in `excludedCommands`. Skip the sandbox on native Windows.
- **Auto mode** — run `/auto-mode-setup`. Trusted repos and hosts go in `autoMode.environment` in `~/.claude/settings.json`; keep `"$defaults"` in the list. The repo cannot set it.
- **Keys in the home folder** — for `~/.claude/settings.json`:

  ```json
  "permissions": { "deny": ["Read(~/.ssh/**)", "Read(~/.aws/**)"] }
  ```
- **Old allow rules** skip the auto mode classifier. Run `/permissions` and remove the ones the user does not need.

## Audit Mode

`forgebee-setup audit` — for a project with a setup from an older version. It uses the 10 points of the post "Rethinking Claude Code best practices".

1. **Look, read-only.** Run `claude --version`. Read `.claude/settings.json`, `.claude/hooks/`, `.claude/skills/`, the CLAUDE.md files, `scripts/check.sh`, CODEOWNERS, `REVIEW.md`, and the names of the CI config files. For `~/.claude/settings.json` and `.claude/settings.local.json`, get keys and rule counts only:

   ```bash
   jq '{keys: keys, allow: (.permissions.allow // [] | length), deny: (.permissions.deny // [] | length)}' ~/.claude/settings.json
   ```

   Never open `~/.claude.json` or `.env*`.
2. **One table**, one row per point: Instructions, Auto mode, Deny rules, Sandbox, Cloud environment, Checks, Stop hook, CI, Review, Projects. Columns: Point, Have, Missing, Not applicable. Points 2 and 4 (user settings), 5 and 10 (cloud, claude.ai), and 8 except CODEOWNERS (GitHub) are "out of scope: user's own settings or GitHub settings". Give one advice line for each.
3. **The 3 riskiest gaps**, each with the reason.
4. **Add the missing items one at a time**, in the order of steps 5-10, each after the user's OK. Deny rules come last. If `Edit(/.claude/settings*.json)` is in the deny list already, print the snippet; do not edit.
5. **Offer to trim an old CLAUDE.md** to `${CLAUDE_PLUGIN_ROOT}/skills/forgebee-setup/references/claude-md-template.md`. Keep facts the code does not show, the commands, and rules with their reasons. Show the diff first.
6. **Advice only**, for the user to do:
   - CI runs `scripts/check.sh` on every PR, plus the slow checks. Setup writes no file in `.github/workflows/`.
   - Default branch rules: PR required, the CI job by name, a code owner review, resolved conversations, an up-to-date branch, also for admins. Deploy keys live in a GitHub environment that only the default branch can use.
   - A Claude reviewer on PRs: `/install-github-app`.
   - Projects threads do not load the repo's deny rules or hooks. The project instructions say what done means and what is off limits; CI catches the rest.
   - Cloud sessions do not read `~/.claude/settings.json`. Set network access, the setup script, and test values in the cloud environment.

## Command / Agent / Skill Reference

Do not keep a command list here; it drifts. The inventory lives in:
- **`${CLAUDE_PLUGIN_ROOT}/INDEX.md`** — generated by `scripts/build-index.js`, loaded on SessionStart. Never hand-edited.
- **`forgebee-help` skill** — for "what commands are available" or "how do I use ForgeBee". It reads INDEX.md.

## Permission Mode Recommendation

Recent Claude Code versions can start in auto mode. Older versions and some settings start in manual mode. Start auto mode explicitly:

```bash
claude --permission-mode auto
```

A classifier approves safe operations. ForgeBee's permission-guard Tier-0 blocklist runs before the classifier in every mode, so dangerous commands stay blocked. Auto mode needs a supported model, and an organization can turn it off. See https://code.claude.com/docs/en/permission-modes.

Without auto mode, manual (`default`) mode works. ForgeBee never auto-approves commands; add `permissions.allow` rules in `settings.json` for the commands you trust.

## Status Line (optional)

A plugin cannot set `statusLine`. Ask the user first. If they agree, copy `${CLAUDE_PLUGIN_ROOT}/tools/statusline.js` to `~/.claude/forgebee-statusline.js`. Show this setting for their `settings.json`, and never edit that file without their approval:

```json
"statusLine": { "type": "command", "command": "node ~/.claude/forgebee-statusline.js" }
```

The script reads `.claude/session-cache/statusline.json`, which the SessionStart hook writes. Copy the script again after a plugin update.

## Additional Resources

- **`references/claude-md-template.md`** — CLAUDE.md skeleton.
- **`references/pm-overview.md`** — PM system documentation.
- **`references/check.sh`** — `scripts/check.sh` skeleton.
- **`references/on-stop.sh`** — Stop hook script.
- **`references/verify-skill.md`** — `.claude/skills/verify/SKILL.md` skeleton.
- **`references/review-template.md`** — `REVIEW.md` skeleton.
- **`references/codeowners-template.txt`** — CODEOWNERS skeleton.
- **`references/settings-template.json`** — deny rules and the Stop hook entry.

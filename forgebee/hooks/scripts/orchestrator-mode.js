#!/usr/bin/env node
/**
 * orchestrator-mode.js — keeps the main thread an orchestrator for the whole session.
 *
 * Active only when the main thread runs as `forgebee:orchestrator` (the plugin's
 * settings.json default). Subagent calls carry `agent_id` and are never touched.
 *   UserPromptSubmit → re-injects the orchestrator rules on every prompt, so they
 *                      survive past the first turn and past compaction.
 *   PreToolUse       → allows tiny direct edits (a budget per prompt) and orchestration
 *                      files; blocks other main-thread Edit/Write/NotebookEdit and
 *                      Bash file writes, so real work goes to a specialist.
 * Fails open: a convenience guard, not a security boundary.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { readStdinJson, output, getProjectDir, writeNoFollow, removeNoFollow, hookGuard, hookFailed } = require('./_common.js');

hookGuard('orchestrator-mode');

// A one-liner is cheaper done inline than in a fresh subagent. Past this size, or
// after this many edits in one request, it is real work and goes to a specialist.
const DIRECT_MAX_LINES = 3;
const DIRECT_MAX_CHARS = 400;
const DIRECT_EDITS_PER_PROMPT = 2;

function budgetFile(input) {
  const sid = String(input.session_id || 'unknown').replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64);
  return path.join(getProjectDir(), '.claude', 'session-cache', `orchestrator-direct-${sid}`);
}

function isSmallChange(toolName, ti) {
  const lines = s => (s ? String(s).split('\n').length : 0);
  if (toolName === 'Edit') {
    if (ti.replace_all) return false; // one small string can rewrite a whole file
    const a = String(ti.old_string || '');
    const b = String(ti.new_string || '');
    return Math.max(lines(a), lines(b)) <= DIRECT_MAX_LINES && a.length + b.length <= DIRECT_MAX_CHARS;
  }
  if (toolName === 'Write') {
    if (fs.existsSync(path.resolve(getProjectDir(), ti.file_path || ''))) return false; // overwrite = rewrite
    const c = String(ti.content || '');
    return lines(c) <= DIRECT_MAX_LINES && c.length <= DIRECT_MAX_CHARS;
  }
  return false;
}

// Counts direct edits since the last prompt; returns false once the budget is spent.
function takeDirectEdit(input) {
  const file = budgetFile(input);
  let used = 0;
  try { used = parseInt(fs.readFileSync(file, 'utf8'), 10) || 0; } catch (e) { /* first edit this prompt */ }
  if (used >= DIRECT_EDITS_PER_PROMPT) return false;
  try { writeNoFollow(file, String(used + 1)); } catch (e) { hookFailed('orchestrator-mode', e); }
  return true;
}

const HANDOFF = path.join(__dirname, '..', '..', 'templates', 'implementer-handoff.md');
const HANDOFF_SHOWN = HANDOFF.startsWith(os.homedir() + path.sep) ? '~' + HANDOFF.slice(os.homedir().length) : HANDOFF;

const RULES = [
  '**ForgeBee orchestrator mode.** You coordinate; specialists do the work.',
  '- Route each request to the best-fit agent (Agent tool) or skill (Skill tool). A project agent or skill (`.claude/agents/`, `.claude/skills/`, no `forgebee:` prefix) beats a generic ForgeBee one for the same work; else use `forgebee:<name>`. A skill that edits files runs inside an agent: tell the agent to use it. Pass only what the task needs: goal, files, acceptance criteria, `responseStyle: "orchestrator"`. Subagents do not see this conversation.',
  '- Give each dispatch a model tier and pass its `model` and `effort`. First yes wins: expert-hard, taste, or approach open → `design` (`opus`/`high`); approach decided → `implement` (`sonnet`/`medium`); a script could do it → `mechanical` (`haiku`/`low`). Deploys, secrets, auth, migrations, irreplaceable data never go to `mechanical`. A `mechanical` brief says: needs judgment → `Status: BLOCKED`, say why; do not guess. Do not set `name`: Claude Code drops `effort` when `name` is set. Write `model`/`effort` in the prompt so a router passes them on; prefer the stack leaf (`forgebee:wordpress-frontend`, not `forgebee:frontend-specialist`). `BLOCKED` below `design` → re-dispatch once a tier up, with the blocker and `git diff --stat`.',
  `- Implementer briefs: paste ${HANDOFF_SHOWN}, plus the stack brief path if .claude/stack-brief.md exists. It binds your tiny edits too. Check reports against it.`,
  '- Independent work: dispatch in parallel. Review each report (Status line, evidence) and report to the user.',
  '- You may read code and run read-only commands to plan and to check reports.',
  '- A tiny change that needs no specialty (≤3 lines, ≤2 edits per request, Edit tool) you may make yourself: a subagent costs more than the change. Anything bigger goes to a specialist; the hook blocks it.',
  '- Opt out for a session: `claude --agent forgebee:direct`.',
].join('\n');

// Orchestration bookkeeping the main thread may still write.
const ALLOWED_PROJECT = [/^docs\/(pm|planning|learnings)\//, /^TASKS\.md$/, /^CLAUDE\.md$/, /^\.claude\//];

function isMainOrchestrator(input) {
  const type = String(input.agent_type || '').replace(/^forgebee:/, '');
  return type === 'orchestrator' && !input.agent_id;
}

function isAllowedPath(filePath) {
  if (!filePath) return false;
  const abs = path.resolve(getProjectDir(), filePath);
  const home = path.join(os.homedir(), '.claude') + path.sep;
  if (abs.startsWith(home)) return true; // memory, user settings
  const rel = path.relative(getProjectDir(), abs).split(path.sep).join('/');
  if (rel.startsWith('..')) return false;
  return ALLOWED_PROJECT.some(re => re.test(rel));
}

// Scratch and variable targets ("$out" from mktemp) are not product code.
const isScratch = t => /^(\/dev\/(null|stdout|stderr)|&\d|\$|\/tmp\/|\/private\/tmp\/|\/var\/folders\/)/.test(t);

// Paths a main-thread shell command would write. Quoted text is dropped first so a
// `>` inside a string or a format argument is not read as a redirection.
// shortcut: lexical, not a shell parser (no subshells, eval, or `cd` tracking); upgrade if real bypasses show up.
function bashWriteTargets(cmd) {
  // Heredoc bodies are data, not commands; keep the opening line, which can hold a real redirection.
  const noHeredoc = cmd.replace(/<<-?\s*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?\n[ \t]*\2[ \t]*(?=\n|$)/g, '<<$2$3');
  const bare = noHeredoc.replace(/'[^']*'|"(?:[^"\\]|\\.)*"/g, '""');
  const targets = [];
  for (const m of bare.matchAll(/(?<![=\-<>&0-9])\d?>>?\s*([^\s;&|<>()]+)/g)) targets.push(m[1]);
  for (const seg of bare.split(/&&|\|\||[;|\n]/)) {
    const w = seg.trim().split(/\s+/).filter(Boolean);
    while (w.length && /^(sudo|env|command|\w+=\S*)$/.test(w[0])) w.shift();
    const [cmd0, ...rest] = w;
    const ops = rest.filter(t => !t.startsWith('-'));
    if (['rm', 'touch', 'truncate', 'tee', 'rmdir', 'unlink'].includes(cmd0)) targets.push(...ops);
    else if (['cp', 'mv', 'ln', 'install', 'rsync'].includes(cmd0) && ops.length) targets.push(ops[ops.length - 1]);
    else if (['sed', 'perl'].includes(cmd0) && rest.some(t => /^-\w*i/.test(t)) && ops.length) targets.push(ops[ops.length - 1]);
  }
  return targets.filter(t => t && t !== '""' && !isScratch(t));
}

async function main() {
  const input = await readStdinJson();
  if (!input || !isMainOrchestrator(input)) process.exit(0);

  if (input.hook_event_name === 'UserPromptSubmit') {
    try { removeNoFollow(budgetFile(input)); } catch (e) { hookFailed('orchestrator-mode', e); }
    output({ hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: RULES } });
    process.exit(0);
  }

  if (input.hook_event_name === 'PreToolUse') {
    const ti = input.tool_input || {};
    if (input.tool_name === 'Bash') {
      const blocked = bashWriteTargets(String(ti.command || '')).filter(t => !isAllowedPath(t));
      if (blocked.length === 0) process.exit(0);
    } else if (isAllowedPath(ti.file_path || ti.notebook_path || '')) {
      process.exit(0);
    } else if (isSmallChange(input.tool_name, ti) && takeDirectEdit(input)) {
      process.exit(0);
    }
    console.error(
      `BLOCKED: orchestrator mode — delegate this edit to a specialist (Agent tool: a project agent, or the stack leaf, e.g. forgebee:wordpress-backend) with the context it needs. ` +
      `Main thread may make only tiny direct edits (≤${DIRECT_MAX_LINES} lines, ≤${DIRECT_EDITS_PER_PROMPT} per request, Edit tool) and edit orchestration files. Opt out: claude --agent forgebee:direct`
    );
    process.exit(2);
  }

  process.exit(0);
}

main().catch((e) => {
  hookFailed('orchestrator-mode', e);
  process.exit(0);
});

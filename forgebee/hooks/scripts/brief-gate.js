#!/usr/bin/env node
/**
 * brief-gate.js — PreToolUse hook on Task|Agent. A dispatch below design tier
 * (model haiku or sonnet) needs acceptance criteria or a file path in its brief.
 * Ships in shadow mode: logs to .claude/logs/gates.jsonl, prints nothing, blocks nothing.
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { readStdinJsonSync, hookGuard, hookFailed } = require('./_common.js');
const { record, hash } = require('./_gate.js');

hookGuard('brief-gate');

const GATE = 'brief';
const BELOW_DESIGN = new Set(['haiku', 'sonnet']);
const ACCEPTANCE = /\b(acceptance|criteria|done when|verify|must|expected)\b/i;
// A brief longer than this has room for criteria near its start; the cap bounds the hook time.
const MAX_SCAN = 64 * 1024;
const LINE_REF = /[\w-]\.\w+:\d+(?!\w)/;
const DENY = 'A brief below design tier needs acceptance criteria or file paths. Add them, or raise the tier.';

// `dir/name.ext` or `name.ext:12`. Linear on purpose: a backtracking regex took about 20 ms
// on one 512-character word, so an 85 KB brief passed the 5 s hook timeout and skipped the gate.
function isPath(word) {
  const slash = word.indexOf('/', 1);
  if (slash !== -1 && /\.\w/.test(word.slice(slash + 2))) return true;
  return LINE_REF.test(word);
}

function main() {
  const input = readStdinJsonSync() || {};
  if (input.hook_event_name !== 'PreToolUse') return;
  if (input.tool_name !== 'Task' && input.tool_name !== 'Agent') return;
  const ti = input.tool_input || {};
  // No model means the agent's frontmatter tier, which this hook cannot see.
  const model = typeof ti.model === 'string' ? ti.model.trim().toLowerCase() : '';
  if (!BELOW_DESIGN.has(model)) return;
  const prompt = typeof ti.prompt === 'string' ? ti.prompt : '';
  const scanned = prompt.slice(0, MAX_SCAN);
  const signal = ACCEPTANCE.exec(scanned);
  const hasPath = scanned.split(/\s+/).some(isPath);
  const wouldBlock = !signal && !hasPath;
  // Pass rows too: the matched signal and length let a labeler see a brief padded only to pass.
  const block = record(GATE, {
    wouldBlock,
    reason: wouldBlock ? 'brief-without-criteria' : 'brief-ok',
    session: input.session_id || '',
    detail: {
      model,
      agent: String(ti.subagent_type || ''),
      signal: signal ? signal[1].toLowerCase() : '',
      has_path: hasPath,
      prompt_len: prompt.length,
      prompt_hash: hash(prompt),
    },
  });
  if (!block) return;
  // audit-trail logged this dispatch in parallel; a denied row lets its route view drop it.
  spawnSync(process.execPath, [path.join(__dirname, 'audit-trail.js')], {
    input: JSON.stringify({ event_type: 'dispatch_denied', session_id: input.session_id || '', tool_use_id: input.tool_use_id || '', agent: String(ti.subagent_type || ''), reason: 'brief-without-criteria' }),
    stdio: ['pipe', 'ignore', 'ignore'],
    timeout: 3000,
  });
  // Synchronous: process.exit below would cut an async pipe write on macOS.
  fs.writeSync(1, JSON.stringify({ // fs-direct: fd 1 is stdout, not a file
    hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: DENY },
  }));
}

try { main(); } catch (e) { hookFailed('brief-gate', e); /* a gate fault never blocks a dispatch */ }
process.exit(0);

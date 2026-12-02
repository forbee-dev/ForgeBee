#!/usr/bin/env node
/**
 * done-gate.js — SubagentStop and Stop hook. Finds a "done" claim with a code edit
 * and no check run after the last edit. Grades the transcript's tool calls, not the wording.
 * Ships in shadow mode: logs to .claude/logs/gates.jsonl, prints nothing, blocks nothing.
 */

const fs = require('fs');
const path = require('path');
const { readStdinJsonSync, hookGuard, hookFailed } = require('./_common.js');
const { record, firstTime, hash, toolCalls, EDIT_TOOLS } = require('./_gate.js');

// Every run: Stop fires in every session, and hooks-health calls a Stop hook with no recent row dead.
hookGuard('done-gate', { every: true });

const GATE = 'done';
const STATUS_LINE = /^Status:\s*(\S+)\s*$/;
const DONE_STATUS = new Set(['DONE', 'DONE_WITH_CONCERNS']);
const TESTS_NONE = /^\s*(?:[-*]\s*)?`?Tests:\s*none\s*[—–-]/im;
const CHECK = /\b(?:test|spec|lint|tsc|build|phpunit|pytest|jest|vitest|eslint|phpcs|npm run|pnpm|yarn|composer|make)\b/i;
// `node\s.*\.test\.js` as one regex backtracks once per "node " in a long command.
const NODE_RUN = /\bnode\s/i;
const TEST_FILE = /\.test\.js\b/i;
// A segment led by one of these reads or moves files; a check word inside it is an argument, not a run.
const NOT_A_RUNNER = new Set(['echo', 'printf', 'cat', 'grep', 'rg', 'ls', 'head', 'tail', 'find', 'sed', 'awk', 'cd', 'mkdir', 'rm', 'cp', 'mv', 'touch', 'git', 'wc', 'sort', 'true', 'which', 'type']);
// Markup, style, copy, and config: an edit here may skip a check when the report says why.
const LOW_RISK_EXT = new Set(['md', 'mdx', 'markdown', 'rst', 'adoc', 'txt', 'html', 'htm', 'xml', 'svg', 'css', 'scss', 'sass', 'less',
  'po', 'pot', 'csv', 'json', 'jsonc', 'yaml', 'yml', 'toml', 'ini', 'cfg', 'conf', 'env', 'editorconfig', 'gitignore', 'gitattributes']);
const CLAIM_WORDS = new Set(['done', 'fixed', 'works', 'passes', 'verified', 'complete']);
const NEGATION = new Set(['not', 'never', 'no']);
const INTENT = /\b(?:will|should|would|going to|plan to|once|if|after)\b/i;
const FIX = 'run the verify line of each criterion; report the output';

// Quoted text with a space is a message or a pattern; a quoted path stays. A linear scan: the
// regex form of this rule backtracks on an unclosed quote.
function stripQuoted(command) {
  let out = '';
  let from = 0;
  for (let i = 0; i < command.length; i++) {
    const q = command[i];
    if (q !== "'" && q !== '"') continue;
    const end = command.indexOf(q, i + 1);
    if (end < 0) continue;
    const inner = command.slice(i + 1, end);
    // Same as the old regex: one line break may stand as the space, a second one ends the quote.
    const breaks = inner.split('\n').length - 1;
    if (breaks > 1 || (breaks === 0 && !/\s/.test(inner))) continue;
    out += command.slice(from, i) + ' ';
    from = end + 1;
    i = end;
  }
  return out + command.slice(from);
}

function runsCheck(text) {
  if (CHECK.test(text)) return true;
  const m = NODE_RUN.exec(text);
  return m !== null && TEST_FILE.test(text.slice(m.index + m[0].length));
}

function isCheck(command) {
  if (typeof command !== 'string') return false;
  const cmd = stripQuoted(command);
  for (const seg of cmd.split(/&&|\|\||[;|\n]/)) {
    const words = seg.trim().split(/\s+/).filter(w => !/^[A-Za-z_][A-Za-z0-9_]*=/.test(w));
    if (!words.length || NOT_A_RUNNER.has(path.basename(words[0]))) continue;
    if (runsCheck(words.join(' '))) return true;
  }
  return false;
}

function editedFile(call) {
  const f = call.input.file_path || call.input.notebook_path;
  return typeof f === 'string' ? f : '';
}

function extOf(file) {
  const base = path.basename(file).toLowerCase();
  const ext = path.extname(base).slice(1);
  if (ext) return ext;
  return base.startsWith('.') ? base.slice(1) : '';
}

// Agents end with the status line; terse-report puts it first. Lines inside a code fence never count.
function statusOf(text) {
  const lines = [];
  let fence = null;
  for (const raw of String(text || '').split('\n')) {
    const l = raw.trim();
    const mark = /^(`{3,}|~{3,})/.exec(l);
    if (mark) {
      if (fence === null) fence = mark[1][0];
      else if (mark[1][0] === fence) fence = null;
      continue;
    }
    if (fence === null && l) lines.push(l);
  }
  for (const l of [lines[lines.length - 1], lines[0]]) {
    const m = l === undefined ? null : STATUS_LINE.exec(l);
    if (m) return m[1];
  }
  return '';
}

// Words that claim the work is done, after code, quotes, questions, negation, and intent are removed.
function claimWord(text) {
  let t = String(text || '').replace(/[’‘]/g, "'");
  t = t.replace(/```[\s\S]*?```|~~~[\s\S]*?~~~/g, ' ').replace(/`[^`\n]*`/g, ' ');
  t = t.split('\n').filter(l => !/^\s*>/.test(l)).join('\n');
  t = t.replace(/"[^"\n]*"|“[^”\n]*”/g, ' ');
  for (const sentence of t.match(/[^.!?\n]+[.!?]*/g) || []) {
    if (/\?\s*$/.test(sentence) || INTENT.test(sentence)) continue;
    const words = sentence.toLowerCase().match(/[a-z']+/g) || [];
    for (let i = 0; i < words.length; i++) {
      if (!CLAIM_WORDS.has(words[i])) continue;
      const before = words.slice(Math.max(0, i - 3), i);
      if (before.some(w => NEGATION.has(w) || w.endsWith("n't"))) continue;
      return words[i];
    }
  }
  return '';
}

// Null when the claim has evidence or the exemption holds; else the gap.
function findGap(calls, report) {
  let last = -1;
  calls.forEach((c, i) => { if (EDIT_TOOLS.has(c.name)) last = i; });
  if (last < 0) return null;
  if (calls.slice(last + 1).some(c => c.name === 'Bash' && c.answered && isCheck(c.input.command))) return null;
  const files = calls.filter(c => EDIT_TOOLS.has(c.name)).map(editedFile);
  if (files.every(f => f && LOW_RISK_EXT.has(extOf(f))) && TESTS_NONE.test(report)) return null;
  return {
    file: editedFile(calls[last]),
    editId: calls[last].id,
    edits: files.length,
    checks: calls.filter(c => c.name === 'Bash' && c.answered && isCheck(c.input.command)).length,
  };
}

// With SubagentHandback the report is that call's message; last_assistant_message is only closing text.
function subagentReport(input, calls) {
  const msg = typeof input.last_assistant_message === 'string' ? input.last_assistant_message : '';
  if (statusOf(msg)) return msg;
  for (let i = calls.length - 1; i >= 0; i--) {
    if (calls[i].name === 'SubagentHandback' && typeof calls[i].input.message === 'string') return calls[i].input.message;
  }
  return msg;
}

function evaluate(input) {
  const event = input.hook_event_name;
  let calls;
  let report;
  let claim;
  let claimType;
  if (event === 'SubagentStop') {
    const tx = toolCalls(input.agent_transcript_path);
    if (!tx) return null;
    calls = tx.calls;
    report = subagentReport(input, calls);
    const status = statusOf(report);
    if (!DONE_STATUS.has(status)) return null;
    claim = `Status: ${status}`;
    claimType = `status:${status}`;
  } else if (event === 'Stop') {
    report = typeof input.last_assistant_message === 'string' ? input.last_assistant_message : '';
    const word = claimWord(report);
    if (!word) return null;
    const tx = toolCalls(input.transcript_path, { turn: true });
    if (!tx) return null;
    calls = tx.calls;
    // A dispatched agent ran its checks in its own transcript, which this turn cannot see.
    if (calls.some(c => c.name === 'Task' || c.name === 'Agent')) return null;
    claim = `"${word}"`;
    claimType = `word:${word}`;
  } else {
    return null;
  }
  const gap = findGap(calls, report);
  if (!gap) return null;
  return { event, claim, claimType, gap, report };
}

function main() {
  const input = readStdinJsonSync() || {};
  if (input.stop_hook_active === true) return;
  const found = evaluate(input);
  if (!found) return;
  const { event, claim, claimType, gap, report } = found;
  const session = input.session_id || '';
  if (!firstTime(session, hash(`${GATE}|${event}|${claim}|${gap.editId || gap.file}`))) return;
  const block = record(GATE, {
    wouldBlock: true,
    reason: 'edit-without-check',
    session,
    detail: {
      event,
      claim: claimType,
      gap: `last edit ${path.basename(gap.file) || 'unknown'}; no check after it`,
      edit_ext: extOf(gap.file),
      edit_hash: hash(gap.file),
      edits: gap.edits,
      checks_before_edit: gap.checks,
      report_hash: hash(report),
      report_len: report.length,
      agent: event === 'SubagentStop' ? String(input.agent_type || '') : '',
    },
  });
  if (!block) return;
  const reason = `[forgebee done-gate] Claim: ${claim}. Gap: last edit ${gap.file || 'unknown'}; no check after it. Fix: ${FIX}.`;
  // Synchronous: process.exit below would cut an async pipe write on macOS.
  fs.writeSync(1, JSON.stringify({ decision: 'block', reason })); // fs-direct: fd 1 is stdout, not a file
}

try { main(); } catch (e) { hookFailed('done-gate', e); /* never fail a stop */ }
process.exit(0);

#!/usr/bin/env node
/**
 * correction-capture.js — UserPromptSubmit hook. Files a user correction, frustration, or re-ask
 * with what the agent was doing, and records the outcome of the previous turn.
 * Prints nothing: the records feed the session digest and the ledger, not this turn.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { getProjectDir, readStdinJsonSync, safeWriteFlag, appendNoFollow, redactForPrompt, hookGuard, hookFailed } = require('./_common.js');
const { isMachineText, typedText, signals, wordKeys } = require('./_signals.js');

hookGuard('correction-capture');

const SCRIPTS = path.resolve(__dirname, '..', '..', 'skills', 'continuous-learning', 'scripts');
const MAX_FILE_BYTES = 1024 * 1024;
const MAX_WORDS = 500;
const MAX_PREV_CHARS = 2000;
const MAX_DOING = 3;
const OBS_TAIL_BYTES = 256 * 1024;
const STATE_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;
const OUTCOME = { correction: 'corrected', frustration: 'corrected', 're-ask': 're-asked' };

function appendRotated(file, row, projectDir) {
  appendNoFollow(file, `${JSON.stringify(row)}\n`, { root: path.join(projectDir, '.claude'), maxBytes: MAX_FILE_BYTES, mode: 0o600 });
}

// Runs on the first prompt of a session only, so a long session pays nothing.
function dropOldStates(dir) {
  const cutoff = Date.now() - STATE_MAX_AGE_MS;
  let names = [];
  try { names = fs.readdirSync(dir); } catch { return; }
  for (const name of names) {
    if (!name.endsWith('.json')) continue;
    const file = path.join(dir, name);
    try {
      const st = fs.lstatSync(file);
      if (st.mtimeMs < cutoff) fs.unlinkSync(file);
    } catch { /* gone or locked: try again next session */ }
  }
}

function tail(file) {
  const size = fs.statSync(file).size;
  const start = Math.max(0, size - OBS_TAIL_BYTES);
  const buf = Buffer.alloc(size - start);
  const fd = fs.openSync(file, 'r');
  try { fs.readSync(fd, buf, 0, buf.length, start); } finally { fs.closeSync(fd); }
  const lines = buf.toString('utf8').split('\n');
  if (start > 0) lines.shift();
  return lines;
}

// A path outside the project would put the home folder (the user's name) on disk.
function shownFile(obsInput, projectDir) {
  const fp = obsInput && typeof obsInput === 'object' ? (obsInput.file_path || obsInput.notebook_path) : null;
  if (typeof fp !== 'string' || !fp) return null;
  const rel = path.relative(projectDir, path.resolve(projectDir, fp));
  const shown = rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? rel : path.basename(fp);
  return redactForPrompt(shown).slice(0, 200);
}

function recentTools(input, projectDir) {
  try {
    const { detectProject } = require(path.join(SCRIPTS, 'detect-project.js'));
    const cwd = typeof input.cwd === 'string' && fs.existsSync(input.cwd) ? input.cwd : undefined;
    const file = detectProject(cwd).observations_file;
    if (!fs.existsSync(file)) return [];
    const out = [];
    const lines = tail(file);
    for (let i = lines.length - 1; i >= 0 && out.length < MAX_DOING; i--) {
      let obs;
      try { obs = JSON.parse(lines[i]); } catch { continue; }
      // Each call logs a start and a completion; count it once.
      if (!obs || obs.session !== input.session_id || obs.event === 'tool_complete') continue;
      out.push({ tool: String(obs.tool || 'unknown').slice(0, 40), file: shownFile(obs.input, projectDir) });
    }
    return out;
  } catch (err) {
    hookFailed('correction-capture', err);
    return [];
  }
}

function main() {
  const input = readStdinJsonSync() || {};
  // agent_id is set when the prompt runs inside a subagent: not the user's words.
  if (input.agent_id) return;
  const prompt = typeof input.prompt === 'string' ? input.prompt : '';
  if (!prompt.trim() || isMachineText(prompt)) return;

  const { LEARNING_DIR } = require(path.join(SCRIPTS, 'detect-project.js'));
  if (fs.existsSync(path.join(LEARNING_DIR, 'disabled'))) return;

  const projectDir = getProjectDir();
  const session = String(input.session_id || 'default').replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 128);
  const stateFile = path.join(projectDir, '.claude', 'session-cache', 'correction-capture', `${session}.json`);
  let prev = null;
  try {
    const parsed = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    if (parsed && Number.isInteger(parsed.turn) && Array.isArray(parsed.keys)) prev = parsed;
  } catch { /* first prompt of the session */ }

  // Redact first: the text reaches disk, and a secret cut at the cap would no longer match.
  const words = redactForPrompt(typedText(prompt));
  const hit = signals(words, prev && prev.keys);
  const turn = prev ? prev.turn + 1 : 1;
  const ts = new Date().toISOString();
  const dir = path.join(projectDir, '.claude', 'learnings');

  if (prev) {
    appendRotated(path.join(dir, 'turn-outcomes.jsonl'), { ts, session, turn: prev.turn, outcome: hit ? OUTCOME[hit.kind] : 'accepted' }, projectDir);
  }
  if (hit) {
    appendRotated(path.join(dir, 'corrections.jsonl'), {
      ts, session, kind: hit.kind, signals: hit.signals, words: words.slice(0, MAX_WORDS),
      doing: recentTools(input, projectDir), turn,
    }, projectDir);
  }
  if (!prev) dropOldStates(path.dirname(stateFile));
  const saved = safeWriteFlag(stateFile, JSON.stringify({ turn, keys: wordKeys(words.slice(0, MAX_PREV_CHARS)) }));
  if (!saved.ok) hookFailed('correction-capture', saved.error);
}

try { main(); } catch (err) { hookFailed('correction-capture', err); }

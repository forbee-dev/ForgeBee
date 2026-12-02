#!/usr/bin/env node
/**
 * statusline.js — one-line ForgeBee status for the Claude Code `statusLine` setting.
 * Reads only <project>/.claude/session-cache/statusline.json, which session-load.js writes.
 * It runs no git, no network, no child process. A missing or bad cache prints nothing.
 * Always exits 0.
 */

const fs = require('fs');
const path = require('path');

const count = (v) => (Number.isInteger(v) && v > 0 ? v : 0);

/**
 * @param {object|null} cache - parsed cache file
 * @returns {string} the line, or '' when the cache is not an object
 */
function render(cache) {
  if (!cache || typeof cache !== 'object' || Array.isArray(cache)) return '';
  const parts = ['FB'];
  const pending = count(cache.pending);
  const dead = count(cache.deadHooks);
  const gate = count(cache.gateUnlabeled);
  if (pending) parts.push(`${pending} pending`);
  if (dead) parts.push(`${dead} dead hook${dead === 1 ? '' : 's'}`);
  if (gate) parts.push(`${gate} gate row${gate === 1 ? '' : 's'} to label`);
  return parts.join(' · ');
}

// Claude Code sends the session JSON on stdin; a missing or unreadable stdin falls back to the env and cwd.
function projectDir() {
  if (process.env.CLAUDE_PROJECT_DIR) return process.env.CLAUDE_PROJECT_DIR;
  try {
    if (!process.stdin.isTTY) {
      const input = JSON.parse(fs.readFileSync(0, 'utf8'));
      const dir = (input.workspace && input.workspace.project_dir) || input.cwd;
      if (typeof dir === 'string' && dir) return dir;
    }
  } catch { /* use cwd */ }
  return process.cwd();
}

function main() {
  try {
    const file = path.join(path.resolve(projectDir()), '.claude', 'session-cache', 'statusline.json');
    const line = render(JSON.parse(fs.readFileSync(file, 'utf8')));
    if (line) process.stdout.write(`${line}\n`);
  } catch { /* no cache, or a bad one: print nothing */ }
}

module.exports = { render };

if (require.main === module) {
  main();
  process.exit(0);
}

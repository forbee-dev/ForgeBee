#!/usr/bin/env node
/**
 * harness-env.test.js — the harness gives each scenario a temp HOME and project folder,
 * so a scenario that forgets its own cannot write into the real ones.
 *
 * Run: node forgebee/eval/harness/run.js harness-env
 */

const assert = require('assert');
const os = require('os');
const path = require('path');

// Only the harness sets FORGEBEE_ROOT; a direct run has nothing to check.
if (!process.env.FORGEBEE_ROOT) {
  console.log('harness-env: skipped outside the harness');
  process.exit(0);
}

const under = (dir, p) => {
  const rel = path.relative(dir, p || '');
  return Boolean(rel) && !rel.startsWith('..') && !path.isAbsolute(rel);
};

const tmp = process.env.TMPDIR;
assert.ok(under(tmp, process.env.HOME), `HOME ${process.env.HOME} is not under ${tmp}`);
assert.strictEqual(os.homedir(), process.env.HOME);
assert.ok(under(tmp, process.env.CLAUDE_PROJECT_DIR), `CLAUDE_PROJECT_DIR ${process.env.CLAUDE_PROJECT_DIR} is not under ${tmp}`);
console.log('harness-env: all passed');

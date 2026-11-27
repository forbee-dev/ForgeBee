#!/usr/bin/env node
/**
 * check-drift.test.js — Fixture trees for scripts/check-drift.js.
 *
 * Run: node forgebee/eval/scenarios/check-drift.test.js
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
const SCRIPT = path.join(REPO_ROOT, 'scripts', 'check-drift.js');

let passed = 0;
let failed = 0;
const errors = [];

function test(name, fn) {
  try {
    fn();
    passed++;
  } catch (e) {
    failed++;
    errors.push({ name, message: e.message });
  }
}

function write(root, rel, content) {
  const p = path.join(root, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content);
}

function run(root, ...flags) {
  return spawnSync('node', [SCRIPT, root, ...flags], { encoding: 'utf8', env: { ...process.env, HOME: path.join(root, '.home'), CLAUDE_PROJECT_DIR: root } });
}

const CLEAN_BODY = [
  'Read `${CLAUDE_PLUGIN_ROOT}/skills/alpha/SKILL.md` first.',
  'Pattern: `${CLAUDE_PLUGIN_ROOT}/skills/<name>/SKILL.md`.',
  'Dispatch `forgebee:helper` or run `/forgebee:go`. Placeholder: `forgebee:<name>`.',
  'Invoke `Skill({ skill: "alpha" })` or `Skill({ skill: "go" })`.',
  'Use the `opus` alias.',
].join('\n');

// One extra line in the helper agent body; the rest of the tree is clean.
function tree(extra = '') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-drift-'));
  write(root, 'forgebee/agents/helper.md', `---\nname: helper\n---\n\n${CLEAN_BODY}\n${extra}\n`);
  write(root, 'forgebee/skills/alpha/SKILL.md', '---\nname: alpha\n---\n\nBody.\n');
  write(root, 'forgebee/commands/go.md', '---\nname: go\n---\n\nBody.\n');
  return root;
}

test('clean fixture -> 0, strict -> 0, no findings', () => {
  const r = run(tree(), '--strict');
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /0 flagged/);
});

test('dead path -> 1 with --strict', () => {
  const r = run(tree('See `${CLAUDE_PLUGIN_ROOT}/skills/gone/SKILL.md`.'), '--strict');
  assert.strictEqual(r.status, 1, r.stdout);
  assert.match(r.stdout, /\[High\] dead-path/);
});

test('dead path -> 0 without --strict (advisory default)', () => {
  const r = run(tree('See `${CLAUDE_PLUGIN_ROOT}/skills/gone/SKILL.md`.'));
  assert.strictEqual(r.status, 0, r.stdout);
  assert.match(r.stdout, /High 1/);
});

test('path with an anchor resolves to the file', () => {
  assert.strictEqual(run(tree('See `${CLAUDE_PLUGIN_ROOT}/skills/alpha/SKILL.md#method`.'), '--strict').status, 0);
});

test('unknown agent -> 1 with --strict', () => {
  const r = run(tree('Dispatch `forgebee:ghost-agent`.'), '--strict');
  assert.strictEqual(r.status, 1, r.stdout);
  assert.match(r.stdout, /unknown-name/);
});

test('unknown Skill() name -> 1 with --strict', () => {
  const r = run(tree('Invoke `Skill({ skill: "nope" })`.'), '--strict');
  assert.strictEqual(r.status, 1, r.stdout);
  assert.match(r.stdout, /unknown-skill/);
});

test('pinned model id -> 1 with --strict', () => {
  const r = run(tree('Run on claude-opus-4-1 only.'), '--strict');
  assert.strictEqual(r.status, 1, r.stdout);
  assert.match(r.stdout, /pinned-model/);
});

test('phrase drift is Medium in prose, never fails --strict', () => {
  const r = run(tree('This step is not optional.'), '--strict');
  assert.strictEqual(r.status, 0, r.stdout);
  assert.match(r.stdout, /\[Medium\] not-optional/);
});

test('phrase in backticks, blockquote, or code fence drops to Low', () => {
  const r = run(tree('Cite `MANDATORY` here.\n> This rule is not optional.\n```\nNON-NEGOTIABLE\n```'));
  assert.strictEqual(r.status, 0, r.stdout);
  assert.match(r.stdout, /Medium 0 · Low 3/);
});

test('file length alone is no finding', () => {
  const r = run(tree('Plain line.\n'.repeat(2000)), '--strict');
  assert.strictEqual(r.status, 0, r.stdout);
  assert.match(r.stdout, /0 flagged/);
});

test('missing skills directory -> 2', () => {
  const root = tree();
  fs.rmSync(path.join(root, 'forgebee/skills'), { recursive: true });
  assert.strictEqual(run(root).status, 2);
});

test('live tree -> 0', () => {
  assert.strictEqual(run(REPO_ROOT).status, 0);
});

console.log(`Results: ${passed} passed, ${failed} failed, ${passed + failed} total`);
for (const { name, message } of errors) {
  console.log(`  FAIL: ${name}\n        ${message}`);
}
process.exit(failed > 0 ? 1 : 0);

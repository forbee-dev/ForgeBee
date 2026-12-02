#!/usr/bin/env node
/**
 * repo-checks.test.js — Fixture trees for check-hooks, check-frontmatter,
 * check-shared-blocks, and the exit-2 path of the older gates.
 *
 * Run: node forgebee/eval/scenarios/repo-checks.test.js
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
const SCRIPTS = path.join(REPO_ROOT, 'scripts');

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

function run(script, root) {
  const r = spawnSync('node', [path.join(SCRIPTS, script), root], { encoding: 'utf8', env: { ...process.env, HOME: path.join(root, '.home'), CLAUDE_PROJECT_DIR: root } });
  return r.status;
}

const hooksJson = (...scripts) =>
  JSON.stringify({
    hooks: {
      Stop: [{ hooks: scripts.map((s) => ({ type: 'command', command: `node \${CLAUDE_PLUGIN_ROOT}/hooks/scripts/${s}` })) }],
    },
  });

function hooksTree(registered, onDisk) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-hooks-'));
  write(root, 'forgebee/hooks/hooks.json', hooksJson(...registered));
  for (const f of onDisk) write(root, `forgebee/hooks/scripts/${f}`, '');
  return root;
}

const agent = (fm, body = 'Body text.\n') => `---\n${fm}\n---\n\n${body}`;

function agentTree(files, skills = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-fm-'));
  fs.mkdirSync(path.join(root, 'forgebee', 'skills'), { recursive: true });
  for (const [name, content] of Object.entries(files)) write(root, `forgebee/agents/${name}.md`, content);
  for (const [name, content] of Object.entries(skills)) write(root, `forgebee/skills/${name}/SKILL.md`, content);
  return root;
}

// ── check-hooks ──────────────────────────────────────────────────────────

test('check-hooks: registered scripts only -> 0', () => {
  assert.strictEqual(run('check-hooks.js', hooksTree(['a.js'], ['a.js'])), 0);
});

test('check-hooks: unregistered script -> 1', () => {
  assert.strictEqual(run('check-hooks.js', hooksTree(['a.js'], ['a.js', 'b.js'])), 1);
});

test('check-hooks: registered script missing on disk -> 1', () => {
  assert.strictEqual(run('check-hooks.js', hooksTree(['a.js', 'gone.js'], ['a.js'])), 1);
});

test('check-hooks: unregistered _lib.js -> 0', () => {
  assert.strictEqual(run('check-hooks.js', hooksTree(['a.js'], ['a.js', '_lib.js'])), 0);
});

test('check-hooks: broken hooks.json -> 2', () => {
  const root = hooksTree(['a.js'], ['a.js']);
  write(root, 'forgebee/hooks/hooks.json', '{ not json');
  assert.strictEqual(run('check-hooks.js', root), 2);
});

test('check-hooks: missing hooks.json -> 2', () => {
  assert.strictEqual(run('check-hooks.js', fs.mkdtempSync(path.join(os.tmpdir(), 'fb-empty-'))), 2);
});

// ── check-frontmatter ────────────────────────────────────────────────────

const GOOD = agent('name: a\ndescription: d\ntools: Read\nmodel: opus\ncolor: red');

test('check-frontmatter: valid agent -> 0', () => {
  assert.strictEqual(run('check-frontmatter.js', agentTree({ a: GOOD })), 0);
});

test('check-frontmatter: model opus-4 -> 1', () => {
  assert.strictEqual(run('check-frontmatter.js', agentTree({ a: agent('name: a\ndescription: d\nmodel: opus-4') })), 1);
});

test('check-frontmatter: main-thread agent without model -> 0', () => {
  assert.strictEqual(run('check-frontmatter.js', agentTree({ a: agent('name: a\ndescription: d', '') })), 0);
});

test('check-frontmatter: subagent without model -> 1', () => {
  assert.strictEqual(run('check-frontmatter.js', agentTree({ a: agent('name: a\ndescription: d') })), 1);
});

test('check-frontmatter: ignored plugin-agent key permissionMode -> 1', () => {
  assert.strictEqual(run('check-frontmatter.js', agentTree({ a: agent('name: a\ndescription: d\nmodel: opus\npermissionMode: plan') })), 1);
});

test('check-frontmatter: invalid effort -> 1', () => {
  assert.strictEqual(run('check-frontmatter.js', agentTree({ a: agent('name: a\ndescription: d\nmodel: opus\neffort: huge') })), 1);
});

test('check-frontmatter: skill with version -> 0', () => {
  const root = agentTree({ a: GOOD }, { s: agent('name: s\ndescription: d\nversion: 1.0.0') });
  assert.strictEqual(run('check-frontmatter.js', root), 0);
});

test('check-frontmatter: skill key evals -> 1', () => {
  const root = agentTree({ a: GOOD }, { s: agent('name: s\ndescription: d\nevals: x') });
  assert.strictEqual(run('check-frontmatter.js', root), 1);
});

test('check-frontmatter: missing agents dir -> 2', () => {
  assert.strictEqual(run('check-frontmatter.js', fs.mkdtempSync(path.join(os.tmpdir(), 'fb-empty-'))), 2);
});

// ── check-shared-blocks ──────────────────────────────────────────────────

const TEMPLATE = (marker, body) => `# ${marker}\n\n> intro\n\n## Block\n\n${body}\n`;

function blockTree(agentBody) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-blocks-'));
  write(root, 'forgebee/templates/prompt-defense-baseline.md', TEMPLATE('p', 'Line one.\nLine two.'));
  write(root, 'forgebee/templates/karpathy-principles.md', TEMPLATE('k', 'Rule A.'));
  write(root, 'forgebee/agents/a.md', agent('name: a', agentBody));
  return root;
}

const MATCHING = '<!-- prompt-defense-baseline -->\n## Block\n\nLine one.\nLine two.\n\nMore.\n';

test('check-shared-blocks: matching block -> 0', () => {
  assert.strictEqual(run('check-shared-blocks.js', blockTree(MATCHING)), 0);
});

test('check-shared-blocks: drifted block -> 1', () => {
  assert.strictEqual(run('check-shared-blocks.js', blockTree(MATCHING.replace('Line two.', 'Line 2.'))), 1);
});

test('check-shared-blocks: agent without marker -> 0', () => {
  assert.strictEqual(run('check-shared-blocks.js', blockTree('No marker here.\n')), 0);
});

test('check-shared-blocks: missing template -> 2', () => {
  const root = blockTree(MATCHING);
  fs.unlinkSync(path.join(root, 'forgebee/templates/karpathy-principles.md'));
  assert.strictEqual(run('check-shared-blocks.js', root), 2);
});

// ── check-fs-writes ──────────────────────────────────────────────────────

function fsTree(code) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-fsw-'));
  write(root, 'forgebee/hooks/scripts/a.js', code);
  write(root, 'forgebee/hooks/scripts/_common.js', "fs.unlinkSync(f);\n");
  return root;
}

test('check-fs-writes: helpers only, _common.js exempt -> 0', () => {
  assert.strictEqual(run('check-fs-writes.js', fsTree("writeNoFollow(f, 'x');\n// fs.unlinkSync(f) in a comment\n")), 0);
});

test('check-fs-writes: direct write or delete -> 1', () => {
  for (const call of ['fs.unlinkSync(f);', 'fs.rmSync(f);', 'fs.renameSync(a, b);', "fs.writeFileSync(f, 'x');", "fs.appendFileSync(f, 'x');", "common.writeFile(f, 'x');"]) {
    assert.strictEqual(run('check-fs-writes.js', fsTree(`${call}\n`)), 1, call);
  }
});

test('check-fs-writes: allow comment with a reason -> 0, without a reason -> 1', () => {
  assert.strictEqual(run('check-fs-writes.js', fsTree('fs.unlinkSync(f); // fs-direct: user-scope file\n')), 0);
  assert.strictEqual(run('check-fs-writes.js', fsTree('fs.unlinkSync(f); // fs-direct:\n')), 1);
});

test('check-fs-writes: no hooks folder -> 2', () => {
  assert.strictEqual(run('check-fs-writes.js', fs.mkdtempSync(path.join(os.tmpdir(), 'fb-empty-'))), 2);
});

// ── Live tree ────────────────────────────────────────────────────────────

test('new checks pass on the live tree', () => {
  for (const s of ['check-hooks.js', 'check-frontmatter.js', 'check-shared-blocks.js', 'check-fs-writes.js']) {
    assert.strictEqual(run(s, REPO_ROOT), 0, s);
  }
});

console.log(`Results: ${passed} passed, ${failed} failed, ${passed + failed} total`);
for (const { name, message } of errors) {
  console.log(`  FAIL: ${name}\n        ${message}`);
}
process.exit(failed > 0 ? 1 : 0);

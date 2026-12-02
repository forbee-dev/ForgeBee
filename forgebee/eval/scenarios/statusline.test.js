#!/usr/bin/env node
/**
 * statusline.test.js — status line render, and the cache that session-load writes.
 *
 * Run: node forgebee/eval/scenarios/statusline.test.js
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const TOOL = path.join(ROOT, 'tools', 'statusline.js');
const SESSION_LOAD = path.join(ROOT, 'hooks', 'scripts', 'session-load.js');
const { render } = require(TOOL);

let failed = 0;
function test(name, fn) {
  try {
    fn();
  } catch (e) {
    failed++;
    console.log(`  FAIL: ${name}\n        ${e.message}`);
  }
}

const dirs = [];
// session-load registers the project under HOME: a real HOME would collect one test entry per run.
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-statusline-home-'));
dirs.push(HOME);
function project(cacheText) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-statusline-'));
  dirs.push(d);
  if (cacheText !== undefined) {
    fs.mkdirSync(path.join(d, '.claude', 'session-cache'), { recursive: true });
    fs.writeFileSync(path.join(d, '.claude', 'session-cache', 'statusline.json'), cacheText);
  }
  return d;
}

const envFor = (dir) => ({ ...process.env, HOME, CLAUDE_PROJECT_DIR: dir });

function runTool(dir, input = '{}') {
  return spawnSync('node', [TOOL], { input, encoding: 'utf8', env: envFor(dir) });
}

test('cache gives one line', () => {
  const d = project(JSON.stringify({ pending: 2, deadHooks: 1, gateUnlabeled: 0, ts: '2026-01-01T00:00:00Z' }));
  const r = runTool(d);
  assert.strictEqual(r.status, 0);
  assert.strictEqual(r.stdout, 'FB · 2 pending · 1 dead hook\n');
});

test('plural and gate rows', () => {
  assert.strictEqual(render({ pending: 0, deadHooks: 3, gateUnlabeled: 4 }), 'FB · 3 dead hooks · 4 gate rows to label');
});

test('all zero gives the bare marker', () => {
  assert.strictEqual(render({ pending: 0, deadHooks: 0, gateUnlabeled: 0 }), 'FB');
});

test('bad field values are ignored', () => {
  assert.strictEqual(render({ pending: '9', deadHooks: -1, gateUnlabeled: 1.5 }), 'FB');
});

test('no cache prints nothing and exits 0', () => {
  const r = runTool(project());
  assert.strictEqual(r.status, 0);
  assert.strictEqual(r.stdout, '');
  assert.strictEqual(r.stderr, '');
});

test('corrupt cache prints nothing and exits 0', () => {
  for (const text of ['{not json', '', 'null', '[1,2]', '"x"', '\u0000\u0001']) {
    const r = runTool(project(text));
    assert.strictEqual(r.status, 0, text);
    assert.strictEqual(r.stdout, '', text);
  }
});

test('project dir comes from stdin when the env is unset', () => {
  const d = project(JSON.stringify({ pending: 1 }));
  const env = { ...process.env, HOME };
  delete env.CLAUDE_PROJECT_DIR;
  const r = spawnSync('node', [TOOL], { input: JSON.stringify({ workspace: { project_dir: d } }), encoding: 'utf8', env });
  assert.strictEqual(r.status, 0);
  assert.strictEqual(r.stdout, 'FB · 1 pending\n');
});

test('render source holds no git, network or child process call', () => {
  const src = fs.readFileSync(TOOL, 'utf8');
  for (const bad of ['child_process', 'require(\'http', 'require(\'https', 'fetch(', 'require(\'net']) {
    assert.ok(!src.includes(bad), bad);
  }
});

test('session-load writes the cache file, with no temp file left', () => {
  const d = project();
  const r = spawnSync('node', [SESSION_LOAD], { input: '{}', encoding: 'utf8', env: envFor(d) });
  assert.strictEqual(r.status, 0);
  const dir = path.join(d, '.claude', 'session-cache');
  const cache = JSON.parse(fs.readFileSync(path.join(dir, 'statusline.json'), 'utf8'));
  for (const k of ['pending', 'deadHooks', 'gateUnlabeled']) assert.ok(Number.isInteger(cache[k]) && cache[k] >= 0, k);
  assert.ok(Number.isFinite(Date.parse(cache.ts)));
  assert.deepStrictEqual(fs.readdirSync(dir).filter((f) => f.endsWith('.tmp')), []);
  // The project registry lands in the temp HOME, never in the user's real one.
  assert.ok(fs.existsSync(path.join(HOME, '.claude', 'forgebee-learning', 'projects.json')));
});

test('session-load counts unlabeled would-block rows', () => {
  const d = project();
  const logs = path.join(d, '.claude', 'logs');
  fs.mkdirSync(logs, { recursive: true });
  const row = (id, block) => JSON.stringify({ id, block, ts: new Date().toISOString(), gate: 'done' });
  fs.writeFileSync(path.join(logs, 'gates.jsonl'), [row('a', true), row('b', true), row('c', false)].join('\n') + '\n');
  fs.writeFileSync(path.join(logs, 'gate-labels.jsonl'), JSON.stringify({ id: 'a', label: 'right', ts: new Date().toISOString() }) + '\n');
  spawnSync('node', [SESSION_LOAD], { input: '{}', encoding: 'utf8', env: envFor(d) });
  const cache = JSON.parse(fs.readFileSync(path.join(d, '.claude', 'session-cache', 'statusline.json'), 'utf8'));
  assert.strictEqual(cache.gateUnlabeled, 1);
});

test('session-load stays exit 0 when the cache folder cannot be made', () => {
  const d = project();
  fs.writeFileSync(path.join(d, '.claude'), 'a file, not a folder');
  const r = spawnSync('node', [SESSION_LOAD], { input: '{}', encoding: 'utf8', env: envFor(d) });
  assert.strictEqual(r.status, 0);
});

for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
if (failed) {
  console.log(`statusline: ${failed} test(s) failed`);
  process.exit(1);
}
console.log('statusline: all tests passed');

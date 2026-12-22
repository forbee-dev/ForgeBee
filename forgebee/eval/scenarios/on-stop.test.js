#!/usr/bin/env node
/**
 * on-stop.test.js — the project Stop hook template: opt-in, exit codes, 3-try cap, per-project counter.
 * Temp dirs only; TMPDIR is per case so counters do not leak.
 *
 * Run: node forgebee/eval/scenarios/on-stop.test.js
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const HOOK = path.resolve(__dirname, '..', '..', 'skills', 'forgebee-setup', 'references', 'on-stop.sh');

let failed = 0;
let ran = 0;
function test(name, fn) {
  ran++;
  try {
    fn();
  } catch (e) {
    failed++;
    console.log(`  FAIL: ${name}\n        ${e.message}`);
  }
}

const tmpDirs = [];
function tmp() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'on-stop-'));
  tmpDirs.push(d);
  return d;
}

// A project whose check.sh logs each run to a marker outside the project and passes or fails per a control file.
function makeProject(sandbox) {
  const project = path.join(sandbox, 'project');
  fs.mkdirSync(path.join(project, 'scripts'), { recursive: true });
  const marker = path.join(sandbox, 'marker');
  const control = path.join(sandbox, 'control');
  fs.writeFileSync(control, 'pass');
  fs.writeFileSync(path.join(project, 'scripts', 'check.sh'),
    `echo ran >> '${marker}'\nif [ "$(cat '${control}')" = pass ]; then exit 0; fi\necho 'FAILED: sample-check'\nexit 1\n`);
  const setCheck = (v) => fs.writeFileSync(control, v);
  const runs = () => (fs.existsSync(marker) ? fs.readFileSync(marker, 'utf8').split('\n').filter(Boolean).length : 0);
  return { project, setCheck, runs, tmpdir: path.join(sandbox, 'tmpdir') };
}

function stop(p, env) {
  fs.mkdirSync(p.tmpdir, { recursive: true });
  const base = { ...process.env, CLAUDE_PROJECT_DIR: p.project, TMPDIR: p.tmpdir };
  delete base.CLAUDE_CODE_REMOTE;
  delete base.FORGEBEE_STOP_CHECK;
  return spawnSync('bash', [HOOK], { env: { ...base, ...env }, encoding: 'utf8' });
}

const CLOUD = { CLAUDE_CODE_REMOTE: 'true' };

test('local, no opt-in → exit 0, check.sh not run', () => {
  const p = makeProject(tmp());
  p.setCheck('fail');
  const r = stop(p, {});
  assert.strictEqual(r.status, 0);
  assert.strictEqual(p.runs(), 0, 'check.sh ran');
});

test('cloud + passing check → exit 0', () => {
  const p = makeProject(tmp());
  const r = stop(p, CLOUD);
  assert.strictEqual(r.status, 0);
  assert.strictEqual(p.runs(), 1);
});

test('cloud + failing check → exit 2, failure on stderr, stdout ends "Checks failed"', () => {
  const p = makeProject(tmp());
  p.setCheck('fail');
  const r = stop(p, CLOUD);
  assert.strictEqual(r.status, 2);
  assert.ok(r.stderr.includes('FAILED: sample-check'), r.stderr);
  assert.strictEqual(r.stdout.trim().split('\n').pop(), 'Checks failed');
});

test('local opt-in FORGEBEE_STOP_CHECK=1 + failing check → exit 2', () => {
  const p = makeProject(tmp());
  p.setCheck('fail');
  assert.strictEqual(stop(p, { FORGEBEE_STOP_CHECK: '1' }).status, 2);
});

test('4th consecutive failure → exit 0 with systemMessage', () => {
  const p = makeProject(tmp());
  p.setCheck('fail');
  for (let i = 1; i <= 3; i++) assert.strictEqual(stop(p, CLOUD).status, 2, `try ${i}`);
  const r = stop(p, CLOUD);
  assert.strictEqual(r.status, 0);
  assert.ok(JSON.parse(r.stdout.trim().split('\n').pop()).systemMessage.includes('three tries'), r.stdout);
});

test('a pass resets the counter', () => {
  const p = makeProject(tmp());
  p.setCheck('fail');
  assert.strictEqual(stop(p, CLOUD).status, 2);
  assert.strictEqual(stop(p, CLOUD).status, 2);
  p.setCheck('pass');
  assert.strictEqual(stop(p, CLOUD).status, 0);
  p.setCheck('fail');
  for (let i = 1; i <= 3; i++) assert.strictEqual(stop(p, CLOUD).status, 2, `try ${i} after reset`);
});

test('two projects keep separate counters', () => {
  const a = makeProject(tmp());
  const b = makeProject(tmp());
  b.tmpdir = a.tmpdir; // same TMPDIR: only the project dir tells them apart
  a.setCheck('fail');
  b.setCheck('fail');
  for (let i = 0; i < 3; i++) assert.strictEqual(stop(a, CLOUD).status, 2);
  assert.strictEqual(stop(b, CLOUD).status, 2, 'b is on its first failure');
});

test('writes nothing inside the project', () => {
  const p = makeProject(tmp());
  p.setCheck('fail');
  stop(p, CLOUD);
  assert.deepStrictEqual(fs.readdirSync(p.project), ['scripts']);
  assert.deepStrictEqual(fs.readdirSync(path.join(p.project, 'scripts')), ['check.sh']);
});

test('no TMPDIR: private folder under HOME, nothing in /tmp', () => {
  const sandbox = tmp();
  const p = makeProject(sandbox);
  p.setCheck('fail');
  const home = path.join(sandbox, 'home');
  fs.mkdirSync(home);
  const env = { ...process.env, ...CLOUD, CLAUDE_PROJECT_DIR: p.project, HOME: home };
  delete env.TMPDIR;
  delete env.FORGEBEE_STOP_CHECK;
  const inTmp = () => fs.readdirSync('/tmp').filter(f => f.startsWith('forgebee-check-'));
  const before = inTmp();
  const r = spawnSync('bash', [HOOK], { env, encoding: 'utf8' });
  assert.strictEqual(r.status, 2, r.stderr);
  const dir = path.join(home, '.cache', 'forgebee');
  assert.strictEqual(fs.statSync(dir).mode & 0o777, 0o700, 'folder mode');
  const files = fs.readdirSync(dir);
  assert.ok(files.some(f => f.endsWith('.tries')) && files.some(f => f.endsWith('.log')), files.join());
  assert.deepStrictEqual(inTmp().filter(f => !before.includes(f)), [], 'new file in /tmp');
});

test('symlinked private folder → exit 1, nothing written through it', () => {
  const sandbox = tmp();
  const p = makeProject(sandbox);
  p.setCheck('fail');
  const target = path.join(sandbox, 'target');
  fs.mkdirSync(target);
  fs.mkdirSync(p.tmpdir, { recursive: true });
  fs.symlinkSync(target, path.join(p.tmpdir, 'forgebee'));
  const r = stop(p, CLOUD);
  assert.strictEqual(r.status, 1, r.stderr);
  assert.ok(r.stderr.includes('symlink'), r.stderr);
  assert.deepStrictEqual(fs.readdirSync(target), [], 'file written through the symlink');
  assert.strictEqual(p.runs(), 0, 'check.sh ran');
});

for (const d of tmpDirs) fs.rmSync(d, { recursive: true, force: true });

if (failed) {
  console.log(`on-stop: ${failed} of ${ran} failed`);
  process.exit(1);
}
console.log(`on-stop: ${ran} passed`);

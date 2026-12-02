#!/usr/bin/env node
/**
 * leak-scan.test.js — rule, term, allowlist, binary, and exit-code tests for scripts/leak-scan.js
 *
 * Run: node forgebee/eval/scenarios/leak-scan.test.js
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const SCRIPT = path.resolve(__dirname, '../../../scripts/leak-scan.js');
const REPO_ROOT = path.resolve(__dirname, '../../..');
const { scan } = require(SCRIPT);
// A temp HOME: a spawned script must never read or write the user's real home folder.
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'leak-scan-home-'));
const ENV = { ...process.env, HOME, CLAUDE_PROJECT_DIR: HOME };

let failed = 0;
function test(name, fn) {
  try {
    fn();
  } catch (e) {
    failed++;
    console.log(`  FAIL: ${name}\n        ${e.message}`);
  }
}

// Fixtures are built at run time so this file holds no key-shaped literal.
const FIXTURES = {
  'secret:aws-access-key': `k = "${'AKIA' + 'ABCDEFGHIJKLMNOP'}"`,
  'secret:github-token': `t = "${'ghp_' + 'a1B2c3D4e5F6g7H8i9J0k1L2'}"`,
  'private-key': `${'-----BEGIN ' + 'RSA PRIVATE KEY-----'}\nabc\n${'-----END ' + 'RSA PRIVATE KEY-----'}`,
  'home-path': `cd ${'/Users/' + 'alice' + '/work'}`,
  'private-ip': `host = ${['192', '168', '1', '20'].join('.')}`,
  'env-secret': `${'DB_' + 'PASSWORD'}=${'hunter2' + 'hunter2'}`,
};

function makeRepo(files, { allow } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leak-scan-'));
  const git = (...a) => execFileSync('git', a, { cwd: dir, stdio: 'ignore' });
  git('init', '-q');
  fs.mkdirSync(path.join(dir, 'forgebee/hooks/scripts'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'scripts'), { recursive: true });
  fs.copyFileSync(
    path.join(REPO_ROOT, 'forgebee/hooks/scripts/_common.js'),
    path.join(dir, 'forgebee/hooks/scripts/_common.js')
  );
  if (allow) fs.writeFileSync(path.join(dir, 'scripts/leak-scan-allow.json'), JSON.stringify(allow));
  for (const [name, content] of Object.entries(files)) {
    fs.writeFileSync(path.join(dir, name), content);
  }
  git('add', '-A');
  return dir;
}

function rulesOf(hits) {
  return hits.map(h => h.rule);
}

for (const [rule, content] of Object.entries(FIXTURES)) {
  test(`rule ${rule} hits`, () => {
    const dir = makeRepo({ 'a.txt': content });
    assert.ok(rulesOf(scan(dir)).includes(rule), `expected ${rule}`);
  });
}

test('placeholder home path and public IP do not hit', () => {
  const dir = makeRepo({ 'a.txt': 'cd /Users/you/x\ncd /home/user/x\nip 8.8.8.8\n' });
  assert.deepStrictEqual(scan(dir), []);
});

test('placeholder env assignment does not hit', () => {
  const dir = makeRepo({ 'a.txt': 'API_KEY=<your-key>\nAPI_TOKEN=${TOKEN}\n' });
  assert.deepStrictEqual(scan(dir), []);
});

test('SENSITIVE_TERMS term hits, case-insensitive', () => {
  const term = 'Acme' + 'Widgets';
  const dir = makeRepo({ 'a.txt': `see ${term.toUpperCase()} notes` });
  assert.deepStrictEqual(rulesOf(scan(dir, { terms: `other|${term}` })), ['sensitive-term']);
  assert.deepStrictEqual(scan(dir, { terms: '' }), []);
});

test('allowlist suppresses by path and rule only', () => {
  const files = { 'a.txt': FIXTURES['home-path'], 'b.txt': FIXTURES['home-path'] };
  const dir = makeRepo(files, { allow: [{ path: 'a.txt', rule: 'home-path' }] });
  assert.deepStrictEqual(scan(dir).map(h => h.file), ['b.txt']);
  const other = makeRepo(files, { allow: [{ path: 'a.txt', rule: 'private-ip' }] });
  assert.strictEqual(scan(other).length, 2);
});

test('binary file is skipped', () => {
  const dir = makeRepo({ 'a.bin': Buffer.concat([Buffer.from([0, 1, 2]), Buffer.from(FIXTURES['home-path'])]) });
  assert.deepStrictEqual(scan(dir), []);
});

test('file over 1 MB is skipped', () => {
  const dir = makeRepo({ 'big.txt': FIXTURES['home-path'] + '\n' + 'x'.repeat(1024 * 1024) });
  assert.deepStrictEqual(scan(dir), []);
});

test('CLI exits 1 on hit and 0 when clean', () => {
  const dirty = makeRepo({ 'a.txt': FIXTURES['private-ip'] });
  assert.strictEqual(spawnSync('node', [SCRIPT], { cwd: dirty, env: ENV }).status, 1);
  const clean = makeRepo({ 'a.txt': 'hello\n' });
  assert.strictEqual(spawnSync('node', [SCRIPT], { cwd: clean, env: ENV }).status, 0);
});

test('CLI output does not print the matched secret', () => {
  const dir = makeRepo({ 'a.txt': FIXTURES['secret:github-token'] });
  const r = spawnSync('node', [SCRIPT], { cwd: dir, encoding: 'utf8', env: ENV });
  assert.ok(!r.stdout.includes('ghp_') && !r.stderr.includes('ghp_'));
});

test('--staged scans only staged files', () => {
  const dir = makeRepo({ 'a.txt': 'hello\n' });
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-qm', 'x'], { cwd: dir, stdio: 'ignore' });
  fs.writeFileSync(path.join(dir, 'b.txt'), FIXTURES['private-ip']);
  execFileSync('git', ['add', 'b.txt'], { cwd: dir });
  assert.deepStrictEqual(scan(dir, { staged: true }).map(h => h.file), ['b.txt']);
});

test('CLI exits 2 outside a git repo', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leak-scan-nogit-'));
  const r = spawnSync('node', [SCRIPT], { cwd: dir, env: { ...ENV, GIT_CEILING_DIRECTORIES: path.dirname(dir) } });
  assert.strictEqual(r.status, 2);
});

fs.rmSync(HOME, { recursive: true, force: true });
if (failed) {
  console.log(`\n${failed} test(s) failed`);
  process.exit(1);
}
console.log('leak-scan: all tests passed');

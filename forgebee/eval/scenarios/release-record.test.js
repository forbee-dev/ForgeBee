#!/usr/bin/env node
/**
 * release-record.test.js — changelog coverage of commits, in a temporary git repo.
 *
 * Run: node forgebee/eval/scenarios/release-record.test.js
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const SCRIPT = path.resolve(__dirname, '..', '..', '..', 'scripts', 'release-record.js');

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
// A temp HOME: a spawned script must never read or write the user's real home folder.
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-release-home-'));
dirs.push(HOME);
const ENV = { ...process.env, HOME, CLAUDE_PROJECT_DIR: HOME };
function newRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-release-record-'));
  dirs.push(dir);
  const git = (...a) => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  git('init', '-q');
  // Local identity only: the real config stays untouched.
  git('config', 'user.name', 'Test User');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'tag.gpgsign', 'false');
  return {
    dir,
    git,
    commit(file, subject) {
      fs.writeFileSync(path.join(dir, file), `${subject}\n${Math.random()}\n`);
      git('add', '-A');
      git('commit', '-q', '-m', subject);
      return git('rev-parse', 'HEAD').trim();
    },
    changelog(body) {
      fs.writeFileSync(path.join(dir, 'CHANGELOG.md'), `# Changelog\n\n## [1.1.0] - 2026-01-01\n\n${body}\n\n## [1.0.0] - 2025-01-01\n\n- old\n`);
    },
  };
}

function check(repo, version = '1.1.0') {
  const r = spawnSync('node', [SCRIPT, 'check', version, '--root', repo.dir], { encoding: 'utf8', env: ENV });
  return { code: r.status, out: r.stdout + r.stderr };
}

test('covered by SHA', () => {
  const r = newRepo();
  r.commit('a.txt', 'feat: base');
  r.git('tag', 'v1.0.0');
  const sha = r.commit('b.txt', 'feat: cache the lookup');
  r.changelog(`- done in ${sha.slice(0, 7)}`);
  assert.strictEqual(check(r).code, 0);
});

test('covered by subject, case and punctuation ignored', () => {
  const r = newRepo();
  r.commit('a.txt', 'feat: base');
  r.git('tag', 'v1.0.0');
  r.commit('b.txt', 'fix(api): Retry, on timeout!');
  r.changelog('- retry on TIMEOUT');
  assert.strictEqual(check(r).code, 0);
});

test('uncovered commit exits 1 and is listed', () => {
  const r = newRepo();
  r.commit('a.txt', 'feat: base');
  r.git('tag', 'v1.0.0');
  const sha = r.commit('b.txt', 'feat: add the widget');
  r.changelog('- something else');
  const res = check(r);
  assert.strictEqual(res.code, 1);
  assert.ok(res.out.includes(sha.slice(0, 7)), res.out);
});

test('commits before the last tag are ignored', () => {
  const r = newRepo();
  r.commit('a.txt', 'feat: old work');
  r.git('tag', 'v1.0.0');
  r.changelog('- nothing');
  assert.strictEqual(check(r).code, 0);
});

test('no tag: every commit counts', () => {
  const r = newRepo();
  r.commit('a.txt', 'feat: first');
  r.commit('b.txt', 'feat: second');
  r.changelog('- first');
  const res = check(r);
  assert.strictEqual(res.code, 1);
  assert.ok(res.out.includes('feat: second') && !res.out.includes('feat: first'), res.out);
});

test('release commit that touches only the changelog is skipped', () => {
  const r = newRepo();
  r.commit('a.txt', 'feat: base');
  r.git('tag', 'v1.0.0');
  r.changelog('- nothing');
  r.git('add', '-A');
  r.git('commit', '-q', '-m', 'chore: release 1.1.0');
  assert.strictEqual(check(r).code, 0);
});

test('a release subject does not hide shipped files', () => {
  const r = newRepo();
  r.commit('a.txt', 'feat: base');
  r.git('tag', 'v1.0.0');
  r.commit('src.js', 'chore: release prep');
  r.changelog('- nothing');
  assert.strictEqual(check(r).code, 1);
});

test('empty commit ships nothing', () => {
  const r = newRepo();
  r.commit('a.txt', 'feat: base');
  r.git('tag', 'v1.0.0');
  r.git('commit', '-q', '--allow-empty', '-m', 'feat: empty');
  r.changelog('- nothing');
  assert.strictEqual(check(r).code, 0);
});

test('merge commits are skipped', () => {
  const r = newRepo();
  r.commit('a.txt', 'feat: base');
  r.git('tag', 'v1.0.0');
  const main = r.git('rev-parse', '--abbrev-ref', 'HEAD').trim();
  r.git('checkout', '-q', '-b', 'side');
  const sha = r.commit('s.txt', 'feat: side work');
  r.git('checkout', '-q', main);
  r.commit('m.txt', 'feat: main work');
  r.git('merge', '-q', '--no-ff', '-m', 'Merge branch side', 'side');
  r.changelog(`- side work ${sha.slice(0, 7)}\n- main work`);
  assert.strictEqual(check(r).code, 0);
});

test('a tag named like a git option exits 2 and writes no file', () => {
  const r = newRepo();
  r.commit('a.txt', 'feat: base');
  r.changelog('- base');
  const out = path.join(r.dir, 'pwned');
  // `git tag` refuses a leading dash; a fetched ref or update-ref does not.
  r.git('update-ref', `refs/tags/--output=${out}`, 'HEAD');
  const res = check(r);
  assert.strictEqual(res.code, 2, res.out);
  assert.ok(res.out.includes('unsafe tag name'), res.out);
  assert.deepStrictEqual(fs.readdirSync(r.dir).filter((f) => f.startsWith('pwned')), []);
});

test('missing changelog exits 2', () => {
  const r = newRepo();
  r.commit('a.txt', 'feat: base');
  assert.strictEqual(check(r).code, 2);
});

test('not a git repo exits 2', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-release-record-'));
  dirs.push(dir);
  fs.writeFileSync(path.join(dir, 'CHANGELOG.md'), '# Changelog\n');
  const res = spawnSync('node', [SCRIPT, 'check', '--root', dir], { encoding: 'utf8', env: { ...ENV, GIT_CEILING_DIRECTORIES: path.dirname(dir) } });
  assert.strictEqual(res.status, 2);
});

for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
if (failed) {
  console.log(`release-record: ${failed} test(s) failed`);
  process.exit(1);
}
console.log('release-record: all tests passed');

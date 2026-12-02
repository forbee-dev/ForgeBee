#!/usr/bin/env node
/**
 * notification.test.js — quiet hours, midnight wrap, per-session cap.
 * No real desktop notification: the unit tests inject notify, the CLI test sets FORGEBEE_NOTIFY_DRY=1.
 *
 * Run: node forgebee/eval/scenarios/notification.test.js
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const HOOK = path.resolve(__dirname, '..', '..', 'hooks', 'scripts', 'notification.js');
const { isQuiet, parseQuietHours, parseMax, run } = require(HOOK);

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
function tmp() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-notify-'));
  dirs.push(d);
  return d;
}
const at = (h, m = 0) => new Date(2026, 0, 15, h, m);

test('no configuration is never quiet', () => {
  for (const h of [0, 3, 12, 23]) assert.strictEqual(isQuiet(undefined, at(h)), false);
  assert.strictEqual(isQuiet('', at(3)), false);
});

test('invalid or empty window is never quiet', () => {
  for (const spec of ['abc', '25-08', '22-', '22-08-10', '08-08', '8:75-9']) {
    assert.strictEqual(parseQuietHours(spec), null, spec);
    assert.strictEqual(isQuiet(spec, at(3)), false, spec);
  }
});

test('same-day window: start inclusive, end exclusive', () => {
  assert.strictEqual(isQuiet('09-17', at(8, 59)), false);
  assert.strictEqual(isQuiet('09-17', at(9)), true);
  assert.strictEqual(isQuiet('09-17', at(16, 59)), true);
  assert.strictEqual(isQuiet('09-17', at(17)), false);
});

test('window that wraps midnight', () => {
  assert.strictEqual(isQuiet('22-08', at(21, 59)), false);
  assert.strictEqual(isQuiet('22-08', at(22)), true);
  assert.strictEqual(isQuiet('22-08', at(23, 30)), true);
  assert.strictEqual(isQuiet('22-08', at(0)), true);
  assert.strictEqual(isQuiet('22-08', at(7, 59)), true);
  assert.strictEqual(isQuiet('22-08', at(8)), false);
  assert.strictEqual(isQuiet('22-08', at(12)), false);
});

test('minutes are honored', () => {
  assert.strictEqual(isQuiet('22:30-06:15', at(22, 29)), false);
  assert.strictEqual(isQuiet('22:30-06:15', at(22, 30)), true);
  assert.strictEqual(isQuiet('22:30-06:15', at(6, 14)), true);
  assert.strictEqual(isQuiet('22:30-06:15', at(6, 15)), false);
});

test('cap value parsing', () => {
  assert.strictEqual(parseMax(undefined), 10);
  assert.strictEqual(parseMax('3'), 3);
  assert.strictEqual(parseMax('0'), 0);
  for (const bad of ['-1', 'x', '2.5', '']) assert.strictEqual(parseMax(bad), 10, bad);
});

test('cap stops notifications per session, not across sessions', () => {
  const projectDir = tmp();
  let shown = 0;
  const notify = () => { shown++; };
  const env = { FORGEBEE_NOTIFY_MAX: '2' };
  const go = (sessionId) => run({ env, now: at(12), projectDir, sessionId, notify });
  assert.strictEqual(go('s1'), 'sent');
  assert.strictEqual(go('s1'), 'sent');
  assert.strictEqual(go('s1'), 'capped');
  assert.strictEqual(shown, 2);
  assert.strictEqual(go('s2'), 'sent');
  assert.strictEqual(shown, 3);
});

test('default cap is 10', () => {
  const projectDir = tmp();
  let shown = 0;
  for (let i = 0; i < 12; i++) run({ env: {}, now: at(12), projectDir, sessionId: 's', notify: () => { shown++; } });
  assert.strictEqual(shown, 10);
});

test('quiet hours skip the notification and do not use the cap', () => {
  const projectDir = tmp();
  let shown = 0;
  const env = { FORGEBEE_QUIET_HOURS: '22-08', FORGEBEE_NOTIFY_MAX: '1' };
  assert.strictEqual(run({ env, now: at(23), projectDir, sessionId: 's', notify: () => { shown++; } }), 'quiet');
  assert.strictEqual(shown, 0);
  assert.strictEqual(run({ env, now: at(12), projectDir, sessionId: 's', notify: () => { shown++; } }), 'sent');
  assert.strictEqual(shown, 1);
});

test('a hostile session id stays inside the notify folder', () => {
  const projectDir = tmp();
  run({ env: {}, now: at(12), projectDir, sessionId: '../../../evil', notify: () => {} });
  const dir = path.join(projectDir, '.claude', 'session-cache', 'notify');
  assert.strictEqual(fs.readdirSync(dir).length, 1);
  assert.ok(!fs.existsSync(path.join(projectDir, 'evil.count')));
});

test('a failing notify call does not throw', () => {
  const projectDir = tmp();
  const res = run({ env: {}, now: at(12), projectDir, sessionId: 's', notify: () => { throw new Error('no daemon'); } });
  assert.strictEqual(res, 'failed');
});

test('hook CLI exits 0 and never blocks, dry mode prints', () => {
  const projectDir = tmp();
  const env = { ...process.env, HOME: tmp(), CLAUDE_PROJECT_DIR: projectDir, FORGEBEE_NOTIFY_DRY: '1', FORGEBEE_NOTIFY_MAX: '1' };
  delete env.FORGEBEE_QUIET_HOURS;
  const go = (input) => spawnSync('node', [HOOK], { input, encoding: 'utf8', env });
  const first = go(JSON.stringify({ session_id: 'cli' }));
  assert.strictEqual(first.status, 0);
  assert.ok(first.stdout.includes('needs your attention'), first.stdout);
  const second = go(JSON.stringify({ session_id: 'cli' }));
  assert.strictEqual(second.status, 0);
  assert.strictEqual(second.stdout, '');
  const garbage = go('not json');
  assert.strictEqual(garbage.status, 0);
  const empty = go('');
  assert.strictEqual(empty.status, 0);
});

test('hook CLI exits 0 when the cache path is unwritable', () => {
  const projectDir = tmp();
  fs.writeFileSync(path.join(projectDir, '.claude'), 'a file, not a folder');
  const env = { ...process.env, HOME: tmp(), CLAUDE_PROJECT_DIR: projectDir, FORGEBEE_NOTIFY_DRY: '1' };
  const r = spawnSync('node', [HOOK], { input: '{"session_id":"x"}', encoding: 'utf8', env });
  assert.strictEqual(r.status, 0);
});

for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
if (failed) {
  console.log(`notification: ${failed} test(s) failed`);
  process.exit(1);
}
console.log('notification: all tests passed');

#!/usr/bin/env node
/**
 * hooks-health.test.js — hook failure log, timing log, and hooks-health verdicts
 *
 * Run: node forgebee/eval/scenarios/hooks-health.test.js
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const COMMON = path.join(ROOT, 'hooks', 'scripts', '_common.js');
const HEALTH = path.join(ROOT, 'tools', 'hooks-health.js');
const { summarize, registeredHooks, SESSION_EVENTS } = require(HEALTH);

let failed = 0;
function test(name, fn) {
  try {
    fn();
  } catch (e) {
    failed++;
    console.log(`  FAIL: ${name}\n        ${e.message}`);
  }
}

const tmpDirs = [];
function tmp() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hooks-health-'));
  tmpDirs.push(d);
  return d;
}

// A temp HOME: a spawned hook or CLI must never read or write the user's real ~/.claude.
const HOME = tmp();

function runHook(body, { env = {}, guardOpts = '' } = {}) {
  const dir = tmp();
  const file = path.join(dir, 'fixture-hook.js');
  fs.writeFileSync(file, `const c = require(${JSON.stringify(COMMON)});\nc.hookGuard('fixture-hook'${guardOpts});\n${body}\n`);
  const res = spawnSync(process.execPath, [file], {
    env: { ...process.env, HOME, CLAUDE_PROJECT_DIR: dir, FORGEBEE_HOOK_LOG: '', ...env },
    encoding: 'utf8',
  });
  const logs = path.join(dir, '.claude', 'logs');
  const rows = (name) => {
    try { return fs.readFileSync(path.join(logs, name), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)); } catch { return []; }
  };
  return { res, dir, logs, errors: rows('hook-errors.jsonl'), timing: rows('hook-timing.jsonl') };
}

// ── hookGuard ───────────────────────────────────────────────────────────
test('a throwing hook exits 0 with one error row and one timing row', () => {
  const r = runHook("throw new Error('boom');");
  assert.strictEqual(r.res.status, 0);
  assert.strictEqual(r.errors.length, 1);
  assert.strictEqual(r.errors[0].hook, 'fixture-hook');
  assert.strictEqual(r.errors[0].error, 'boom');
  assert.strictEqual(r.timing.length, 1);
  assert.strictEqual(r.timing[0].code, 0);
});

test('a rejected promise exits 0 with one error row', () => {
  const r = runHook("Promise.reject(new Error('late'));");
  assert.strictEqual(r.res.status, 0);
  assert.strictEqual(r.errors.length, 1);
});

test('failClosed turns a crash into exit 2', () => {
  const r = runHook("throw new Error('boom');", { guardOpts: ', { failClosed: true }' });
  assert.strictEqual(r.res.status, 2);
  assert.match(r.res.stderr, /BLOCKED/);
  assert.strictEqual(r.errors.length, 1);
});

test('an intended block keeps exit 2 and writes no error row', () => {
  const r = runHook('process.exit(2);', { guardOpts: ', { every: true }' });
  assert.strictEqual(r.res.status, 2);
  assert.strictEqual(r.errors.length, 0);
  assert.strictEqual(r.timing[0].code, 2);
});

test('an intended pass keeps exit 0', () => {
  const r = runHook('process.exit(0);', { guardOpts: ', { every: true }' });
  assert.strictEqual(r.res.status, 0);
  assert.strictEqual(r.errors.length, 0);
});

test('every:true writes a timing row with ts, hook, ms, code', () => {
  const r = runHook('', { guardOpts: ', { every: true }' });
  assert.strictEqual(r.timing.length, 1);
  assert.deepStrictEqual(Object.keys(r.timing[0]).sort(), ['code', 'hook', 'ms', 'ts']);
});

test('a slow run writes a timing row without every', () => {
  const r = runHook('const end = Date.now() + 130; while (Date.now() < end) {}');
  assert.strictEqual(r.timing.length, 1);
  assert.ok(r.timing[0].ms >= 100);
});

test('hookFailed redacts secrets and cuts to 200 chars', () => {
  const key = `AKIA${'IOSFODNN7REALKEY'}`;
  const r = runHook(`c.hookFailed('fixture-hook', new Error('key ${key} ' + 'x'.repeat(500)));`);
  assert.strictEqual(r.errors.length, 1);
  assert.ok(!r.errors[0].error.includes(key));
  assert.ok(r.errors[0].error.length <= 200);
  assert.strictEqual(r.res.status, 0);
});

test('FORGEBEE_HOOK_LOG=0 writes nothing', () => {
  const r = runHook("throw new Error('boom');", { env: { FORGEBEE_HOOK_LOG: '0' } });
  assert.strictEqual(r.res.status, 0);
  assert.ok(!fs.existsSync(r.logs));
});

test('a log at the 256 KB cap rotates to .1', () => {
  const dir = tmp();
  const logs = path.join(dir, '.claude', 'logs');
  fs.mkdirSync(logs, { recursive: true });
  fs.writeFileSync(path.join(logs, 'hook-errors.jsonl'), 'x'.repeat(256 * 1024));
  const file = path.join(dir, 'h.js');
  fs.writeFileSync(file, `const c = require(${JSON.stringify(COMMON)}); c.hookGuard('fixture-hook'); throw new Error('boom');`);
  spawnSync(process.execPath, [file], { env: { ...process.env, HOME, CLAUDE_PROJECT_DIR: dir, FORGEBEE_HOOK_LOG: '' } });
  assert.strictEqual(fs.statSync(path.join(logs, 'hook-errors.jsonl.1')).size, 256 * 1024);
  assert.ok(fs.statSync(path.join(logs, 'hook-errors.jsonl')).size < 1024);
});

// ── hooks-health verdicts ───────────────────────────────────────────────
const cmd = (name) => ({ type: 'command', command: `node \${CLAUDE_PLUGIN_ROOT}/hooks/scripts/${name}.js`, timeout: 0 });
function fixtureHooks() {
  const reg = (name, timeout) => ({ hooks: [{ ...cmd(name), timeout }] });
  return {
    hooks: {
      SessionStart: [reg('session-load', 5), reg('h-alive', 5), reg('h-dead-error', 5), reg('h-dead-gap', 5), reg('h-none', 5), reg('h-recovered', 5)],
      PreToolUse: [reg('h-slow', 1), reg('h-risk', 1), reg('h-fast', 1)],
      PreCompact: [reg('h-rare', 5)],
    },
  };
}
const T0 = Date.parse('2026-01-01T00:00:00Z');
const at = (s) => new Date(T0 + s * 1000).toISOString();
const t = (hook, s, ms = 10, code = 0) => ({ ts: at(s), hook, ms, code });
const withT = (rows) => rows.map(r => ({ ...r, t: Date.parse(r.ts) }));

function fixtureLogs() {
  const timing = [
    t('session-load', 10), t('session-load', 20), t('session-load', 30), t('session-load', 40),
    t('h-alive', 30), t('h-alive', 40),
    t('h-dead-error', 10), t('h-dead-error', 35),
    t('h-dead-gap', 5),
    t('h-recovered', 12), t('h-recovered', 25),
    t('h-rare', 1),
    ...[100, 200, 600, 650, 700].map((ms, i) => t('h-slow', 50 + i, ms)),
    ...[100, 950].map((ms, i) => t('h-risk', 50 + i, ms)),
    ...[5, 6, 7, 8].map((ms, i) => t('h-fast', 50 + i, ms)),
  ];
  const errors = [
    { ts: at(35), hook: 'h-dead-error', error: 'boom' },
    { ts: at(12), hook: 'h-recovered', error: 'old' },
  ];
  return { timing: withT(timing), errors: withT(errors) };
}

const verdicts = () => Object.fromEntries(summarize({ hooksJson: fixtureHooks(), ...fixtureLogs() }).hooks.map(h => [h.hook, h]));

test('verdict alive for a hook with recent ok rows', () => assert.strictEqual(verdicts()['h-alive'].verdict, 'alive'));
test('verdict dead for an error after the last ok row', () => assert.strictEqual(verdicts()['h-dead-error'].verdict, 'dead'));
test('verdict dead for a session hook silent in the last 3 sessions', () => assert.strictEqual(verdicts()['h-dead-gap'].verdict, 'dead'));
test('verdict no-evidence for a hook with no rows', () => assert.strictEqual(verdicts()['h-none'].verdict, 'no-evidence'));
test('an old error before a later ok row stays alive', () => assert.strictEqual(verdicts()['h-recovered'].verdict, 'alive'));
test('a rare-event hook with an old row stays alive', () => assert.strictEqual(verdicts()['h-rare'].verdict, 'alive'));
test('sessions count the session-load rows', () => {
  assert.strictEqual(summarize({ hooksJson: fixtureHooks(), ...fixtureLogs() }).sessions, 4);
});
test('p95 at 50 % of the timeout flags slow', () => {
  assert.strictEqual(verdicts()['h-slow'].p95Ms, 700);
  assert.strictEqual(verdicts()['h-slow'].timing, 'slow');
});
test('p95 at 90 % of the timeout flags timeout-risk', () => assert.strictEqual(verdicts()['h-risk'].timing, 'timeout-risk'));
test('a fast hook has no timing flag', () => assert.strictEqual(verdicts()['h-fast'].timing, 'ok'));

test('the CLI reads fixture files and prints JSON', () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'hooks.json'), JSON.stringify(fixtureHooks()));
  const { timing, errors } = fixtureLogs();
  const strip = (rows) => rows.map(({ t: _t, ...r }) => JSON.stringify(r)).join('\n') + '\n';
  fs.writeFileSync(path.join(dir, 'hook-timing.jsonl'), strip(timing));
  fs.writeFileSync(path.join(dir, 'hook-errors.jsonl'), strip(errors));
  const res = spawnSync(process.execPath, [HEALTH, '--json', '--logs', dir, '--hooks', path.join(dir, 'hooks.json')], { encoding: 'utf8', env: { ...process.env, HOME, CLAUDE_PROJECT_DIR: dir } });
  assert.strictEqual(res.status, 0);
  const out = JSON.parse(res.stdout);
  assert.strictEqual(out.hooks.find(h => h.hook === 'h-dead-error').verdict, 'dead');
});

test('the CLI exits 2 when hooks.json is unreadable', () => {
  const dir = tmp();
  const res = spawnSync(process.execPath, [HEALTH, '--hooks', path.join(dir, 'missing.json')], { encoding: 'utf8', env: { ...process.env, HOME, CLAUDE_PROJECT_DIR: dir } });
  assert.strictEqual(res.status, 2);
});

test('every hook on an every-session event logs every run, so "dead" is never a sampling gap', () => {
  const reg = registeredHooks(JSON.parse(fs.readFileSync(path.join(ROOT, 'hooks', 'hooks.json'), 'utf8')));
  const sampled = [];
  for (const [name, info] of reg) {
    if (![...info.events].some(e => SESSION_EVENTS.has(e))) continue;
    const file = path.join(ROOT, 'hooks', 'scripts', `${name}.js`);
    if (!fs.existsSync(file)) continue;
    const src = fs.readFileSync(file, 'utf8');
    if (!new RegExp(`hookGuard\\('${name}',\\s*\\{[^}]*\\bevery:\\s*true`).test(src)) sampled.push(name);
  }
  assert.deepStrictEqual(sampled, []);
});

test('a symlink at a hook log path is refused: its target gets no row', () => {
  const target = path.join(tmp(), 'target.txt');
  fs.writeFileSync(target, 'keep\n');
  const dir = tmp();
  fs.mkdirSync(path.join(dir, '.claude', 'logs'), { recursive: true });
  fs.symlinkSync(target, path.join(dir, '.claude', 'logs', 'hook-errors.jsonl'));
  const file = path.join(dir, 'h.js');
  fs.writeFileSync(file, `const c = require(${JSON.stringify(COMMON)}); c.hookGuard('fixture-hook'); throw new Error('boom');`);
  const res = spawnSync(process.execPath, [file], { env: { ...process.env, HOME, CLAUDE_PROJECT_DIR: dir, FORGEBEE_HOOK_LOG: '' } });
  assert.strictEqual(res.status, 0);
  assert.strictEqual(fs.readFileSync(target, 'utf8'), 'keep\n');
});

for (const d of tmpDirs) fs.rmSync(d, { recursive: true, force: true });

if (failed) {
  console.log(`\n${failed} test(s) failed`);
  process.exit(1);
}
console.log('hooks-health: all tests passed');

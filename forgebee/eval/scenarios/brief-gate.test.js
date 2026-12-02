#!/usr/bin/env node
/**
 * brief-gate.test.js — brief gate logic on Task|Agent dispatches, shadow and enforce modes.
 *
 * Run: node forgebee/eval/scenarios/brief-gate.test.js
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const HOOK = path.resolve(__dirname, '..', '..', 'hooks', 'scripts', 'brief-gate.js');
const SECRET_WORD = 'zebracanary';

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
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'brief-gate-'));
  tmpDirs.push(d);
  return d;
}

// A temp HOME: the hook must never read or write the user's real ~/.claude.
const HOME = tmp();

// The owner's ~/.claude/forgebee/gates.json is the only switch.
const ENFORCE_HOME = tmp();
fs.mkdirSync(path.join(ENFORCE_HOME, '.claude', 'forgebee'), { recursive: true });
fs.writeFileSync(path.join(ENFORCE_HOME, '.claude', 'forgebee', 'gates.json'), JSON.stringify({ brief: 'enforce' }));

function run(dir, toolInput, { tool = 'Agent', env = {} } = {}) {
  const e = { ...process.env, HOME, CLAUDE_PROJECT_DIR: dir, FORGEBEE_HOOK_LOG: '0', ...env };
  return spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify({ hook_event_name: 'PreToolUse', session_id: 's1', tool_name: tool, tool_input: toolInput }),
    env: e,
    encoding: 'utf8',
  });
}

function rows(dir) {
  const f = path.join(dir, '.claude', 'logs', 'gates.jsonl');
  if (!fs.existsSync(f)) return [];
  return fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
}

const VAGUE = `Clean up the login flow ${SECRET_WORD} and make it nicer.`;

test('sonnet + no criteria + no path → would-block row, shadow prints nothing', () => {
  const dir = tmp();
  const r = run(dir, { subagent_type: 'forgebee:backend-engineer', model: 'sonnet', prompt: VAGUE });
  assert.strictEqual(r.status, 0);
  assert.strictEqual(r.stdout, '');
  const all = rows(dir);
  assert.strictEqual(all.length, 1);
  assert.strictEqual(all[0].gate, 'brief');
  assert.strictEqual(all[0].block, true);
  assert.strictEqual(all[0].mode, 'shadow');
  assert.strictEqual(all[0].reason, 'brief-without-criteria');
  assert.strictEqual(all[0].detail.prompt_len, VAGUE.length);
  assert.strictEqual(all[0].detail.signal, '');
  assert.strictEqual(all[0].detail.has_path, false);
});

test('haiku is below design too', () => {
  const dir = tmp();
  run(dir, { model: 'haiku', prompt: VAGUE }, { tool: 'Task' });
  assert.strictEqual(rows(dir)[0].block, true);
});

test('with a file path → pass', () => {
  for (const prompt of ['Fix the bug in src/auth/login.ts.', 'See login.ts:42 for the bug.']) {
    const dir = tmp();
    const r = run(dir, { model: 'sonnet', prompt });
    assert.strictEqual(r.stdout, '');
    assert.strictEqual(rows(dir)[0].block, false, prompt);
    assert.strictEqual(rows(dir)[0].detail.has_path, true);
  }
});

test('with an acceptance signal → pass, signal recorded', () => {
  const dir = tmp();
  run(dir, { model: 'sonnet', prompt: 'Clean up login. Done when the tests pass.' });
  const row = rows(dir)[0];
  assert.strictEqual(row.block, false);
  assert.strictEqual(row.detail.signal, 'done when');
});

test('opus or no model → pass, no row', () => {
  for (const ti of [{ model: 'opus', prompt: VAGUE }, { prompt: VAGUE }]) {
    const dir = tmp();
    const r = run(dir, ti);
    assert.strictEqual(r.stdout, '');
    assert.strictEqual(rows(dir).length, 0);
  }
});

test('other tool → no row', () => {
  const dir = tmp();
  run(dir, { model: 'sonnet', prompt: VAGUE }, { tool: 'Bash' });
  assert.strictEqual(rows(dir).length, 0);
});

test('gate row holds no prompt text', () => {
  const dir = tmp();
  run(dir, { model: 'sonnet', prompt: VAGUE, description: SECRET_WORD });
  assert.ok(!fs.readFileSync(path.join(dir, '.claude', 'logs', 'gates.jsonl'), 'utf8').includes(SECRET_WORD));
});

test('enforce prints a PreToolUse deny with the fix', () => {
  const dir = tmp();
  const r = run(dir, { model: 'sonnet', prompt: VAGUE }, { env: { HOME: ENFORCE_HOME } });
  assert.strictEqual(r.status, 0);
  const out = JSON.parse(r.stdout).hookSpecificOutput;
  assert.strictEqual(out.hookEventName, 'PreToolUse');
  assert.strictEqual(out.permissionDecision, 'deny');
  assert.strictEqual(out.permissionDecisionReason, 'A brief below design tier needs acceptance criteria or file paths. Add them, or raise the tier.');
});

test('enforce with a good brief → no output', () => {
  const dir = tmp();
  const r = run(dir, { model: 'sonnet', prompt: 'Edit src/a.js.' }, { env: { HOME: ENFORCE_HOME } });
  assert.strictEqual(r.stdout, '');
});

test('enforce deny writes a dispatch_denied audit row with the tool_use_id', () => {
  const dir = tmp();
  const e = { ...process.env, HOME: ENFORCE_HOME, CLAUDE_PROJECT_DIR: dir, FORGEBEE_HOOK_LOG: '0' };
  spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify({ hook_event_name: 'PreToolUse', session_id: 's1', tool_use_id: 'toolu_x', tool_name: 'Agent', tool_input: { subagent_type: 'forgebee:backend-engineer', model: 'sonnet', prompt: VAGUE } }),
    env: e,
    encoding: 'utf8',
  });
  const auditDir = path.join(dir, '.claude', 'audit');
  const audit = fs.readdirSync(auditDir).flatMap(f => fs.readFileSync(path.join(auditDir, f), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)));
  assert.deepStrictEqual(audit.map(r => [r.type, r.tool_use_id, r.agent]), [['dispatch_denied', 'toolu_x', 'forgebee:backend-engineer']]);
});

test('shadow writes no audit row', () => {
  const dir = tmp();
  run(dir, { model: 'sonnet', prompt: VAGUE });
  assert.ok(!fs.existsSync(path.join(dir, '.claude', 'audit')));
});

test('a long word with no space or slash stays fast', () => {
  const dir = tmp();
  const t0 = Date.now();
  // The old FILE_PATH regex took about 0.5 s on 20,000 characters and grows with the square.
  for (const prompt of ['a'.repeat(200000), 'a-'.repeat(100000)]) {
    assert.strictEqual(run(dir, { model: 'sonnet', prompt }).status, 0);
  }
  assert.ok(Date.now() - t0 < 10000, `took ${Date.now() - t0} ms`);
  assert.strictEqual(rows(dir).filter(r => r.block).length, 2);
});

test('many long words with slashes stay fast; the scan stops at 64 KB', () => {
  const dir = tmp();
  // About 200 KB. The old regex took about 20 ms per word here: over 8 s, past the 5 s hook timeout.
  const prompt = `${'/.'.repeat(256)} `.repeat(400);
  const t0 = Date.now();
  assert.strictEqual(run(dir, { model: 'sonnet', prompt }).status, 0);
  assert.ok(Date.now() - t0 < 3000, `took ${Date.now() - t0} ms`);
  run(dir, { model: 'sonnet', prompt: `${'word '.repeat(14000)} src/a.js` });
  assert.deepStrictEqual(rows(dir).map(r => r.block), [true, true]);
});

test('path shapes: dir/name.ext and name.ext:line pass; bare words do not', () => {
  const dir = tmp();
  for (const prompt of ['Edit src/a.js now', 'see app.test.ts:42 first', 'fix ./lib/x.php', 'see a-b.c:7,']) {
    run(dir, { model: 'sonnet', prompt });
  }
  for (const prompt of ['tidy the /thing up', 'version 1.2 is out', 'a/b without a dot', 'x.y:12z']) {
    run(dir, { model: 'sonnet', prompt });
  }
  assert.deepStrictEqual(rows(dir).map(r => r.block), [false, false, false, false, true, true, true, true]);
});

test('a symlink at gates.jsonl is refused: its target gets no row', () => {
  const dir = tmp();
  const target = path.join(tmp(), 'target.txt');
  fs.writeFileSync(target, 'keep\n');
  fs.mkdirSync(path.join(dir, '.claude', 'logs'), { recursive: true });
  fs.symlinkSync(target, path.join(dir, '.claude', 'logs', 'gates.jsonl'));
  assert.strictEqual(run(dir, { model: 'sonnet', prompt: VAGUE }).status, 0);
  assert.strictEqual(fs.readFileSync(target, 'utf8'), 'keep\n');
});

test('a symlinked .claude/logs folder is refused too', () => {
  const dir = tmp();
  const elsewhere = tmp();
  fs.mkdirSync(path.join(dir, '.claude'), { recursive: true });
  fs.symlinkSync(elsewhere, path.join(dir, '.claude', 'logs'));
  assert.strictEqual(run(dir, { model: 'sonnet', prompt: VAGUE }).status, 0);
  assert.deepStrictEqual(fs.readdirSync(elsewhere), []);
});

test('malformed stdin → exit 0, no output', () => {
  const dir = tmp();
  const r = spawnSync(process.execPath, [HOOK], { input: 'nope', env: { ...process.env, HOME, CLAUDE_PROJECT_DIR: dir, FORGEBEE_HOOK_LOG: '0' }, encoding: 'utf8' });
  assert.strictEqual(r.status, 0);
  assert.strictEqual(r.stdout, '');
});

for (const d of tmpDirs) fs.rmSync(d, { recursive: true, force: true });

if (failed) {
  console.log(`brief-gate: ${failed} of ${ran} failed`);
  process.exit(1);
}
console.log(`brief-gate: ${ran} passed`);

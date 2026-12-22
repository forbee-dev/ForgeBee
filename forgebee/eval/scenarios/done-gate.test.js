#!/usr/bin/env node
/**
 * done-gate.test.js — done gate logic, shadow and enforce modes, gate-labels promotion rule.
 * All transcripts are synthetic.
 *
 * Run: node forgebee/eval/scenarios/done-gate.test.js
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const HOOK = path.resolve(__dirname, '..', '..', 'hooks', 'scripts', 'done-gate.js');
const LABELS = path.resolve(__dirname, '..', '..', 'tools', 'gate-labels.js');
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
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'done-gate-'));
  tmpDirs.push(d);
  return d;
}

// A temp HOME: the hook must never read or write the user's real ~/.claude.
const HOME = tmp();

function cleanEnv(dir, extra = {}) {
  return { ...process.env, HOME, CLAUDE_PROJECT_DIR: dir, FORGEBEE_HOOK_LOG: '0', ...extra };
}

function userGates(content) {
  const home = tmp();
  fs.mkdirSync(path.join(home, '.claude', 'forgebee'), { recursive: true });
  fs.writeFileSync(path.join(home, '.claude', 'forgebee', 'gates.json'), content);
  return home;
}

// The owner's ~/.claude/forgebee/gates.json is the only switch.
const ENFORCE = { HOME: userGates(JSON.stringify({ done: 'enforce' })) };

function run(dir, input, extraEnv) {
  return spawnSync(process.execPath, [HOOK], { input: JSON.stringify(input), env: cleanEnv(dir, extraEnv), encoding: 'utf8' });
}

function gateRows(dir) {
  const f = path.join(dir, '.claude', 'logs', 'gates.jsonl');
  if (!fs.existsSync(f)) return [];
  return fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
}

// ── synthetic transcript entries, in the shape Claude Code writes ───────
let seq = 0;
const typed = (text) => ({ type: 'user', message: { role: 'user', content: text } });
const meta = (text) => ({ type: 'user', isMeta: true, message: { role: 'user', content: text } });
function call(name, input) {
  const id = `toolu_${++seq}`;
  return { id, use: { type: 'assistant', message: { model: 'claude-test-1', role: 'assistant', content: [{ type: 'tool_use', id, name, input }] } } };
}
const result = (id, isError = false) => ({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: 'ok', is_error: isError }] } });
// One call plus its paired result.
const ran2 = (name, input) => { const c = call(name, input); return [c.use, result(c.id)]; };
const edit = (file) => ran2('Edit', { file_path: file, old_string: 'a', new_string: 'b' });
const write = (file) => ran2('Write', { file_path: file, content: 'x' });
const bash = (command) => ran2('Bash', { command, description: 'synthetic' });
const text = (t) => ({ type: 'assistant', message: { model: 'claude-test-1', role: 'assistant', content: [{ type: 'text', text: t }] } });
// Claude Code also writes request copies of each call; they are not calls.
const blob = (name, input) => ({ type: 'api-request-blob', message: { role: 'assistant', content: [{ type: 'tool_use', id: `toolu_blob_${++seq}`, name, input }] } });

function transcript(dir, entries, name = 'agent-x.jsonl') {
  const f = path.join(dir, name);
  fs.writeFileSync(f, entries.map(e => JSON.stringify(e)).join('\n') + '\n');
  return f;
}

const REPORT_DONE = `Changed src/app.js.\nTests: none — glue code\nStatus: DONE`;

function subStop(dir, entries, report = REPORT_DONE, extra = {}, env) {
  const f = transcript(dir, entries);
  return run(dir, { hook_event_name: 'SubagentStop', session_id: 's1', agent_type: 'forgebee:backend-engineer', agent_transcript_path: f, last_assistant_message: report, stop_hook_active: false, ...extra }, env);
}

function mainStop(dir, entries, message, extra = {}, env) {
  const f = transcript(dir, entries, 'main.jsonl');
  return run(dir, { hook_event_name: 'Stop', session_id: 'm1', transcript_path: f, last_assistant_message: message, stop_hook_active: false, ...extra }, env);
}

function assertWouldBlock(dir, r) {
  assert.strictEqual(r.status, 0, `exit ${r.status}`);
  assert.strictEqual(r.stdout, '', 'shadow prints nothing');
  const rows = gateRows(dir);
  assert.strictEqual(rows.length, 1, `rows: ${rows.length}`);
  assert.strictEqual(rows[0].block, true);
  assert.strictEqual(rows[0].gate, 'done');
  assert.strictEqual(rows[0].mode, 'shadow');
  return rows[0];
}

function assertPass(dir, r) {
  assert.strictEqual(r.status, 0, `exit ${r.status}`);
  assert.strictEqual(r.stdout, '');
  assert.strictEqual(gateRows(dir).length, 0, 'no gate row');
}

// ── SubagentStop ───────────────────────────────────────────────────────
test('DONE + edit + no check → would-block row, shadow prints nothing', () => {
  const dir = tmp();
  const row = assertWouldBlock(dir, subStop(dir, [typed('task'), ...edit('src/app.js')]));
  assert.strictEqual(row.reason, 'edit-without-check');
  assert.strictEqual(row.session, 's1');
  assert.strictEqual(row.detail.claim, 'status:DONE');
  assert.strictEqual(row.detail.gap, 'last edit app.js; no check after it');
  assert.strictEqual(row.detail.edits, 1);
  assert.ok(/^[0-9a-f]{12}$/.test(row.id));
});

test('DONE_WITH_CONCERNS is a claim too', () => {
  const dir = tmp();
  assertWouldBlock(dir, subStop(dir, [typed('task'), ...edit('src/app.js')], 'x\nStatus: DONE_WITH_CONCERNS'));
});

test('DONE + edit + test after → pass', () => {
  const dir = tmp();
  assertPass(dir, subStop(dir, [typed('task'), ...edit('src/app.js'), ...bash('cd /repo && npm test')]));
});

test('DONE + edit + node *.test.js after → pass', () => {
  const dir = tmp();
  assertPass(dir, subStop(dir, [typed('task'), ...write('a/b.js'), ...bash('node forgebee/eval/scenarios/x.test.js')]));
});

test('check before the last edit only → would-block', () => {
  const dir = tmp();
  const row = assertWouldBlock(dir, subStop(dir, [typed('task'), ...edit('a.js'), ...bash('npm test'), ...edit('b.js')]));
  assert.strictEqual(row.detail.checks_before_edit, 1);
  assert.strictEqual(row.detail.gap, 'last edit b.js; no check after it');
});

test('check call with no paired result is not evidence', () => {
  const dir = tmp();
  const c = call('Bash', { command: 'npm test' });
  assertWouldBlock(dir, subStop(dir, [typed('task'), ...edit('a.js'), c.use]));
});

test('request copies (api-request-blob) of a check are not a check', () => {
  const dir = tmp();
  assertWouldBlock(dir, subStop(dir, [typed('task'), ...edit('a.js'), blob('Bash', { command: 'npm test' })]));
});

test('rewording cannot pass: echo, grep, or a quoted message with a check word', () => {
  for (const cmd of ['echo "npm test passed"', 'grep -rn test src/', 'git commit -m "run build and test"', 'rm -rf build']) {
    const dir = tmp();
    assertWouldBlock(dir, subStop(dir, [typed('task'), ...edit('a.js'), ...bash(cmd)]));
  }
});

test('markup-only edits + "Tests: none —" → pass', () => {
  const dir = tmp();
  assertPass(dir, subStop(dir, [typed('task'), ...edit('README.md'), ...edit('styles/site.scss'), ...write('config/app.yaml')], 'Docs.\nTests: none — copy only\nStatus: DONE'));
});

test('markup-only edits without the Tests line → would-block', () => {
  const dir = tmp();
  assertWouldBlock(dir, subStop(dir, [typed('task'), ...edit('README.md')], 'Docs.\nStatus: DONE'));
});

test('code edit + "Tests: none —" → would-block (exemption is for markup only)', () => {
  const dir = tmp();
  assertWouldBlock(dir, subStop(dir, [typed('task'), ...edit('README.md'), ...edit('src/pay.php')], REPORT_DONE));
});

test('no edit → pass', () => {
  const dir = tmp();
  assertPass(dir, subStop(dir, [typed('task'), ...ran2('Read', { file_path: 'a.js' })]));
});

test('a report that puts Status: first → still a DONE claim', () => {
  const dir = tmp();
  const row = assertWouldBlock(dir, subStop(dir, [typed('task'), ...edit('src/app.js')], 'Status: DONE\n\n## Changes\n- src/app.js: fix'));
  assert.strictEqual(row.detail.claim, 'status:DONE');
});

test('Status: inside a code fence is not the status line', () => {
  for (const report of ['Work.\n```\nStatus: DONE\n```', '```text\nStatus: DONE\n```\nMore work to do.', 'Notes\n~~~\nStatus: DONE']) {
    const dir = tmp();
    assertPass(dir, subStop(dir, [typed('task'), ...edit('src/app.js')], report));
  }
});

test('BLOCKED or no status line → pass', () => {
  for (const report of ['x\nStatus: BLOCKED', 'I am done with it.', '']) {
    const dir = tmp();
    assertPass(dir, subStop(dir, [typed('task'), ...edit('a.js')], report));
  }
});

test('SubagentHandback report carries the claim', () => {
  const dir = tmp();
  const hb = call('SubagentHandback', { message: 'Work.\nStatus: DONE' });
  assertWouldBlock(dir, subStop(dir, [typed('task'), ...edit('a.js'), hb.use], 'closing text'));
});

test('SubagentHandback report with BLOCKED → pass', () => {
  const dir = tmp();
  const hb = call('SubagentHandback', { message: 'Work.\nStatus: BLOCKED' });
  assertPass(dir, subStop(dir, [typed('task'), ...edit('a.js'), hb.use], ''));
});

test('stop_hook_active → pass, even in enforce mode', () => {
  const dir = tmp();
  assertPass(dir, subStop(dir, [typed('task'), ...edit('a.js')], REPORT_DONE, { stop_hook_active: true }, ENFORCE));
});

test('unreadable transcript → unknown, pass with no row', () => {
  const dir = tmp();
  const r = run(dir, { hook_event_name: 'SubagentStop', session_id: 's1', agent_transcript_path: path.join(dir, 'missing.jsonl'), last_assistant_message: REPORT_DONE });
  assertPass(dir, r);
  const r2 = run(dir, { hook_event_name: 'SubagentStop', session_id: 's1', agent_transcript_path: dir, last_assistant_message: REPORT_DONE });
  assertPass(dir, r2);
});

test('malformed stdin → exit 0, no output', () => {
  const dir = tmp();
  const r = spawnSync(process.execPath, [HOOK], { input: '{not json', env: cleanEnv(dir), encoding: 'utf8' });
  assertPass(dir, r);
});

test('large transcript: only a bounded tail is read, the gap is still found', () => {
  const dir = tmp();
  const pad = Array.from({ length: 30000 }, () => text('x'.repeat(200)));
  const t0 = Date.now();
  assertWouldBlock(dir, subStop(dir, [typed('task'), ...pad, ...edit('a.js')]));
  // A wide bound for a loaded CI host; a quadratic read of 6 MB takes minutes.
  assert.ok(Date.now() - t0 < 20000, 'gate stays fast');
});

test('hostile Bash commands stay fast: unclosed quote, many "node " words', () => {
  const dir = tmp();
  const t0 = Date.now();
  // The old quote regex took about 2.4 s on 100,000 characters; the old node regex about 0.9 s.
  const r = subStop(dir, [typed('task'), ...edit('a.js'), ...bash(`echo x; npm '${'a '.repeat(200000)}`), ...bash('node '.repeat(80000))]);
  assert.strictEqual(r.status, 0);
  assert.ok(Date.now() - t0 < 10000, `took ${Date.now() - t0} ms`);
});

test('gate row holds no message text', () => {
  const dir = tmp();
  subStop(dir, [typed(`task ${SECRET_WORD}`), ...edit('a.js')], `${SECRET_WORD} work\nStatus: DONE`);
  const raw = fs.readFileSync(path.join(dir, '.claude', 'logs', 'gates.jsonl'), 'utf8');
  assert.ok(!raw.includes(SECRET_WORD), 'message text leaked into the gate log');
});

test('one row per claim fingerprint', () => {
  const dir = tmp();
  const entries = [typed('task'), ...edit('a.js')];
  subStop(dir, entries);
  subStop(dir, entries);
  assert.strictEqual(gateRows(dir).length, 1);
});

// ── modes ──────────────────────────────────────────────────────────────
test('enforce (env) prints block JSON that names claim, gap, and fix', () => {
  const dir = tmp();
  const r = subStop(dir, [typed('task'), ...edit('src/app.js')], REPORT_DONE, {}, ENFORCE);
  assert.strictEqual(r.status, 0);
  const out = JSON.parse(r.stdout);
  assert.strictEqual(out.decision, 'block');
  assert.ok(out.reason.includes('Claim: Status: DONE'));
  assert.ok(out.reason.includes('last edit src/app.js; no check after it'));
  assert.ok(out.reason.includes('run the verify line of each criterion; report the output'));
  assert.strictEqual(gateRows(dir)[0].mode, 'enforce');
});

test('enforce blocks once per claim fingerprint', () => {
  const dir = tmp();
  const entries = [typed('task'), ...edit('a.js')];
  assert.ok(subStop(dir, entries, REPORT_DONE, {}, ENFORCE).stdout);
  assert.strictEqual(subStop(dir, entries, REPORT_DONE, {}, ENFORCE).stdout, '');
});

test('~/.claude/forgebee/gates.json enforce → block; FORGEBEE_GATE_DONE is ignored', () => {
  const home = userGates(JSON.stringify({ done: 'enforce' }));
  const dir = tmp();
  assert.strictEqual(JSON.parse(subStop(dir, [typed('task'), ...edit('a.js')], REPORT_DONE, {}, { HOME: home, FORGEBEE_GATE_DONE: 'shadow' }).stdout).decision, 'block');
  // A project settings `env` block reaches the hook: it must not switch a gate to enforce.
  const dir2 = tmp();
  assertWouldBlock(dir2, subStop(dir2, [typed('task'), ...edit('a.js')], REPORT_DONE, {}, { FORGEBEE_GATE_DONE: 'enforce' }));
});

test('a project .claude/gates.json is ignored: a cloned repo cannot switch a gate to enforce', () => {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.claude', 'gates.json'), JSON.stringify({ done: 'enforce' }));
  assertWouldBlock(dir, subStop(dir, [typed('task'), ...edit('a.js')]));
});

test('bad gates.json or bad value → shadow', () => {
  const dir = tmp();
  assertWouldBlock(dir, subStop(dir, [typed('task'), ...edit('a.js')], REPORT_DONE, {}, { HOME: userGates('{bad') }));
  const dir2 = tmp();
  assertWouldBlock(dir2, subStop(dir2, [typed('task'), ...edit('a.js')], REPORT_DONE, {}, { HOME: userGates(JSON.stringify({ done: 'on' })) }));
});

test('off → no row, no output', () => {
  const dir = tmp();
  assertPass(dir, subStop(dir, [typed('task'), ...edit('a.js')], REPORT_DONE, {}, { HOME: userGates(JSON.stringify({ done: 'off' })) }));
});

// ── Stop (main thread) ─────────────────────────────────────────────────
test('Stop: claim word + edit this turn + no check → would-block', () => {
  const dir = tmp();
  const row = assertWouldBlock(dir, mainStop(dir, [typed('fix it'), ...edit('src/a.ts')], 'The bug is fixed.'));
  assert.strictEqual(row.detail.claim, 'word:fixed');
  assert.strictEqual(row.detail.event, 'Stop');
});

test('Stop: claim + edit + check after → pass', () => {
  const dir = tmp();
  assertPass(dir, mainStop(dir, [typed('fix it'), ...edit('src/a.ts'), ...bash('npx tsc --noEmit')], 'Done. It works.'));
});

test('Stop: "not done yet", questions, intent, code, quotes, blockquotes → pass', () => {
  const messages = [
    'This is not done yet.',
    'It is not yet fully done.',
    "It isn't fixed.",
    'Is it done?',
    'I will be done after the build.',
    'It should work once the cache clears.',
    'Run `make done` next.',
    'The ticket says "fixed in 2.1" but I see no fix.',
    '> done\nThat line is a quote.',
    '```\ndone\n```',
  ];
  for (const m of messages) {
    const dir = tmp();
    const r = mainStop(dir, [typed('fix it'), ...edit('src/a.ts')], m);
    assert.strictEqual(gateRows(dir).length, 0, `false positive on: ${m}`);
    assert.strictEqual(r.stdout, '');
  }
});

test('Stop: the turn dispatched an agent → pass', () => {
  const dir = tmp();
  assertPass(dir, mainStop(dir, [typed('fix it'), ...edit('src/a.ts'), ...ran2('Agent', { subagent_type: 'x', prompt: 'p' })], 'All done.'));
});

test('Stop: an edit in an earlier turn is outside this turn → pass', () => {
  const dir = tmp();
  assertPass(dir, mainStop(dir, [typed('fix it'), ...edit('src/a.ts'), text('ok'), typed('status?'), meta('injected context')], 'It is done.'));
});

test('Stop: stop_hook_active → pass', () => {
  const dir = tmp();
  assertPass(dir, mainStop(dir, [typed('fix it'), ...edit('src/a.ts')], 'Done.', { stop_hook_active: true }, ENFORCE));
});

// ── gate-labels (D4) ───────────────────────────────────────────────────
function seedRows(dir, n) {
  const logs = path.join(dir, '.claude', 'logs');
  fs.mkdirSync(logs, { recursive: true });
  const ids = Array.from({ length: n }, (_, i) => `id${String(i).padStart(4, '0')}`);
  fs.writeFileSync(path.join(logs, 'gates.jsonl'), ids.map(id => JSON.stringify({ id, ts: '2026-11-27T00:00:00.000Z', gate: 'done', session: 's', block: true, mode: 'shadow', reason: 'edit-without-check', detail: {} })).join('\n') + '\n');
  return ids;
}
const labelsCli = (dir, ...args) => spawnSync(process.execPath, [LABELS, ...args], { env: cleanEnv(dir), encoding: 'utf8' });

test('labels: promote only at ≥20 labels and ≥90 % right', () => {
  let dir = tmp();
  let ids = seedRows(dir, 25);
  ids.slice(0, 19).forEach(id => assert.strictEqual(labelsCli(dir, 'label', id, 'right').status, 0));
  let out = labelsCli(dir, 'stats').stdout;
  assert.ok(/done \| n: 25, labeled: 19, right: 100 %/.test(out), out);
  assert.ok(!out.includes('promote'), '19 labels must not promote');

  dir = tmp();
  ids = seedRows(dir, 20);
  ids.forEach((id, i) => labelsCli(dir, 'label', id, i < 18 ? 'right' : 'wrong'));
  out = labelsCli(dir, 'stats').stdout;
  assert.ok(out.includes('labeled: 20, right: 90 % | promote'), out);

  dir = tmp();
  ids = seedRows(dir, 20);
  ids.forEach((id, i) => labelsCli(dir, 'label', id, i < 17 ? 'right' : 'wrong'));
  out = labelsCli(dir, 'stats').stdout;
  assert.ok(out.includes('right: 85 %') && !out.includes('promote'), out);
  assert.ok(!fs.existsSync(path.join(dir, '.claude', 'gates.json')), 'stats never flips a gate');
});

test('labels: list shows unlabeled would-blocks; relabel overrides; bad input fails', () => {
  const dir = tmp();
  subStop(dir, [typed('task'), ...edit('a.js')]);
  const id = gateRows(dir)[0].id;
  assert.ok(labelsCli(dir, 'list', '--gate', 'done').stdout.includes(id));
  assert.ok(!labelsCli(dir, 'list', '--gate', 'brief').stdout.includes(id));
  assert.strictEqual(labelsCli(dir, 'label', id, 'wrong').status, 0);
  assert.strictEqual(labelsCli(dir, 'label', id, 'right').status, 0);
  assert.ok(!labelsCli(dir, 'list').stdout.includes(id));
  assert.ok(labelsCli(dir, 'stats').stdout.includes('labeled: 1, right: 100 %'));
  assert.strictEqual(labelsCli(dir, 'label', 'nope', 'right').status, 1);
  assert.strictEqual(labelsCli(dir, 'label', id, 'maybe').status, 1);
  assert.strictEqual(labelsCli(dir, 'frobnicate').status, 2);
});

for (const d of tmpDirs) fs.rmSync(d, { recursive: true, force: true });

if (failed) {
  console.log(`done-gate: ${failed} of ${ran} failed`);
  process.exit(1);
}
console.log(`done-gate: ${ran} passed`);

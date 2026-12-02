#!/usr/bin/env node
/**
 * audit-trail.test.js — SubagentStop model capture, review_yield, route and yield views
 *
 * Run: node forgebee/eval/scenarios/audit-trail.test.js
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const HOOK = path.resolve(__dirname, '..', '..', 'hooks', 'scripts', 'audit-trail.js');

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
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'audit-trail-'));
  tmpDirs.push(d);
  return d;
}

// A temp HOME: the hook must never read or write the user's real ~/.claude.
const HOME = tmp();

function run(dir, input) {
  return spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify(input),
    env: { ...process.env, HOME, CLAUDE_PROJECT_DIR: dir, FORGEBEE_HOOK_LOG: '0' },
    encoding: 'utf8',
  });
}

function auditRows(dir) {
  const d = path.join(dir, '.claude', 'audit');
  return fs.readdirSync(d).flatMap(f => fs.readFileSync(path.join(d, f), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)));
}

const assistant = (model, type = 'text') => JSON.stringify({ type: 'assistant', message: { model, role: 'assistant', content: [{ type }] } });
const user = JSON.stringify({ type: 'user', message: { role: 'user', content: 'synthetic task' } });

function transcript(dir, lines) {
  const f = path.join(dir, 'agent-x.jsonl');
  fs.writeFileSync(f, lines.join('\n') + '\n');
  return f;
}

function stopEnd(dir, session, agent, file) {
  return run(dir, { hook_event_name: 'SubagentStop', session_id: session, agent_type: agent, agent_transcript_path: file });
}

// ── SubagentStop ────────────────────────────────────────────────────────
test('SubagentStop writes the model of the last assistant entry', () => {
  const dir = tmp();
  const f = transcript(dir, [user, assistant('claude-sonnet-5-4'), assistant('claude-sonnet-5-5', 'tool_use'), user]);
  assert.strictEqual(stopEnd(dir, 's1', 'forgebee:backend-engineer', f).status, 0);
  const rows = auditRows(dir);
  assert.strictEqual(rows.length, 1);
  assert.strictEqual(rows[0].type, 'subagent_end');
  assert.strictEqual(rows[0].agent, 'forgebee:backend-engineer');
  assert.strictEqual(rows[0].model_ran, 'claude-sonnet-5-5');
});

test('SubagentStop finds the model in the tail of a large transcript', () => {
  const dir = tmp();
  const pad = Array.from({ length: 6000 }, () => user);
  const f = transcript(dir, [assistant('claude-old-1'), ...pad, assistant('claude-sonnet-5-5')]);
  stopEnd(dir, 's1', 'a', f);
  assert.strictEqual(auditRows(dir)[0].model_ran, 'claude-sonnet-5-5');
});

test('missing, empty, or hostile transcript gives model_ran ""', () => {
  const dir = tmp();
  const empty = transcript(dir, ['not json', '{"type":"assistant"}']);
  for (const p of [path.join(dir, 'nope.jsonl'), empty, dir, '', 42, undefined]) {
    assert.strictEqual(stopEnd(dir, 's1', 'a', p).status, 0);
  }
  const rows = auditRows(dir);
  assert.strictEqual(rows.length, 6);
  assert.ok(rows.every(r => r.model_ran === ''));
});

// ── review_yield ────────────────────────────────────────────────────────
test('review_yield CLI event writes skill, trigger, found, verdict', () => {
  const dir = tmp();
  run(dir, { event_type: 'review_yield', session_id: 's1', skill: 'security-review', trigger: 'auth', found: 2, verdict: 'findings' });
  const r = auditRows(dir)[0];
  assert.deepStrictEqual([r.type, r.skill, r.trigger, r.found, r.verdict], ['review_yield', 'security-review', 'auth', 2, 'findings']);
});

function yields(dir, n, found = 0, verdict = 'clean') {
  for (let i = 0; i < n; i++) run(dir, { event_type: 'review_yield', session_id: 's', skill: 'perf-review', trigger: 'sql', found, verdict });
}

test('20 clean yields in a row flag drop-candidate; 19 do not', () => {
  const a = tmp();
  yields(a, 19);
  assert.ok(!run(a, { event_type: 'query', view: 'yield' }).stdout.includes('drop-candidate'));
  const b = tmp();
  yields(b, 20);
  const out = run(b, { event_type: 'query', view: 'yield' }).stdout;
  assert.ok(/perf-review \| sql \| runs: 20, found: 0, clean: 20, clean streak: 20 \| drop-candidate/.test(out), out);
});

test('a finding or an unverified run resets the clean streak', () => {
  const dir = tmp();
  yields(dir, 15);
  yields(dir, 1, 1, 'findings');
  yields(dir, 10);
  yields(dir, 1, 0, 'unverified');
  yields(dir, 19);
  const out = run(dir, { event_type: 'query', view: 'yield' }).stdout;
  assert.ok(out.includes('runs: 46, found: 1, clean: 44, clean streak: 19'), out);
  assert.ok(!out.includes('drop-candidate'));
});

// ── route view ──────────────────────────────────────────────────────────
function dispatch(dir, session, agent, model, effort) {
  run(dir, { hook_event_name: 'PreToolUse', session_id: session, agent_id: undefined, tool_input: { subagent_type: agent, model, effort, description: 'synthetic' } });
}

test('route view flags one alias that ran as two ids', () => {
  const dir = tmp();
  const f1 = transcript(dir, [assistant('claude-sonnet-5-4')]);
  dispatch(dir, 's1', 'forgebee:backend-engineer', 'sonnet', 'medium');
  stopEnd(dir, 's1', 'forgebee:backend-engineer', f1);
  const f2 = transcript(dir, [assistant('claude-sonnet-5-5')]);
  dispatch(dir, 's2', 'forgebee:backend-engineer', 'sonnet', 'medium');
  stopEnd(dir, 's2', 'forgebee:backend-engineer', f2);
  const out = run(dir, { event_type: 'query', view: 'route' }).stdout;
  assert.ok(out.includes('requested: sonnet/medium x2'), out);
  assert.ok(out.includes('claude-sonnet-5-4 x1') && out.includes('claude-sonnet-5-5 x1'), out);
  assert.ok(out.includes('mixed: sonnet'), out);
});

test('route view does not flag one alias that ran as one id, and shows frontmatter', () => {
  const dir = tmp();
  const f = transcript(dir, [assistant('claude-opus-5')]);
  for (const s of ['s1', 's2']) {
    dispatch(dir, s, 'forgebee:architect', undefined, undefined);
    stopEnd(dir, s, 'forgebee:architect', f);
  }
  const out = run(dir, { event_type: 'query', view: 'route' }).stdout;
  assert.ok(out.includes('requested: frontmatter/default x2'), out);
  assert.ok(!out.includes('mixed'), out);
});

test('route view drops a denied dispatch, so the next run pairs with its own request', () => {
  const dir = tmp();
  const agent = 'forgebee:backend-engineer';
  run(dir, { hook_event_name: 'PreToolUse', session_id: 's1', tool_use_id: 'toolu_denied', tool_input: { subagent_type: agent, model: 'haiku', description: 'synthetic' } });
  run(dir, { event_type: 'dispatch_denied', session_id: 's1', tool_use_id: 'toolu_denied', agent, reason: 'brief-without-criteria' });
  run(dir, { hook_event_name: 'PreToolUse', session_id: 's1', tool_use_id: 'toolu_ok', tool_input: { subagent_type: agent, model: 'sonnet', description: 'synthetic' } });
  stopEnd(dir, 's1', agent, transcript(dir, [assistant('claude-sonnet-5-5')]));
  // A second haiku run: unshifted pairs would map haiku to both a sonnet id and a haiku id.
  run(dir, { hook_event_name: 'PreToolUse', session_id: 's1', tool_use_id: 'toolu_h', tool_input: { subagent_type: agent, model: 'haiku', description: 'synthetic' } });
  stopEnd(dir, 's1', agent, transcript(dir, [assistant('claude-haiku-5')]));
  const out = run(dir, { event_type: 'query', view: 'route' }).stdout;
  assert.ok(out.includes('haiku/default x1') && out.includes('sonnet/default x1'), out);
  assert.ok(!out.includes('mixed'), out);
  const denied = auditRows(dir).find(r => r.type === 'dispatch_denied');
  assert.deepStrictEqual([denied.tool_use_id, denied.agent], ['toolu_denied', agent]);
});

test('route view treats a user-denied dispatch as unknown, so it takes no later end row', () => {
  const dir = tmp();
  const agent = 'forgebee:backend-engineer';
  const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
  const dispatchRow = (min, model) => ({ timestamp: ago(min), session: 's1', type: 'dispatch', agent, model, task: 'synthetic', tool_use_id: `toolu_${min}`, from: 'main' });
  const endRow = (min, id) => ({ timestamp: ago(min), session: 's1', type: 'subagent_end', agent, model_ran: id });
  // The first haiku row is the denial: no end row follows it.
  const rows = [
    dispatchRow(300, 'haiku'),
    dispatchRow(30, 'sonnet'), endRow(29, 'claude-sonnet-5-5'),
    dispatchRow(20, 'haiku'), endRow(19, 'claude-haiku-5'),
    dispatchRow(10, 'haiku'), endRow(9, 'claude-haiku-5'),
  ];
  const audit = path.join(dir, '.claude', 'audit');
  fs.mkdirSync(audit, { recursive: true });
  const ym = new Date().toISOString().slice(0, 7);
  fs.writeFileSync(path.join(audit, `audit-${ym}.jsonl`), rows.map(r => JSON.stringify(r)).join('\n') + '\n');
  const out = run(dir, { event_type: 'query', view: 'route' }).stdout;
  assert.ok(!out.includes('mixed'), out);
  assert.ok(out.includes('unknown: 1'), out);
});

test('views with no rows print a plain message and exit 0', () => {
  const dir = tmp();
  for (const view of ['route', 'yield']) {
    const r = run(dir, { event_type: 'query', view });
    assert.strictEqual(r.status, 0);
    assert.ok(r.stdout.includes('No '), r.stdout);
  }
});

// ── existing behavior ───────────────────────────────────────────────────
test('existing Stop row keeps its shape', () => {
  const dir = tmp();
  run(dir, { hook_event_name: 'Stop', session_id: 's1', cwd: '/x', permission_mode: 'default' });
  const r = auditRows(dir)[0];
  assert.deepStrictEqual(Object.keys(r), ['timestamp', 'session', 'type', 'cwd', 'permission_mode']);
});

for (const d of tmpDirs) fs.rmSync(d, { recursive: true, force: true });

if (failed) {
  console.log(`\n${failed} test(s) failed`);
  process.exit(1);
}
console.log('audit-trail: all tests passed');

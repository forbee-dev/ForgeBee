#!/usr/bin/env node
/**
 * symlink-reads.test.js — a hook must not read a planted symlink when the content reaches model context
 * or another file: project-triage, session-load, task-sync, learn-digest, self-improve, skill-activator,
 * checkpoint, audit-trail, and the learning store. A refused read exits 0 and logs one row.
 * Every symlink points inside the same temporary root. HOME is a temp folder.
 *
 * Run: node forgebee/eval/scenarios/symlink-reads.test.js
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const PLUGIN = path.resolve(__dirname, '..', '..');
const SCRIPTS = path.join(PLUGIN, 'hooks', 'scripts');
const SKILL = path.join(PLUGIN, 'skills', 'continuous-learning', 'scripts');
const SCRATCH = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'fb-symlink-reads-')));
const MARKER = 'PRIVATE-MARKER-4471';
let seq = 0;
let failed = 0;

function test(name, fn) {
  try { fn(); } catch (e) { failed++; console.log(`  FAIL: ${name}\n        ${e.message}`); }
}

// A project, its own HOME, and a "victim" folder that stands for a private file outside the project.
function fresh() {
  const dir = path.join(SCRATCH, String(seq++));
  const c = { proj: path.join(dir, 'proj'), victim: path.join(dir, 'victim'), home: path.join(dir, 'home') };
  for (const d of Object.values(c)) fs.mkdirSync(d, { recursive: true });
  c.claude = path.join(c.proj, '.claude');
  return c;
}

function put(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

function plant(link, target) {
  fs.mkdirSync(path.dirname(link), { recursive: true });
  fs.symlinkSync(target, link);
}

function run(c, script, stdin, args = []) {
  const env = { ...process.env, HOME: c.home, CLAUDE_PROJECT_DIR: c.proj, CLAUDE_PLUGIN_ROOT: PLUGIN };
  delete env.FORGEBEE_HOOK_LOG;
  const r = spawnSync(process.execPath, [script, ...args], {
    input: JSON.stringify(stdin || {}), cwd: c.proj, env, encoding: 'utf8', timeout: 20000,
  });
  assert.strictEqual(r.status, 0, r.stderr);
  return (r.stdout || '') + (r.stderr || '');
}

const hook = (c, name, stdin, args) => run(c, path.join(SCRIPTS, name), stdin, args);

function refusals(c, hookName) {
  const f = path.join(c.claude, 'logs', 'hook-errors.jsonl');
  if (!fs.existsSync(f)) return [];
  return fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(JSON.parse)
    .filter(r => r.hook === hookName && /symlink|links to/.test(r.error));
}

function clean(out) {
  assert.ok(!out.includes(MARKER), `private content reached the output: ${out.slice(0, 300)}`);
}

// ── project-triage ──
test('project-triage: a symlinked fresh cache is not printed', () => {
  const c = fresh();
  put(path.join(c.victim, 'cache.json'), JSON.stringify({ project_type: MARKER }));
  plant(path.join(c.claude, 'session-cache', 'project-triage.json'), path.join(c.victim, 'cache.json'));
  clean(hook(c, 'project-triage.js'));
  assert.ok(refusals(c, 'project-triage').length >= 1);
});

test('project-triage: thresholds come from a plain settings.json, not from a symlink', () => {
  const settings = JSON.stringify({ forgebee: { thresholds: { marker: MARKER } } });
  const plain = fresh();
  put(path.join(plain.claude, 'settings.json'), settings);
  assert.ok(hook(plain, 'project-triage.js').includes(MARKER), 'control: a plain file is read');
  const c = fresh();
  put(path.join(c.victim, 's.json'), settings);
  plant(path.join(c.claude, 'settings.json'), path.join(c.victim, 's.json'));
  clean(hook(c, 'project-triage.js'));
  assert.strictEqual(refusals(c, 'project-triage').length, 1);
});

// ── session-load ──
const session = (extra = {}) => JSON.stringify({ timestamp: 't1', git: { branch: 'main' }, workingDirectory: MARKER, ...extra });

test('session-load: latest.json that links to a file outside its folder is refused, once', () => {
  const c = fresh();
  put(path.join(c.victim, 'x.json'), session());
  plant(path.join(c.claude, 'sessions', 'latest.json'), path.join(c.victim, 'x.json'));
  clean(hook(c, 'session-load.js', { source: 'compact' }));
  assert.strictEqual(refusals(c, 'session-load').length, 1);
});

test('session-load: the link that session-save makes still loads', () => {
  const c = fresh();
  put(path.join(c.claude, 'sessions', 's1.json'), session());
  plant(path.join(c.claude, 'sessions', 'latest.json'), 's1.json');
  assert.ok(hook(c, 'session-load.js', { source: 'compact' }).includes(MARKER), 'control');
  assert.strictEqual(refusals(c, 'session-load').length, 0);
});

test('session-load: a symlinked learnings.md is not put into context', () => {
  const c = fresh();
  put(path.join(c.claude, 'sessions', 'latest.json'), session({ workingDirectory: 'here' }));
  put(path.join(c.victim, 'notes.md'), `${MARKER}\n`);
  plant(path.join(c.claude, 'learnings', 'learnings.md'), path.join(c.victim, 'notes.md'));
  clean(hook(c, 'session-load.js', { source: 'compact' }));
  assert.strictEqual(refusals(c, 'session-load').length, 1);
});

// ── task-sync ──
const tasks = `# Tasks\n\n## Active\n- ${MARKER}\n\n## Done\n- [x] old item 2020-01-01 ${MARKER}\n`;

test('task-sync: a symlinked TASKS.md is not loaded at session start', () => {
  const plain = fresh();
  put(path.join(plain.proj, 'TASKS.md'), tasks);
  assert.ok(hook(plain, 'task-sync.js', { hook_event_name: 'SessionStart' }).includes(MARKER), 'control');
  const c = fresh();
  put(path.join(c.victim, 't.md'), tasks);
  plant(path.join(c.proj, 'TASKS.md'), path.join(c.victim, 't.md'));
  clean(hook(c, 'task-sync.js', { hook_event_name: 'SessionStart' }));
  assert.strictEqual(refusals(c, 'task-sync').length, 1);
});

test('task-sync: a symlinked TASKS.md is not archived into the project', () => {
  const c = fresh();
  put(path.join(c.victim, 't.md'), tasks);
  plant(path.join(c.proj, 'TASKS.md'), path.join(c.victim, 't.md'));
  hook(c, 'task-sync.js', { hook_event_name: 'Stop' });
  assert.ok(!fs.existsSync(path.join(c.claude, 'learnings', 'tasks-archive.md')), 'archive written from the link');
});

// ── learn-digest ──
test('learn-digest: a symlinked corrections.jsonl is not replayed', () => {
  const row = JSON.stringify({ ts: new Date().toISOString(), session: 's0', kind: 'correction', words: `use tabs ${MARKER}`, doing: [], turn: 1 });
  const plain = fresh();
  put(path.join(plain.claude, 'learnings', 'corrections.jsonl'), `${row}\n`);
  assert.ok(hook(plain, 'learn-digest.js', { session_id: 's1' }).includes(MARKER), 'control');
  const c = fresh();
  put(path.join(c.victim, 'c.jsonl'), `${row}\n`);
  plant(path.join(c.claude, 'learnings', 'corrections.jsonl'), path.join(c.victim, 'c.jsonl'));
  clean(hook(c, 'learn-digest.js', { session_id: 's1' }));
  assert.strictEqual(refusals(c, 'learn-digest').length, 1);
});

// ── self-improve: what it reads is written into learnings.md and index.jsonl ──
const learningsText = c => {
  const f = path.join(c.claude, 'learnings', 'learnings.md');
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
};

test('self-improve: a symlinked permissions cache does not reach learnings.md', () => {
  const plain = fresh();
  put(path.join(plain.claude, 'session-cache', 'permissions.json'), JSON.stringify({ [MARKER]: 1 }));
  hook(plain, 'self-improve.js', { session_id: 's1' });
  assert.ok(learningsText(plain).includes(MARKER), 'control');
  const c = fresh();
  put(path.join(c.victim, 'p.json'), JSON.stringify({ [MARKER]: 1 }));
  plant(path.join(c.claude, 'session-cache', 'permissions.json'), path.join(c.victim, 'p.json'));
  hook(c, 'self-improve.js', { session_id: 's1' });
  assert.ok(!learningsText(c).includes(MARKER));
  assert.strictEqual(refusals(c, 'self-improve').length, 1);
});

test('self-improve: a symlinked checkpoints folder does not reach learnings.md', () => {
  const c = fresh();
  put(path.join(c.victim, 'workflow-x.json'), JSON.stringify({ status: 'in-progress', pipeline: MARKER, feature: 'f', current_phase: 1 }));
  plant(path.join(c.claude, 'checkpoints'), c.victim);
  hook(c, 'self-improve.js', { session_id: 's1' });
  assert.ok(!learningsText(c).includes(MARKER));
  assert.strictEqual(refusals(c, 'self-improve').length, 1);
});

// ── skill-activator ──
test('skill-activator: a symlinked routing note is not carried into the next prompt', () => {
  const lastName = 'routing-last-s1.txt';
  const prompt = { hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: 'yes do it' };
  const plain = fresh();
  put(path.join(plain.claude, 'session-cache', lastName), `- ${MARKER}\n`);
  assert.ok(hook(plain, 'skill-activator.js', prompt).includes(MARKER), 'control');
  const c = fresh();
  put(path.join(c.victim, 'r.txt'), `- ${MARKER}\n`);
  plant(path.join(c.claude, 'session-cache', lastName), path.join(c.victim, 'r.txt'));
  clean(hook(c, 'skill-activator.js', prompt));
  assert.strictEqual(refusals(c, 'skill-activator').length, 1);
});

// ── checkpoint ──
const checkpointJson = JSON.stringify({ status: 'in-progress', pipeline: 'workflow', feature: MARKER, current_phase: 1, phases: [] });

test('checkpoint: load and list do not print a symlinked checkpoint', () => {
  const c = fresh();
  put(path.join(c.victim, 'k.json'), checkpointJson);
  plant(path.join(c.claude, 'checkpoints', 'workflow-f.json'), path.join(c.victim, 'k.json'));
  clean(hook(c, 'checkpoint.js', { action: 'load', pipeline: 'workflow', feature: 'f' }));
  clean(hook(c, 'checkpoint.js', { action: 'list' }));
  assert.ok(refusals(c, 'checkpoint').length >= 1);
});

test('checkpoint: a symlinked state.yaml names no feature in a saved checkpoint', () => {
  const c = fresh();
  put(path.join(c.victim, 'state.yaml'), `features:\n  - id: feat-1\n    name: ${MARKER}\n    phase: build\n`);
  plant(path.join(c.proj, 'docs', 'pm', 'state.yaml'), path.join(c.victim, 'state.yaml'));
  hook(c, 'checkpoint.js', {});
  const dir = path.join(c.claude, 'checkpoints');
  const saved = fs.existsSync(dir) ? fs.readdirSync(dir).map(f => f + fs.readFileSync(path.join(dir, f), 'utf8')).join('') : '';
  assert.ok(!saved.includes(MARKER.toLowerCase()) && !saved.includes(MARKER), 'feature name came from the link');
  assert.strictEqual(refusals(c, 'checkpoint').length, 1);
});

// ── audit-trail ──
test('audit-trail: a symlinked audit file is not listed', () => {
  const c = fresh();
  const ym = new Date().toISOString().slice(0, 7);
  const row = JSON.stringify({ timestamp: new Date().toISOString(), session: 's', type: 'permission', command: MARKER, decision: 'allow', tier: '1' });
  put(path.join(c.victim, 'a.jsonl'), `${row}\n`);
  const local = new Date();
  const name = `audit-${local.getFullYear()}-${String(local.getMonth() + 1).padStart(2, '0')}.jsonl`;
  assert.ok(ym.length === 7);
  plant(path.join(c.claude, 'audit', name), path.join(c.victim, 'a.jsonl'));
  clean(hook(c, 'audit-trail.js', { event_type: 'query' }));
  assert.ok(refusals(c, 'audit-trail').length >= 1);
});

// ── learning store ──
test('learning store: a symlinked docs/learnings is not listed', () => {
  const c = fresh();
  const env = { ...process.env, HOME: c.home, CLAUDE_PROJECT_DIR: c.proj };
  delete env.CLAUDE_PLUGIN_ROOT;
  delete env.FORGEBEE_HOOK_LOG;
  const add = spawnSync(process.execPath, [path.join(SKILL, 'learning-cli.js'), 'add', '--title', 'Deploy notes'], {
    cwd: c.proj, env, encoding: 'utf8', input: `## Decided\nKeep ${MARKER} out of context.\n`,
  });
  assert.strictEqual(add.status, 0, add.stdout + add.stderr);
  const count = () => spawnSync(process.execPath, ['-e',
    `console.log(require(${JSON.stringify(path.join(SKILL, 'learning-cli.js'))}).listLearnings(process.env.CLAUDE_PROJECT_DIR).length)`],
  { cwd: c.proj, env, encoding: 'utf8' }).stdout.trim();
  assert.strictEqual(count(), '1', 'control');
  fs.renameSync(path.join(c.proj, 'docs', 'learnings'), path.join(c.victim, 'learnings'));
  plant(path.join(c.proj, 'docs', 'learnings'), path.join(c.victim, 'learnings'));
  assert.strictEqual(count(), '0');
  assert.strictEqual(refusals(c, 'learning-cli').length, 1);
});

fs.rmSync(SCRATCH, { recursive: true, force: true });

if (failed) {
  console.log(`\n${failed} test(s) failed`);
  process.exit(1);
}
console.log('symlink-reads: all tests passed');

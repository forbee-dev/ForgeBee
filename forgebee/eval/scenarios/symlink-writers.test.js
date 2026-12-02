#!/usr/bin/env node
/**
 * symlink-writers.test.js — the older writers and deleters (session-save, checkpoint, self-improve,
 * task-sync, project-triage, suggest-compact, skill-activator, orchestrator-mode, the project folder
 * setup, compress-learnings, learning-cli, instinct auto-activation) must not delete, write, or
 * change a file outside the project through a planted symlink.
 * Every symlink points inside the same temporary root. HOME is a temp folder.
 *
 * Run: node forgebee/eval/scenarios/symlink-writers.test.js
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const PLUGIN = path.resolve(__dirname, '..', '..');
const SCRIPTS = path.join(PLUGIN, 'hooks', 'scripts');
const SKILL = path.join(PLUGIN, 'skills', 'continuous-learning', 'scripts');

const SCRATCH = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'fb-symlink-writers-')));
const DAY = 24 * 60 * 60 * 1000;
let seq = 0;

let failed = 0;
function test(name, fn) {
  try { fn(); } catch (e) { failed++; console.log(`  FAIL: ${name}\n        ${e.message}`); }
}

// A project, its own HOME, and a "victim" folder that stands for the user's files outside the project.
function fresh() {
  const dir = path.join(SCRATCH, String(seq++));
  const c = { proj: path.join(dir, 'proj'), victim: path.join(dir, 'victim'), home: path.join(dir, 'home') };
  for (const d of Object.values(c)) fs.mkdirSync(d, { recursive: true });
  c.claude = path.join(c.proj, '.claude');
  return c;
}

function put(file, text, ageDays = 0) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  if (ageDays) {
    const t = new Date(Date.now() - ageDays * DAY);
    fs.utimesSync(file, t, t);
  }
}

function plant(link, target) {
  fs.mkdirSync(path.dirname(link), { recursive: true });
  fs.symlinkSync(target, link);
}

// Names, kinds, content, and mtimes of everything under dir: any delete, write, or new entry changes it.
function snapshot(dir) {
  const out = {};
  const walk = (d) => {
    for (const n of fs.readdirSync(d).sort()) {
      const p = path.join(d, n);
      const st = fs.lstatSync(p);
      const rel = path.relative(dir, p);
      if (st.isDirectory()) { out[rel] = 'dir'; walk(p); } else if (st.isSymbolicLink()) out[rel] = `link:${fs.readlinkSync(p)}`;
      else out[rel] = `${fs.readFileSync(p, 'utf8')}@${st.mtimeMs}`;
    }
  };
  walk(dir);
  return out;
}

function untouched(c, fn) {
  const before = snapshot(c.victim);
  fn();
  assert.deepStrictEqual(snapshot(c.victim), before, 'the victim folder changed');
}

function run(c, script, args, stdin, extraEnv = {}) {
  const env = { ...process.env, HOME: c.home, CLAUDE_PROJECT_DIR: c.proj, FORGEBEE_HOOK_LOG: '0', ...extraEnv };
  if (!extraEnv.CLAUDE_PLUGIN_ROOT) delete env.CLAUDE_PLUGIN_ROOT;
  return spawnSync(process.execPath, [script, ...args], {
    input: typeof stdin === 'string' ? stdin : JSON.stringify(stdin || {}), cwd: c.proj, env, encoding: 'utf8', timeout: 20000,
  });
}

function hook(c, name, input, extraEnv) {
  const r = run(c, path.join(SCRIPTS, name), [], input, extraEnv);
  assert.strictEqual(r.status, 0, r.stderr);
  return r;
}

const oldSessions = (dir, n) => { for (let i = 0; i < n; i++) put(path.join(dir, `old-${i}.json`), '{}', 30 + i); };

// ── session-save: 20-session cleanup and latest.json ──
test('session-save: a symlinked .claude/sessions deletes and writes nothing outside the project', () => {
  const c = fresh();
  oldSessions(c.victim, 25);
  plant(path.join(c.claude, 'sessions'), c.victim);
  untouched(c, () => hook(c, 'session-save.js', { session_id: 's1' }));
});

test('session-save: a symlinked session file gets no write', () => {
  const c = fresh();
  put(path.join(c.victim, 'keep.json'), 'keep');
  plant(path.join(c.claude, 'sessions', 's1.json'), path.join(c.victim, 'keep.json'));
  untouched(c, () => hook(c, 'session-save.js', { session_id: 's1' }));
});

test('session-save: a normal project keeps the newest 20 sessions and latest.json links to the new one', () => {
  const c = fresh();
  const dir = path.join(c.claude, 'sessions');
  oldSessions(dir, 25);
  hook(c, 'session-save.js', { session_id: 's1' });
  const names = fs.readdirSync(dir);
  assert.strictEqual(names.filter(n => n !== 'latest.json').length, 20);
  assert.ok(names.includes('s1.json'));
  assert.ok(!names.includes('old-24.json'), 'oldest kept');
  assert.strictEqual(fs.readlinkSync(path.join(dir, 'latest.json')), 's1.json');
  hook(c, 'session-save.js', { session_id: 's2' });
  assert.strictEqual(fs.readlinkSync(path.join(dir, 'latest.json')), 's2.json');
});

// ── checkpoint: seven-day cleanup and save ──
const doneCheckpoint = JSON.stringify({ status: 'done', phases: [] });

test('checkpoint: a symlinked .claude/checkpoints loses no file to cleanup', () => {
  const c = fresh();
  put(path.join(c.victim, 'workflow-old.json'), doneCheckpoint, 30);
  plant(path.join(c.claude, 'checkpoints'), c.victim);
  untouched(c, () => hook(c, 'checkpoint.js', { action: 'cleanup' }));
});

test('checkpoint: a symlinked checkpoint file gets no write', () => {
  const c = fresh();
  put(path.join(c.victim, 'keep.json'), 'keep');
  plant(path.join(c.claude, 'checkpoints', 'workflow-f.json'), path.join(c.victim, 'keep.json'));
  untouched(c, () => hook(c, 'checkpoint.js', { action: 'save', pipeline: 'workflow', feature: 'F', phase: 'x', status: 'completed' }));
});

test('checkpoint: a pipeline name with ../ writes nothing outside the checkpoints folder', () => {
  const c = fresh();
  const rel = path.relative(path.join(c.claude, 'checkpoints'), path.join(c.victim, 'x'));
  untouched(c, () => hook(c, 'checkpoint.js', { action: 'save', pipeline: rel, feature: 'F', phase: 'x', status: 'completed' }));
  assert.strictEqual(fs.readdirSync(path.join(c.claude, 'checkpoints')).length, 1);
});

test('checkpoint: a normal project drops only done checkpoints older than seven days', () => {
  const c = fresh();
  const dir = path.join(c.claude, 'checkpoints');
  put(path.join(dir, 'workflow-old-done.json'), doneCheckpoint, 8);
  put(path.join(dir, 'workflow-new-done.json'), doneCheckpoint, 2);
  put(path.join(dir, 'workflow-old-open.json'), JSON.stringify({ status: 'in-progress' }), 8);
  const r = hook(c, 'checkpoint.js', { action: 'cleanup' });
  assert.match(r.stdout, /Cleaned: workflow-old-done\.json/);
  assert.deepStrictEqual(fs.readdirSync(dir).sort(), ['workflow-new-done.json', 'workflow-old-open.json']);
});

test('checkpoint: a file from an older version with a capital in the pipeline name still loads and updates', () => {
  const c = fresh();
  const dir = path.join(c.claude, 'checkpoints');
  put(path.join(dir, 'Workflow-feat.json'), JSON.stringify({ pipeline: 'Workflow', feature: 'feat', phases: [{ name: 'plan', number: 2, status: 'completed' }], current_phase: 2, status: 'in-progress' }));
  const r = hook(c, 'checkpoint.js', { action: 'load', pipeline: 'Workflow', feature: 'feat' });
  assert.match(r.stdout, /Pipeline Checkpoint Found/);
  hook(c, 'checkpoint.js', { action: 'save', pipeline: 'Workflow', feature: 'feat', phase: 'build', phase_number: 3, status: 'in-progress' });
  assert.deepStrictEqual(fs.readdirSync(dir), ['Workflow-feat.json']);
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(dir, 'Workflow-feat.json'), 'utf8')).phases.length, 2);
  // A case-blind file system hides a name change above, so check the name a new save makes: the 8.1.0 name.
  const c2 = fresh();
  hook(c2, 'checkpoint.js', { action: 'save', pipeline: 'Workflow', feature: 'Feat', phase: 'plan', status: 'in-progress' });
  assert.deepStrictEqual(fs.readdirSync(path.join(c2.claude, 'checkpoints')), ['Workflow-feat.json']);
});

// ── initializeProjectDirs (checkpoint, self-improve, audit-trail) ──
test('project folder setup: a symlinked .claude gets no new folders', () => {
  const c = fresh();
  plant(c.claude, c.victim);
  untouched(c, () => hook(c, 'checkpoint.js', { hook_event_name: 'PreCompact' }));
});

// ── self-improve ──
test('self-improve: a symlinked learnings folder or learnings.md gets no write', () => {
  const c = fresh();
  plant(path.join(c.claude, 'learnings'), c.victim);
  untouched(c, () => hook(c, 'self-improve.js', { session_id: 's1' }));
  const c2 = fresh();
  put(path.join(c2.victim, 'keep.md'), 'keep\n');
  plant(path.join(c2.claude, 'learnings', 'learnings.md'), path.join(c2.victim, 'keep.md'));
  untouched(c2, () => hook(c2, 'self-improve.js', { session_id: 's1' }));
});

// ── task-sync ──
const TASKS = '# Tasks\n\n## Active\n- [ ] a\n\n## Done\n- [x] shipped 2020-01-01\n- [x] fresh\n';

test('task-sync: a symlinked learnings folder or tasks-archive.md gets no row, and TASKS.md keeps its tasks', () => {
  const c = fresh();
  put(path.join(c.proj, 'TASKS.md'), TASKS);
  plant(path.join(c.claude, 'learnings'), c.victim);
  untouched(c, () => hook(c, 'task-sync.js', { hook_event_name: 'Stop' }));
  assert.strictEqual(fs.readFileSync(path.join(c.proj, 'TASKS.md'), 'utf8'), TASKS, 'archived lines lost');
  const c2 = fresh();
  put(path.join(c2.proj, 'TASKS.md'), TASKS);
  put(path.join(c2.victim, 'keep.md'), 'keep\n');
  plant(path.join(c2.claude, 'learnings', 'tasks-archive.md'), path.join(c2.victim, 'keep.md'));
  untouched(c2, () => hook(c2, 'task-sync.js', { hook_event_name: 'Stop' }));
});

// ── session-cache writers ──
test('project-triage: a symlinked session-cache or triage file gets no write', () => {
  const c = fresh();
  plant(path.join(c.claude, 'session-cache'), c.victim);
  untouched(c, () => hook(c, 'project-triage.js', {}));
  const c2 = fresh();
  put(path.join(c2.victim, 'keep.json'), 'keep', 2);
  plant(path.join(c2.claude, 'session-cache', 'project-triage.json'), path.join(c2.victim, 'keep.json'));
  untouched(c2, () => hook(c2, 'project-triage.js', {}));
});

test('suggest-compact: a symlinked session-cache or counter file gets no write', () => {
  const c = fresh();
  plant(path.join(c.claude, 'session-cache'), c.victim);
  untouched(c, () => hook(c, 'suggest-compact.js', { session_id: 's1', tool_name: 'Bash' }));
  const c2 = fresh();
  put(path.join(c2.victim, 'keep'), 'keep');
  plant(path.join(c2.claude, 'session-cache', 'tool-call-count-s1'), path.join(c2.victim, 'keep'));
  untouched(c2, () => hook(c2, 'suggest-compact.js', { session_id: 's1', tool_name: 'Bash' }));
});

test('skill-activator: a symlinked session-cache or routing manifest gets no write', () => {
  const env = { CLAUDE_PLUGIN_ROOT: PLUGIN };
  const input = { session_id: 's1', prompt: 'write a migration for the users table', hook_event_name: 'UserPromptSubmit' };
  const c = fresh();
  plant(path.join(c.claude, 'session-cache'), c.victim);
  untouched(c, () => hook(c, 'skill-activator.js', input, env));
  const c2 = fresh();
  put(path.join(c2.victim, 'keep.json'), 'keep', 2);
  plant(path.join(c2.claude, 'session-cache', 'routing-manifest.json'), path.join(c2.victim, 'keep.json'));
  untouched(c2, () => hook(c2, 'skill-activator.js', input, env));
});

test('orchestrator-mode: a symlinked session-cache loses no file, a symlinked budget file gets no write', () => {
  const base = { session_id: 's1', agent_type: 'forgebee:orchestrator' };
  const c = fresh();
  put(path.join(c.victim, 'orchestrator-direct-s1'), '1');
  plant(path.join(c.claude, 'session-cache'), c.victim);
  untouched(c, () => hook(c, 'orchestrator-mode.js', { ...base, hook_event_name: 'UserPromptSubmit', prompt: 'x' }));
  const c2 = fresh();
  put(path.join(c2.victim, 'keep'), '0');
  plant(path.join(c2.claude, 'session-cache', 'orchestrator-direct-s1'), path.join(c2.victim, 'keep'));
  untouched(c2, () => hook(c2, 'orchestrator-mode.js', {
    ...base, hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_input: { file_path: 'src/a.js', old_string: 'a', new_string: 'b' },
  }));
});

// ── continuous-learning scripts ──
const OLD_LEARNING = '# Learnings\n\n### Session: 2020-01-01T00:00:00Z\n- The change to the file was actually made in order to fix the bug\n';

test('compress-learnings: a symlinked learnings folder or archive file gets no write', () => {
  const c = fresh();
  put(path.join(c.victim, 'learnings.md'), OLD_LEARNING);
  plant(path.join(c.claude, 'learnings'), c.victim);
  untouched(c, () => run(c, path.join(SKILL, 'compress-learnings.js'), [], ''));
  const c2 = fresh();
  put(path.join(c2.claude, 'learnings', 'learnings.md'), OLD_LEARNING);
  const now = new Date();
  const archive = `learnings-${now.getFullYear()}-Q${Math.floor(now.getMonth() / 3) + 1}.md`;
  put(path.join(c2.victim, 'keep.md'), 'keep\n');
  plant(path.join(c2.claude, 'learnings', 'archive', archive), path.join(c2.victim, 'keep.md'));
  untouched(c2, () => run(c2, path.join(SKILL, 'compress-learnings.js'), [], ''));
  assert.strictEqual(fs.readFileSync(path.join(c2.claude, 'learnings', 'learnings.md'), 'utf8'), OLD_LEARNING, 'compressed without an archive');
});

test('learning-cli add: a symlinked docs/learnings gets no new file', () => {
  const c = fresh();
  plant(path.join(c.proj, 'docs', 'learnings'), c.victim);
  const body = '## Decided\n- Cache by locale in src/cache.js.\n\n## Tried and ruled out\n- Per-user keys.\n\n## Watch out\n- TTL.\n';
  untouched(c, () => run(c, path.join(SKILL, 'learning-cli.js'), ['add', '--title', 'Cache keys'], body));
});

const pendingRow = JSON.stringify({ id: 'cmd-npm-test', type: 'command-repeat', signal: 'bash-repeat:npm test', confidence: 0.9, sessions_seen: 5, status: 'pending' }) + '\n';

test('instinct auto-activation (learn-digest): a symlinked learnings folder or pending file gets no write', () => {
  const input = { session_id: 's1', hook_event_name: 'SessionStart' };
  const c = fresh();
  put(path.join(c.victim, 'pending-instincts.jsonl'), pendingRow);
  plant(path.join(c.claude, 'learnings'), c.victim);
  untouched(c, () => hook(c, 'learn-digest.js', { ...input, cwd: c.proj }));
  const c2 = fresh();
  put(path.join(c2.victim, 'keep.jsonl'), pendingRow);
  plant(path.join(c2.claude, 'learnings', 'pending-instincts.jsonl'), path.join(c2.victim, 'keep.jsonl'));
  untouched(c2, () => hook(c2, 'learn-digest.js', { ...input, cwd: c2.proj }));
});

fs.rmSync(SCRATCH, { recursive: true, force: true });
console.log(`symlink-writers: ${failed ? `${failed} failed` : 'all passed'}`);
process.exit(failed ? 1 : 0);

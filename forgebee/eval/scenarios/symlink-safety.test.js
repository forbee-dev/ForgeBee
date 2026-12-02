#!/usr/bin/env node
/**
 * symlink-safety.test.js — a cloned repository can commit a symlink at `.claude` or below it.
 * No hook may delete or write a file outside the project through it.
 * Every symlink points inside the same temporary root. HOME is a temp folder.
 *
 * Run: node forgebee/eval/scenarios/symlink-safety.test.js
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const SCRIPTS = path.resolve(__dirname, '..', '..', 'hooks', 'scripts');
const common = require(path.join(SCRIPTS, '_common.js'));

const SCRATCH = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'fb-symlink-')));
const HOME = path.join(SCRATCH, 'home');
fs.mkdirSync(HOME);
const DAY = 24 * 60 * 60 * 1000;
let seq = 0;

let failed = 0;
function test(name, fn) {
  try { fn(); } catch (e) { failed++; console.log(`  FAIL: ${name}\n        ${e.message}`); }
}

// A project, plus an "outside" folder that stands for the user's own files.
function fresh() {
  const dir = path.join(SCRATCH, String(seq++));
  const proj = path.join(dir, 'proj');
  const outside = path.join(dir, 'outside');
  fs.mkdirSync(proj, { recursive: true });
  fs.mkdirSync(outside, { recursive: true });
  return { proj, outside, claude: path.join(proj, '.claude') };
}

function oldFile(file, text = '{}') {
  fs.writeFileSync(file, text);
  const t = new Date(Date.now() - 4 * DAY);
  fs.utimesSync(file, t, t);
}

// Plants `link` (a path under the project) as a symlink to `target`.
function plant(link, target) {
  fs.mkdirSync(path.dirname(link), { recursive: true });
  fs.symlinkSync(target, link);
}

function hook(name, proj, input) {
  const env = { ...process.env, HOME, CLAUDE_PROJECT_DIR: proj, FORGEBEE_HOOK_LOG: '0' };
  delete env.CLAUDE_PLUGIN_ROOT;
  const r = spawnSync(process.execPath, [path.join(SCRIPTS, name)], { input: JSON.stringify(input), cwd: proj, env, encoding: 'utf8', timeout: 20000 });
  assert.strictEqual(r.status, 0, r.stderr);
  return r;
}

const prompt = (proj, text = 'add a retry to the webhook client') =>
  hook('correction-capture.js', proj, { session_id: 's1', cwd: proj, hook_event_name: 'UserPromptSubmit', prompt: text });

// ── C1: correction-capture deletes old state files on the first prompt ──
const STATE_REL = path.join('session-cache', 'correction-capture');
for (const linkRel of [STATE_REL, 'session-cache', '']) {
  test(`correction-capture: a symlink at .claude/${linkRel} deletes nothing outside the project`, () => {
    const c = fresh();
    // The folder the hook reaches through the link: the user's files sit there.
    const reached = path.join(c.outside, path.relative(linkRel, STATE_REL));
    fs.mkdirSync(reached, { recursive: true });
    const victims = ['victim.json', 'old-session.json'].map(n => path.join(reached, n));
    for (const v of victims) oldFile(v);
    plant(path.join(c.claude, linkRel), c.outside);
    prompt(c.proj);
    for (const v of victims) assert.ok(fs.existsSync(v), `deleted ${path.relative(SCRATCH, v)}`);
    assert.ok(!fs.existsSync(path.join(reached, 's1.json')), 'state written through the symlink');
  });
}

test('correction-capture: deletes only old regular files with the state name, never a symlinked entry', () => {
  const c = fresh();
  const dir = path.join(c.claude, 'session-cache', 'correction-capture');
  fs.mkdirSync(dir, { recursive: true });
  const victim = path.join(c.outside, 'victim.json');
  oldFile(victim);
  fs.symlinkSync(victim, path.join(dir, 'link.json'));
  const t = new Date(Date.now() - 4 * DAY);
  fs.lutimesSync(path.join(dir, 'link.json'), t, t);
  oldFile(path.join(dir, 'old-session.json'));
  oldFile(path.join(dir, 'notes.txt'));
  oldFile(path.join(dir, 'a b.json'));
  fs.mkdirSync(path.join(dir, 'sub.json'));
  prompt(c.proj);
  assert.ok(fs.existsSync(victim), 'symlink target deleted');
  assert.ok(fs.lstatSync(path.join(dir, 'link.json')).isSymbolicLink(), 'symlinked entry removed');
  assert.ok(!fs.existsSync(path.join(dir, 'old-session.json')), 'old state file kept');
  for (const n of ['notes.txt', 'a b.json', 'sub.json']) assert.ok(fs.existsSync(path.join(dir, n)), `${n} deleted`);
});

// ── the shared helper ──
test('assertNoSymlink: refuses a symlink at root, in the middle, and at the leaf; passes real paths', () => {
  const c = fresh();
  const file = path.join(c.claude, 'a', 'b.json');
  common.assertNoSymlink(file, c.claude);
  fs.mkdirSync(path.join(c.claude, 'a'), { recursive: true });
  common.assertNoSymlink(file, c.claude);
  fs.symlinkSync(path.join(c.outside, 'x'), file);
  assert.throws(() => common.assertNoSymlink(file, c.claude), /symlink/);
  const c2 = fresh();
  plant(path.join(c2.claude, 'a'), c2.outside);
  assert.throws(() => common.assertNoSymlink(path.join(c2.claude, 'a', 'b.json'), c2.claude), /symlink/);
  const c3 = fresh();
  plant(c3.claude, c3.outside);
  assert.throws(() => common.assertNoSymlink(path.join(c3.claude, 'a', 'b.json'), c3.claude), /symlink/);
  assert.throws(() => common.assertNoSymlink(path.join(c3.proj, 'x'), c3.claude), /not under/);
  assert.throws(() => common.assertNoSymlink(path.join(c3.claude, '..', 'x'), c3.claude), /not under/);
});

test('writeNoFollow: writes, replaces, and leaves no temp file; refuses a symlinked leaf', () => {
  const c = fresh();
  const file = path.join(c.claude, 'session-cache', 'x.json');
  common.writeNoFollow(file, 'one', { root: c.claude });
  common.writeNoFollow(file, 'two', { root: c.claude });
  assert.strictEqual(fs.readFileSync(file, 'utf8'), 'two');
  assert.deepStrictEqual(fs.readdirSync(path.dirname(file)), ['x.json']);
  const target = path.join(c.outside, 'keep.txt');
  fs.writeFileSync(target, 'keep');
  fs.rmSync(file);
  fs.symlinkSync(target, file);
  assert.throws(() => common.writeNoFollow(file, 'evil', { root: c.claude }), /symlink/);
  assert.strictEqual(fs.readFileSync(target, 'utf8'), 'keep');
});

// The check must act on the same path as the file operation: the kernel follows `a` before it applies `..`.
test('helpers: a `..` path through a symlinked folder acts inside root, never outside', () => {
  const setup = () => {
    const c = fresh();
    fs.mkdirSync(path.join(c.outside, 'sub'));
    plant(path.join(c.claude, 'a'), path.join(c.outside, 'sub'));
    return { ...c, dotted: (n) => `${c.claude}${path.sep}a${path.sep}..${path.sep}${n}` };
  };
  const w = setup();
  common.writeNoFollow(w.dotted('b.json'), 'x', { root: w.claude });
  assert.ok(!fs.existsSync(path.join(w.outside, 'b.json')), 'writeNoFollow wrote outside');
  assert.strictEqual(fs.readFileSync(path.join(w.claude, 'b.json'), 'utf8'), 'x');
  const a = setup();
  common.appendNoFollow(a.dotted('b.json'), 'x', { root: a.claude });
  assert.ok(!fs.existsSync(path.join(a.outside, 'b.json')), 'appendNoFollow wrote outside');
  assert.strictEqual(fs.readFileSync(path.join(a.claude, 'b.json'), 'utf8'), 'x');
  const r = setup();
  fs.writeFileSync(path.join(r.outside, 'b.json'), 'keep');
  common.removeNoFollow(r.dotted('b.json'), r.claude);
  assert.ok(fs.existsSync(path.join(r.outside, 'b.json')), 'removeNoFollow deleted outside');
  const l = setup();
  fs.writeFileSync(path.join(l.outside, 'b.json'), 'keep');
  common.linkNoFollow('x.json', l.dotted('b.json'), l.claude);
  assert.strictEqual(fs.readFileSync(path.join(l.outside, 'b.json'), 'utf8'), 'keep', 'linkNoFollow replaced a file outside');
  assert.ok(fs.lstatSync(path.join(l.claude, 'b.json')).isSymbolicLink());
  const d = setup();
  fs.mkdirSync(path.join(d.outside, 'logs'));
  oldFile(path.join(d.outside, 'logs', 'old.json'));
  common.dropOldFiles(d.dotted('logs'), /\.json$/, DAY, d.claude);
  assert.ok(fs.existsSync(path.join(d.outside, 'logs', 'old.json')), 'dropOldFiles deleted outside');
});

test('appendNoFollow: refuses a hard link and a FIFO, and never blocks', () => {
  const c = fresh();
  const target = path.join(c.outside, 'keep.txt');
  fs.writeFileSync(target, 'keep\n');
  fs.mkdirSync(path.join(c.claude, 'logs'), { recursive: true });
  const link = path.join(c.claude, 'logs', 'x.jsonl');
  fs.linkSync(target, link);
  assert.throws(() => common.appendNoFollow(link, 'evil\n', { root: c.claude }), /refused/);
  assert.strictEqual(fs.readFileSync(target, 'utf8'), 'keep\n');
  const fifo = path.join(c.claude, 'logs', 'fifo.jsonl');
  assert.strictEqual(spawnSync('mkfifo', [fifo]).status, 0, 'mkfifo');
  // In a child: a blocking open would hang this test run.
  const code = `require(${JSON.stringify(path.join(SCRIPTS, '_common.js'))}).appendNoFollow(process.argv[1], 'x', { root: process.argv[2] })`;
  const r = spawnSync(process.execPath, ['-e', code, fifo, c.claude], { encoding: 'utf8', timeout: 5000, env: { ...process.env, HOME } });
  assert.strictEqual(r.signal, null, 'append to a FIFO blocked');
  assert.notStrictEqual(r.status, 0, 'append to a FIFO did not refuse');
});

test('writeNoFollow: a failed write leaves no temp file', () => {
  const c = fresh();
  const file = path.join(c.claude, 'session-cache', 'x.json');
  assert.throws(() => common.writeNoFollow(file, {}, { root: c.claude }));
  assert.deepStrictEqual(fs.readdirSync(path.dirname(file)), []);
});

// ── F2: a symlinked .claude stops every write; the user hears it once ──
test('session-load: a symlinked .claude or .claude/logs gives one notice at startup and resume, none at compact or clear', () => {
  const c = fresh();
  plant(c.claude, c.outside);
  for (const source of ['startup', 'resume']) {
    const out = JSON.parse(hook('session-load.js', c.proj, { source }).stdout);
    assert.match(out.systemMessage, /will not write through the symlinked folder \.claude\b/, source);
    assert.ok(!out.hookSpecificOutput, source);
  }
  for (const source of ['compact', 'clear']) assert.strictEqual(hook('session-load.js', c.proj, { source }).stdout, '', source);
  assert.deepStrictEqual(fs.readdirSync(c.outside), [], 'wrote through the symlink');
  const c2 = fresh();
  plant(path.join(c2.claude, 'logs'), c2.outside);
  fs.mkdirSync(path.join(c2.claude, 'sessions'));
  fs.writeFileSync(path.join(c2.claude, 'sessions', 'latest.json'), JSON.stringify({ timestamp: 't' }));
  const out = JSON.parse(hook('session-load.js', c2.proj, { source: 'startup' }).stdout);
  assert.match(out.systemMessage, new RegExp(`symlinked folder ${path.join('.claude', 'logs')}`));
  assert.match(out.hookSpecificOutput.additionalContext, /Previous Session Context/);
  const c3 = fresh();
  fs.mkdirSync(path.join(c3.claude, 'sessions'), { recursive: true });
  fs.writeFileSync(path.join(c3.claude, 'sessions', 'latest.json'), JSON.stringify({ timestamp: 't' }));
  assert.match(hook('session-load.js', c3.proj, { source: 'startup' }).stdout, /^=== Previous Session Context ===/, 'a normal project keeps plain-text context');
});

// ── M1: session-cache writers ──
test('_gate firstTime: a symlinked gates folder gets no file', () => {
  const c = fresh();
  plant(path.join(c.claude, 'session-cache', 'gates'), c.outside);
  const saved = process.env.CLAUDE_PROJECT_DIR;
  process.env.CLAUDE_PROJECT_DIR = c.proj;
  try {
    const { firstTime } = require(path.join(SCRIPTS, '_gate.js'));
    assert.strictEqual(firstTime('s1', 'fp'), true);
  } finally {
    if (saved === undefined) delete process.env.CLAUDE_PROJECT_DIR; else process.env.CLAUDE_PROJECT_DIR = saved;
  }
  assert.deepStrictEqual(fs.readdirSync(c.outside), []);
});

test('session-load: a symlinked session-cache or statusline.json gets no write', () => {
  const c = fresh();
  plant(path.join(c.claude, 'session-cache'), c.outside);
  hook('session-load.js', c.proj, {});
  assert.deepStrictEqual(fs.readdirSync(c.outside), []);
  const c2 = fresh();
  const target = path.join(c2.outside, 'keep.txt');
  fs.writeFileSync(target, 'keep');
  plant(path.join(c2.claude, 'session-cache', 'statusline.json'), target);
  hook('session-load.js', c2.proj, {});
  assert.strictEqual(fs.readFileSync(target, 'utf8'), 'keep');
});

test('notification: a symlinked notify folder gets no counter', () => {
  const c = fresh();
  plant(path.join(c.claude, 'session-cache', 'notify'), c.outside);
  const { run } = require(path.join(SCRIPTS, 'notification.js'));
  const res = run({ env: {}, now: new Date(2026, 0, 15, 12), projectDir: c.proj, sessionId: 's', notify: () => {} });
  assert.strictEqual(res, 'failed');
  assert.deepStrictEqual(fs.readdirSync(c.outside), []);
});

// ── M2: audit-trail ──
test('audit-trail: a symlinked audit folder or audit file gets no row', () => {
  const event = { event_type: 'escalation', reason: 'synthetic' };
  const c = fresh();
  plant(path.join(c.claude, 'audit'), c.outside);
  hook('audit-trail.js', c.proj, event);
  assert.deepStrictEqual(fs.readdirSync(c.outside), []);
  const c2 = fresh();
  const now = new Date();
  const name = `audit-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}.jsonl`;
  const target = path.join(c2.outside, 'keep.txt');
  fs.writeFileSync(target, 'keep\n');
  plant(path.join(c2.claude, 'audit', name), target);
  hook('audit-trail.js', c2.proj, event);
  assert.strictEqual(fs.readFileSync(target, 'utf8'), 'keep\n');
  const c3 = fresh();
  hook('audit-trail.js', c3.proj, event);
  assert.strictEqual(fs.readFileSync(path.join(c3.claude, 'audit', name), 'utf8').trim().split('\n').length, 1, 'normal write lost');
});

fs.rmSync(SCRATCH, { recursive: true, force: true });
console.log(`symlink-safety: ${failed ? `${failed} failed` : 'all passed'}`);
process.exit(failed ? 1 : 0);

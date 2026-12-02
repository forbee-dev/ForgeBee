#!/usr/bin/env node
/**
 * skill-usage.test.js — overlap, hollow, and never-invoked reports; observe.js records Skill calls
 *
 * Run: node forgebee/eval/scenarios/skill-usage.test.js
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const TOOL = path.join(ROOT, 'tools', 'skill-usage.js');
const OBSERVE = path.join(ROOT, 'skills', 'continuous-learning', 'scripts', 'observe.js');
const { buildReport } = require(TOOL);

let failed = 0;
function test(name, fn) {
  try {
    fn();
  } catch (e) {
    failed++;
    console.log(`  FAIL: ${name}\n        ${e.message}`);
  }
}

const SCRATCH = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'fb-skill-usage-')));
let seq = 0;
function tmp() {
  const d = path.join(SCRATCH, String(seq++));
  fs.mkdirSync(d, { recursive: true });
  return d;
}

const FULL_BODY = ['# Title', '', '## Objective', 'Do the work.', '', '## Process', ...Array.from({ length: 14 }, (_, i) => `${i + 1}. Step ${i + 1}.`)].join('\n');
const HOLLOW_BODY = '# Title\n\n## Objective\nDo the work.\n';

function writeSkills(dir, skills) {
  for (const [name, description, body] of skills) {
    fs.mkdirSync(path.join(dir, name), { recursive: true });
    fs.writeFileSync(path.join(dir, name, 'SKILL.md'), `---\nname: ${name}\ndescription: "${description}"\n---\n${body}\n`);
  }
}

const NOW = Date.parse('2026-11-27T00:00:00Z');
const DAY = 86400000;
const row = (offsetDays, tool, input) => JSON.stringify({ timestamp: new Date(NOW - offsetDays * DAY).toISOString(), event: 'tool_start', tool, input });

function fixtureSkills() {
  const dir = tmp();
  writeSkills(dir, [
    ['alpha', 'Use when you review pull request code for security flaws and risk', FULL_BODY],
    ['beta', 'Use when you review pull request code for security flaws and risk today', FULL_BODY],
    ['gamma', 'Use when planning database migrations with rollback', FULL_BODY],
    ['stub', 'Use when drawing diagrams of system flows', HOLLOW_BODY],
  ]);
  return dir;
}

function report(skillsDir, rows) {
  const dir = tmp();
  const file = path.join(dir, 'observations.jsonl');
  fs.writeFileSync(file, rows.join('\n') + '\n{cut line\n');
  return buildReport({ skillsDir, obs: [file], days: 30, now: NOW });
}

test('overlap pair found, unrelated pair not', () => {
  const r = report(fixtureSkills(), []);
  assert.deepStrictEqual(r.overlap.map((p) => [p.a, p.b]), [['alpha', 'beta']]);
});

test('hollow skill found, full skill not', () => {
  const r = report(fixtureSkills(), []);
  assert.deepStrictEqual(r.hollow.map((h) => h.name), ['stub']);
});

test('never-invoked from fixture observations', () => {
  const r = report(fixtureSkills(), [
    row(60, 'Bash', { command: 'ls' }),
    row(40, 'Skill', { skill: 'forgebee:gamma-old' }),
    row(10, 'Skill', { skill: 'forgebee:alpha', args: 'secret prompt words' }),
  ]);
  const v = Object.fromEntries(r.usage.map((u) => [u.name, u.verdict]));
  assert.deepStrictEqual(v, { alpha: 'invoked', beta: 'never-invoked', gamma: 'never-invoked', stub: 'never-invoked' });
  assert.ok(!JSON.stringify(r).includes('secret prompt words'), 'args leaked into report');
});

test('no log reads as no-evidence, not never-invoked', () => {
  const none = report(fixtureSkills(), []);
  assert.ok(none.usage.every((u) => u.verdict === 'no-evidence'));
  const noSkillRows = report(fixtureSkills(), [row(60, 'Bash', { command: 'ls' })]);
  assert.ok(noSkillRows.usage.every((u) => u.verdict === 'no-evidence'));
  const shortLog = report(fixtureSkills(), [row(5, 'Skill', { skill: 'alpha' })]);
  assert.strictEqual(shortLog.usage.find((u) => u.name === 'beta').verdict, 'no-evidence');
});

test('old rows of other tools do not cover a window that Skill rows do not reach', () => {
  // Skill rows started later than other rows: one new Skill row must not mark every other skill never-invoked.
  const r = report(fixtureSkills(), [row(60, 'Bash', { command: 'ls' }), row(10, 'Skill', { skill: 'forgebee:alpha' })]);
  const v = Object.fromEntries(r.usage.map((u) => [u.name, u.verdict]));
  assert.deepStrictEqual(v, { alpha: 'invoked', beta: 'no-evidence', gamma: 'no-evidence', stub: 'no-evidence' });
});

test('CLI prints a report and exits 0; bad skills dir exits 2', () => {
  // A temp HOME: without --obs the tool reads ~/.claude/forgebee-learning.
  const env = { ...process.env, HOME: tmp(), CLAUDE_PROJECT_DIR: tmp() };
  const ok = spawnSync(process.execPath, [TOOL, '--skills', fixtureSkills(), '--obs', tmp()], { encoding: 'utf8', env });
  assert.strictEqual(ok.status, 0, ok.stderr);
  assert.ok(/Overlap/.test(ok.stdout) && /Hollow/.test(ok.stdout));
  const bad = spawnSync(process.execPath, [TOOL, '--skills', path.join(SCRATCH, 'missing')], { encoding: 'utf8', env });
  assert.strictEqual(bad.status, 2);
});

test('hooks.json: observe.js matchers include Skill', () => {
  const hooks = JSON.parse(fs.readFileSync(path.join(ROOT, 'hooks', 'hooks.json'), 'utf8')).hooks;
  for (const event of ['PreToolUse', 'PostToolUse']) {
    assert.ok(hooks[event].some((g) => /\bSkill\b/.test(g.matcher) && g.hooks.some((h) => /observe\.js/.test(h.command))), `${event} lacks Skill`);
  }
});

test('observe.js records a Skill call and the tool reads it back', () => {
  const home = tmp();
  const proj = tmp();
  const env = { ...process.env, HOME: home, CLAUDE_PROJECT_DIR: proj };
  delete env.CLAUDE_PLUGIN_ROOT;
  const r = spawnSync(process.execPath, [OBSERVE], {
    input: JSON.stringify({ hook_event_name: 'PreToolUse', session_id: 's1', cwd: proj, tool_name: 'Skill', tool_input: { skill: 'forgebee:alpha' } }),
    cwd: proj, env, encoding: 'utf8', timeout: 20000,
  });
  assert.strictEqual(r.status, 0, r.stderr);
  const learning = path.join(home, '.claude', 'forgebee-learning');
  const log = require(TOOL).readLog([learning]);
  assert.strictEqual(log.skillRows, 1);
  assert.ok(log.calls.has('alpha'));
});

fs.rmSync(SCRATCH, { recursive: true, force: true });
if (failed) {
  console.log(`${failed} test(s) failed`);
  process.exit(1);
}
console.log('skill-usage: all tests passed');

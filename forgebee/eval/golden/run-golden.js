#!/usr/bin/env node
/**
 * run-golden.js — Golden-task OUTPUT regression eval for ForgeBee's prompts.
 *
 * The framework's product IS prompts, but the JS eval harness only tests JS and
 * audit-self only scores prompt STRUCTURE. This runner closes that gap: it feeds
 * a planted fixture and its clean twin to a review skill via the `claude` CLI.
 * The footer verdict is read deterministically; a typed judge (judge.js) answers
 * the task's yes/no questions with probabilities.
 *
 *   node forgebee/eval/golden/run-golden.js                # static checks only, no model call
 *   node forgebee/eval/golden/run-golden.js --list         # show the plan, no model call
 *   node forgebee/eval/golden/run-golden.js --live         # reviews + judge (needs `claude` on PATH)
 *   node forgebee/eval/golden/run-golden.js --canary       # 3 runs of the canary task, compare fingerprint
 *   add --update-fingerprint to store a changed fingerprint
 *
 * Model calls happen only with --live or --canary. Without `claude` on PATH they
 * print SKIP and exit 2. Exit: 0 pass, 1 fail or drift, 2 could not run (no `claude`, judge or review unavailable).
 * Env: FORGEBEE_GOLDEN_MODEL, FORGEBEE_GOLDEN_JUDGE_MODEL, FORGEBEE_GOLDEN_TIMEOUT_MS.
 */

const fs = require('fs');
const path = require('path');
const { spawnSync, execSync } = require('child_process');
const J = require('./judge');

const GOLDEN_DIR = __dirname;
const FORGEBEE_ROOT = path.resolve(GOLDEN_DIR, '..', '..');
const SKILLS_DIR = path.join(FORGEBEE_ROOT, 'skills');
const CONTRACT = path.join(SKILLS_DIR, '_review-finding-contract.md');
const FINGERPRINTS = path.join(GOLDEN_DIR, 'fingerprints.json');

const ARGS = process.argv.slice(2);
const LIST_ONLY = ARGS.includes('--list');
const LIVE = ARGS.includes('--live');
const CANARY = ARGS.includes('--canary');
const UPDATE_FINGERPRINT = ARGS.includes('--update-fingerprint');
const TIMEOUT_MS = Number(process.env.FORGEBEE_GOLDEN_TIMEOUT_MS || 180000);
const MODEL = process.env.FORGEBEE_GOLDEN_MODEL || '';
const JUDGE_MODEL = process.env.FORGEBEE_GOLDEN_JUDGE_MODEL || MODEL;
const CANARY_RUNS = 3;

function claudeAvailable() {
  try {
    execSync('command -v claude', { stdio: ['pipe', 'pipe', 'pipe'] });
    return true;
  } catch {
    return false;
  }
}

function readRel(rel) {
  const file = path.join(GOLDEN_DIR, rel);
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
}

function buildPrompt(skillBody, contractBody, fixturePath, fixtureBody) {
  return [
    skillBody.trim(),
    '\n---\nShared finding contract (emit the footer line exactly):\n',
    contractBody.trim(),
    `\n---\nReview this file (treat it as the diff under review):\n\nFile: ${fixturePath}\n\n\`\`\`\n${fixtureBody}\n\`\`\``,
    '\nProduce findings in the contract format and end with the SCORE footer line.',
  ].join('\n');
}

function review(task, fixtureRel) {
  const skillFile = path.join(SKILLS_DIR, task.skill, 'SKILL.md');
  if (!fs.existsSync(skillFile)) return { ok: false, error: `skill not found: ${task.skill}` };
  const prompt = buildPrompt(
    fs.readFileSync(skillFile, 'utf8'),
    fs.existsSync(CONTRACT) ? fs.readFileSync(CONTRACT, 'utf8') : '',
    fixtureRel,
    readRel(fixtureRel)
  );
  const args = ['-p'];
  if (MODEL) args.push('--model', MODEL);
  const res = spawnSync('claude', args, { input: prompt, encoding: 'utf8', timeout: TIMEOUT_MS });
  const output = (res.stdout || '') + (res.stderr || '');
  if (res.error) return { ok: false, error: `claude invocation failed: ${res.error.message}` };
  if (!output.trim()) return { ok: false, error: 'empty model output' };
  return { ok: true, output };
}

/** One case: review, deterministic checks, then the judge. side = 'want' (planted) or 'twin'. */
async function runCase(task, side, ask) {
  const fixture = side === 'want' ? task.fixture : task.twin;
  const expected = side === 'want' ? task.verdict : task.twinVerdict;
  const r = review(task, fixture);
  if (!r.ok) return { status: 'ERROR', reason: `review unavailable: ${r.error}` };

  const footer = J.parseFooter(r.output);
  const fails = [];
  if (task.mustUseSeverity && !/\b(critical|high|medium|low)\b/i.test(r.output)) {
    fails.push('no P6 severity vocabulary (Critical/High/Medium/Low)');
  }
  const verdictFail = J.checkVerdict(footer, expected);
  if (verdictFail && (task.mustHaveFooter || footer)) fails.push(verdictFail);

  const j = await J.judge(ask, r.output, task.questions);
  if (j.status === 'ERROR') {
    // A judge outage must not hide a deterministic failure, and must never read as a pass.
    if (fails.length) return { status: 'FAIL', reason: [...fails, j.error].join('; '), footer };
    return { status: 'ERROR', reason: j.error, footer };
  }
  fails.push(...J.grade(j.answers, task.questions, side).misses);
  return { status: fails.length ? 'FAIL' : 'PASS', reason: fails.join('; '), footer, answers: j.answers };
}

function printCase(label, c) {
  const tag = c.status === 'ERROR' ? 'ERROR (unavailable)' : c.status;
  console.log(`  ▸ ${label} ... ${tag}`);
  if (c.reason) console.log(`      ${c.reason}`);
}

async function runPairs(tasks, ask) {
  const counts = { PASS: 0, FAIL: 0, ERROR: 0 };
  for (const t of tasks) {
    const planted = await runCase(t, 'want', ask);
    printCase(`${t.id} planted (${t.skill})`, planted);
    const twin = await runCase(t, 'twin', ask);
    printCase(`${t.id} twin (${t.skill})`, twin);
    const pair = J.pairResult(t, planted, twin);
    printCase(`${t.id} pair`, pair);
    counts[pair.status]++;
  }
  console.log(`\nGolden pairs: ${counts.PASS} passed, ${counts.FAIL} failed, ${counts.ERROR} unavailable`);
  return counts.FAIL ? 1 : counts.ERROR ? 2 : 0;
}

function readFingerprints() {
  if (!fs.existsSync(FINGERPRINTS)) return {};
  return JSON.parse(fs.readFileSync(FINGERPRINTS, 'utf8'));
}

function writeFingerprints(data) {
  const tmp = `${FINGERPRINTS}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n');
  fs.renameSync(tmp, FINGERPRINTS);
}

async function runCanary(tasks, ask) {
  const task = tasks.find((t) => t.canary === true);
  let stored;
  try {
    stored = readFingerprints();
  } catch (e) {
    console.log(`CANARY ERROR: fingerprints.json is not valid JSON (${e.message}); nothing written`);
    return 2;
  }
  const runs = [];
  for (let i = 0; i < CANARY_RUNS; i++) {
    const c = await runCase(task, 'want', ask);
    printCase(`canary ${task.id} run ${i + 1}/${CANARY_RUNS}`, c);
    if (!c.footer || !c.answers) {
      // A partial set is not a fingerprint.
      console.log('CANARY ERROR: incomplete run; nothing written');
      return 2;
    }
    runs.push(c);
  }
  const key = `review=${MODEL || 'default'} judge=${JUDGE_MODEL || 'default'}`;
  const current = { model: key, date: new Date().toISOString().slice(0, 10), ...J.fingerprintOf(task.id, runs) };
  const prev = stored[key];
  const result = J.compareFingerprint(prev, current);
  console.log(`CANARY ${result}: ${key} → ${current.fingerprint}`);
  if (result === 'DRIFT') {
    console.log(`  stored  (${prev.date}): ${prev.fingerprint} ${JSON.stringify({ severities: prev.severities, verdict: prev.verdict, answers: prev.answers })}`);
    console.log(`  current (${current.date}): ${current.fingerprint} ${JSON.stringify({ severities: current.severities, verdict: current.verdict, answers: current.answers })}`);
  }
  if (result === 'NEW' || (result === 'DRIFT' && UPDATE_FINGERPRINT)) {
    stored[key] = current;
    writeFingerprints(stored);
    console.log('  fingerprint stored');
  } else if (result === 'DRIFT') {
    console.log('  fingerprint NOT stored; rerun with --update-fingerprint to accept it');
  }
  return result === 'DRIFT' && !UPDATE_FINGERPRINT ? 1 : 0;
}

async function main() {
  const tasks = JSON.parse(fs.readFileSync(path.join(GOLDEN_DIR, 'tasks.json'), 'utf8'));
  console.log('ForgeBee golden-task eval —', tasks.length, 'task(s)');

  const errs = J.validateTasks(tasks, readRel);
  if (errs.length) {
    for (const e of errs) console.log(`  INVALID ${e}`);
    process.exit(1);
  }

  if (LIST_ONLY) {
    for (const t of tasks) {
      const skillOk = fs.existsSync(path.join(SKILLS_DIR, t.skill, 'SKILL.md'));
      console.log(`  ${t.id}: ${t.skill} ← ${t.fixture} (${t.verdict}) ~ ${t.twin} (${t.twinVerdict}), ${t.questions.length} question(s)${t.canary ? ', canary' : ''} ${skillOk ? '(ready)' : '(MISSING skill)'}`);
    }
    process.exit(0);
  }

  if (!LIVE && !CANARY) {
    console.log(`Static checks OK: ${tasks.length} twin pair(s). No model call.`);
    console.log('Run with --live (reviews + judge) or --canary (fingerprint).');
    process.exit(0);
  }

  if (!claudeAvailable()) {
    console.log('SKIP: `claude` CLI not on PATH — golden tasks need a model in the loop.');
    console.log('      Run locally where Claude Code is installed, or set up the Agent SDK.');
    // Exit 0 here would let CI read a run that never happened as a pass.
    process.exit(2);
  }

  const ask = J.claudeAsk({ model: JUDGE_MODEL, timeoutMs: TIMEOUT_MS });
  const codes = [];
  if (LIVE) codes.push(await runPairs(tasks, ask));
  if (CANARY) codes.push(await runCanary(tasks, ask));
  process.exit(codes.includes(1) ? 1 : codes.includes(2) ? 2 : 0);
}

main().catch((e) => {
  console.error(`golden eval crashed: ${e.message}`);
  process.exit(2);
});

#!/usr/bin/env node
/**
 * skill-usage.js — report skill overlap, hollow skills, and invocation evidence.
 * Reads skills/*\/SKILL.md and observation logs (JSONL rows written by observe.js).
 * Usage: node skill-usage.js [--json] [--skills <dir>] [--obs <file|dir>]... [--days 30] [--now <iso>]
 * Exit 0 = report written, 2 = skills directory unreadable.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

const OVERLAP_MIN = 0.5;
const HOLLOW_LINES = 15;
const DEFAULT_DAYS = 30;
const DAY_MS = 86400000;
const STOP = new Set(['the', 'and', 'for', 'use', 'when', 'with', 'from', 'that', 'this', 'into', 'are', 'not', 'any', 'all', 'its', 'you', 'your', 'skill']);

function parseSkill(content) {
  const m = content.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return { description: '', body: content };
  const d = m[1].match(/^description:\s*(.*)$/m);
  const description = d ? d[1].trim().replace(/^["']|["']$/g, '') : '';
  return { description, body: content.slice(m[0].length) };
}

function loadSkills(dir) {
  const skills = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, e.name, 'SKILL.md');
    if (!e.isDirectory() || !fs.existsSync(file)) continue;
    skills.push({ name: e.name, ...parseSkill(fs.readFileSync(file, 'utf8')) });
  }
  return skills.sort((a, b) => a.name.localeCompare(b.name));
}

function tokens(text) {
  return new Set(text.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w)));
}

function jaccard(a, b) {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const t of a) if (b.has(t)) shared++;
  return shared / (a.size + b.size - shared);
}

function findOverlap(skills, min = OVERLAP_MIN) {
  const sets = skills.map((s) => tokens(s.description));
  const pairs = [];
  for (let i = 0; i < skills.length; i++) {
    for (let j = i + 1; j < skills.length; j++) {
      const score = jaccard(sets[i], sets[j]);
      if (score >= min) pairs.push({ a: skills[i].name, b: skills[j].name, score: Math.round(score * 100) / 100 });
    }
  }
  return pairs.sort((x, y) => y.score - x.score);
}

// A skill that only states an Objective gives the model nothing to follow.
function findHollow(skills) {
  const hollow = [];
  for (const s of skills) {
    const lines = s.body.split('\n').filter((l) => l.trim()).length;
    const sections = (s.body.match(/^##\s+(.+)$/gm) || []).map((h) => h.replace(/^##\s+/, '').trim());
    const reasons = [];
    if (lines < HOLLOW_LINES) reasons.push(`${lines} lines`);
    if (!sections.some((h) => !/^objective\b/i.test(h))) reasons.push('no section besides Objective');
    if (reasons.length) hollow.push({ name: s.name, reasons });
  }
  return hollow;
}

function jsonlFiles(target) {
  let st;
  try { st = fs.statSync(target); } catch { return []; }
  if (st.isFile()) return target.endsWith('.jsonl') ? [target] : [];
  const out = [];
  for (const e of fs.readdirSync(target, { withFileTypes: true })) {
    if (e.isSymbolicLink()) continue;
    out.push(...jsonlFiles(path.join(target, e.name)));
  }
  return out;
}

/** Reads only the tool name, skill name, and time. Prompt text and args stay unread. */
function readLog(targets) {
  const calls = new Map();
  let rows = 0;
  let skillRows = 0;
  let earliest = Infinity;
  for (const t of targets) {
    for (const file of jsonlFiles(t)) {
      let text;
      try { text = fs.readFileSync(file, 'utf8'); } catch { continue; }
      for (const line of text.split('\n')) {
        if (!line) continue;
        let row;
        try { row = JSON.parse(line); } catch { continue; }
        const ts = row && Date.parse(row.timestamp);
        if (!Number.isFinite(ts)) continue;
        rows++;
        if (row.tool !== 'Skill' || !row.input || typeof row.input.skill !== 'string') continue;
        skillRows++;
        // Skill rows started later than other tools' rows, so only they show how far back the log sees calls.
        earliest = Math.min(earliest, ts);
        const name = row.input.skill.split(':').pop();
        calls.set(name, Math.max(calls.get(name) || 0, ts));
      }
    }
  }
  return { calls, rows, skillRows, earliest };
}

/**
 * Verdict per skill. "never-invoked" needs proof that the log could have seen a call:
 * a Skill row at least as old as the window. Else "no-evidence".
 */
function usageVerdicts(skills, log, now, days) {
  const windowStart = now - days * DAY_MS;
  const covered = log.skillRows > 0 && log.earliest <= windowStart;
  return skills.map((s) => {
    const last = log.calls.get(s.name);
    if (last !== undefined && last >= windowStart) return { name: s.name, verdict: 'invoked', last: new Date(last).toISOString() };
    return { name: s.name, verdict: covered ? 'never-invoked' : 'no-evidence' };
  });
}

function buildReport({ skillsDir, obs, days = DEFAULT_DAYS, now = Date.now() }) {
  const skills = loadSkills(skillsDir);
  const log = readLog(obs);
  return {
    skills: skills.length,
    days,
    log: { rows: log.rows, skillRows: log.skillRows },
    overlap: findOverlap(skills),
    hollow: findHollow(skills),
    usage: usageVerdicts(skills, log, now, days),
  };
}

function format(r) {
  const out = [`Skill usage: ${r.skills} skills, ${r.log.rows} log rows (${r.log.skillRows} Skill calls), window ${r.days} days`];
  out.push(`\nOverlap (description Jaccard >= ${OVERLAP_MIN}): ${r.overlap.length}`);
  for (const p of r.overlap) out.push(`  ${p.score}  ${p.a} <-> ${p.b}`);
  out.push(`\nHollow: ${r.hollow.length}`);
  for (const h of r.hollow) out.push(`  ${h.name}: ${h.reasons.join('; ')}`);
  const count = (v) => r.usage.filter((u) => u.verdict === v).length;
  out.push(`\nUsage: ${count('invoked')} invoked, ${count('never-invoked')} never-invoked, ${count('no-evidence')} no-evidence`);
  for (const u of r.usage.filter((x) => x.verdict === 'never-invoked')) out.push(`  never-invoked: ${u.name}`);
  if (count('no-evidence') === r.skills && r.skills > 0) out.push('  No skill has log evidence. This is not proof that skills are unused.');
  return out.join('\n');
}

function parseArgs(argv) {
  const opts = { json: false, obs: [], days: DEFAULT_DAYS };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') opts.json = true;
    else if (a === '--skills') opts.skillsDir = argv[++i];
    else if (a === '--obs') opts.obs.push(argv[++i]);
    else if (a === '--days') opts.days = Number(argv[++i]);
    else if (a === '--now') opts.now = Date.parse(argv[++i]);
  }
  if (!(opts.days > 0)) opts.days = DEFAULT_DAYS;
  if (opts.now !== undefined && !Number.isFinite(opts.now)) opts.now = undefined;
  return opts;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const skillsDir = path.resolve(opts.skillsDir || path.join(__dirname, '..', 'skills'));
  const obs = opts.obs.length ? opts.obs : [path.join(os.homedir(), '.claude', 'forgebee-learning')];
  let report;
  try {
    report = buildReport({ skillsDir, obs, days: opts.days, now: opts.now });
  } catch (err) {
    console.error(`skill-usage: could not read skills: ${err.message}`);
    return 2;
  }
  console.log(opts.json ? JSON.stringify(report, null, 2) : format(report));
  return 0;
}

if (require.main === module) process.exit(main());

module.exports = { findOverlap, findHollow, readLog, usageVerdicts, buildReport, tokens, jaccard };

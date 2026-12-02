#!/usr/bin/env node
/**
 * check-drift.js — Advisory drift lint for agents, skills, and commands.
 *
 * Reference drift (High): a `${CLAUDE_PLUGIN_ROOT}/<path>` that does not exist, a
 * `forgebee:<name>` or `Skill({ skill: "x" })` that names no surface, a pinned model id.
 * Phrase drift (Medium/Low): coercive, shaming, or forced-order wording. A phrase in a
 * code fence, blockquote, or backticks cites the pattern, so it drops to Low. A reference
 * stays High when quoted: paths are always quoted, and a quoted dead path is still dead.
 * File length is never a finding. A human judges every hit; the lint edits nothing.
 *
 * Exit 0 = report (findings or none); 1 = High findings with --strict; 2 = could not run.
 *
 * Run: node scripts/check-drift.js [root] [--strict]
 */

const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const strict = args.includes('--strict');
const ROOT = path.resolve(args.find((a) => !a.startsWith('--')) || path.join(__dirname, '..'));
const PLUGIN_DIR = path.join(ROOT, 'forgebee');

const WEIGHT = { High: 3, Medium: 2, Low: 1 };

const PHRASE_RULES = [
  { id: 'shouted-mandate', sev: 'Medium', re: /\bMANDATORY\b|\bNON-NEGOTIABLE\b/, msg: 'Shouted mandate; state the outcome instead.' },
  { id: 'not-optional', sev: 'Medium', re: /\b(?:is|are) not optional\b/i, msg: 'Distrust wording; give the reason, not the pressure.' },
  { id: 'no-exceptions', sev: 'Medium', re: /\b(?:zero|no) exceptions\b/i, msg: 'Absolute wording; name the real limit.' },
  { id: 'shame', sev: 'Medium', re: /\b(?:lying|dishonest|critical failure)\b/i, msg: 'Shame or threat wording; give facts.' },
  { id: 'forced-first', sev: 'Low', re: /\bbefore (?:doing )?anything else\b/i, msg: 'Forced first move; a guard keeps it, a step does not.' },
  { id: 'forced-order', sev: 'Low', re: /\bin (?:this|the exact) order\b/i, msg: 'Fixed sequence; state the outcome unless order is a guard.' },
  { id: 'no-deviation', sev: 'Low', re: /\bdo not (?:deviate|improvise|reorder)\b/i, msg: 'Rigid method; prescribe the result, not the path.' },
  { id: 'you-must', sev: 'Low', re: /\byou must\b/i, msg: 'Hand-holding imperative; often legitimate.' },
];

const PINNED_MODEL = /\bclaude-[a-z]+-\d[\w.-]*/g;
const PLUGIN_PATH = /\$\{CLAUDE_PLUGIN_ROOT\}\/([\w./#-]*)/g;
const PLUGIN_NAME = /(?<![\w/.-])forgebee:([a-z0-9][\w-]*)/g;
const SKILL_CALL = /Skill\(\{\s*skill:\s*["']([\w:-]+)["']/g;

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : e.name.endsWith('.md') ? [path.join(dir, e.name)] : []);
}

function surfaceNames() {
  const stem = (d) => fs.readdirSync(path.join(PLUGIN_DIR, d)).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3));
  const skills = fs.readdirSync(path.join(PLUGIN_DIR, 'skills'), { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(PLUGIN_DIR, 'skills', d.name, 'SKILL.md')))
    .map((d) => d.name);
  const commands = stem('commands');
  // Claude Code namespaces plugin commands as `forgebee:<cmd>` and runs them through the Skill tool.
  return {
    plugin: new Set([...stem('agents'), ...skills, ...commands]),
    skill: new Set([...skills, ...commands]),
  };
}

function quoted(line, index, length, inFence) {
  if (inFence || line.trimStart().startsWith('>')) return true;
  const before = line.slice(0, index);
  const after = line.slice(index + length);
  return /`[^`]*$/.test(before) && /^[^`]*`/.test(after);
}

function checkPath(raw, after) {
  // A placeholder such as `<name>`, `{x}`, or `*` follows the literal part; it names no file.
  if (/^[<{*$]/.test(after)) return null;
  const rel = raw.split('#')[0].replace(/\.+$/, '');
  if (!rel) return null;
  return fs.existsSync(path.join(PLUGIN_DIR, rel)) ? null : `\${CLAUDE_PLUGIN_ROOT}/${rel} does not exist`;
}

function lintFile(file, names) {
  const findings = [];
  const add = (line, sev, id, msg) => findings.push({ line, sev, id, msg });
  let inFence = false;
  fs.readFileSync(file, 'utf8').split('\n').forEach((text, i) => {
    const n = i + 1;
    if (/^\s*```/.test(text)) inFence = !inFence;
    for (const m of text.matchAll(PLUGIN_PATH)) {
      const msg = checkPath(m[1], text.slice(m.index + m[0].length));
      if (msg) add(n, 'High', 'dead-path', msg);
    }
    for (const m of text.matchAll(PLUGIN_NAME)) {
      if (!names.plugin.has(m[1])) add(n, 'High', 'unknown-name', `forgebee:${m[1]} names no agent, skill, or command`);
    }
    for (const m of text.matchAll(SKILL_CALL)) {
      const name = m[1].replace(/^forgebee:/, '');
      if (!names.skill.has(name)) add(n, 'High', 'unknown-skill', `Skill "${m[1]}" names no skill or command`);
    }
    for (const m of text.matchAll(PINNED_MODEL)) {
      add(n, 'High', 'pinned-model', `Pinned model id "${m[0]}"; use an alias (opus, sonnet, haiku)`);
    }
    for (const r of PHRASE_RULES) {
      const m = text.match(r.re);
      if (!m) continue;
      const cited = quoted(text, m.index, m[0].length, inFence);
      add(n, cited ? 'Low' : r.sev, r.id, cited ? `${r.msg} (cited, not used)` : r.msg);
    }
  });
  return findings;
}

function main() {
  const names = surfaceNames();
  const files = ['agents', 'skills', 'commands'].flatMap((d) => walk(path.join(PLUGIN_DIR, d)));
  const reports = files
    .map((f) => {
      const findings = lintFile(f, names);
      return { file: path.relative(ROOT, f), findings, score: findings.reduce((s, x) => s + WEIGHT[x.sev], 0) };
    })
    .filter((r) => r.findings.length > 0)
    .sort((a, b) => b.score - a.score || a.file.localeCompare(b.file));

  const count = { High: 0, Medium: 0, Low: 0 };
  for (const r of reports) for (const f of r.findings) count[f.sev]++;

  console.log(`Drift lint: ${files.length} files, ${reports.length} flagged — High ${count.High} · Medium ${count.Medium} · Low ${count.Low}`);
  for (const r of reports) {
    console.log(`\n${r.file}  drift=${r.score}`);
    for (const f of r.findings) console.log(`  L${f.line} [${f.sev}] ${f.id}: ${f.msg}`);
  }
  if (reports.length > 0) console.log('\nAdvisory: a hit can be a real guard, contract, or preference. A human judges each one.');
  return strict && count.High > 0 ? 1 : 0;
}

try {
  process.exit(main());
} catch (err) {
  console.error(`check-drift: could not run: ${err.message}`);
  process.exit(2);
}

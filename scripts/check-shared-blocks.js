#!/usr/bin/env node
/**
 * check-shared-blocks.js — Agents and skills carry the shared blocks byte for byte.
 *
 * Canonical text = a template file from its first `## ` heading to the end.
 * An agent or a skill with `<!-- marker -->` must contain that marker line plus the canonical text.
 * Each agent must carry the REQUIRED blocks.
 * Exit 0 = ok; 1 = drift; 2 = could not run.
 *
 * Run: node scripts/check-shared-blocks.js [root]
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const PLUGIN_DIR = path.join(ROOT, 'forgebee');

const MARKERS = ['prompt-defense-baseline', 'karpathy-principles', 'web-css-rules', 'check-the-request'];

// Every agent carries these blocks. The listed main-thread agents have an empty body.
const REQUIRED = { 'check-the-request': ['orchestrator.md', 'direct.md'] };

// These agents keep a deliberately tailored Karpathy block (domain-specific P1/P3/P4 wording).
const TAILORED = {
  'karpathy-principles': ['content-creator.md', 'performance-optimizer.md', 'scrum-master.md'],
};

function canonicalFor(marker) {
  const text = fs.readFileSync(path.join(PLUGIN_DIR, 'templates', `${marker}.md`), 'utf8');
  const start = text.search(/^## /m);
  if (start === -1) throw new Error(`template ${marker}.md has no "## " heading`);
  return text.slice(start).trimEnd();
}

function firstDiff(expected, actual) {
  const a = expected.split('\n');
  const b = actual.split('\n');
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return { line: i + 1, expected: a[i], actual: b[i] };
  }
  return null;
}

function main() {
  const agentsDir = path.join(PLUGIN_DIR, 'agents');
  const skillsDir = path.join(PLUGIN_DIR, 'skills');
  const agents = fs.readdirSync(agentsDir).filter((f) => f.endsWith('.md'));
  const skills = fs.readdirSync(skillsDir).map((d) => `${d}/SKILL.md`).filter((f) => fs.existsSync(path.join(skillsDir, f)));
  const files = [
    ...agents.map((name) => ({ name, file: path.join(agentsDir, name) })),
    ...skills.map((f) => ({ name: `skills/${f}`, file: path.join(skillsDir, f) })),
  ];
  const problems = [];
  let checked = 0;

  for (const marker of MARKERS) {
    const canonical = canonicalFor(marker);
    const tag = `<!-- ${marker} -->\n`;
    for (const { name, file } of files) {
      if ((TAILORED[marker] || []).includes(name)) continue;
      const content = fs.readFileSync(file, 'utf8');
      const at = content.indexOf(tag);
      if (at === -1) {
        if (REQUIRED[marker] && !name.startsWith('skills/') && !REQUIRED[marker].includes(name)) problems.push(`${name}: ${marker} block is missing`);
        continue;
      }
      checked++;
      if (content.startsWith(canonical, at + tag.length)) continue;
      // Compare the same number of lines as the canonical block to find the first drift.
      const got = content.slice(at + tag.length).split('\n').slice(0, canonical.split('\n').length).join('\n');
      const d = firstDiff(canonical, got);
      problems.push(`${name}: ${marker} block drifts at block line ${d ? d.line : '?'}\n    expected: ${d ? JSON.stringify(d.expected) : ''}\n    actual:   ${d ? JSON.stringify(d.actual) : ''}`);
    }
  }

  console.log(`Shared blocks check: ${checked} blocks in ${agents.length} agents and ${skills.length} skills`);
  if (problems.length === 0) {
    console.log('✓ All shared blocks match their templates.');
    return 0;
  }
  for (const p of problems) console.error(`✗ ${p}`);
  return 1;
}

try {
  process.exit(main());
} catch (err) {
  console.error(`check-shared-blocks: could not run: ${err.message}`);
  process.exit(2);
}

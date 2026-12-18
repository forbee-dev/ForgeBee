#!/usr/bin/env node
/**
 * check-shared-blocks.js — Agents carry the shared blocks byte for byte.
 *
 * Canonical text = a template file from its first `## ` heading to the end.
 * An agent with `<!-- marker -->` must contain that marker line plus the canonical text.
 * Exit 0 = ok; 1 = drift; 2 = could not run.
 *
 * Run: node scripts/check-shared-blocks.js [root]
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const PLUGIN_DIR = path.join(ROOT, 'forgebee');

const MARKERS = ['prompt-defense-baseline', 'karpathy-principles', 'web-css-rules'];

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
  const agents = fs.readdirSync(agentsDir).filter((f) => f.endsWith('.md'));
  const problems = [];
  let checked = 0;

  for (const marker of MARKERS) {
    const canonical = canonicalFor(marker);
    const tag = `<!-- ${marker} -->\n`;
    for (const f of agents) {
      if ((TAILORED[marker] || []).includes(f)) continue;
      const content = fs.readFileSync(path.join(agentsDir, f), 'utf8');
      const at = content.indexOf(tag);
      if (at === -1) continue;
      checked++;
      if (content.startsWith(canonical, at + tag.length)) continue;
      // Compare the same number of lines as the canonical block to find the first drift.
      const got = content.slice(at + tag.length).split('\n').slice(0, canonical.split('\n').length).join('\n');
      const d = firstDiff(canonical, got);
      problems.push(`${f}: ${marker} block drifts at block line ${d ? d.line : '?'}\n    expected: ${d ? JSON.stringify(d.expected) : ''}\n    actual:   ${d ? JSON.stringify(d.actual) : ''}`);
    }
  }

  console.log(`Shared blocks check: ${checked} blocks in ${agents.length} agents`);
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

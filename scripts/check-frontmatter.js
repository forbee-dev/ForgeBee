#!/usr/bin/env node
/**
 * check-frontmatter.js — Validate agent and skill frontmatter keys and values.
 *
 * Agents: `model` and `effort` values, and keys that plugin agents support.
 * Skills: keys that Claude Code skills support, plus `version`; Gotchas entries carry a date and provenance.
 * Exit 0 = ok; 1 = defect; 2 = could not run.
 *
 * Run: node scripts/check-frontmatter.js [root]
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const PLUGIN_DIR = path.join(ROOT, 'forgebee');

const MODELS = ['opus', 'sonnet', 'haiku', 'fable', 'inherit'];
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
const AGENT_KEYS = ['name', 'description', 'tools', 'disallowedTools', 'model', 'effort', 'maxTurns', 'autoCompactWindow', 'skills', 'memory', 'background', 'omitClaudeMd', 'isolation', 'color', 'experimental'];
const IGNORED_AGENT_KEYS = ['permissionMode', 'hooks', 'mcpServers', 'initialPrompt'];
const SKILL_KEYS = ['name', 'description', 'when_to_use', 'argument-hint', 'arguments', 'disable-model-invocation', 'user-invocable', 'allowed-tools', 'disallowed-tools', 'model', 'effort', 'context', 'agent', 'background', 'hooks', 'paths', 'shell', 'metadata', 'license', 'compatibility', 'version'];

function parse(content) {
  const m = content.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return null;
  const fields = {};
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/);
    if (kv) fields[kv[1]] = kv[2].trim().replace(/^["']|["']$/g, '');
  }
  return { fields, body: content.slice(m[0].length) };
}

function checkAgent(file, content, problems) {
  const fm = parse(content);
  if (!fm) return problems.push(`${file}: no frontmatter`);
  const { fields, body } = fm;
  for (const key of Object.keys(fields)) {
    if (IGNORED_AGENT_KEYS.includes(key)) problems.push(`${file}: key "${key}" is ignored for plugin agents`);
    else if (!AGENT_KEYS.includes(key)) problems.push(`${file}: unknown key "${key}"`);
  }
  // Same test as check-agent-contract.js: an empty body marks a main-thread agent.
  const mainThread = body.trim() === '';
  if (fields.model === undefined) {
    if (!mainThread) problems.push(`${file}: missing model`);
  } else if (!MODELS.includes(fields.model)) {
    problems.push(`${file}: invalid model "${fields.model}"`);
  }
  if (fields.effort !== undefined && !EFFORTS.includes(fields.effort)) {
    problems.push(`${file}: invalid effort "${fields.effort}"`);
  }
}

const GOTCHA_ENTRY = /^- \d{4}-\d{2}-\d{2} \((incident|test|repro)\): \S/;

// Undated lessons cannot be re-tested later, so each entry names its date and source.
function checkGotchas(file, body, problems) {
  let inSection = false;
  let inFence = false;
  for (const line of body.split('\n')) {
    if (/^```/.test(line)) inFence = !inFence;
    if (inFence) continue;
    if (/^#{1,6}\s/.test(line)) {
      inSection = /^##\s+Gotchas\s*$/.test(line);
      continue;
    }
    if (inSection && /^\s*[-*]\s/.test(line) && !GOTCHA_ENTRY.test(line)) {
      problems.push(`${file}: Gotchas entry needs "- YYYY-MM-DD (incident|test|repro): ..." — ${line.trim().slice(0, 50)}`);
    }
  }
}

function checkSkill(file, content, problems) {
  const fm = parse(content);
  if (!fm) return problems.push(`${file}: no frontmatter`);
  for (const key of Object.keys(fm.fields)) {
    if (!SKILL_KEYS.includes(key)) problems.push(`${file}: unknown key "${key}"`);
  }
  checkGotchas(file, fm.body, problems);
}

function main() {
  const problems = [];
  const agentsDir = path.join(PLUGIN_DIR, 'agents');
  const skillsDir = path.join(PLUGIN_DIR, 'skills');
  const agents = fs.readdirSync(agentsDir).filter((f) => f.endsWith('.md'));
  for (const f of agents) {
    checkAgent(`forgebee/agents/${f}`, fs.readFileSync(path.join(agentsDir, f), 'utf8'), problems);
  }
  let skills = 0;
  for (const d of fs.readdirSync(skillsDir, { withFileTypes: true })) {
    const skillFile = path.join(skillsDir, d.name, 'SKILL.md');
    if (!d.isDirectory() || !fs.existsSync(skillFile)) continue;
    skills++;
    checkSkill(`forgebee/skills/${d.name}/SKILL.md`, fs.readFileSync(skillFile, 'utf8'), problems);
  }

  console.log(`Frontmatter check: ${agents.length} agents, ${skills} skills`);
  if (problems.length === 0) {
    console.log('✓ All frontmatter keys and values are valid.');
    return 0;
  }
  for (const p of problems) console.error(`✗ ${p}`);
  return 1;
}

try {
  process.exit(main());
} catch (err) {
  console.error(`check-frontmatter: could not run: ${err.message}`);
  process.exit(2);
}

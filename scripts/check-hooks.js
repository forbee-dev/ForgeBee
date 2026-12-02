#!/usr/bin/env node
/**
 * check-hooks.js — Every hook command points to a script that exists, and every
 * non-library hook script is registered in hooks.json.
 *
 * Scripts with a `_` prefix are libraries and need no registration.
 * Exit 0 = ok; 1 = defect; 2 = could not run (unreadable or invalid hooks.json).
 *
 * Run: node scripts/check-hooks.js [root]
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const PLUGIN_DIR = path.join(ROOT, 'forgebee');
const SCRIPTS_DIR = path.join(PLUGIN_DIR, 'hooks', 'scripts');

function collectCommands(node, out) {
  if (Array.isArray(node)) node.forEach((n) => collectCommands(n, out));
  else if (node && typeof node === 'object') {
    if (typeof node.command === 'string') out.push(node.command);
    Object.values(node).forEach((v) => collectCommands(v, out));
  }
  return out;
}

function main() {
  let hooksJson;
  try {
    hooksJson = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, 'hooks', 'hooks.json'), 'utf8'));
  } catch (err) {
    console.error(`check-hooks: could not read hooks.json: ${err.message}`);
    return 2;
  }

  const problems = [];
  const registered = new Set();

  for (const command of collectCommands(hooksJson, [])) {
    const expanded = command.replace(/\$\{CLAUDE_PLUGIN_ROOT\}/g, PLUGIN_DIR);
    const scripts = expanded.match(/\S+\.js\b/g) || [];
    for (const script of scripts) {
      const full = path.resolve(script);
      // realpath: a registered script may be a symlink into another folder.
      if (!fs.existsSync(full)) {
        problems.push(`missing script: ${path.relative(ROOT, full)} (command: ${command})`);
      } else {
        registered.add(fs.realpathSync(full));
      }
    }
  }

  let files;
  try {
    files = fs.readdirSync(SCRIPTS_DIR).filter((f) => f.endsWith('.js') && !f.startsWith('_'));
  } catch (err) {
    console.error(`check-hooks: could not read ${SCRIPTS_DIR}: ${err.message}`);
    return 2;
  }
  for (const f of files) {
    if (!registered.has(fs.realpathSync(path.join(SCRIPTS_DIR, f)))) {
      problems.push(`unregistered hook script: forgebee/hooks/scripts/${f}`);
    }
  }

  console.log(`Hooks check: ${files.length} scripts, ${registered.size} registered`);
  if (problems.length === 0) {
    console.log('✓ hooks.json and hooks/scripts agree.');
    return 0;
  }
  for (const p of problems) console.error(`✗ ${p}`);
  return 1;
}

try {
  process.exit(main());
} catch (err) {
  console.error(`check-hooks: could not run: ${err.message}`);
  process.exit(2);
}

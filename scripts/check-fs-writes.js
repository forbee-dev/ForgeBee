#!/usr/bin/env node
/**
 * check-fs-writes.js — A hook script writes and deletes only through the shared helpers in
 * `_common.js`: a cloned repository can commit a symlink under the project, and a direct call
 * follows it. A direct call passes only with `// fs-direct: <reason>` on the same line.
 * Exit 0 = ok; 1 = defect; 2 = could not run.
 *
 * Run: node scripts/check-fs-writes.js [root]
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const SCRIPTS_DIR = path.join(ROOT, 'forgebee', 'hooks', 'scripts');
const DIRECT = /\b(?:unlink|rm|rmdir|rename|truncate|writeFile|appendFile|copyFile|symlink)(?:Sync)?\s*\(/;
const ALLOW = /\/\/\s*fs-direct:\s*\S/;

function main() {
  let files;
  try {
    files = fs.readdirSync(SCRIPTS_DIR).filter((f) => f.endsWith('.js') && f !== '_common.js').sort();
  } catch (err) {
    console.error(`check-fs-writes: could not read ${SCRIPTS_DIR}: ${err.message}`);
    return 2;
  }
  const problems = [];
  for (const f of files) {
    let lines;
    try {
      lines = fs.readFileSync(path.join(SCRIPTS_DIR, f), 'utf8').split('\n');
    } catch (err) {
      console.error(`check-fs-writes: could not read ${f}: ${err.message}`);
      return 2;
    }
    lines.forEach((line, i) => {
      const code = line.trim();
      if (code.startsWith('//') || code.startsWith('*')) return;
      if (DIRECT.test(line) && !ALLOW.test(line)) problems.push(`forgebee/hooks/scripts/${f}:${i + 1}: direct file write or delete; use writeNoFollow, appendNoFollow, removeNoFollow, linkNoFollow, dropOldFiles, or safeWriteFlag`);
    });
  }
  for (const p of problems) console.error(p);
  if (problems.length) return 1;
  console.log(`check-fs-writes: ${files.length} hook scripts use the shared helpers`);
  return 0;
}

process.exit(main());

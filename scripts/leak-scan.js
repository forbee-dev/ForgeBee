#!/usr/bin/env node
/**
 * leak-scan.js — scan tracked text files for secrets, private paths, and private terms.
 *
 * Run: node scripts/leak-scan.js [--staged]
 * Exit: 0 clean, 1 hits found, 2 usage or environment error.
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const MAX_BYTES = 1024 * 1024;
const PLACEHOLDER_USERS = new Set(['you', 'user', 'name', 'username', 'yourname', 'me', 'foo', 'shared']);
const SECRET_ASSIGN = /^\s*(?:export\s+)?([A-Z][A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD|PASSWD)[A-Z0-9_]*)\s*=\s*(\S+)/;

function loadSecretPatterns(root) {
  const common = require(path.join(root, 'forgebee', 'hooks', 'scripts', '_common.js'));
  return common.SECRET_PATTERNS.filter(p => !p.redactOnly);
}

function isPlaceholder(value) {
  const v = value.replace(/^['"]|['"]$/g, '');
  return v.length < 8 || /^[<$\[{(%]/.test(v) || /^(?:your|example|changeme|xxx|placeholder|dummy|test)/i.test(v) || /^[x*.]+$/i.test(v) || v.includes('...');
}

function isPrivateIp(a, b) {
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

function buildRules(root, terms) {
  const rules = loadSecretPatterns(root).map(p => ({
    rule: p.label === 'private-key' ? 'private-key' : `secret:${p.label}`,
    test: line => p.re.test(line),
  }));
  rules.push({
    rule: 'home-path',
    test: line => {
      for (const m of line.matchAll(/(?:\/Users|\/home)\/([A-Za-z0-9._-]+)\//g)) {
        if (!PLACEHOLDER_USERS.has(m[1].toLowerCase())) return true;
      }
      return false;
    },
  });
  rules.push({
    rule: 'private-ip',
    test: line => {
      for (const m of line.matchAll(/(?<![\d.])(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}(?![\d.])/g)) {
        if (isPrivateIp(Number(m[1]), Number(m[2]))) return true;
      }
      return false;
    },
  });
  rules.push({
    rule: 'env-secret',
    test: line => {
      const m = SECRET_ASSIGN.exec(line);
      return Boolean(m) && !isPlaceholder(m[2]);
    },
  });
  if (terms.length) {
    const lowered = terms.map(t => t.toLowerCase());
    rules.push({ rule: 'sensitive-term', test: line => lowered.some(t => line.toLowerCase().includes(t)) });
  }
  return rules;
}

function parseTerms(raw) {
  return (raw || '').split('|').map(t => t.trim()).filter(Boolean);
}

function loadAllow(root) {
  const file = path.join(root, 'scripts', 'leak-scan-allow.json');
  if (!fs.existsSync(file)) return [];
  const list = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!Array.isArray(list)) throw new Error('leak-scan-allow.json must be an array');
  return list;
}

function isAllowed(allow, file, rule) {
  return allow.some(a => a.path === file && (!a.rule || a.rule === rule));
}

function listFiles(root, staged) {
  const args = staged ? ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'] : ['ls-files', '-z'];
  const out = execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return out.split('\0').filter(Boolean);
}

function readText(abs) {
  let stat;
  try { stat = fs.lstatSync(abs); } catch { return null; }
  if (!stat.isFile() || stat.size > MAX_BYTES) return null;
  const buf = fs.readFileSync(abs);
  if (buf.includes(0)) return null;
  return buf.toString('utf8');
}

/**
 * Scan tracked files under root.
 * @param {string} root - git repo root
 * @param {{staged?: boolean, terms?: string}} opts - staged mode and pipe-separated terms
 * @returns {{file: string, line: number, rule: string}[]} hits not suppressed by the allowlist
 */
function scan(root, opts = {}) {
  const rules = buildRules(root, parseTerms(opts.terms));
  const allow = loadAllow(root);
  const hits = [];
  for (const file of listFiles(root, opts.staged)) {
    const text = readText(path.join(root, file));
    if (text === null) continue;
    const lines = text.split('\n');
    // Private-key blocks span lines, so test the whole text for that rule.
    for (const r of rules) {
      if (isAllowed(allow, file, r.rule)) continue;
      if (r.rule === 'private-key') {
        if (r.test(text)) {
          const idx = lines.findIndex(l => /BEGIN (?:[A-Z]+ )?PRIVATE KEY/.test(l));
          hits.push({ file, line: idx + 1, rule: r.rule });
        }
        continue;
      }
      lines.forEach((l, i) => { if (r.test(l)) hits.push({ file, line: i + 1, rule: r.rule }); });
    }
  }
  return hits;
}

function main() {
  const staged = process.argv.includes('--staged');
  let root;
  try {
    root = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: process.cwd(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    console.error('leak-scan: not inside a git repository');
    process.exit(2);
  }
  let hits;
  try {
    hits = scan(root, { staged, terms: process.env.SENSITIVE_TERMS });
  } catch (e) {
    console.error(`leak-scan: ${e.message}`);
    process.exit(2);
  }
  // Print location and rule only: the matched text is the secret.
  for (const h of hits) console.log(`${h.file}:${h.line} [${h.rule}]`);
  if (hits.length) {
    console.error(`leak-scan: ${hits.length} hit(s)`);
    process.exit(1);
  }
  console.log('leak-scan: clean');
}

if (require.main === module) main();

module.exports = { scan };

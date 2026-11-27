#!/usr/bin/env node
/**
 * check-freshness.js — report shared rule and reference files that nobody reviewed in 180 days.
 * Usage: node scripts/check-freshness.js [--root <dir>] [--reviewed <path>]
 * Plain run only reports: exit 0, even with stale files. Exit 2 = manifest unreadable or bad path.
 * `--reviewed <path>` sets that entry to today. A person runs it after a review.
 * Not part of `npm run check`.
 */

const fs = require('fs');
const path = require('path');

const MAX_AGE_DAYS = 180;
const DAY_MS = 86400000;

function walk(dir, out) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

/** @returns {string[]} covered files, repo-relative with forward slashes, sorted */
function coveredFiles(root) {
  const plugin = path.join(root, 'forgebee');
  const files = [
    ...walk(path.join(plugin, 'rules'), []),
    ...walk(path.join(plugin, 'references'), []).filter((f) => path.dirname(f) === path.join(plugin, 'references')),
    ...walk(path.join(plugin, 'skills'), []).filter((f) => path.dirname(f) === path.join(plugin, 'skills') && /^_.*\.md$/.test(path.basename(f))),
  ];
  return files.map((f) => path.relative(root, f).split(path.sep).join('/')).sort();
}

function ageDays(date, today) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) return Infinity;
  const t = Date.parse(`${date}T00:00:00Z`);
  return Number.isFinite(t) ? Math.floor((today - t) / DAY_MS) : Infinity;
}

function main(argv) {
  const args = [...argv];
  const take = (flag) => {
    const i = args.indexOf(flag);
    return i >= 0 ? args.splice(i, 2)[1] : undefined;
  };
  const root = path.resolve(take('--root') || path.join(__dirname, '..'));
  const reviewed = take('--reviewed');
  const manifestFile = path.join(root, 'scripts', 'freshness.json');

  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
    if (!manifest || typeof manifest.files !== 'object' || Array.isArray(manifest.files)) throw new Error('"files" must be an object');
  } catch (e) {
    console.error(`check-freshness: cannot read ${manifestFile} (${e.message})`);
    return 2;
  }

  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);

  if (reviewed !== undefined) {
    const rel = path.relative(root, path.resolve(root, reviewed)).split(path.sep).join('/');
    if (!coveredFiles(root).includes(rel)) {
      console.error(`check-freshness: ${reviewed} is not a covered file`);
      return 2;
    }
    manifest.files[rel] = todayStr;
    const sorted = Object.fromEntries(Object.entries(manifest.files).sort(([a], [b]) => a.localeCompare(b)));
    fs.writeFileSync(manifestFile, `${JSON.stringify({ ...manifest, files: sorted }, null, 2)}\n`);
    console.log(`check-freshness: ${rel} reviewed ${todayStr}`);
    return 0;
  }

  const today = Date.parse(`${todayStr}T00:00:00Z`);
  const covered = coveredFiles(root);
  const missing = covered.filter((f) => !(f in manifest.files));
  const stale = covered
    .filter((f) => f in manifest.files)
    .map((f) => ({ f, age: ageDays(manifest.files[f], today) }))
    .filter((x) => x.age > MAX_AGE_DAYS);

  console.log(`check-freshness: ${covered.length} file(s), ${missing.length} missing, ${stale.length} stale (>${MAX_AGE_DAYS} days)`);
  for (const f of missing) console.log(`  missing ${f}`);
  for (const { f, age } of stale) console.log(`  stale   ${f} (${manifest.files[f]}${Number.isFinite(age) ? `, ${age} days` : ', bad date'})`);
  return 0;
}

process.exit(main(process.argv.slice(2)));

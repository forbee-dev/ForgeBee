#!/usr/bin/env node
/**
 * release-record.js — check that CHANGELOG.md records every commit since the last tag.
 * Usage: node scripts/release-record.js [check] [<version>] [--root <dir>]
 * The version defaults to "Unreleased". Exit 0 = all covered, 1 = uncovered commits,
 * 2 = could not read history or CHANGELOG.md, or the last tag is not a plain version name.
 * A commit is covered when the changelog section holds its 7-char SHA or its subject
 * without the type prefix. A commit ships nothing only when its file list says so.
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const SEP = '\x1e';
const FIELD = '\x1f';
// A tag comes from the repository: a name like `--output=<file>` would be a git option.
const SAFE_TAG = /^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?$/;

function git(root, args) {
  return execFileSync('git', ['-C', root, '-c', 'core.quotepath=off', ...args], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function lastTag(root) {
  let tag;
  try {
    tag = git(root, ['describe', '--tags', '--abbrev=0', '--end-of-options', 'HEAD']).trim();
  } catch {
    git(root, ['rev-parse', '--verify', 'HEAD']); // throws when history is unreadable
    return null;
  }
  if (!SAFE_TAG.test(tag)) throw new Error(`unsafe tag name ${JSON.stringify(tag.slice(0, 80))}`);
  return tag;
}

function listCommits(root) {
  const tag = lastTag(root);
  const range = tag ? [`${tag}..HEAD`] : ['HEAD'];
  const out = git(root, ['log', '--no-merges', '--name-only', `--format=${SEP}%H${FIELD}%s`, '--end-of-options', ...range]);
  return out.split(SEP).filter(Boolean).map((rec) => {
    const [head, ...rest] = rec.split('\n');
    const [sha, subject] = head.split(FIELD);
    return { sha, subject: subject || '', files: rest.filter(Boolean) };
  });
}

// Files that a release commit may touch; any other file means the commit ships work.
function bumpFiles(root) {
  const set = new Set(['CHANGELOG.md']);
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(root, '.version-bump.json'), 'utf8'));
    for (const f of [...(cfg.files || []), ...(cfg.patterns || [])]) if (f.path) set.add(f.path);
  } catch { /* no config: only CHANGELOG.md counts */ }
  return set;
}

function shipsNothing(commit, bump) {
  if (commit.files.length === 0) return true;
  return /^chore(\([^)]*\))?!?:\s*release\b/i.test(commit.subject) && commit.files.every((f) => bump.has(f));
}

function normalize(text) {
  return String(text).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function stripType(subject) {
  return subject.replace(/^\w+(\([^)]*\))?!?:\s*/, '');
}

function section(changelog, version) {
  const v = version.replace(/^v/, '').toLowerCase();
  const lines = changelog.split('\n');
  const start = lines.findIndex((l) => l.toLowerCase().startsWith(`## [${v}]`));
  if (start < 0) return null;
  let end = lines.findIndex((l, i) => i > start && l.startsWith('## ['));
  if (end < 0) end = lines.length;
  return lines.slice(start + 1, end).join('\n');
}

function uncovered(commits, sectionText, bump) {
  const text = sectionText || '';
  const flat = ` ${normalize(text)} `;
  return commits.filter((c) => {
    if (shipsNothing(c, bump)) return false;
    const sha = c.sha.slice(0, 7);
    if (new RegExp(`(^|[^0-9a-f])${sha}`, 'i').test(text)) return false;
    const subj = normalize(stripType(c.subject));
    return !(subj && flat.includes(` ${subj} `));
  });
}

function main(argv) {
  const args = [...argv];
  const i = args.indexOf('--root');
  const root = path.resolve(i >= 0 ? args.splice(i, 2)[1] || '' : path.join(__dirname, '..'));
  const pos = args.filter((a) => a !== 'check');
  const version = pos[0] || 'Unreleased';

  let commits;
  let changelog;
  try {
    commits = listCommits(root);
    changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  } catch (e) {
    console.error(`release-record: cannot read history or CHANGELOG.md (${String(e.message).split('\n')[0]})`);
    return 2;
  }

  const body = section(changelog, version);
  const missing = uncovered(commits, body, bumpFiles(root));
  if (body === null && missing.length) console.error(`release-record: no "## [${version}]" section in CHANGELOG.md`);
  if (!missing.length) {
    console.log(`release-record: ${commits.length} commit(s) checked, all covered`);
    return 0;
  }
  console.log(`release-record: ${missing.length} of ${commits.length} commit(s) not in "## [${version}]":`);
  for (const c of missing) console.log(`  ${c.sha.slice(0, 7)} ${c.subject}`);
  return 1;
}

module.exports = { uncovered, normalize, stripType, section, shipsNothing };

if (require.main === module) process.exit(main(process.argv.slice(2)));

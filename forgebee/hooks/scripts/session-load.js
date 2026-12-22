#!/usr/bin/env node
/**
 * session-load.js
 * Restore previous session context on SessionStart
 * Reads latest session file and outputs context for Claude
 */

const path = require('path');
const fs = require('fs');
const {
  getProjectDir,
  readNoFollow,
  readStdinJsonSync,
  output,
  log,
  hookGuard,
  hookFailed,
  writeNoFollow,
} = require('./_common.js');

hookGuard('session-load', { every: true });

const SCRIPTS_DIR = __dirname;
const SKILL_SCRIPTS = path.resolve(__dirname, '..', '..', 'skills', 'continuous-learning', 'scripts');

function readJsonl(file) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch { return []; }
  const rows = [];
  for (const line of text.split('\n')) {
    if (!line) continue;
    try { rows.push(JSON.parse(line)); } catch { /* a cut line at rotation */ }
  }
  return rows;
}

// Rotated file first, so rows stay in time order.
const readLog = (dir, name) => [...readJsonl(path.join(dir, `${name}.1`)), ...readJsonl(path.join(dir, name))]
  .filter((r) => r && Number.isFinite(Date.parse(r.ts)))
  .map((r) => ({ ...r, t: Date.parse(r.ts) }))
  .sort((a, b) => a.t - b.t);

function countDeadHooks(logDir) {
  const { summarize } = require(path.resolve(SCRIPTS_DIR, '..', '..', 'tools', 'hooks-health.js'));
  const hooksJson = JSON.parse(fs.readFileSync(path.join(SCRIPTS_DIR, '..', 'hooks.json'), 'utf8'));
  const result = summarize({ hooksJson, timing: readLog(logDir, 'hook-timing.jsonl'), errors: readLog(logDir, 'hook-errors.jsonl') });
  return result.hooks.filter((h) => h.verdict === 'dead').length;
}

function countUnlabeledGateRows(logDir) {
  const rows = [...readJsonl(path.join(logDir, 'gates.jsonl.1')), ...readJsonl(path.join(logDir, 'gates.jsonl'))];
  const labeled = new Set([...readJsonl(path.join(logDir, 'gate-labels.jsonl.1')), ...readJsonl(path.join(logDir, 'gate-labels.jsonl'))]
    .filter((r) => r && typeof r.id === 'string').map((r) => r.id));
  return new Set(rows.filter((r) => r && r.block === true && typeof r.id === 'string' && !labeled.has(r.id)).map((r) => r.id)).size;
}

function countPending(projectDir) {
  const { detectProject } = require(path.join(SKILL_SCRIPTS, 'detect-project.js'));
  const cli = require(path.join(SKILL_SCRIPTS, 'instinct-cli.js'));
  return cli.pendingSummary(detectProject(projectDir), projectDir).total || 0;
}

// The status line tool reads only this file. Each count fails alone, so one bad source shows 0 and not nothing.
function writeStatuslineCache(projectDir) {
  const logDir = path.join(projectDir, '.claude', 'logs');
  const count = (fn) => { try { return fn(); } catch (e) { hookFailed('session-load', e); return 0; } };
  const cache = {
    pending: count(() => countPending(projectDir)),
    deadHooks: count(() => countDeadHooks(logDir)),
    gateUnlabeled: count(() => countUnlabeledGateRows(logDir)),
    ts: new Date().toISOString(),
  };
  writeNoFollow(path.join(projectDir, '.claude', 'session-cache', 'statusline.json'), JSON.stringify(cache),
    { root: path.join(projectDir, '.claude'), mode: 0o644 });
}

// Every hook refuses to write through a symlinked `.claude` and cannot even log it there, so features stop
// with no trace. Compact and clear keep the session: tell the user once, at startup or resume.
function symlinkNotice(projectDir, source) {
  if (source === 'compact' || source === 'clear') return '';
  for (const rel of ['.claude', path.join('.claude', 'logs')]) {
    try {
      if (fs.lstatSync(path.join(projectDir, rel)).isSymbolicLink()) {
        return `ForgeBee will not write through the symlinked folder ${rel}, so its hooks save nothing there.`;
      }
    } catch { /* absent: nothing to refuse */ }
  }
  return '';
}

// session-save links latest.json to a file in the same folder. A link to anything else is refused.
function readLatestSession(file) {
  let target = file;
  try {
    if (fs.lstatSync(file).isSymbolicLink()) {
      const link = fs.readlinkSync(file); // fs-direct: read-only, the target is checked below
      if (!link || link !== path.basename(link) || link === '.' || link === '..') {
        throw new Error(`refused: latest.json links to ${link}, not a file in its own folder`);
      }
      target = path.join(path.dirname(file), link);
    }
  } catch (e) {
    if (e.code !== 'ENOENT') hookFailed('session-load', e);
    return null;
  }
  return readNoFollow(target, 'session-load');
}

// A plain-text context stays plain text, as before; only a notice needs the JSON form.
function finish(context, notice) {
  if (notice) {
    output(context
      ? { systemMessage: notice, hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: context } }
      : { systemMessage: notice });
  } else if (context) {
    output(context);
  }
  process.exit(0);
}

function main() {
  try {
    try {
      writeStatuslineCache(getProjectDir());
    } catch (e) {
      hookFailed('session-load', e);
    }

    const projectDir = getProjectDir();
    const notice = symlinkNotice(projectDir, (readStdinJsonSync() || {}).source);
    const sessionsDir = path.join(projectDir, '.claude', 'sessions');
    const latestFile = path.join(sessionsDir, 'latest.json');

    // No previous session? Exit silently
    if (!fs.existsSync(latestFile)) {
      finish('', notice);
    }

    // Read session data
    const sessionContent = readLatestSession(latestFile);
    if (!sessionContent) {
      finish('', notice);
    }

    let session;
    try {
      session = JSON.parse(sessionContent);
    } catch (e) {
      log(`Failed to parse session JSON: ${e.message}`);
      finish('', notice);
    }

    const timestamp = session.timestamp || 'unknown';
    const branch = (session.git && session.git.branch) || 'unknown';
    const cwd = session.workingDirectory || 'unknown';

    // Format uncommitted changes and recent commits
    let changes = [];
    let commits = [];

    if (session.git && session.git.uncommittedChanges && Array.isArray(session.git.uncommittedChanges)) {
      changes = session.git.uncommittedChanges.slice(0, 10);
      // session-save keeps 20 at most, so the real count is not known here.
      if (session.git.uncommittedChanges.length > 10) changes.push('… more (git status shows all)');
    }

    if (session.git && session.git.recentCommits && Array.isArray(session.git.recentCommits)) {
      commits = session.git.recentCommits.slice(0, 5);
    }

    // Check learnings file
    const learningsFile = path.join(projectDir, '.claude', 'learnings', 'learnings.md');
    let recentLearnings = '';
    const learningsContent = readNoFollow(learningsFile, 'session-load');
    if (learningsContent) {
      const lines = learningsContent.split('\n');
      recentLearnings = lines.slice(Math.max(0, lines.length - 20)).join('\n');
    }

    // Output session context (stdout gets injected into Claude's context)
    let contextOutput = '';
    contextOutput += '=== Previous Session Context ===\n';
    contextOutput += `Last active: ${timestamp}\n`;
    contextOutput += `Branch: ${branch}\n`;
    contextOutput += `Working directory: ${cwd}\n`;

    if (changes.length > 0) {
      contextOutput += '\nUncommitted changes:\n';
      contextOutput += changes.join('\n') + '\n';
    }

    if (commits.length > 0) {
      contextOutput += '\nRecent commits:\n';
      contextOutput += commits.join('\n') + '\n';
    }

    if (recentLearnings.trim()) {
      contextOutput += '\nRecent learnings:\n';
      contextOutput += recentLearnings + '\n';
    }

    contextOutput += '=== End Previous Session ===\n';

    finish(contextOutput, notice);
  } catch (error) {
    hookFailed('session-load', error);
    log(`Unexpected error: ${error.message}`);
    process.exit(0); // best-effort context hook — never surface a hook error to the user
  }
}

main();

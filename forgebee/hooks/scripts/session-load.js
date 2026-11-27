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
  readFile,
  output,
  log,
  hookGuard,
  hookFailed,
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
  const dir = path.join(projectDir, '.claude', 'session-cache');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'statusline.json');
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(cache));
  fs.renameSync(tmp, file);
}

function main() {
  try {
    try {
      writeStatuslineCache(getProjectDir());
    } catch (e) {
      hookFailed('session-load', e);
    }

    const projectDir = getProjectDir();
    const sessionsDir = path.join(projectDir, '.claude', 'sessions');
    const latestFile = path.join(sessionsDir, 'latest.json');

    // No previous session? Exit silently
    if (!fs.existsSync(latestFile)) {
      process.exit(0);
    }

    // Read session data
    const sessionContent = readFile(latestFile);
    if (!sessionContent) {
      process.exit(0);
    }

    let session;
    try {
      session = JSON.parse(sessionContent);
    } catch (e) {
      log(`Failed to parse session JSON: ${e.message}`);
      process.exit(0);
    }

    const timestamp = session.timestamp || 'unknown';
    const branch = (session.git && session.git.branch) || 'unknown';
    const cwd = session.workingDirectory || 'unknown';

    // Format uncommitted changes and recent commits
    let changes = [];
    let commits = [];

    if (session.git && session.git.uncommittedChanges && Array.isArray(session.git.uncommittedChanges)) {
      changes = session.git.uncommittedChanges.slice(0, 10);
    }

    if (session.git && session.git.recentCommits && Array.isArray(session.git.recentCommits)) {
      commits = session.git.recentCommits.slice(0, 5);
    }

    // Check learnings file
    const learningsFile = path.join(projectDir, '.claude', 'learnings', 'learnings.md');
    let recentLearnings = '';
    if (fs.existsSync(learningsFile)) {
      const learningsContent = readFile(learningsFile);
      if (learningsContent) {
        const lines = learningsContent.split('\n');
        recentLearnings = lines.slice(Math.max(0, lines.length - 20)).join('\n');
      }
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

    output(contextOutput);
    process.exit(0);
  } catch (error) {
    hookFailed('session-load', error);
    log(`Unexpected error: ${error.message}`);
    process.exit(0); // best-effort context hook — never surface a hook error to the user
  }
}

main();

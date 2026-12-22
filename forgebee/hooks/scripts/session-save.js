#!/usr/bin/env node
/**
 * session-save.js
 * Persist session state on Stop event
 * Captures: timestamp, working dir, git state, session summary
 */

const fs = require('fs');
const path = require('path');
const {
  getProjectDir,
  readStdinJson,
  writeNoFollow,
  linkNoFollow,
  dropOldFiles,
  runCommand,
  getISOString,
  log,
  hookGuard,
  hookFailed,
} = require('./_common.js');

hookGuard('session-save', { every: true });

const TAIL_BYTES = 1024 * 1024;
const CLI = path.resolve(__dirname, '..', '..', 'skills', 'continuous-learning', 'scripts', 'instinct-cli.js');

// transcript_path comes from hook stdin: read it as data only, bounded to the tail.
function readTail(file) {
  const st = fs.statSync(file);
  if (!st.isFile()) return '';
  const start = Math.max(0, st.size - TAIL_BYTES);
  const buf = Buffer.alloc(st.size - start);
  const fd = fs.openSync(file, 'r');
  try {
    let off = 0;
    while (off < buf.length) {
      const n = fs.readSync(fd, buf, off, buf.length - off, start + off);
      if (n === 0) break;
      off += n;
    }
  } finally {
    fs.closeSync(fd);
  }
  const text = buf.toString('utf8');
  return start > 0 ? text.slice(text.indexOf('\n') + 1) : text;
}

// Only message.model of assistant entries: Agent tool inputs carry their own "model" key.
function lastAssistantModel(text, cli) {
  const lines = text.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].includes('"model"')) continue;
    let entry;
    try { entry = JSON.parse(lines[i]); } catch { continue; }
    if (!entry || entry.type !== 'assistant' || !entry.message) continue;
    const model = cli.normalizeModel(entry.message.model);
    if (model) return model;
  }
  return null;
}

// SessionStart input carries no model in some versions; the transcript does.
function recordSessionModel(transcriptPath) {
  if (typeof transcriptPath !== 'string' || !transcriptPath) return;
  try {
    const { LEARNING_DIR } = require(path.join(path.dirname(CLI), 'detect-project.js'));
    if (fs.existsSync(path.join(LEARNING_DIR, 'disabled'))) return;
    const cli = require(CLI);
    const model = lastAssistantModel(readTail(transcriptPath), cli);
    if (model) cli.recordModel(model);
  } catch (e) {
    if (!e || e.code !== 'ENOENT') hookFailed('session-save', e);
  }
}

async function main() {
  try {
    // Read stdin JSON input
    const input = await readStdinJson();

    // Prevent infinite loop if stop_hook_active
    if (input && input.stop_hook_active === true) {
      process.exit(0);
    }

    recordSessionModel(input && input.transcript_path);

    const projectDir = getProjectDir();
    const root = path.join(projectDir, '.claude');
    const sessionsDir = path.join(root, 'sessions');

    const timestamp = getISOString();
    const sessionId = (input && input.session_id) || 'unknown';
    // One file per session, overwritten each turn: parallel sessions cannot clobber each other.
    let filename = sessionId.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64) || 'unknown';
    if (filename === 'latest') filename = 'session-latest'; // latest.json is the pointer file

    // Gather git context (if in a git repo)
    let gitBranch = '';
    let gitStatus = '';
    let gitLastCommits = '';

    const isGitRepoResult = runCommand('git rev-parse --is-inside-work-tree', {
      stdio: ['pipe', 'pipe', 'ignore'],
    });

    if (isGitRepoResult.success && isGitRepoResult.output === 'true') {
      const branchResult = runCommand('git branch --show-current', {
        stdio: ['pipe', 'pipe', 'ignore'],
      });
      gitBranch = branchResult.success ? branchResult.output : 'detached';

      const statusResult = runCommand('git status --short', {
        stdio: ['pipe', 'pipe', 'ignore'],
      });
      if (statusResult.success) {
        gitStatus = statusResult.output.split('\n')
          .filter(line => line.trim())
          .slice(0, 20)
          .join('\n');
      }

      const commitsResult = runCommand('git log --oneline -5', {
        stdio: ['pipe', 'pipe', 'ignore'],
      });
      gitLastCommits = commitsResult.success ? commitsResult.output : '';
    }

    // Build session state JSON
    const sessionData = {
      sessionId,
      timestamp,
      workingDirectory: process.cwd(),
      git: {
        branch: gitBranch,
        uncommittedChanges: gitStatus
          .split('\n')
          .filter(line => line.length > 0),
        recentCommits: gitLastCommits
          .split('\n')
          .filter(line => line.length > 0),
      },
    };

    const sessionFile = path.join(sessionsDir, `${filename}.json`);
    const sessionContent = JSON.stringify(sessionData, null, 2);
    try {
      writeNoFollow(sessionFile, sessionContent, { root, mode: 0o644 });
      const latestFile = path.join(sessionsDir, 'latest.json');
      try {
        linkNoFollow(`${filename}.json`, latestFile, root);
      } catch (e) {
        // No symlinks (Windows without the privilege): a copy still shows the newest session.
        writeNoFollow(latestFile, sessionContent, { root, mode: 0o644 });
      }
      dropOldFiles(sessionsDir, /^(?!latest\.json$).+\.json$/, 0, root, { keep: 20 });
    } catch (e) {
      hookFailed('session-save', e);
    }

    process.exit(0);
  } catch (error) {
    hookFailed('session-save', error);
    log(`Unexpected error: ${error.message}`);
    process.exit(1);
  }
}

main();

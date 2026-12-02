#!/usr/bin/env node
/**
 * session-save.js
 * Persist session state on Stop event
 * Captures: timestamp, working dir, git state, session summary
 */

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

async function main() {
  try {
    // Read stdin JSON input
    const input = await readStdinJson();

    // Prevent infinite loop if stop_hook_active
    if (input && input.stop_hook_active === true) {
      process.exit(0);
    }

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

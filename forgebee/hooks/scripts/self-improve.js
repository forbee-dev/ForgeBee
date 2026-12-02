#!/usr/bin/env node
/**
 * self-improve.js — Capture learnings and patterns on session Stop
 * Appends insights to learnings.md + structured index.jsonl for querying
 */

const fs = require('fs');
const path = require('path');
const { getProjectDir, initializeProjectDirs, readStdinJsonSync, runGit, appendNoFollow, writeNoFollow, readNoFollow, assertNoSymlink, hookGuard, hookFailed } = require('./_common.js');

// A Stop hook must never fail the session end. Learning capture is best-effort:
// any unguarded I/O error (read-only mount, ENOSPC, root-owned dir) exits 0
// instead of surfacing a hook error to the user.
hookGuard('self-improve', { every: true });

const PROJECT_DIR = getProjectDir();
initializeProjectDirs();

const input = readStdinJsonSync();
const inputData = input || {};

// Prevent infinite loop
if (inputData.stop_hook_active === true) {
  process.exit(0);
}

const CLAUDE_DIR = path.join(PROJECT_DIR, '.claude');
const LEARNINGS_DIR = path.join(CLAUDE_DIR, 'learnings');
const LEARNINGS_FILE = path.join(LEARNINGS_DIR, 'learnings.md');
const INDEX_FILE = path.join(LEARNINGS_DIR, 'index.jsonl');
const WRITE = { root: CLAUDE_DIR, mode: 0o644 };

const timestamp = new Date().toISOString();

const sessionId = inputData.session_id || 'unknown';

// Gather what happened this session
let gitDiffStat = '';
let filesChanged = '';
const topics = [];

try {
  if (runGit('rev-parse --is-inside-work-tree')) {
    const diffStat = runGit('diff --stat HEAD~1');
    if (diffStat) {
      gitDiffStat = diffStat.split('\n').pop() || '';
    }

    const diffs = runGit('diff --name-only HEAD~1');
    filesChanged = diffs.split('\n').slice(0, 20).filter(f => f.length > 0).join(',');

    // Auto-detect topics from changed files
    if (/test|spec|__test/i.test(filesChanged)) topics.push('testing');
    if (/auth|login|session|token/i.test(filesChanged)) topics.push('auth');
    if (/api|route|endpoint|controller/i.test(filesChanged)) topics.push('api');
    if (/migration|schema|model|database/i.test(filesChanged)) topics.push('database');
    if (/component|page|layout|style|css/i.test(filesChanged)) topics.push('frontend');
    if (/deploy|docker|ci|cd|pipeline/i.test(filesChanged)) topics.push('devops');
    if (/security|audit|permission|rbac/i.test(filesChanged)) topics.push('security');
    if (/marketing|brand|content|seo/i.test(filesChanged)) topics.push('marketing');
    if (/hook|agent|command|workflow/i.test(filesChanged)) topics.push('forgebee');
  }
} catch {
  // not a git repo
}

// Check permission cache for new entries
const CACHE_FILE = path.join(PROJECT_DIR, '.claude/session-cache/permissions.json');
let newPermissions = '';
const cacheText = readNoFollow(CACHE_FILE, 'self-improve');
if (cacheText) {
  try {
    const cacheData = JSON.parse(cacheText);
    const keys = Object.keys(cacheData).slice(0, 5);
    newPermissions = keys.join(', ');
  } catch {
    // ignore
  }
}

// Check for active pipeline context
let pipelineContext = '';
const checkpointDir = path.join(PROJECT_DIR, '.claude/checkpoints');
let checkpointsSafe = fs.existsSync(checkpointDir);
if (checkpointsSafe) {
  try { assertNoSymlink(checkpointDir); } catch (e) { hookFailed('self-improve', e); checkpointsSafe = false; }
}
if (checkpointsSafe) {
  const files = fs.readdirSync(checkpointDir).filter(f => f.endsWith('.json'));
  for (const f of files) {
    try {
      const checkpoint = JSON.parse(readNoFollow(path.join(checkpointDir, f), 'self-improve'));
      if (checkpoint.status === 'in-progress') {
        const pipeline = checkpoint.pipeline || 'unknown';
        const feature = checkpoint.feature || 'unknown';
        const phase = checkpoint.current_phase || '?';
        pipelineContext = `${pipeline}/${feature} (phase ${phase})`;
        break;
      }
    } catch {
      // ignore
    }
  }
}

const topicsStr = topics.join(',');

// Stop fires every turn; skip when nothing changed since the last entry of this session.
try {
  const lastLine = fs.readFileSync(INDEX_FILE, 'utf8').trimEnd().split('\n').pop();
  const last = lastLine ? JSON.parse(lastLine) : null;
  if (last && last.session === sessionId && (last.files || []).join(',') === filesChanged) {
    process.exit(0);
  }
} catch {
  // no index yet or unreadable — write a fresh entry
}

// ── Append to human-readable learnings.md ──────────────────────────────
let learningsEntry = `### Session: ${timestamp}\n`;
learningsEntry += `- Session ID: \`${sessionId}\`\n`;
if (gitDiffStat) {
  learningsEntry += `- Changes: ${gitDiffStat}\n`;
}
if (filesChanged) {
  learningsEntry += `- Files: ${filesChanged}\n`;
}
if (topicsStr) {
  learningsEntry += `- Topics: ${topicsStr}\n`;
}
if (newPermissions) {
  learningsEntry += `- Permission patterns learned: ${newPermissions}\n`;
}
if (pipelineContext) {
  learningsEntry += `- Pipeline: ${pipelineContext}\n`;
}
learningsEntry += '\n';

try {
  appendNoFollow(LEARNINGS_FILE, learningsEntry, WRITE);
} catch (e) {
  hookFailed('self-improve', e);
  process.exit(0);
}

// ── Append to structured index (JSONL for fast querying) ───────────────
const indexEntry = {
  timestamp,
  session: sessionId,
  changes: gitDiffStat,
  files: filesChanged.split(',').filter(f => f.length > 0),
  topics: topicsStr.split(',').filter(t => t.length > 0),
  permissions: newPermissions,
  pipeline: pipelineContext
};

appendNoFollow(INDEX_FILE, JSON.stringify(indexEntry) + '\n', WRITE);

// Trim learnings file if it gets too long (keep last 200 lines + header)
if (fs.existsSync(LEARNINGS_FILE)) {
  const content = fs.readFileSync(LEARNINGS_FILE, 'utf8');
  const lines = content.split('\n');

  if (lines.length > 250) {
    const header = lines.slice(0, 6).join('\n');
    const recent = lines.slice(-200).join('\n');

    let trimmedContent = header + '\n\n';
    trimmedContent += '*[Older entries archived — see index.jsonl for full history]*\n\n';
    trimmedContent += recent;

    writeNoFollow(LEARNINGS_FILE, trimmedContent, WRITE);
  }
}

// Trim index if over 500 entries (keep most recent)
if (fs.existsSync(INDEX_FILE)) {
  const content = fs.readFileSync(INDEX_FILE, 'utf8');
  const lines = content.split('\n').filter(l => l.length > 0);

  if (lines.length > 500) {
    const recentLines = lines.slice(-400);
    writeNoFollow(INDEX_FILE, recentLines.join('\n') + '\n', WRITE);
  }
}

// ── S-008: Lightweight pattern heuristics (no API calls) ──────────────
// Analyze this session's observations and flag candidate patterns. Only the
// current project's store: other projects' commands must not leak into this
// project's pending-instincts.jsonl.
try {
  const { detectProject } = require('../../skills/continuous-learning/scripts/detect-project.js');
  // Same resolution as observe.js, so both land on the same project id.
  const cwd = inputData.cwd && fs.existsSync(inputData.cwd) ? inputData.cwd : undefined;
  const obsFile = detectProject(cwd).observations_file;
  if (fs.existsSync(obsFile)) {
    const PENDING_FILE = path.join(PROJECT_DIR, '.claude/learnings/pending-instincts.jsonl');
    const content = fs.readFileSync(obsFile, 'utf8');
    const lines = content.split('\n').filter(l => l.trim().length > 0);

    // Only analyze last 1000 lines for performance
    const recentLines = lines.slice(-1000);
    const observations = [];
    for (const line of recentLines) {
      try {
        const obs = JSON.parse(line);
        if (obs.session === sessionId) observations.push(obs);
      } catch { /* skip */ }
    }

    if (observations.length >= 5) {

      // Heuristic 1: Bash commands repeated 3+ times
      const bashCmds = {};
      for (const obs of observations) {
        if (obs.tool === 'Bash' && obs.event === 'tool_complete' && obs.input) {
          const cmd = (obs.input.command || '').split(/\s+/).slice(0, 3).join(' ');
          if (cmd.length > 2) bashCmds[cmd] = (bashCmds[cmd] || 0) + 1;
        }
      }

      // Heuristic 2: Same file edited 3+ times
      const fileEdits = {};
      for (const obs of observations) {
        if (obs.tool === 'Edit' && obs.event === 'tool_complete' && obs.input?.file_path) {
          const fp = obs.input.file_path;
          fileEdits[fp] = (fileEdits[fp] || 0) + 1;
        }
      }

      // Load existing pending instincts for dedup
      let pending = {};
      if (fs.existsSync(PENDING_FILE)) {
        const pLines = fs.readFileSync(PENDING_FILE, 'utf8').split('\n').filter(l => l.trim());
        for (const l of pLines) {
          try {
            const entry = JSON.parse(l);
            pending[entry.signal] = entry;
          } catch { /* skip */ }
        }
      }

      let changed = false;

      // Write candidates for repeated bash commands
      for (const [cmd, count] of Object.entries(bashCmds)) {
        if (count >= 3) {
          const signal = `bash-repeat:${cmd}`;
          if (pending[signal] && pending[signal].status === 'rejected') continue; // vetoed: never re-create or re-count
          if (pending[signal]) {
            const seen = pending[signal].sessions || [];
            if (seen.includes(sessionId)) continue; // Stop fires every turn; count a session once
            pending[signal].sessions = [...seen, sessionId].slice(-50);
            pending[signal].sessions_seen = (pending[signal].sessions_seen || 1) + 1;
            pending[signal].confidence = Math.min(0.9, 0.3 + pending[signal].sessions_seen * 0.1);
          } else {
            pending[signal] = {
              id: `cmd-${cmd.replace(/[^a-z0-9]/gi, '-').toLowerCase()}`,
              type: 'command-repeat',
              signal,
              confidence: 0.3,
              sessions_seen: 1,
              sessions: [sessionId],
              status: 'pending',
              created_at: new Date().toISOString()
            };
          }
          changed = true;
        }
      }

      // Write candidates for repeatedly edited files
      for (const [fp, count] of Object.entries(fileEdits)) {
        if (count >= 3) {
          const relPath = fp.startsWith('/') ? path.relative(PROJECT_DIR, fp) : fp;
          const signal = `file-repeat:${relPath}`;
          if (pending[signal] && pending[signal].status === 'rejected') continue; // vetoed: never re-create or re-count
          if (pending[signal]) {
            const seen = pending[signal].sessions || [];
            if (seen.includes(sessionId)) continue; // Stop fires every turn; count a session once
            pending[signal].sessions = [...seen, sessionId].slice(-50);
            pending[signal].sessions_seen = (pending[signal].sessions_seen || 1) + 1;
            pending[signal].confidence = Math.min(0.9, 0.3 + pending[signal].sessions_seen * 0.1);
          } else {
            pending[signal] = {
              id: `file-${path.basename(fp).replace(/[^a-z0-9]/gi, '-').toLowerCase()}`,
              type: 'file-repeat',
              signal,
              confidence: 0.3,
              sessions_seen: 1,
              sessions: [sessionId],
              status: 'pending',
              created_at: new Date().toISOString()
            };
          }
          changed = true;
        }
      }

      // Write back pending instincts
      if (changed) {
        // Rejected entries stay, so the veto above still sees them next session.
        const entries = Object.values(pending)
          .map(e => JSON.stringify(e))
          .join('\n');
        writeNoFollow(PENDING_FILE, entries + '\n', WRITE);
      }
    }
  }
} catch (e) {
  hookFailed('self-improve', e);
  // Heuristics are best-effort — never block session end
}

process.exit(0);

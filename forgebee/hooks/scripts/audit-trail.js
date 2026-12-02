#!/usr/bin/env node
/**
 * audit-trail.js — Dual-mode governance logger:
 *   1. Stop hook (auto-fires on session end → logs session_end)
 *   2. CLI invocation (piped JSON from commands → logs permission/debate/verification/escalation/dispatch)
 *   3. Query mode (event_type=query → reads and filters the log; view=route|yield → computed views)
 *   4. SubagentStop hook (logs which model id a subagent really ran as)
 *
 * Append-only JSONL format in .claude/audit/audit-YYYY-MM.jsonl
 * Provides accountability and traceability for all agent actions
 */

const fs = require('fs');
const path = require('path');
const { getProjectDir, initializeProjectDirs, readStdinJsonSync, redactForPrompt, appendNoFollow, readNoFollow, hookGuard, hookFailed } = require('./_common.js');

hookGuard('audit-trail', { every: true });

const PROJECT_DIR = getProjectDir();
initializeProjectDirs();

const inputData = readStdinJsonSync();
if (!inputData) {
  process.exit(0);
}

const AUDIT_DIR = path.join(PROJECT_DIR, '.claude/audit');

// Rotate audit files monthly
const now = new Date();
const yearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
const AUDIT_FILE = path.join(AUDIT_DIR, `audit-${yearMonth}.jsonl`);

// Stop hooks use hook_event_name; custom invocations use event_type
const EVENT_TYPE = inputData.event_type || inputData.hook_event_name || 'unknown';
const timestamp = new Date().toISOString();
const SESSION_ID = inputData.session_id || 'unknown';

const TAIL_BYTES = 256 * 1024;
const WINDOW_DAYS_DEFAULT = 30;
const DROP_CANDIDATE_STREAK = 20;
// No hook event reports a dispatch that the user denies at a permission prompt, so its row has no end row.
const STALE_DISPATCH_MS = 2 * 3600000;

// Reads only the file tail: a long transcript must not slow the hook.
function lastAssistantModel(transcriptPath) {
  if (typeof transcriptPath !== 'string' || !transcriptPath) return '';
  let fd;
  try {
    fd = fs.openSync(transcriptPath, 'r');
    const { size } = fs.fstatSync(fd);
    const len = Math.min(size, TAIL_BYTES);
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, size - len);
    const lines = buf.toString('utf8').split('\n');
    // The first line may be cut mid-record when the tail starts inside the file.
    if (size > len) lines.shift();
    for (let i = lines.length - 1; i >= 0; i--) {
      if (!lines[i]) continue;
      try {
        const o = JSON.parse(lines[i]);
        const model = o && o.type === 'assistant' && o.message && o.message.model;
        if (typeof model === 'string' && model) return model;
      } catch { /* skip a bad line */ }
    }
  } catch { /* unreadable transcript: model stays unknown */ }
  finally { if (fd !== undefined) { try { fs.closeSync(fd); } catch { /* already closed */ } } }
  return '';
}

function readRows(days) {
  const cutoff = Date.now() - days * 86400000;
  let files = [];
  try { files = fs.readdirSync(AUDIT_DIR).filter(f => /^audit-\d{4}-\d{2}\.jsonl$/.test(f)).sort(); } catch { /* no dir */ }
  const rows = [];
  for (const f of files) {
    for (const l of (readNoFollow(path.join(AUDIT_DIR, f), 'audit-trail') || '').split('\n')) {
      if (!l) continue;
      try {
        const r = JSON.parse(l);
        if (r && !(Date.parse(r.timestamp) < cutoff)) rows.push(r);
      } catch { /* ignore malformed lines */ }
    }
  }
  return rows.sort((a, b) => String(a.timestamp).localeCompare(String(b.timestamp)));
}

// One dispatch row has no id of the run it started, so pair dispatch and end rows in order per session and agent.
// The row is written before any deny: hooks of one event run in parallel. A denied dispatch starts no run,
// so its row is dropped by tool_use_id, or it would take the next run's end row.
// A user denial has no id to drop: a dispatch with no end row after STALE_DISPATCH_MS counts as unknown, never as paired.
function routeView(rows, nowMs = Date.now()) {
  const queues = new Map();
  const byAgent = new Map();
  const denied = new Set(rows.filter(r => (r.type === 'dispatch_denied' || r.type === 'permission_denied') && r.tool_use_id).map(r => r.tool_use_id));
  const slot = (agent) => {
    if (!byAgent.has(agent)) byAgent.set(agent, { requested: new Map(), ran: new Map(), aliasIds: new Map(), unknown: 0 });
    return byAgent.get(agent);
  };
  for (const r of rows) {
    if (r.type === 'dispatch' && r.from && !(r.tool_use_id && denied.has(r.tool_use_id))) {
      const key = `${r.session}\u0000${r.agent}`;
      if (!queues.has(key)) queues.set(key, []);
      queues.get(key).push({ alias: r.model || 'frontmatter', effort: r.effort || 'default', ts: Date.parse(r.timestamp) });
      const s = slot(r.agent);
      const req = `${r.model || 'frontmatter'}/${r.effort || 'default'}`;
      s.requested.set(req, (s.requested.get(req) || 0) + 1);
    } else if (r.type === 'subagent_end') {
      const s = slot(r.agent);
      const id = r.model_ran || 'unknown';
      s.ran.set(id, (s.ran.get(id) || 0) + 1);
      const q = queues.get(`${r.session}\u0000${r.agent}`);
      const endTs = Date.parse(r.timestamp);
      while (q && q.length && endTs - q[0].ts > STALE_DISPATCH_MS) { q.shift(); s.unknown++; }
      const req = q && q.shift();
      if (req && id !== 'unknown') {
        if (!s.aliasIds.has(req.alias)) s.aliasIds.set(req.alias, new Set());
        s.aliasIds.get(req.alias).add(id);
      }
    }
  }
  for (const [key, q] of queues) {
    byAgent.get(key.split('\u0000')[1]).unknown += q.filter(e => nowMs - e.ts > STALE_DISPATCH_MS).length;
  }
  return [...byAgent.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([agent, s]) => ({
    agent,
    requested: Object.fromEntries(s.requested),
    ran: Object.fromEntries(s.ran),
    mixed: [...s.aliasIds.entries()].filter(([, ids]) => ids.size > 1).map(([alias]) => alias),
    unknown: s.unknown
  }));
}

function isClean(r) {
  return r.verdict !== 'unverified' && Number(r.found) === 0 && r.found !== '' && r.found !== null;
}

function yieldView(rows) {
  const groups = new Map();
  for (const r of rows) {
    if (r.type !== 'review_yield') continue;
    const key = `${r.skill}\u0000${r.trigger}`;
    if (!groups.has(key)) groups.set(key, { skill: r.skill, trigger: r.trigger, runs: 0, found: 0, clean: 0, streak: 0 });
    const g = groups.get(key);
    g.runs++;
    g.found += Number(r.found) > 0 ? Number(r.found) : 0;
    if (isClean(r)) { g.clean++; g.streak++; } else { g.streak = 0; }
  }
  return [...groups.values()]
    .sort((a, b) => `${a.skill}/${a.trigger}`.localeCompare(`${b.skill}/${b.trigger}`))
    .map(g => ({ skill: g.skill, trigger: g.trigger, runs: g.runs, found: g.found, clean: g.clean, streak: g.streak, flag: g.streak >= DROP_CANDIDATE_STREAK ? 'drop-candidate' : '' }));
}

function printView(view, days) {
  const rows = readRows(days);
  console.log(`=== Audit ${view} (last ${days} days) ===`);
  if (view === 'route') {
    const out = routeView(rows);
    if (!out.length) console.log('No dispatch or subagent_end rows');
    for (const r of out) {
      const fmt = (o) => Object.entries(o).map(([k, n]) => `${k} x${n}`).join(', ') || '-';
      console.log(`${r.agent} | requested: ${fmt(r.requested)} | ran: ${fmt(r.ran)}${r.mixed.length ? ` | mixed: ${r.mixed.join(', ')}` : ''}${r.unknown ? ` | unknown: ${r.unknown}` : ''}`);
    }
  } else {
    const out = yieldView(rows);
    if (!out.length) console.log('No review_yield rows');
    for (const r of out) {
      console.log(`${r.skill} | ${r.trigger} | runs: ${r.runs}, found: ${r.found}, clean: ${r.clean}, clean streak: ${r.streak}${r.flag ? ` | ${r.flag}` : ''}`);
    }
  }
}

let auditEntry = null;

// ── SESSION STOP (fired by Claude Code Stop hook) ─────────────────────
if (EVENT_TYPE === 'Stop') {
  auditEntry = {
    timestamp,
    session: SESSION_ID,
    type: 'session_end',
    cwd: inputData.cwd || '',
    permission_mode: inputData.permission_mode || ''
  };
}

// ── SUBAGENT STOP (fired by Claude Code SubagentStop hook) ────────────
// model_ran is the id the subagent really ran as; empty when the transcript has none.
else if (EVENT_TYPE === 'SubagentStop') {
  auditEntry = {
    timestamp,
    session: SESSION_ID,
    type: 'subagent_end',
    agent: inputData.agent_type || '',
    model_ran: lastAssistantModel(inputData.agent_transcript_path)
  };
}

// ── REVIEW YIELD (CLI event from review-all) ──────────────────────────
else if (EVENT_TYPE === 'review_yield') {
  auditEntry = {
    timestamp,
    session: SESSION_ID,
    type: 'review_yield',
    skill: inputData.skill || '',
    trigger: inputData.trigger || '',
    found: inputData.found === undefined ? '' : inputData.found,
    verdict: inputData.verdict || ''
  };
}

// ── PERMISSION DECISION ────────────────────────────────────────────────
else if (EVENT_TYPE === 'permission') {
  auditEntry = {
    timestamp,
    session: SESSION_ID,
    type: 'permission',
    command: redactForPrompt(inputData.command || ''),
    decision: inputData.decision || '',
    tier: inputData.tier || '',
    reason: inputData.reason || ''
  };
}

// ── PERMISSION DENIED (auto-mode classifier denial, from permission-denied-logger.js) ─
else if (EVENT_TYPE === 'permission_denied') {
  auditEntry = {
    timestamp,
    session: SESSION_ID,
    type: 'permission_denied',
    tool_name: inputData.tool_name || '',
    tool_use_id: String(inputData.tool_use_id || ''),
    command: redactForPrompt(inputData.command || ''),
    denial_reason: inputData.denial_reason || ''
  };
}

// ── DISPATCH DENIED (from brief-gate.js in enforce mode) ──────────────
else if (EVENT_TYPE === 'dispatch_denied') {
  auditEntry = {
    timestamp,
    session: SESSION_ID,
    type: 'dispatch_denied',
    tool_use_id: String(inputData.tool_use_id || ''),
    agent: inputData.agent || '',
    reason: inputData.reason || ''
  };
}

// ── DEBATE RULING ──────────────────────────────────────────────────────
else if (EVENT_TYPE === 'debate') {
  auditEntry = {
    timestamp,
    session: SESSION_ID,
    type: 'debate',
    debate_type: inputData.debate_type || '',
    item: inputData.item || '',
    ruling: inputData.ruling || '',
    severity: inputData.severity || '',
    judge: inputData.judge || '',
    feature: inputData.feature || ''
  };
}

// ── VERIFICATION RESULT ────────────────────────────────────────────────
else if (EVENT_TYPE === 'verification') {
  auditEntry = {
    timestamp,
    session: SESSION_ID,
    type: 'verification',
    feature: inputData.feature || '',
    verdict: inputData.verdict || '',
    evidence: inputData.evidence || '',
    agent: inputData.agent || 'verification-enforcer'
  };
}

// ── ESCALATION ─────────────────────────────────────────────────────────
else if (EVENT_TYPE === 'escalation') {
  auditEntry = {
    timestamp,
    session: SESSION_ID,
    type: 'escalation',
    source: inputData.source || '',
    severity: inputData.severity || '',
    reason: inputData.reason || '',
    resolution: inputData.resolution || 'pending'
  };
}

// ── AGENT DISPATCH ─────────────────────────────────────────────────────
else if (EVENT_TYPE === 'dispatch') {
  auditEntry = {
    timestamp,
    session: SESSION_ID,
    type: 'dispatch',
    agent: inputData.agent || '',
    task: inputData.task || '',
    pipeline: inputData.pipeline || '',
    phase: inputData.phase || ''
  };
}

// ── AGENT TOOL CALL (PreToolUse hook on Task|Agent) ───────────────────
// Records the model and effort each dispatch really asked for; empty = frontmatter default.
else if (EVENT_TYPE === 'PreToolUse') {
  const ti = inputData.tool_input || {};
  auditEntry = {
    timestamp,
    session: SESSION_ID,
    type: 'dispatch',
    agent: ti.subagent_type || '',
    name: ti.name || '',
    task: redactForPrompt(ti.description || ''),
    model: ti.model || '',
    effort: ti.effort || '',
    tool_use_id: String(inputData.tool_use_id || ''),
    from: inputData.agent_id ? (inputData.agent_type || 'subagent') : 'main'
  };
}

// ── QUERY (read audit log) ────────────────────────────────────────────
else if (EVENT_TYPE === 'query' && (inputData.view === 'route' || inputData.view === 'yield')) {
  const days = Number(inputData.days);
  printView(inputData.view, days > 0 ? days : WINDOW_DAYS_DEFAULT);
  process.exit(0);
}

else if (EVENT_TYPE === 'query') {
  const filterType = inputData.filter_type || '';
  const filterFeature = inputData.filter_feature || '';
  const limit = inputData.limit || '50';

  console.log('=== Audit Trail ===');

  if (!fs.existsSync(AUDIT_FILE)) {
    console.log('No audit log found');
    process.exit(0);
  }

  const content = readNoFollow(AUDIT_FILE, 'audit-trail') || '';
  const lines = content.split('\n').filter(l => l.length > 0);

  let filteredLines = [];

  if (filterType) {
    filteredLines = lines.filter(l => {
      try {
        const entry = JSON.parse(l);
        return entry.type === filterType;
      } catch {
        return false;
      }
    });
  } else if (filterFeature) {
    filteredLines = lines.filter(l => {
      try {
        const entry = JSON.parse(l);
        return entry.feature === filterFeature;
      } catch {
        return false;
      }
    });
  } else {
    filteredLines = lines;
  }

  const limitNum = parseInt(limit, 10);
  const displayLines = filteredLines.slice(-limitNum);

  for (const line of displayLines) {
    try {
      const entry = JSON.parse(line);
      let output = `${entry.timestamp} [${entry.type}] `;

      if (entry.type === 'permission') {
        output += `${entry.decision}: ${entry.command} (tier: ${entry.tier})`;
      } else if (entry.type === 'permission_denied') {
        output += `denied ${entry.tool_name}: ${entry.command} (${entry.denial_reason})`;
      } else if (entry.type === 'debate') {
        output += `${entry.ruling}: ${entry.item} (judge: ${entry.judge}, severity: ${entry.severity})`;
      } else if (entry.type === 'verification') {
        output += `${entry.verdict}: ${entry.feature} (agent: ${entry.agent})`;
      } else if (entry.type === 'escalation') {
        output += `${entry.severity}: ${entry.reason} (source: ${entry.source})`;
      } else if (entry.type === 'dispatch') {
        output += entry.from
          ? `${entry.agent} → ${entry.task} (model: ${entry.model || 'frontmatter'}, effort: ${entry.effort || 'default'}, from: ${entry.from})`
          : `${entry.agent} → ${entry.task} (pipeline: ${entry.pipeline}, phase: ${entry.phase})`;
      } else if (entry.type === 'dispatch_denied') {
        output += `${entry.agent} dispatch denied (${entry.reason})`;
      } else if (entry.type === 'subagent_end') {
        output += `${entry.agent} ran as ${entry.model_ran || 'unknown'}`;
      } else if (entry.type === 'review_yield') {
        output += `${entry.skill} / ${entry.trigger}: found ${entry.found}, ${entry.verdict}`;
      } else if (entry.type === 'session_end') {
        output += `session ended (cwd: ${entry.cwd}, mode: ${entry.permission_mode})`;
      } else {
        output += 'unknown event';
      }

      console.log(output);
    } catch {
      // ignore malformed lines
    }
  }

  process.exit(0);
}

// Write audit entry if not a query
if (auditEntry) {
  try {
    appendNoFollow(AUDIT_FILE, JSON.stringify(auditEntry) + '\n');
  } catch (e) {
    hookFailed('audit-trail', e);
  }
  process.exit(0);
}

// Silently ignore unrecognized event types (e.g. session stop)
process.exit(0);

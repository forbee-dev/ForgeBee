#!/usr/bin/env node
/**
 * hooks-health.js — report which registered hooks run, fail, or run slow.
 * Reads hooks.json plus .claude/logs/hook-timing.jsonl and hook-errors.jsonl.
 * Usage: node hooks-health.js [--json] [--logs <dir>] [--hooks <hooks.json>]
 * Exit 0 = report written, 2 = hooks.json unreadable.
 */

const fs = require('fs');
const path = require('path');

const SLOW_RATIO = 0.5;
const RISK_RATIO = 0.9;
const SESSION_WINDOW = 3;
const SESSION_HOOK = 'session-load';
// Hooks that fire in every session. Events like PreCompact fire rarely, so a gap there proves nothing.
const SESSION_EVENTS = new Set(['SessionStart', 'Stop']);
// An error row lies inside the run that wrote it; this slack covers clock rounding.
const RUN_SLACK_MS = 50;

function readJsonl(file) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch { return []; }
  const rows = [];
  for (const line of text.split('\n')) {
    if (!line) continue;
    try {
      const row = JSON.parse(line);
      if (row && typeof row.hook === 'string' && Number.isFinite(Date.parse(row.ts))) rows.push({ ...row, t: Date.parse(row.ts) });
    } catch { /* a cut line at rotation */ }
  }
  return rows;
}

// Rotated file first, so rows stay in time order.
function readLog(dir, name) {
  return [...readJsonl(path.join(dir, `${name}.1`)), ...readJsonl(path.join(dir, name))].sort((a, b) => a.t - b.t);
}

/** Maps each script name to its events and lowest timeout. */
function registeredHooks(hooksJson) {
  const reg = new Map();
  for (const [event, groups] of Object.entries((hooksJson && hooksJson.hooks) || {})) {
    for (const group of groups || []) {
      for (const h of group.hooks || []) {
        const m = /([\w.-]+)\.js\b[^/]*$/.exec(String(h.command || ''));
        if (!m) continue;
        const entry = reg.get(m[1]) || { events: new Set(), timeout: Infinity };
        entry.events.add(event);
        if (Number.isFinite(h.timeout)) entry.timeout = Math.min(entry.timeout, h.timeout);
        reg.set(m[1], entry);
      }
    }
  }
  return reg;
}

function p95(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(sorted.length * 0.95) - 1];
}

/**
 * @param {{hooksJson: object, timing: object[], errors: object[]}} input - parsed rows carry `t` (ms epoch)
 * @returns {{sessions: number, hooks: object[]}} one verdict per registered hook
 */
function summarize({ hooksJson, timing, errors }) {
  const reg = registeredHooks(hooksJson);
  const sessionStarts = timing.filter(r => r.hook === SESSION_HOOK).map(r => r.t);
  const cutoff = sessionStarts.length >= SESSION_WINDOW ? sessionStarts[sessionStarts.length - SESSION_WINDOW] : null;

  const hooks = [...reg.entries()].map(([name, info]) => {
    const rows = timing.filter(r => r.hook === name);
    const errs = errors.filter(r => r.hook === name);
    const failedRun = (row) => errs.some(e => e.t >= row.t - row.ms - RUN_SLACK_MS && e.t <= row.t + RUN_SLACK_MS);
    const okRows = rows.filter(r => !failedRun(r));
    const lastOk = okRows.length ? okRows[okRows.length - 1].t : -Infinity;
    const lastError = errs.length ? errs[errs.length - 1] : null;
    const timeoutMs = Number.isFinite(info.timeout) ? info.timeout * 1000 : null;
    const alwaysFires = [...info.events].some(e => SESSION_EVENTS.has(e));

    let verdict = 'alive';
    if (!rows.length && !errs.length) verdict = 'no-evidence';
    else if (lastError && lastError.t > lastOk) verdict = 'dead';
    else if (alwaysFires && cutoff !== null && !rows.some(r => r.t >= cutoff)) verdict = 'dead';

    const p = rows.length ? p95(rows.map(r => r.ms)) : null;
    const ratio = p !== null && timeoutMs ? p / timeoutMs : null;
    let timingFlag = 'ok';
    if (ratio === null) timingFlag = 'n/a';
    else if (ratio >= RISK_RATIO) timingFlag = 'timeout-risk';
    else if (ratio >= SLOW_RATIO) timingFlag = 'slow';

    return {
      hook: name,
      events: [...info.events],
      timeoutS: Number.isFinite(info.timeout) ? info.timeout : null,
      rows: rows.length,
      errors: errs.length,
      lastError: lastError ? { ts: lastError.ts, error: lastError.error } : null,
      verdict,
      p95Ms: p,
      timing: timingFlag,
    };
  }).sort((a, b) => a.hook.localeCompare(b.hook));

  return { sessions: sessionStarts.length, hooks };
}

function render(result) {
  const lines = [
    `Hooks health: ${result.hooks.length} registered, ${result.sessions} session(s) in the log.`,
    'Timing rows are sampled (1 in 10 fast runs, all slow or failed runs), so p95 reads high.',
    '',
    'hook | events | rows | errors | p95 ms | timeout s | timing | verdict',
    '--- | --- | --- | --- | --- | --- | --- | ---',
  ];
  for (const h of result.hooks) {
    lines.push([h.hook, h.events.join(','), h.rows, h.errors, h.p95Ms ?? '-', h.timeoutS ?? '-', h.timing, h.verdict].join(' | '));
  }
  const bad = result.hooks.filter(h => h.lastError);
  if (bad.length) {
    lines.push('', 'Last error per hook:');
    for (const h of bad) lines.push(`- ${h.hook} (${h.lastError.ts}): ${h.lastError.error}`);
  }
  return lines.join('\n');
}

function argValue(argv, flag) {
  const i = argv.indexOf(flag);
  return i >= 0 ? argv[i + 1] : undefined;
}

function main(argv) {
  const root = path.resolve(__dirname, '..');
  const hooksFile = argValue(argv, '--hooks') || path.join(process.env.CLAUDE_PLUGIN_ROOT || root, 'hooks', 'hooks.json');
  const logDir = argValue(argv, '--logs') || path.join(path.resolve(process.env.CLAUDE_PROJECT_DIR || '.'), '.claude', 'logs');

  let hooksJson;
  try {
    hooksJson = JSON.parse(fs.readFileSync(hooksFile, 'utf8'));
  } catch (e) {
    console.error(`hooks-health: cannot read ${hooksFile} (${e.message})`);
    return 2;
  }

  const result = summarize({ hooksJson, timing: readLog(logDir, 'hook-timing.jsonl'), errors: readLog(logDir, 'hook-errors.jsonl') });
  console.log(argv.includes('--json') ? JSON.stringify(result, null, 2) : render(result));
  return 0;
}

module.exports = { summarize, registeredHooks, p95, SESSION_EVENTS };

if (require.main === module) process.exit(main(process.argv.slice(2)));

#!/usr/bin/env node
/**
 * notification.js — Send OS notification when Claude needs attention.
 * FORGEBEE_QUIET_HOURS="22-08" (local time, may wrap midnight) mutes it.
 * FORGEBEE_NOTIFY_MAX (default 10) caps the count per session.
 * FORGEBEE_NOTIFY_DRY=1 prints the notification instead of showing it.
 * Always exits 0.
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { getProjectDir, readStdinJsonSync, hookGuard, hookFailed } = require('./_common.js');

const DEFAULT_MAX = 10;
const TITLE = 'Claude Code';
const MESSAGE = 'Claude Code needs your attention';

/**
 * @param {string|undefined} spec - "HH-HH" or "HH:MM-HH:MM"
 * @returns {{start: number, end: number}|null} minutes of the day; null when unset or invalid
 */
function parseQuietHours(spec) {
  const m = /^\s*(\d{1,2})(?::(\d{2}))?\s*-\s*(\d{1,2})(?::(\d{2}))?\s*$/.exec(String(spec || ''));
  if (!m) return null;
  const [h1, m1, h2, m2] = [m[1], m[2] || '0', m[3], m[4] || '0'].map(Number);
  if (h1 > 23 || h2 > 23 || m1 > 59 || m2 > 59) return null;
  const start = h1 * 60 + m1;
  const end = h2 * 60 + m2;
  return start === end ? null : { start, end };
}

/**
 * @param {string|undefined} spec - quiet hours setting
 * @param {Date} date - local time to test
 * @returns {boolean} true inside the window; an unset or invalid window is never quiet
 */
function isQuiet(spec, date) {
  const w = parseQuietHours(spec);
  if (!w) return false;
  const now = date.getHours() * 60 + date.getMinutes();
  return w.start < w.end ? now >= w.start && now < w.end : now >= w.start || now < w.end;
}

/** @returns {number} the cap; an invalid value falls back to the default */
function parseMax(raw) {
  const text = String(raw === undefined ? '' : raw).trim();
  return /^\d+$/.test(text) ? Number(text) : DEFAULT_MAX;
}

function counterFile(projectDir, sessionId) {
  const safe = String(sessionId || 'unknown').replace(/[^\w-]/g, '_').slice(0, 64) || 'unknown';
  return path.join(projectDir, '.claude', 'session-cache', 'notify', `${safe}.count`);
}

function readCount(file) {
  try {
    const n = parseInt(fs.readFileSync(file, 'utf8'), 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

// Temp file plus rename: two hooks that fire together never leave a half-written counter.
function writeCount(file, n) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, String(n));
  fs.renameSync(tmp, file);
}

function osNotify() {
  if (process.platform === 'darwin') {
    execFileSync('osascript', ['-e', `display notification "${MESSAGE}" with title "${TITLE}"`], { stdio: 'pipe', timeout: 3000 });
  } else {
    execFileSync('notify-send', [TITLE, 'Needs your attention'], { stdio: 'pipe', timeout: 3000 });
  }
}

/**
 * @param {{env?: object, now?: Date, projectDir: string, sessionId?: string, notify?: function}} ctx
 * @returns {'quiet'|'capped'|'sent'|'failed'} what happened
 */
function run({ env = process.env, now = new Date(), projectDir, sessionId, notify = osNotify }) {
  if (isQuiet(env.FORGEBEE_QUIET_HOURS, now)) return 'quiet';

  const file = counterFile(projectDir, sessionId);
  const count = readCount(file);
  if (count >= parseMax(env.FORGEBEE_NOTIFY_MAX)) return 'capped';

  try {
    writeCount(file, count + 1);
  } catch (e) {
    hookFailed('notification', e); // a broken counter must not turn into an endless stream
    return 'failed';
  }

  if (env.FORGEBEE_NOTIFY_DRY === '1') {
    console.log(`${TITLE}: ${MESSAGE}`);
    return 'sent';
  }
  try {
    notify();
    return 'sent';
  } catch (e) {
    hookFailed('notification', e);
    return 'failed';
  }
}

module.exports = { parseQuietHours, isQuiet, parseMax, counterFile, run };

if (require.main === module) {
  hookGuard('notification', { every: true });
  try {
    const input = readStdinJsonSync() || {};
    run({ projectDir: getProjectDir(), sessionId: input.session_id });
  } catch (e) {
    hookFailed('notification', e);
  }
  process.exit(0);
}

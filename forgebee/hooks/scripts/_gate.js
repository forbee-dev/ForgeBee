/**
 * _gate.js — shared mode, log, and transcript reader for blocking gates.
 * A gate ships in shadow mode: it logs what it would block and changes nothing.
 * Only the owner promotes a gate, with env FORGEBEE_GATE_<NAME> or .claude/gates.json.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { getProjectDir } = require('./_common.js');

const MODES = new Set(['off', 'shadow', 'enforce']);
const LOG_MAX_BYTES = 256 * 1024;
const TAIL_BYTES = 4 * 1024 * 1024;
const SEEN_MAX = 200;
const EDIT_TOOLS = new Set(['Edit', 'Write', 'NotebookEdit', 'MultiEdit']);

const logsDir = () => path.join(getProjectDir(), '.claude', 'logs');

/**
 * Mode of one gate. D12: env overrides .claude/gates.json; the default is shadow.
 * @param {string} gate - gate name, for example "done"
 * @returns {'off'|'shadow'|'enforce'}
 */
function mode(gate) {
  const env = String(process.env[`FORGEBEE_GATE_${gate.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`] || '').trim().toLowerCase();
  if (MODES.has(env)) return env;
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(getProjectDir(), '.claude', 'gates.json'), 'utf8'));
    const v = cfg && typeof cfg[gate] === 'string' ? cfg[gate].trim().toLowerCase() : '';
    if (MODES.has(v)) return v;
  } catch { /* no file or bad JSON: stay in shadow */ }
  return 'shadow';
}

/**
 * Appends one JSON row and rotates the file at 256 KB. A write fault never fails a hook.
 * @param {string} file - absolute path
 * @param {object} row - row to append
 * @returns {boolean}
 */
function appendRow(file, row) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    let size = 0;
    try { size = fs.statSync(file).size; } catch { /* first write */ }
    if (size >= LOG_MAX_BYTES) fs.renameSync(file, `${file}.1`);
    fs.appendFileSync(file, `${JSON.stringify(row)}\n`);
    return true;
  } catch {
    return false;
  }
}

/**
 * Logs one gate decision. Callers pass counts, hashes, and short codes only, never message text.
 * @param {string} gate - gate name
 * @param {{wouldBlock: boolean, reason: string, detail?: object, session?: string}} r - decision
 * @returns {boolean} true only when the gate is in enforce mode and would block
 */
function record(gate, { wouldBlock, reason, detail = {}, session = '' }) {
  const m = mode(gate);
  if (m === 'off') return false;
  appendRow(path.join(logsDir(), 'gates.jsonl'), {
    id: crypto.randomBytes(6).toString('hex'),
    ts: new Date().toISOString(),
    gate,
    session: String(session || ''),
    block: wouldBlock === true,
    mode: m,
    reason,
    detail,
  });
  return wouldBlock === true && m === 'enforce';
}

/**
 * True the first time a fingerprint shows in a session, so one gap gives one block and one row.
 * @param {string} session - session id
 * @param {string} fingerprint - stable id of the claim and its gap
 * @returns {boolean}
 */
function firstTime(session, fingerprint) {
  const safe = String(session || 'default').replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 128);
  const file = path.join(getProjectDir(), '.claude', 'session-cache', 'gates', `${safe}.json`);
  let seen = [];
  try { seen = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* none yet */ }
  if (!Array.isArray(seen)) seen = [];
  if (seen.includes(fingerprint)) return false;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify([...seen, fingerprint].slice(-SEEN_MAX)));
  } catch { /* best effort: stop_hook_active still ends a block loop */ }
  return true;
}

/** @param {string} s @returns {string} */
function hash(s) {
  return crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, 12);
}

// The path comes from hook stdin: read it as data only, bounded to the tail.
function readTail(file) {
  if (typeof file !== 'string' || !file) return null;
  const p = file.startsWith('~/') ? path.join(os.homedir(), file.slice(2)) : file;
  let fd;
  try {
    const st = fs.statSync(p);
    if (!st.isFile()) return null;
    const start = Math.max(0, st.size - TAIL_BYTES);
    const buf = Buffer.alloc(st.size - start);
    fd = fs.openSync(p, 'r');
    let off = 0;
    while (off < buf.length) {
      const n = fs.readSync(fd, buf, off, buf.length - off, start + off);
      if (n === 0) break;
      off += n;
    }
    const text = buf.toString('utf8');
    return { text: start > 0 ? text.slice(text.indexOf('\n') + 1) : text, cut: start > 0 };
  } catch {
    return null;
  } finally {
    if (fd !== undefined) { try { fs.closeSync(fd); } catch { /* closed */ } }
  }
}

// A typed user message opens a turn. Tool results and injected meta entries do not.
function opensTurn(e) {
  if (e.type !== 'user' || e.isMeta === true) return false;
  const c = e.message && e.message.content;
  if (typeof c === 'string') return c.trim().length > 0;
  return Array.isArray(c) && c.some(b => b && b.type === 'text' && typeof b.text === 'string' && b.text.trim());
}

/**
 * Tool calls from a transcript tail, in order. Only `assistant` entries carry real calls:
 * `api-request-blob` entries repeat them and must not count.
 * @param {string} file - transcript path
 * @param {{turn?: boolean}} [opts] - turn: keep only calls after the last typed user message
 * @returns {null|{calls: Array<{id: string, name: string, input: object, answered: boolean}>}}
 *   null when the transcript is unreadable or the turn start is outside the tail: unknown, not empty
 */
function toolCalls(file, { turn = false } = {}) {
  const tail = readTail(file);
  if (!tail) return null;
  let calls = [];
  let opened = false;
  const byId = new Map();
  for (const line of tail.text.split('\n')) {
    if (!line.trim()) continue;
    let e;
    try { e = JSON.parse(line); } catch { continue; }
    if (!e || typeof e !== 'object') continue;
    if (turn && opensTurn(e)) { calls = []; byId.clear(); opened = true; continue; }
    const blocks = e.message && Array.isArray(e.message.content) ? e.message.content : [];
    for (const b of blocks) {
      if (!b || typeof b !== 'object') continue;
      if (e.type === 'assistant' && b.type === 'tool_use' && typeof b.name === 'string') {
        const call = { id: String(b.id || ''), name: b.name, input: b.input && typeof b.input === 'object' ? b.input : {}, answered: false };
        calls.push(call);
        if (call.id) byId.set(call.id, call);
      } else if (e.type === 'user' && b.type === 'tool_result') {
        // A call with no paired result never ran to the end: it is not evidence.
        const call = byId.get(String(b.tool_use_id || ''));
        if (call) call.answered = true;
      }
    }
  }
  if (turn && !opened && tail.cut) return null;
  return { calls };
}

module.exports = { mode, record, firstTime, hash, toolCalls, appendRow, EDIT_TOOLS, logsDir };

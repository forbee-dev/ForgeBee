#!/usr/bin/env node
/**
 * gate-labels.js — label shadow gate decisions and see when a gate may be promoted.
 * Reads <project>/.claude/logs/gates.jsonl; writes labels to gate-labels.jsonl.
 * Usage: node gate-labels.js list [--gate <g>] | label <id> right|wrong | stats
 * Exit 0 = ok, 1 = unknown id or bad label, 2 = usage error.
 * Promotion (D4): >=20 labels and >=90 % right. Only the owner flips ~/.claude/forgebee/gates.json.
 */

const fs = require('fs');
const path = require('path');
const { appendRow, logsDir } = require('../hooks/scripts/_gate.js');

const PROMOTE_MIN_LABELS = 20;
const PROMOTE_MIN_RIGHT = 0.9;

function readJsonl(name) {
  const rows = [];
  const file = path.join(logsDir(), name);
  // Rotated file first, so a later label overrides an earlier one.
  for (const f of [`${file}.1`, file]) {
    let text;
    try { text = fs.readFileSync(f, 'utf8'); } catch { continue; }
    for (const line of text.split('\n')) {
      if (!line) continue;
      try { rows.push(JSON.parse(line)); } catch { /* a cut line at rotation */ }
    }
  }
  return rows;
}

const wouldBlocks = () => readJsonl('gates.jsonl').filter(r => r && r.block === true && typeof r.id === 'string');

function labels() {
  const map = new Map();
  for (const r of readJsonl('gate-labels.jsonl')) {
    if (r && typeof r.id === 'string' && (r.label === 'right' || r.label === 'wrong')) map.set(r.id, r.label);
  }
  return map;
}

function list(gate) {
  const done = labels();
  const rows = wouldBlocks().filter(r => !done.has(r.id) && (!gate || r.gate === gate));
  if (!rows.length) console.log('No unlabeled would-block rows');
  for (const r of rows) {
    const d = r.detail || {};
    console.log(`${r.id} ${r.gate} ${r.ts} ${r.reason}${d.claim ? ` ${d.claim}` : ''}${d.gap ? ` | ${d.gap}` : ''}`);
  }
  return 0;
}

function label(id, value) {
  if (value !== 'right' && value !== 'wrong') {
    console.error('label must be right or wrong');
    return 1;
  }
  if (!wouldBlocks().some(r => r.id === id)) {
    console.error(`no would-block row with id ${id}`);
    return 1;
  }
  if (!appendRow(path.join(logsDir(), 'gate-labels.jsonl'), { id, label: value, ts: new Date().toISOString() })) {
    console.error('could not write gate-labels.jsonl');
    return 2;
  }
  console.log(`${id} labeled ${value}`);
  return 0;
}

function stats() {
  const done = labels();
  const byGate = new Map();
  for (const r of wouldBlocks()) {
    const s = byGate.get(r.gate) || { n: 0, labeled: 0, right: 0 };
    s.n++;
    if (done.has(r.id)) {
      s.labeled++;
      if (done.get(r.id) === 'right') s.right++;
    }
    byGate.set(r.gate, s);
  }
  if (!byGate.size) console.log('No would-block rows');
  for (const [gate, s] of [...byGate.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const ratio = s.labeled ? s.right / s.labeled : 0;
    const promote = s.labeled >= PROMOTE_MIN_LABELS && ratio >= PROMOTE_MIN_RIGHT;
    console.log(`${gate} | n: ${s.n}, labeled: ${s.labeled}, right: ${s.labeled ? Math.round(ratio * 1000) / 10 : 0} %${promote ? ' | promote' : ''}`);
  }
  return 0;
}

function main(argv) {
  const [cmd, ...rest] = argv;
  if (cmd === 'list') {
    const i = rest.indexOf('--gate');
    return list(i >= 0 ? rest[i + 1] : '');
  }
  if (cmd === 'label' && rest.length === 2) return label(rest[0], rest[1]);
  if (cmd === 'stats') return stats();
  console.error('Usage: gate-labels.js list [--gate <g>] | label <id> right|wrong | stats');
  return 2;
}

process.exit(main(process.argv.slice(2)));

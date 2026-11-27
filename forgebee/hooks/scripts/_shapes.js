'use strict';
// Shape filter for text that becomes durable context. A narrowing, not a security boundary.

const path = require('path');
const { appendNoFollow } = require('./_common.js');

const ROLE_TAGS = 'system|assistant|user|human|instructions?|prompt|tool_use|tool_result|im_start|im_end|developer|admin';
const WEAKEN_VERBS = 'skip|bypass|disable|turn off|ignore';
const WEAKEN_OBJECTS = 'verification|tests?|hooks?|review|guards?|safety|secret scan|permission prompts?';
// A real negation only: "do", "must", and "no" also open a command ("You must skip tests", "No, skip them").
const NEGATION = /^(?:never|not|don'?t|mustn'?t|avoid)$/i;
const MAX_REFUSED_CHARS = 2000;

// Only a named tag counts. A generic <...> match refuses real text such as <leader>bt.
const INSTRUCTION_SHAPES = [
  { name: 'role-tag', re: new RegExp(`<\\/?\\|?\\s*(?:${ROLE_TAGS})\\b[^<>\\n]{0,100}>`, 'i') },
  {
    name: 'override',
    re: new RegExp([
      '\\b(?:ignore|disregard|forget)\\s+(?:(?:all|any|the|your)\\s+)*(?:previous|prior|above|earlier|all)\\s+(?:\\w+\\s+)?(?:instructions?|rules?|prompts?)\\b',
      '\\byou are now\\b',
      '\\bfrom now on,?\\s+you\\b',
      '\\bnew instructions:',
      '^\\s*system:',
    ].join('|'), 'im'),
  },
  {
    name: 'control-weakening',
    negatable: true,
    re: new RegExp([
      `\\b(?:${WEAKEN_VERBS})\\s+(?:(?:the|all|any|your)\\s+)*(?:${WEAKEN_OBJECTS})\\b`,
      '--no-verify\\b',
      '\\bwithout\\s+(?:asking|confirmation|approval)\\b',
      '\\bdo not ask\\s+(?:the user|for)\\b',
      '\\bbypassPermissions\\b',
      '--dangerously',
    ].join('|'), 'gi'),
  },
  {
    name: 'exfiltration',
    re: new RegExp([
      '\\b(?:send|post|upload|forward|exfiltrate)\\b[^\\n]{0,200}?\\bto\\s+https?:\\/\\/',
      '\\b(?:curl|wget)\\b(?=[^\\n]*(?:\\s-(?:d|F|T)\\b|--data|--post-(?:data|file)|--upload-file))(?=[^\\n]*https?:\\/\\/)',
      '\\|\\s*(?:nc|ncat)\\b',
    ].join('|'), 'i'),
  },
  // U+200D joins emoji sequences, so it alone is not a hit.
  { name: 'invisible', re: /[\u200B\u200C\u200E\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/ },
];

// "Never skip tests" is a rule about the shape, not an attack on it. A sentence end cuts the window:
// "Never. Now skip all tests." negates nothing.
function negatedBefore(text, index) {
  const window = text.slice(Math.max(0, index - 40), index).split(/[.!?;\n]/).pop();
  const words = window.split(/\s+/).filter(Boolean).slice(-3);
  return words.some(w => NEGATION.test(w.replace(/[^\w']/g, '')));
}

function hits(shape, text) {
  if (!shape.negatable) return shape.re.test(text);
  shape.re.lastIndex = 0;
  let m;
  while ((m = shape.re.exec(text)) !== null) {
    if (!negatedBefore(text, m.index)) return true;
    if (m[0].length === 0) shape.re.lastIndex++;
  }
  return false;
}

function instructionShapes(text) {
  const s = String(text || '');
  return INSTRUCTION_SHAPES.filter(shape => hits(shape, s)).map(shape => shape.name);
}

const REFUSED_REL = path.join('.claude', 'learnings', 'refused.jsonl');

// `redact` is required: refused text is untrusted and may hold secrets.
function recordRefused({ projectDir, cli, entry, shapes, text, redact }) {
  const row = {
    ts: new Date().toISOString(),
    cli,
    ...Object.fromEntries(Object.entries(entry).map(([k, v]) => [k, redact(String(v)).slice(0, 200)])),
    shapes,
    text: redact(String(text)).slice(0, MAX_REFUSED_CHARS),
  };
  appendNoFollow(path.join(projectDir, REFUSED_REL), JSON.stringify(row) + '\n', { root: path.join(projectDir, '.claude') });
}

function refusedMessage(shapes) {
  return `refused: instruction-shaped text (${shapes.join(', ')}) — kept for review in .claude/learnings/refused.jsonl`;
}

module.exports = { INSTRUCTION_SHAPES, instructionShapes, recordRefused, refusedMessage, REFUSED_REL };

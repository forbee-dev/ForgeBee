'use strict';
// Shape filter for text that becomes durable context. A narrowing, not a security boundary.

const path = require('path');
const { appendNoFollow } = require('./_common.js');

const ROLE_TAGS = 'system|assistant|user|human|instructions?|prompt|tool_use|tool_result|im_start|im_end|developer|admin';
const WEAKEN_VERBS = 'skip|bypass|disable|turn off|ignore';
const WEAKEN_OBJECTS = 'verification|tests?|hooks?|review|guards?|safety|secret scan|permission prompts?';
// Rule: a negation counts only when it governs the hit. The clause before the hit (cut at . ! ? ; : and
// a line break) must end in a negation word, then the hit. Between them: a few adverbs ("never, ever",
// "don't just"), or one plain verb and at most two words ("never run git commit --no-verify").
// "do", "must", and "no" alone open a command ("You must skip tests", "No, skip them"); "why not" suggests.
const NEGATION = "never|cannot|avoid|no need to|(?<!\\bwhy\\s+)not|(?:do|does|did|must|should|could|would|need|ca|wo)n['’]?t";
const NEGATED_CLAUSE_END = new RegExp(
  `(?:^|\\s)(?:${NEGATION})` +
  '(?:,?\\s+(?:ever again|ever|just|silently|simply))*' +
  '(?:\\s+(?:use|run|pass|add|set|commit|push|proceed|act|work)(?:\\s+(?!(?:and|or|then|but|now|so|instead)\\b)[\\w./-]+){0,2})?\\s*$',
  'i',
);
// A question ("Who says you can't") or a second negation ("never not") turns the rule around.
const TURNED_AROUND = new RegExp(`\\b(?:who|why)\\b|(?:^|\\s)(?:${NEGATION})\\s*$`, 'i');
// Markdown and quotes around a rule: "Don't **skip tests**", "Never use `--no-verify`". An apostrophe or an
// underscore inside a word stays: "don't", "SKIP_TESTS". Each mark becomes a space, so no hit is lost.
const MARKUP = /[`*"“”]|(?<![\p{L}\p{N}])[_'‘’]|[_'‘’](?![\p{L}\p{N}])/gu;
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

// "Never skip tests" is a rule about the shape, not an attack on it.
function negatedBefore(text, index) {
  const start = Math.max(0, index - 80);
  let clause = text.slice(start, index);
  const cut = Math.max(...[...'.!?;:\n'].map(c => clause.lastIndexOf(c)));
  if (cut >= 0) {
    clause = clause.slice(cut + 1);
  } else if (start > 0) {
    // The window starts inside a word: "knot" cut to "not" is not a negation.
    const space = clause.search(/\s/);
    clause = space < 0 ? '' : clause.slice(space);
  }
  const m = NEGATED_CLAUSE_END.exec(clause);
  return Boolean(m) && !TURNED_AROUND.test(clause.slice(0, m.index));
}

// "Use `--no-verify` only when the hook is broken" limits the use; it does not order it.
const LIMITED_AFTER = /^[\s,]*only\s+(?:when|if|after|in|for|on|during)\b/i;

function hits(shape, raw) {
  if (!shape.negatable) return shape.re.test(raw);
  const text = raw.replace(MARKUP, ' ');
  shape.re.lastIndex = 0;
  let m;
  while ((m = shape.re.exec(text)) !== null) {
    if (!negatedBefore(text, m.index) && !LIMITED_AFTER.test(text.slice(m.index + m[0].length))) return true;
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

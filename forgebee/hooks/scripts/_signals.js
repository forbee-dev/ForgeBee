'use strict';
// Deterministic prompt signals for correction capture. No model call: the hook runs on every prompt.
// Precision first: a missed correction loses one record; machine text filed as a correction poisons the store.

const crypto = require('crypto');

// Openings that Claude Code writes into the user turn. Source: transcript probe and code.claude.com/docs/en/hooks.
const MACHINE_TAGS = [
  'task-notification', 'system-reminder', 'agent-message',
  'command-name', 'command-message', 'command-args',
  'local-command-stdout', 'local-command-caveat', 'bash-input', 'bash-stdout',
  'artifact-content-authored-by-others',
];
const MACHINE_OPENINGS = [
  new RegExp(`^<(?:${MACHINE_TAGS.join('|')})[\\s/>]`),
  /^Another Claude session sent a message:/,
  /^This session is being continued from a previous conversation/,
  /^\[Request interrupted by user/,
  /^Stop hook feedback:/,
  /^Base directory for this skill:/,
  /^\(Re-invocation of \//,
  /^Your claude\.ai usage limit has reset/,
  /^Your response above was stopped by a/,
  /^\[(?:Usage limit reached|Earlier usage-limit notes|Image: )/,
];
// A report can follow other text in one prompt. Then no part of the prompt is safe to file.
const MACHINE_ANYWHERE = /<(?:task-notification|system-reminder)>|<agent-message[\s>]/;

const PASTE_OPEN = /^<pasted_content id="([^"]*)">$/;

const THRESHOLD = 2;
const MIN_CHARS = 8;
const REASK_JACCARD = 0.6;
const REASK_MIN_WORDS = 4;

// JavaScript \b is ASCII-only; these boundaries also hold next to accented letters.
const B = '(?<![\\p{L}\\p{N}_])';
const E = '(?![\\p{L}\\p{N}_])';
const phrase = (alts) => new RegExp(`${B}(?:${alts})${E}`, 'iu');
const WORK_TARGET = "that|this|it|those|these|your (?:change|changes|edit|edits)|the (?:last |previous )?(?:change|changes|edit|edits|commit)";

const CORRECTION = [
  { name: 'leading-no', weight: 2, re: /^(?:no|nope|nah)\s*[,.!;:–—-]/iu },
  { name: 'thats-wrong', weight: 2, re: phrase("that(?:'s| is|s) (?:wrong|incorrect|not right)") },
  { name: 'not-what-i-asked', weight: 2, re: phrase("not what i (?:asked|meant|wanted)") },
  { name: 'i-said', weight: 2, re: phrase('i (?:already )?said') },
  { name: 'i-told-you', weight: 2, re: phrase('i (?:already )?told you') },
  { name: 'you-didnt', weight: 2, re: phrase("you (?:didn't|did not)") },
  { name: 'why-did-you', weight: 2, re: phrase('why did you') },
  // "add an undo button" is a request, not a correction: the verb must point at the agent's work.
  { name: 'revert', weight: 2, re: new RegExp(`^(?:please\\s+)?revert${E}|${B}revert (?:${WORK_TARGET})${E}`, 'iu') },
  { name: 'undo', weight: 2, re: new RegExp(`^(?:please\\s+)?undo${E}|${B}undo (?:${WORK_TARGET})${E}`, 'iu') },
  { name: 'wrong-file', weight: 2, re: phrase('wrong files?') },
];

const FRUSTRATION = [
  { name: 'all-caps', weight: 1, test: allCaps },
  { name: 'double-bang', weight: 1, re: /!{2,}/ },
  { name: 'again?', weight: 1, re: new RegExp(`${B}again\\s*\\?`, 'iu') },
  { name: 'seriously', weight: 1, re: phrase('seriously') },
];

const PRAISE = phrase("thanks|thank you|thx|great|perfect|nice|awesome|excellent|brilliant|good job|well done|love it|looks good|lgtm");
const NEGATIVE = phrase("no|not|never|wrong|broken|broke|didn't|doesn't|don't|isn't|aren't|wasn't|won't|can't|did not|does not|fail|fails|failed|failing|still|missing|ignored|revert|undo|why did you|again");

function normalize(text) {
  return String(text || '').replace(/[‘’ʼ`]/g, "'");
}

// Acronyms ("fix the API URL") are not shouting: caps words must also be at least half the words.
function allCaps(text) {
  const words = text.split(/\s+/).map(w => w.replace(/[^\p{L}]/gu, '')).filter(Boolean);
  const caps = words.filter(w => w.length >= 2 && /^\p{Lu}+$/u.test(w));
  return caps.length >= 3 && caps.length * 2 >= words.length;
}

function wordSet(text) {
  return new Set(text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(w => w.length > 2));
}

// The re-ask check needs only set overlap, so the cache keeps no plain words. The hashes have no salt:
// a dictionary of common words reverses them. They keep the words out of a casual read, not secret.
const wordKey = w => crypto.createHash('sha256').update(w).digest('hex').slice(0, 12);

function keySet(v) {
  return Array.isArray(v) ? new Set(v.map(String)) : new Set([...wordSet(v)].map(wordKey));
}

/**
 * Hashed word set of a prompt, for the next turn's re-ask check.
 * @param {string} prompt
 * @returns {string[]}
 */
function wordKeys(prompt) {
  return [...keySet(normalize(typedText(prompt)))];
}

// Each side is text or a wordKeys() array.
function jaccard(a, b) {
  const x = keySet(a);
  const y = keySet(b);
  if (x.size < REASK_MIN_WORDS || y.size < REASK_MIN_WORDS) return 0;
  let inter = 0;
  for (const w of x) if (y.has(w)) inter++;
  return inter / (x.size + y.size - inter);
}

/**
 * True when Claude Code, not the user, wrote the prompt.
 * @param {string} prompt
 * @returns {boolean}
 */
function isMachineText(prompt) {
  const s = String(prompt || '').trimStart();
  return MACHINE_OPENINGS.some(re => re.test(s)) || MACHINE_ANYWHERE.test(s);
}

/**
 * The words the user typed: pasted blocks hold logs and code, not the user's reaction.
 * @param {string} prompt
 * @returns {string}
 */
function typedText(prompt) {
  const kept = [];
  let open = null;
  // Line scan, not one regex: a lazy match per unclosed open tag is quadratic on a large paste.
  for (const line of String(prompt || '').split('\n')) {
    if (open === null) {
      const m = PASTE_OPEN.exec(line.trim());
      if (m) open = m[1];
      else kept.push(line);
    } else if (line.trim() === `</pasted_content id="${open}">`) {
      open = null;
    }
  }
  return kept.join('\n').trim();
}

/**
 * Named regex signals of a correction, frustration, or re-ask.
 * @param {string} prompt
 * @param {string|string[]|null} prevPrompt - the previous human prompt of the session, or its wordKeys()
 * @returns {{kind: 'correction'|'frustration'|'re-ask', signals: string[], score: number}|null}
 */
function signals(prompt, prevPrompt) {
  const text = normalize(typedText(prompt));
  if (text.length < MIN_CHARS || text.startsWith('/')) return null;
  if (PRAISE.test(text) && !NEGATIVE.test(text)) return null;

  const hit = [];
  let correction = 0;
  let score = 0;
  for (const s of CORRECTION) {
    if (s.re.test(text)) { hit.push(s.name); correction += s.weight; score += s.weight; }
  }
  for (const s of FRUSTRATION) {
    if (s.test ? s.test(text) : s.re.test(text)) { hit.push(s.name); score += s.weight; }
  }
  if (score >= THRESHOLD) return { kind: correction > 0 ? 'correction' : 'frustration', signals: hit, score };

  const prev = Array.isArray(prevPrompt) ? prevPrompt : prevPrompt && normalize(typedText(prevPrompt));
  if (prev && jaccard(text, prev) >= REASK_JACCARD) {
    return { kind: 're-ask', signals: ['re-ask'], score: THRESHOLD };
  }
  return null;
}

module.exports = { isMachineText, typedText, signals, jaccard, wordKeys, THRESHOLD };

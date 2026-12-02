#!/usr/bin/env node
/**
 * check-fs-writes.js — A lint that catches honest mistakes in hook code. It is not a proof: code can
 * still reach the file system in ways it does not see. A cloned repository can commit a symlink under the
 * project, and a direct write or delete follows it, so hook code changes files only through the helpers
 * in `_common.js`. In a scanned file:
 * - `fs` comes only from `const fs = require('fs')`, and code uses only its read-only members (READ_ONLY);
 *   `openSync` only with the flag 'r'. A destructured or aliased `fs` is a finding.
 * - A child-process call runs only a literal command from COMMANDS, with no file redirect.
 * - No call of a write or delete function by name on any object (DIRECT), for example `common.writeFile(`.
 * A finding passes with a real `// fs-direct: <reason>` comment on its line.
 * Exit 0 = ok; 1 = defect; 2 = could not run.
 *
 * Run: node scripts/check-fs-writes.js [root]
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..'));
// observe.js in continuous-learning runs as a hook too.
const DIRS = ['forgebee/hooks/scripts', 'forgebee/skills/continuous-learning/scripts'];
const READ_ONLY = new Set(['existsSync', 'readFileSync', 'readdirSync', 'statSync', 'lstatSync', 'fstatSync', 'realpathSync', 'readSync', 'closeSync', 'constants']);
const COMMANDS = new Set(['git', 'node', 'osascript', 'notify-send']);
const SHELL_CALLS = new Set(['exec', 'execSync', 'runCommand']);
const DIRECT = /(?<![\w$])(?:unlink|rm|rmdir|rename|truncate|writeFile|appendFile|copyFile|symlink)(?:Sync)?\s*\(/g;
const MARKER = /^\/\/\s*fs-direct:\s*\S/;
const REGEX_AFTER_WORD = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await']);

// Blanks comments, strings, and regex literals with spaces (line breaks and positions stay), so a match in
// `blank` is code, and the same index in `src` gives the original text.
function tokenize(src) {
  const out = src.split('');
  const comments = [];
  const n = src.length;
  const blankRange = (a, b) => { for (let k = a; k < b; k++) if (out[k] !== '\n') out[k] = ' '; };

  function endOfString(i) {
    const q = src[i];
    let k = i + 1;
    while (k < n) {
      const ch = src[k];
      if (ch === '\\') { k += 2; continue; }
      if (ch === q) return k + 1;
      if (q !== '`' && ch === '\n') return k;
      if (q === '`' && ch === '$' && src[k + 1] === '{') {
        let depth = 1;
        k += 2;
        while (k < n && depth) {
          const c = src[k];
          if (c === '"' || c === "'" || c === '`') { k = endOfString(k); continue; }
          if (c === '{') depth++;
          else if (c === '}') depth--;
          k++;
        }
        continue;
      }
      k++;
    }
    return n;
  }

  function endOfRegex(i) {
    let inClass = false;
    for (let k = i + 1; k < n; k++) {
      const ch = src[k];
      if (ch === '\\') { k++; continue; }
      if (ch === '\n') return -1;
      if (ch === '[') inClass = true;
      else if (ch === ']') inClass = false;
      else if (ch === '/' && !inClass) return k + 1;
    }
    return -1;
  }

  let prevSig = '';
  let prevWord = '';
  let i = 0;
  while (i < n) {
    const c = src[i];
    const d = src[i + 1];
    if (c === '/' && d === '/') {
      const nl = src.indexOf('\n', i);
      const e = nl < 0 ? n : nl;
      comments.push({ index: i, text: src.slice(i, e) });
      blankRange(i, e);
      i = e;
      continue;
    }
    if (c === '/' && d === '*') {
      const close = src.indexOf('*/', i + 2);
      const e = close < 0 ? n : close + 2;
      blankRange(i, e);
      i = e;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      const e = endOfString(i);
      blankRange(i + 1, e - 1);
      i = e;
      prevSig = c;
      prevWord = '';
      continue;
    }
    if (c === '/' && (!prevSig || '(,=:[!&|?{};+-*%<>~^'.includes(prevSig) || REGEX_AFTER_WORD.has(prevWord))) {
      const e = endOfRegex(i);
      if (e > 0) {
        blankRange(i + 1, e - 1);
        i = e;
        prevSig = '/';
        prevWord = '';
        continue;
      }
    }
    if (/[\w$]/.test(c)) {
      let e = i;
      while (e < n && /[\w$]/.test(src[e])) e++;
      prevWord = src.slice(i, e);
      prevSig = 'a';
      i = e;
      continue;
    }
    if (!/\s/.test(c)) {
      prevSig = c;
      prevWord = '';
    }
    i++;
  }
  return { blank: out.join(''), comments };
}

// Argument ranges of the call whose `(` is at `open`, split at top-level commas.
function args(blank, src, open) {
  const out = [];
  let depth = 0;
  let start = open + 1;
  for (let k = open; k < blank.length; k++) {
    const ch = blank[k];
    if ('([{'.includes(ch)) depth++;
    else if (')]}'.includes(ch)) {
      depth--;
      if (depth === 0) {
        out.push(src.slice(start, k).trim());
        break;
      }
    } else if (ch === ',' && depth === 1) {
      out.push(src.slice(start, k).trim());
      start = k + 1;
    }
  }
  return out.filter(Boolean);
}

function literal(arg) {
  const m = /^(['"`])([\s\S]*)\1$/.exec(arg);
  if (!m || (m[1] === '`' && m[2].includes('${'))) return null;
  return m[2];
}

function commandProblem(fn, first) {
  if (first === 'process.execPath') return '';
  const text = literal(first || '');
  if (text === null) return `${fn}: the command is not a literal`;
  if (!SHELL_CALLS.has(fn)) return COMMANDS.has(text.trim()) ? '' : `${fn}: command ${text.trim()} is not on the allow-list`;
  const plain = text.replace(/\d?>\s*\/dev\/null/g, '');
  if (/[<>`]|\$\(/.test(plain)) return `${fn}: shell redirect or substitution`;
  for (const part of plain.split(/&&|\|\||[;|&\n]/)) {
    const word = part.trim().split(/\s+/)[0];
    if (!COMMANDS.has(word)) return `${fn}: command ${word || '(empty)'} is not on the allow-list`;
  }
  return '';
}

function checkFile(src) {
  const { blank, comments } = tokenize(src);
  const found = [];
  const add = (index, msg) => found.push({ index, msg });
  const before = (index) => blank.slice(Math.max(0, index - 200), index);

  for (const m of blank.matchAll(/(?<![\w$.])fs(?![\w$])/g)) {
    const rest = src.slice(m.index);
    if (/(?:const|let|var)\s+$/.test(before(m.index)) && /^fs\s*=\s*require\s*\(\s*(['"])(?:node:)?fs(?:\/promises)?\1\s*\)/.test(rest)) continue;
    const member = /^fs\s*\.\s*([\w$]+)/.exec(blank.slice(m.index));
    if (!member) { add(m.index, '`fs` used other than through a member'); continue; }
    const name = member[1];
    if (READ_ONLY.has(name)) continue;
    if (name === 'openSync') {
      const open = blank.indexOf('(', m.index + member[0].length);
      const a = args(blank, src, open);
      if (open >= 0 && /^\s*$/.test(blank.slice(m.index + member[0].length, open)) && (a.length === 1 || /^(['"])r\1$/.test(a[1] || ''))) continue;
    }
    add(m.index, `fs.${name} is not a read-only member`);
  }

  const imports = (mod) => [...src.matchAll(new RegExp(`\\brequire\\s*\\(\\s*(['"])(?:node:)?${mod}\\1\\s*\\)`, 'g'))]
    .filter(m => blank.startsWith('require', m.index));
  for (const m of imports('fs(?:\\/promises)?')) {
    if (/(?:const|let|var)\s+fs\s*=\s*$/.test(before(m.index)) && !/^\s*\./.test(blank.slice(m.index + m[0].length))) continue;
    add(m.index, 'destructured or aliased `fs` import');
  }

  const calls = [];
  for (const m of imports('child_process')) {
    const b = before(m.index);
    const destructured = /(?:const|let|var)\s*\{([^}]*)\}\s*=\s*$/.exec(b);
    const ns = /(?:const|let|var)\s+([\w$]+)\s*=\s*$/.exec(b);
    if (destructured) {
      for (const part of destructured[1].split(',')) {
        const [orig, alias] = part.split(':').map(s => s.trim());
        if (orig) calls.push({ re: new RegExp(`(?<![\\w$.])${(alias || orig).replace(/\$/g, '\\$')}\\s*\\(`, 'g'), fn: orig });
      }
    } else if (ns) {
      calls.push({ re: new RegExp(`(?<![\\w$.])${ns[1].replace(/\$/g, '\\$')}\\s*\\.\\s*([\\w$]+)\\s*\\(`, 'g') });
    } else {
      add(m.index, 'child_process import that is not a plain or destructured binding');
    }
  }
  calls.push({ re: /(?<![\w$])runCommand\s*\(/g, fn: 'runCommand' });
  for (const { re, fn } of calls) {
    for (const m of blank.matchAll(re)) {
      const problem = commandProblem(fn || m[1], args(blank, src, m.index + m[0].length - 1)[0]);
      if (problem) add(m.index, problem);
    }
  }

  for (const m of blank.matchAll(DIRECT)) add(m.index, 'direct file write or delete');

  const lineOf = (index) => src.slice(0, index).split('\n').length;
  const marked = new Set(comments.filter(c => MARKER.test(c.text)).map(c => lineOf(c.index)));
  const byLine = new Map();
  for (const f of found) {
    const line = lineOf(f.index);
    if (!marked.has(line) && !byLine.has(line)) byLine.set(line, f.msg);
  }
  return [...byLine].sort((a, b) => a[0] - b[0]);
}

function main() {
  const problems = [];
  let count = 0;
  for (const dir of DIRS) {
    let files;
    try {
      files = fs.readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith('.js') && f !== '_common.js').sort();
    } catch (err) {
      console.error(`check-fs-writes: could not read ${dir}: ${err.message}`);
      return 2;
    }
    for (const f of files) {
      let src;
      try {
        src = fs.readFileSync(path.join(ROOT, dir, f), 'utf8');
      } catch (err) {
        console.error(`check-fs-writes: could not read ${dir}/${f}: ${err.message}`);
        return 2;
      }
      count++;
      for (const [line, msg] of checkFile(src)) problems.push(`${dir}/${f}:${line}: ${msg}; use writeNoFollow, appendNoFollow, removeNoFollow, linkNoFollow, or dropOldFiles, or mark the line // fs-direct: <reason>`);
    }
  }
  for (const p of problems) console.error(p);
  if (problems.length) return 1;
  console.log(`check-fs-writes: ${count} hook and learning scripts use the shared helpers`);
  return 0;
}

process.exit(main());

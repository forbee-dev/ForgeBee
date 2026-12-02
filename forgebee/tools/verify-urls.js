#!/usr/bin/env node
/**
 * verify-urls.js — check that a cited URL is live and contains the cited phrase.
 * Input: JSON lines {"url": "...", "phrase": "..."} from a file argument or stdin.
 * Output: one JSON line per input: {url, verdict, status?, reason?}.
 * Verdicts: SUPPORTED (phrase found), UNSUPPORTED (page loads, phrase absent),
 *           DEAD (status >= 400, network error, timeout, too many redirects),
 *           REFUSED (target not allowed, nothing sent).
 * At most 50 rows run. One last line {verdict: "SKIPPED", reason: "row-limit", skipped, limit}
 * reports the rows over the limit. Input over 1 MB does not run.
 * Exit 0 = every URL SUPPORTED, 1 = at least one other verdict, 2 = could not run.
 *
 * Every URL comes from the web, so it is hostile input (SSRF). The tool checks the
 * resolved address, connects to that checked address, and checks again on each redirect.
 * It sends no credentials, no cookies, and a generic User-Agent.
 */

const fs = require('fs');
const net = require('net');
const http = require('http');
const https = require('https');
const dns = require('dns');

const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 10000;
const MAX_BODY_BYTES = 2 * 1024 * 1024;
const USER_AGENT = 'url-verifier/1.0';
const MAX_PARSE_CHARS = MAX_BODY_BYTES;
const MAX_ROWS = 50;
const MAX_INPUT_BYTES = 1024 * 1024;
const TIMED_OUT = Symbol('timed-out');

// [prefix, length, class] blocks that a cited URL must never reach.
const V4_BLOCKS = [
  ['0.0.0.0', 8, 'unspecified'], ['10.0.0.0', 8, 'private'], ['100.64.0.0', 10, 'private'],
  ['127.0.0.0', 8, 'loopback'], ['169.254.0.0', 16, 'link-local'], ['172.16.0.0', 12, 'private'],
  ['192.0.0.0', 24, 'private'], ['192.168.0.0', 16, 'private'], ['198.18.0.0', 15, 'private'],
  ['224.0.0.0', 4, 'multicast'], ['240.0.0.0', 4, 'reserved'],
  // Azure WireServer: a public address that serves host secrets to the VM.
  ['168.63.129.16', 32, 'metadata'],
];
const V6_BLOCKS = [
  ['::', 128, 'unspecified'], ['::1', 128, 'loopback'], ['fc00::', 7, 'unique-local'],
  ['fe80::', 10, 'link-local'], ['fec0::', 10, 'link-local'], ['ff00::', 8, 'multicast'],
  // NAT64 and 6to4 embed an IPv4 address that this check does not read.
  ['64:ff9b::', 96, 'embedded-ipv4'], ['2002::', 16, 'embedded-ipv4'],
];

function reasonFor(address, family) {
  for (const [addr, len, why] of family === 4 ? V4_BLOCKS : V6_BLOCKS) {
    const one = new net.BlockList();
    one.addSubnet(addr, len, family === 4 ? 'ipv4' : 'ipv6');
    if (one.check(address, family === 4 ? 'ipv4' : 'ipv6')) return why;
  }
  return null;
}

// An IPv6 form of an IPv4 address must get the IPv4 verdict.
function unmapV4(address) {
  const lower = address.toLowerCase();
  const dotted = lower.match(/^(?:::ffff:|::)(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted) return dotted[1];
  const hex = lower.match(/^(?:::ffff:|::)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hex) {
    const hi = parseInt(hex[1], 16);
    const lo = parseInt(hex[2], 16);
    return `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
  }
  return null;
}

/** Returns the refusal class of an IP address, or null when the address is allowed. */
function refuseAddress(address, { allowLoopback = false } = {}) {
  const family = net.isIP(address);
  if (!family) return 'invalid-address';
  const v4 = family === 6 ? unmapV4(address) : null;
  const target = v4 || address;
  const why = reasonFor(target, v4 ? 4 : family);
  if (why === 'loopback' && allowLoopback) return null;
  return why;
}

/** Returns the refusal class of a hostname, or null. Name checks only; DNS is checked apart. */
function refuseHostname(host) {
  const h = host.toLowerCase().replace(/\.$/, '');
  if (h === 'localhost' || h.endsWith('.localhost')) return 'loopback-name';
  if (h.endsWith('.local') || h.endsWith('.internal')) return 'internal-name';
  return null;
}

const defaultResolve = host => dns.promises.lookup(host, { all: true, verbatim: true });

// The OS lookup cannot be cancelled, so the caller stops waiting at the deadline.
function withinDeadline(promise, deadline) {
  let timer;
  const expire = new Promise(resolve => {
    timer = setTimeout(resolve, Math.max(deadline - Date.now(), 0), TIMED_OUT);
  });
  return Promise.race([promise, expire]).finally(() => clearTimeout(timer));
}

/** Checks a URL and resolves its host. Returns {refused} or {url, address, family}. */
async function vetUrl(raw, opts) {
  let url;
  try { url = new URL(raw); } catch { return { refused: 'invalid-url' }; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return { refused: 'scheme' };
  if (url.username || url.password) return { refused: 'credentials-in-url' };
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const nameWhy = net.isIP(host) ? null : refuseHostname(host);
  if (nameWhy) return { refused: nameWhy };

  let addrs;
  if (net.isIP(host)) {
    addrs = [{ address: host, family: net.isIP(host) }];
  } else {
    try { addrs = await withinDeadline(opts.resolve(host), opts.deadline); } catch { return { dead: 'dns-failure' }; }
    if (addrs === TIMED_OUT) return { dead: 'timeout' };
    if (!addrs || !addrs.length) return { dead: 'dns-failure' };
  }
  // Every address must pass: one bad record is enough to refuse the host.
  for (const a of addrs) {
    const why = refuseAddress(a.address, opts);
    if (why) return { refused: why };
  }
  return { url, address: addrs[0].address, family: net.isIP(addrs[0].address) };
}

function fetchOnce(vetted, remainingMs) {
  return new Promise(resolve => {
    const { url, address, family } = vetted;
    const lib = url.protocol === 'https:' ? https : http;
    let settled = false;
    let req;
    const finish = result => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (req) req.destroy();
      resolve(result);
    };
    const timer = setTimeout(() => finish({ error: 'timeout' }), Math.max(remainingMs, 1));
    try {
      req = lib.request({
        protocol: url.protocol, hostname: url.hostname.replace(/^\[|\]$/g, ''), port: url.port || undefined,
        path: url.pathname + url.search, method: 'GET', agent: false,
        headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,text/plain;q=0.9,*/*;q=0.5', 'Accept-Encoding': 'identity' },
        // The socket goes to the address that was checked, so DNS cannot change it later.
        lookup: (_h, o, cb) => (o && o.all ? cb(null, [{ address, family }]) : cb(null, address, family)),
      }, res => {
        const status = res.statusCode;
        if (status >= 300 && status < 400 && res.headers.location) {
          return finish({ status, location: res.headers.location });
        }
        const chunks = [];
        let size = 0;
        res.on('data', c => {
          size += c.length;
          chunks.push(c);
          if (size >= MAX_BODY_BYTES) finish({ status, body: Buffer.concat(chunks).subarray(0, MAX_BODY_BYTES).toString('utf8') });
        });
        res.on('end', () => finish({ status, body: Buffer.concat(chunks).toString('utf8') }));
        res.on('error', () => finish({ error: 'network' }));
      });
      req.on('error', () => finish({ error: 'network' }));
      req.end();
    } catch {
      finish({ error: 'network' });
    }
  });
}

const normalize = s => s.replace(/\s+/g, ' ').trim().toLowerCase();

function rawTextName(s, lt) {
  for (const name of ['script', 'style']) {
    if (s.startsWith(name, lt + 1) && !/\w/.test(s[lt + 1 + name.length] || '')) return name;
  }
  return null;
}

// Each indexOf either moves `i` past what it scanned or ends the loop, so the
// pass is linear. A backtracking pattern on hostile markup is quadratic.
function stripMarkup(html, deadline) {
  const s = html.slice(0, MAX_PARSE_CHARS).toLowerCase();
  const out = [];
  let i = 0;
  let steps = 0;
  while (i < s.length) {
    if ((steps++ & 4095) === 0 && Date.now() > deadline) return null;
    const lt = s.indexOf('<', i);
    if (lt === -1) { out.push(s.slice(i)); break; }
    out.push(s.slice(i, lt));
    if (s.startsWith('<!--', lt)) {
      const end = s.indexOf('-->', lt + 4);
      if (end === -1) break; // An unclosed comment hides the rest of the page.
      out.push(' ');
      i = end + 3;
      continue;
    }
    const gt = s.indexOf('>', lt + 1);
    if (gt === -1) { out.push(s.slice(lt)); break; } // No tag can close, so the rest is text.
    if (gt === lt + 1) { out.push('<'); i = lt + 1; continue; }
    out.push(' ');
    i = gt + 1;
    const name = rawTextName(s, lt);
    if (name) {
      const close = s.indexOf(`</${name}`, i);
      const closeEnd = close === -1 ? -1 : s.indexOf('>', close);
      if (closeEnd === -1) break; // An unclosed script hides the rest of the page, as in a browser.
      i = closeEnd + 1;
    }
  }
  return out.join('');
}

/** Returns the lowercased visible text, or null when the deadline passes during the parse. */
function visibleText(html, deadline = Infinity) {
  const text = stripMarkup(html, deadline);
  if (text === null) return null;
  return normalize(text
    .replace(/&nbsp;/gi, ' ').replace(/&quot;/gi, '"').replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&amp;/gi, '&'));
}

/**
 * Verifies one URL against one phrase.
 * opts: resolve(host) -> [{address, family}], allowLoopback (in-process tests only), timeoutMs.
 */
async function verifyUrl(rawUrl, phrase, opts = {}) {
  const deadline = Date.now() + (opts.timeoutMs || TIMEOUT_MS);
  const o = { resolve: opts.resolve || defaultResolve, allowLoopback: opts.allowLoopback === true, deadline };
  let current = String(rawUrl);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const vetted = await vetUrl(current, o);
    if (vetted.refused) return { url: rawUrl, verdict: 'REFUSED', reason: vetted.refused };
    if (vetted.dead) return { url: rawUrl, verdict: 'DEAD', reason: vetted.dead };
    const r = await fetchOnce(vetted, deadline - Date.now());
    if (r.error) return { url: rawUrl, verdict: 'DEAD', reason: r.error };
    if (r.location) {
      try { current = new URL(r.location, vetted.url).href; } catch { return { url: rawUrl, verdict: 'DEAD', reason: 'bad-redirect' }; }
      continue;
    }
    if (r.status >= 400) return { url: rawUrl, verdict: 'DEAD', status: r.status };
    const want = normalize(String(phrase || ''));
    const text = visibleText(r.body, deadline);
    if (text === null) return { url: rawUrl, verdict: 'DEAD', reason: 'timeout' };
    const found = want !== '' && text.includes(want);
    return { url: rawUrl, verdict: found ? 'SUPPORTED' : 'UNSUPPORTED', status: r.status };
  }
  return { url: rawUrl, verdict: 'DEAD', reason: 'too-many-redirects' };
}

function parseLines(text) {
  const items = [];
  for (const [i, line] of text.split('\n').entries()) {
    if (!line.trim()) continue;
    let row;
    try { row = JSON.parse(line); } catch { throw new Error(`line ${i + 1}: invalid JSON`); }
    if (!row || typeof row.url !== 'string') throw new Error(`line ${i + 1}: "url" must be a string`);
    items.push(row);
  }
  return items;
}

// Reads at most one byte over the cap, so a large input cannot fill memory.
function readInput(file) {
  const fd = file ? fs.openSync(file, 'r') : 0;
  try {
    const buf = Buffer.alloc(MAX_INPUT_BYTES + 1);
    let len = 0;
    while (len < buf.length) {
      const n = fs.readSync(fd, buf, len, buf.length - len, null);
      if (n === 0) break;
      len += n;
    }
    if (len > MAX_INPUT_BYTES) throw new Error(`input is larger than ${MAX_INPUT_BYTES} bytes`);
    return buf.subarray(0, len).toString('utf8');
  } finally {
    if (file) fs.closeSync(fd);
  }
}

/**
 * Runs the CLI. opts: allowLoopback (in-process tests only), write(line).
 * The CLI entry passes no opts, so no flag or environment variable opens loopback.
 */
async function main(argv, opts = {}) {
  const write = opts.write || (line => process.stdout.write(line));
  let items;
  try {
    items = parseLines(readInput(argv[0]));
  } catch (err) {
    process.stderr.write(`verify-urls: ${err.message}\n`);
    return 2;
  }
  let allSupported = true;
  for (const item of items.slice(0, MAX_ROWS)) {
    const result = await verifyUrl(item.url, item.phrase, { allowLoopback: opts.allowLoopback === true });
    if (result.verdict !== 'SUPPORTED') allSupported = false;
    write(`${JSON.stringify(result)}\n`);
  }
  if (items.length > MAX_ROWS) {
    allSupported = false;
    write(`${JSON.stringify({ verdict: 'SKIPPED', reason: 'row-limit', skipped: items.length - MAX_ROWS, limit: MAX_ROWS })}\n`);
  }
  return allSupported ? 0 : 1;
}

if (require.main === module) {
  main(process.argv.slice(2)).then(code => { process.exitCode = code; }, err => {
    process.stderr.write(`verify-urls: ${err.message}\n`);
    process.exitCode = 2;
  });
}

module.exports = { MAX_INPUT_BYTES, MAX_ROWS, main, refuseAddress, refuseHostname, verifyUrl, visibleText };

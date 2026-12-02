#!/usr/bin/env node
/**
 * verify-urls.test.js — verdicts, SSRF refusals, redirect checks, exit codes.
 * No network: a local server on an ephemeral port, and an injected resolver.
 */

const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const TOOL = path.resolve(__dirname, '..', '..', 'tools', 'verify-urls.js');
const { MAX_INPUT_BYTES, MAX_ROWS, main, refuseAddress, refuseHostname, verifyUrl, visibleText } = require(TOOL);

const TWO_MB = 2 * 1024 * 1024;
// Bodies that made the old backtracking patterns quadratic.
const HOSTILE = {
  lt: '<'.repeat(TWO_MB),
  comment: '<!--'.repeat(TWO_MB / 4),
  script: '<script>'.repeat(TWO_MB / 8),
  'open-tag': '<a'.repeat(TWO_MB / 2),
  tags: '<a>'.repeat(Math.floor(TWO_MB / 3)),
};
// Linear parse of 2 MB takes milliseconds; the old parse took minutes.
const PARSE_BOUND_MS = 1000;

let seen = [];
const server = http.createServer((req, res) => {
  seen.push(req.headers);
  const u = req.url;
  if (u === '/page') {
    res.setHeader('content-type', 'text/html');
    res.end('<html><script>var x="hidden phrase"</script><!-- comment phrase --><p>The  Quick\n<b>Brown</b> Fox</p></html>');
  } else if (u === '/missing') {
    res.statusCode = 404; res.end('The quick brown fox');
  } else if (u === '/to-page') {
    res.statusCode = 302; res.setHeader('location', '/page'); res.end();
  } else if (u === '/to-private') {
    res.statusCode = 302; res.setHeader('location', 'http://10.0.0.5/secret'); res.end();
  } else if (u === '/to-metadata') {
    res.statusCode = 301; res.setHeader('location', 'http://169.254.169.254/latest/meta-data'); res.end();
  } else if (u === '/loop') {
    res.statusCode = 302; res.setHeader('location', '/loop'); res.end();
  } else if (u === '/big') {
    res.write('x'.repeat(2 * 1024 * 1024 + 10));
    res.end(' late phrase');
  } else if (u.startsWith('/hostile/')) {
    res.end(HOSTILE[u.slice('/hostile/'.length)]);
  } else if (u === '/hang') {
    res.write('start'); // never ends: only the timeout can finish this request
  } else {
    res.statusCode = 500; res.end();
  }
});

const LOOP = { allowLoopback: true };
const refusedBy = async (url, opts) => verifyUrl(url, 'x', opts || {});

async function run() {
  let r;
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;

  // Address classes: every class has a direct unit test.
  const cases = {
    loopback: ['127.0.0.1', '127.255.0.9', '::1', '::ffff:127.0.0.1', '::ffff:7f00:1'],
    private: ['10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '::ffff:10.0.0.1'],
    'link-local': ['169.254.169.254', 'fe80::1'],
    'unique-local': ['fc00::1', 'fd00:ec2::254'],
    unspecified: ['0.0.0.0', '::'],
    metadata: ['168.63.129.16', '::ffff:168.63.129.16'],
  };
  for (const [cls, list] of Object.entries(cases)) {
    for (const a of list) assert.strictEqual(refuseAddress(a), cls, `${a} should be ${cls}`);
  }
  for (const a of ['8.8.8.8', '172.32.0.1', '2606:4700::1111', '168.63.129.15', '168.63.129.17']) assert.strictEqual(refuseAddress(a), null, a);
  assert.strictEqual(refuseAddress('127.0.0.1', LOOP), null, 'switch allows loopback');
  assert.strictEqual(refuseAddress('10.0.0.1', LOOP), 'private', 'switch allows loopback only');
  assert.strictEqual(refuseAddress('169.254.169.254', LOOP), 'link-local');
  assert.strictEqual(refuseAddress('not-an-ip'), 'invalid-address');

  for (const h of ['localhost', 'a.localhost', 'printer.local', 'db.internal', 'DB.Internal.']) {
    assert.ok(refuseHostname(h), `${h} should be refused`);
  }
  assert.strictEqual(refuseHostname('example.com'), null);

  // Refusals at the URL level, loopback switch OFF.
  for (const u of ['http://127.0.0.1/', 'http://10.0.0.1/', 'http://169.254.169.254/', 'http://[::1]/',
    'http://[fd00::1]/', 'http://0.0.0.0/', 'http://[::ffff:127.0.0.1]/', 'http://2130706433/', 'http://localhost/',
    'http://host.local/', 'http://svc.internal/']) {
    const r = await refusedBy(u, { allowLoopback: false });
    assert.strictEqual(r.verdict, 'REFUSED', `${u} -> ${JSON.stringify(r)}`);
  }
  for (const u of ['file:///etc/passwd', 'ftp://example.com/', 'gopher://example.com/', 'javascript:alert(1)', 'not a url']) {
    assert.strictEqual((await refusedBy(u)).verdict, 'REFUSED', u);
  }
  assert.strictEqual((await refusedBy('http://user:pw@example.com/')).reason, 'credentials-in-url');

  // Resolved address is checked, not only the name.
  const resolveTo = address => async () => [{ address, family: address.includes(':') ? 6 : 4 }];
  assert.strictEqual((await refusedBy('http://a.example/', { resolve: resolveTo('10.0.0.5') })).verdict, 'REFUSED');
  assert.strictEqual((await refusedBy('http://a.example/', { resolve: resolveTo('::1') })).verdict, 'REFUSED');
  const mixed = async () => [{ address: '8.8.8.8', family: 4 }, { address: '192.168.0.1', family: 4 }];
  assert.strictEqual((await refusedBy('http://a.example/', { resolve: mixed })).verdict, 'REFUSED', 'one bad record refuses');
  const failing = async () => { throw new Error('ENOTFOUND'); };
  assert.strictEqual((await refusedBy('http://a.example/', { resolve: failing })).verdict, 'DEAD');
  // A resolver that never answers must not outlive the deadline.
  let t0 = Date.now();
  r = await refusedBy('http://a.example/', { resolve: () => new Promise(() => {}), timeoutMs: 100 });
  assert.deepStrictEqual([r.verdict, r.reason], ['DEAD', 'timeout'], 'DNS is inside the deadline');
  assert.ok(Date.now() - t0 < PARSE_BOUND_MS, `DNS wait ${Date.now() - t0} ms`);

  // Markup parse: linear on hostile bodies, and inside the deadline.
  for (const [name, body] of Object.entries(HOSTILE)) {
    t0 = Date.now();
    visibleText(body);
    const ms = Date.now() - t0;
    assert.ok(ms < PARSE_BOUND_MS, `visibleText on 2 MB ${name} body took ${ms} ms`);
  }
  assert.strictEqual(visibleText(HOSTILE.tags, Date.now() - 1), null, 'parse stops at the deadline');
  assert.strictEqual(visibleText('a <b>c</b> &amp; d<e'), 'a c & d<e');
  assert.strictEqual(visibleText('x<script>hidden'), 'x', 'unclosed script hides the rest');
  assert.strictEqual(visibleText('x<!-- hidden'), 'x', 'unclosed comment hides the rest');

  // Fetch cases against the local server.
  for (const name of Object.keys(HOSTILE)) {
    t0 = Date.now();
    r = await verifyUrl(`${base}/hostile/${name}`, 'phrase', { allowLoopback: true, timeoutMs: 5000 });
    const ms = Date.now() - t0;
    assert.strictEqual(r.verdict, 'UNSUPPORTED', `hostile ${name}: ${JSON.stringify(r)}`);
    assert.ok(ms < PARSE_BOUND_MS, `verifyUrl on 2 MB ${name} body took ${ms} ms`);
  }

  const viaName = async () => [{ address: '127.0.0.1', family: 4 }];
  const port = server.address().port;
  r = await verifyUrl(`${base}/page`, 'quick brown fox', LOOP);
  assert.strictEqual(r.verdict, 'SUPPORTED');
  r = await verifyUrl(`http://site.example:${port}/page`, 'QUICK   brown fox', { ...LOOP, resolve: viaName });
  assert.strictEqual(r.verdict, 'SUPPORTED', 'connects through the resolved address');
  assert.strictEqual((await verifyUrl(`${base}/page`, 'absent words', LOOP)).verdict, 'UNSUPPORTED');
  assert.strictEqual((await verifyUrl(`${base}/page`, 'hidden phrase', LOOP)).verdict, 'UNSUPPORTED', 'script text is not visible');
  assert.strictEqual((await verifyUrl(`${base}/page`, 'comment phrase', LOOP)).verdict, 'UNSUPPORTED', 'comment text is not visible');
  assert.strictEqual((await verifyUrl(`${base}/page`, '', LOOP)).verdict, 'UNSUPPORTED', 'empty phrase never supports');
  r = await verifyUrl(`${base}/missing`, 'quick brown fox', LOOP);
  assert.deepStrictEqual([r.verdict, r.status], ['DEAD', 404]);
  assert.strictEqual((await verifyUrl(`${base}/to-page`, 'quick brown fox', LOOP)).verdict, 'SUPPORTED', 'safe redirect is followed');
  assert.strictEqual((await verifyUrl(`${base}/to-private`, 'x', LOOP)).verdict, 'REFUSED', 'redirect to private IP');
  assert.strictEqual((await verifyUrl(`${base}/to-metadata`, 'x', LOOP)).verdict, 'REFUSED', 'redirect to metadata IP');
  r = await verifyUrl(`${base}/loop`, 'x', LOOP);
  assert.deepStrictEqual([r.verdict, r.reason], ['DEAD', 'too-many-redirects']);
  assert.strictEqual((await verifyUrl(`${base}/big`, 'late phrase', LOOP)).verdict, 'UNSUPPORTED', 'body is capped');
  r = await verifyUrl(`${base}/hang`, 'x', { ...LOOP, timeoutMs: 200 });
  assert.deepStrictEqual([r.verdict, r.reason], ['DEAD', 'timeout']);
  // A port that was just free: a fixed port such as 1 can have a listener on some hosts.
  const closedPort = await new Promise(resolve => {
    const probe = http.createServer();
    probe.listen(0, '127.0.0.1', () => { const p = probe.address().port; probe.close(() => resolve(p)); });
  });
  r = await verifyUrl(`http://127.0.0.1:${closedPort}/`, 'x', LOOP);
  assert.strictEqual(r.verdict, 'DEAD', 'connection refused');

  // Request headers: generic agent, nothing personal.
  seen = [];
  await verifyUrl(`${base}/page`, 'x', LOOP);
  const h = seen[0];
  assert.strictEqual(h['user-agent'], 'url-verifier/1.0');
  for (const k of ['cookie', 'authorization', 'referer']) assert.ok(!(k in h), `${k} must not be sent`);

  // CLI: exit codes. main() runs in-process, because only an in-process option opens loopback.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-verify-urls-'));
  const runMain = async (lines, opts) => {
    const file = path.join(dir, 'in.jsonl');
    fs.writeFileSync(file, lines);
    let out = '';
    const code = await main([file], { ...opts, write: line => { out += line; } });
    return { code, rows: out.trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) };
  };
  const row = (url, phrase) => `${JSON.stringify({ url, phrase })}\n`;
  let c = await runMain(row(`${base}/page`, 'quick brown fox'), LOOP);
  assert.strictEqual(c.code, 0);
  assert.strictEqual(c.rows[0].verdict, 'SUPPORTED');
  c = await runMain(row(`${base}/page`, 'nope'), LOOP);
  assert.strictEqual(c.code, 1);
  c = await runMain(row(`${base}/page`, 'brown'));
  assert.deepStrictEqual([c.code, c.rows[0].verdict], [1, 'REFUSED'], 'main without the option refuses loopback');

  // Row cap: the overflow is reported, not dropped in silence. Invalid URLs open no socket.
  c = await runMain(row('not a url', 'x').repeat(MAX_ROWS + 3));
  assert.strictEqual(c.code, 1);
  assert.strictEqual(c.rows.length, MAX_ROWS + 1);
  assert.deepStrictEqual(c.rows[MAX_ROWS], { verdict: 'SKIPPED', reason: 'row-limit', skipped: 3, limit: MAX_ROWS });
  // Input cap: a large input does not run.
  c = await runMain(`${row('not a url', 'x')}${' '.repeat(MAX_INPUT_BYTES)}\n`);
  assert.deepStrictEqual([c.code, c.rows.length], [2, 0], 'input over the cap = could not run');

  // Spawned CLI: stdin, file argument, exit 2 cases, and no environment switch.
  const cli = (args, input, env) => new Promise(resolve => {
    const child = require('child_process').spawn(process.execPath, [TOOL, ...args], { env: { ...process.env, HOME: dir, CLAUDE_PROJECT_DIR: dir, ...env } });
    let out = '';
    child.stdout.on('data', d => { out += d; });
    child.on('close', code => resolve({ code, out }));
    child.stdin.end(input || '');
  });
  c = await cli([], 'not json\n');
  assert.strictEqual(c.code, 2, 'bad input = could not run');
  c = await cli([path.join(dir, 'missing.jsonl')]);
  assert.strictEqual(c.code, 2, 'unreadable file = could not run');
  // The old environment switch must not open loopback.
  c = await cli([], row(`${base}/page`, 'brown'), { FORGEBEE_VERIFY_URLS_ALLOW_LOOPBACK: '1' });
  assert.deepStrictEqual([c.code, JSON.parse(c.out).verdict], [1, 'REFUSED'], 'environment cannot open loopback');
  fs.writeFileSync(path.join(dir, 'cli.jsonl'), row(`${base}/page`, 'brown'));
  c = await cli([path.join(dir, 'cli.jsonl')]);
  assert.deepStrictEqual([c.code, JSON.parse(c.out).verdict], [1, 'REFUSED'], 'file argument runs, loopback refused');
  fs.rmSync(dir, { recursive: true, force: true });
}

run().then(() => { server.close(); console.log('verify-urls: all checks passed'); },
  err => { server.close(); console.error(err); process.exit(1); });

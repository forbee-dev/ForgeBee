#!/usr/bin/env node
/**
 * skill-activator.test.js — per-prompt routing: prefixed names, no generic-word
 * noise, stack routing, and short follow-ups keep the last strong routing.
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const HOOK = path.join(ROOT, 'hooks', 'scripts', 'skill-activator.js');
const SCRATCH = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'fb-activator-')));

function route(prompt, session = 's1', project = SCRATCH) {
  const r = spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify({ session_id: session, prompt }),
    cwd: project,
    env: { ...process.env, HOME: SCRATCH, CLAUDE_PLUGIN_ROOT: ROOT, CLAUDE_PROJECT_DIR: project },
    encoding: 'utf8',
    timeout: 10000,
  });
  if (!r.stdout) return '';
  return JSON.parse(r.stdout).hookSpecificOutput.additionalContext;
}
const names = ctx => (ctx.match(/\*\*\/?forgebee:[\w-]+\*\*/g) || []).map(s => s.replace(/\*|\//g, ''));

let passed = 0;
let failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log(`  ok - ${name}`); } catch (e) { failed++; console.log(`  not ok - ${name}\n    ${e.message}`); }
}

try {
  test('routes a WordPress security prompt to prefixed surfaces, at most 3', () => {
    const n = names(route('audit the wordpress plugin for nonce and sanitization issues'));
    assert.ok(n.includes('forgebee:wordpress-security'), n.join());
    assert.ok(n.length <= 3, n.join());
  });
  test('never prints a bare surface name', () => {
    const ctx = route('run a security review before I push');
    assert.ok(!/\*\*\/?(?!forgebee:)[\w-]+\*\* (agent|skill)/.test(ctx) && !/run \*\*\/(?!forgebee:)/.test(ctx), ctx);
  });
  test('generic words alone do not route ("contents", "hook", "session")', () => {
    assert.deepStrictEqual(names(route('full review of contents of agents, skills and commands', 'g1')), []);
    assert.deepStrictEqual(names(route('check the session-save hook for parallel sessions', 'g2')), []);
  });
  test('a longer prompt with no match is a new topic, not a follow-up', () => {
    route('set up RLS policies in supabase', 'n1');
    assert.ok(!route('check the session-save hook for parallel sessions', 'n1').includes('Follow-up'));
  });
  test('short follow-up carries the last strong routing for the same session', () => {
    route('research the docs and GitHub issues of this library API', 'f1');
    const ctx = route('yes, do it', 'f1');
    assert.ok(ctx.includes('Follow-up') && ctx.includes('forgebee:deep-researcher'), ctx);
    const file = path.join(ROOT, 'agents', 'deep-researcher.md');
    assert.ok(ctx.includes(`**forgebee:deep-researcher** agent: read ${file} and do the work, or dispatch it`), 'plugin agent hint lacks the choice or the path');
  });
  test('a project agent keeps its bare name and shows its file', () => {
    const project = path.join(SCRATCH, 'own');
    fs.mkdirSync(path.join(project, '.claude', 'agents'), { recursive: true });
    fs.writeFileSync(path.join(project, '.claude', 'agents', 'zebrafish-keeper.md'),
      '---\nname: zebrafish-keeper\ndescription: Use when feeding zebrafish in an aquarium.\n---\n');
    const ctx = route('the zebrafish keeper should plan the aquarium feeding', 'own', project);
    assert.ok(ctx.includes('**zebrafish-keeper** agent: read ~/own/.claude/agents/zebrafish-keeper.md and do the work, or dispatch it'), ctx);
    assert.ok(!ctx.includes('forgebee:zebrafish-keeper'), ctx);
  });
  test('follow-up does not leak across sessions', () => {
    assert.ok(!route('yes, do it', 'other').includes('Follow-up'));
  });
  test('build, debug, refactor, and TDD prompts get no intent banner', () => {
    for (const [session, prompt] of [
      ['b1', 'implement the export button from this ticket'],
      ['b2', 'debug why the checkout total is wrong'],
      ['b3', 'refactor the payments module'],
    ]) {
      assert.strictEqual(route(prompt, session), '', prompt);
    }
    const tdd = route('write tests before you add the tax rule, tdd', 'b4');
    assert.ok(names(tdd).includes('forgebee:tdd-enforcer'), tdd);
    assert.ok(!tdd.includes('TDD mode available') && !tdd.includes('state your route'), tdd);
  });
  test('main-thread agents are never suggested', () => {
    const n = names(route('orchestrator direct mode for the orchestrator'));
    assert.ok(!n.includes('forgebee:orchestrator') && !n.includes('forgebee:direct'), n.join());
  });
  // Labeled rows from docs/planning/specs/2026-12-18-lean-surface.md. Expected values
  // are the labels, not a run. URLs are example.com placeholders.
  const PA = 'this just came out please have a look and check if we are aligned let me know what we can improve in our system according to the best practices https://example.com/blog/rethinking-claude-code-best-practices/';
  const PB = 'if you only checked half article i want you to check it all that is the point of it';
  const PC = "the other day we did a test for a job and it was a mess, we got this feedback some things there are pretty basic that should not have happened, not saying is your fault i'm the responsible here but thinks like those should not happen, is there anything we can improve in the system to prevent this of happeing again? https://example.com/issues/1";
  const PD = 'in parallel this 2 posts they have multiple images https://example.com/status/1/photo/1 https://example.com/status/2/photo/1 are we aligned?';
  test('lone name tokens and loose words show no hint or banner (rows a-d)', () => {
    assert.deepStrictEqual(names(route(PA, 'ra')), [], 'row a');
    const b = route(PB, 'rb');
    assert.deepStrictEqual(names(b), [], 'row b');
    assert.ok(!b.includes('intent detected'), 'row b banner');
    assert.deepStrictEqual(names(route(PC, 'rc')), [], 'row c');
    assert.deepStrictEqual(names(route(PD, 'rd')), [], 'row d');
  });
  test('a new-topic prompt clears the carried routing (row e)', () => {
    route('set up RLS policies in supabase', 're');
    route(PA, 're');
    assert.ok(!route('ok go', 're').includes('Follow-up'));
  });
  test('a lone name token is never stored, so it never carries (row f)', () => {
    route(PD, 'rf');
    const ctx = route('yap continue', 'rf');
    assert.ok(!ctx.includes('Follow-up') && names(ctx).length === 0, ctx);
  });
  test('an acronym alone makes a surface strong (g5)', () => {
    const n = names(route('are we covered for OWASP before launch', 'g5'));
    assert.ok(n.includes('forgebee:security-auditor'), `g5 ${n.join()}`);
  });
  test('an uppercase file name in a description is not an acronym', () => {
    assert.ok(!names(route('ask claude to summarize this file', 'fn1')).includes('forgebee:forgebee-setup'), 'CLAUDE.md');
  });
  test('lowercase red does not route to tdd-enforcer (g6)', () => {
    assert.ok(!names(route('the tests are red after my change', 'g6')).includes('forgebee:tdd-enforcer'), 'g6');
  });
  test('positive controls still route (rows g1-g3)', () => {
    assert.ok(names(route('set up RLS policies in supabase', 'g3a')).includes('forgebee:supabase-specialist'), 'g1');
    const sec = names(route('run a security review before I push', 'g3b'));
    assert.ok(['review-security', 'security-auditor', 'wordpress-security', 'security'].some(x => sec.includes(`forgebee:${x}`)), `g2 ${sec.join()}`);
    assert.ok(names(route('build a WordPress plugin REST endpoint', 'g3c')).includes('forgebee:wordpress-backend'), 'g3');
  });
  test('an agent and a skill with one name show the skill once', () => {
    // The agent description scores higher on this prompt; the skill must still be the hint.
    const ctx = route('build the ACF field groups with JSON sync, field keys and meta storage', 'same');
    assert.ok(ctx.includes('use the **forgebee:wordpress-backend** skill'), ctx);
    assert.strictEqual(names(ctx).filter(n => n === 'forgebee:wordpress-backend').length, 1, ctx);
    for (const [name, prompt] of [
      ['nextjs-frontend', 'Add a Next.js App Router page with a Server Action'],
      ['supabase-specialist', 'set up RLS policies in supabase'],
      ['wordpress-security', 'audit the WordPress plugin for nonce verification and escaping'],
      ['wordpress-seo', 'configure Yoast sitemap and schema for WordPress'],
      ['wordpress-content', 'write a Gutenberg block pattern in WordPress'],
      ['woocommerce-cro', 'optimize the WooCommerce checkout conversion'],
      ['nextjs-seo', 'add sitemap.ts and OG image with the Metadata API in Next.js'],
      ['nextjs-content', 'write an MDX post with Velite in Next.js'],
      ['saas-cro', 'improve the SaaS pricing page signup conversion'],
      ['flutter-expert', 'the flutter app crashes on startup'],
      ['ios-expert', 'build a SwiftUI screen in Xcode'],
      ['n8n-builder', 'create an n8n webhook workflow'],
      ['llm-app-engineer', 'add a langgraph agent with tool calling'],
    ]) {
      const hint = route(prompt, `same-${name}`);
      assert.ok(hint.includes(`use the **forgebee:${name}** skill`), hint);
      assert.strictEqual(names(hint).filter(n => n === `forgebee:${name}`).length, 1, hint);
    }
  });
  test('an own surface with a ForgeBee name replaces the plugin one in the hint', () => {
    const project = path.join(SCRATCH, 'same-name');
    const home = path.join(SCRATCH, '.claude');
    const put = (root, rel, name, description) => {
      const file = path.join(root, rel);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, `---\nname: ${name}\ndescription: ${description}\n---\n`);
      return file;
    };
    const own = path.join(project, '.claude');
    const userFiles = [];
    try {
      put(own, 'agents/supabase-specialist.md', 'supabase-specialist', 'Project database rules.');
      userFiles.push(put(home, 'agents/supabase-specialist.md', 'supabase-specialist', 'User database rules.'));
      const agent = route('set up RLS policies in supabase', 'sn1', project);
      assert.ok(agent.includes('**supabase-specialist** agent: read ~/same-name/.claude/agents/supabase-specialist.md') && agent.includes('Project database rules.'), agent);
      assert.ok(!agent.includes('forgebee:supabase-specialist') && !agent.includes('User database rules.'), agent);

      // Claude Code runs the user's skill, not the project's, when both have one name.
      put(own, 'skills/wordpress-backend/SKILL.md', 'wordpress-backend', 'Project plugin rules.');
      userFiles.push(put(home, 'skills/wordpress-backend/SKILL.md', 'wordpress-backend', 'User plugin rules.'));
      fs.rmSync(path.join(own, 'session-cache'), { recursive: true, force: true });
      const skill = route('build a WordPress plugin REST endpoint', 'sn2', project);
      assert.ok(skill.includes('use the **wordpress-backend** skill — User plugin rules.'), skill);
      assert.ok(!skill.includes('forgebee:wordpress-backend') && !skill.includes('Project plugin rules.'), skill);

      put(own, 'commands/security.md', 'security', 'Project security audit of OWASP risks.');
      fs.rmSync(path.join(own, 'session-cache'), { recursive: true, force: true });
      const command = route('run an OWASP security audit', 'sn3', project);
      assert.ok(command.includes('run **/security** — Project security audit') && !command.includes('**/forgebee:security**'), command);
    } finally {
      userFiles.forEach(f => fs.rmSync(f));
    }
  });
  // Labeled rows: the strict rule plus curated triggers (user decision, 2026-12-18).
  test('curated triggers route alone (rows h1-h3)', () => {
    for (const [row, prompt, want] of [
      ['h1', 'the flutter app crashes on startup', 'forgebee:flutter-expert'],
      ['h2', 'check the accessibility of the header menu', 'forgebee:review-accessibility'],
      // The last trigger sits before "-->" in the comment.
      ['h3', 'open the project in xcode and fix signing', 'forgebee:ios-expert'],
    ]) {
      const n = names(route(prompt, row));
      assert.ok(n.includes(want), `${row} ${n.join()}`);
    }
  });
  test('an everyday word that names one surface gives no hint (rows i1-i5)', () => {
    for (const [row, prompt] of [
      ['i1', 'the payment field shows NaN'],
      ['i2', 'the brand logo is blurry'],
      ['i3', 'add the release date to the product card'],
      ['i4', 'send an email to the team'],
      ['i5', 'launch the dev server'],
    ]) {
      assert.deepStrictEqual(names(route(prompt, row)), [], row);
    }
  });
  test('a trigger matches whole words only (row i7)', () => {
    assert.ok(!names(route('update the dartboard image', 'i7')).includes('forgebee:flutter-expert'), 'i7');
  });
  test('a prompt with no hint leaves nothing to carry (row i6)', () => {
    route('send an email to the team', 'i6');
    assert.ok(!route('ok go', 'i6').includes('Follow-up'));
  });
} finally {
  fs.rmSync(SCRATCH, { recursive: true, force: true });
}

console.log(`skill-activator: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

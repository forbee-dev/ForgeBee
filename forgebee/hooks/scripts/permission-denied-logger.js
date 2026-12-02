#!/usr/bin/env node
/**
 * permission-denied-logger.js — Logs auto-mode classifier denials to audit trail
 * Only fires in auto permission mode when Claude's AI safety classifier blocks an action.
 * Useful for understanding what the classifier catches and tuning autoMode rules.
 */

const { readStdinJson, log, redactForPrompt, hookGuard, hookFailed } = require('./_common.js');

hookGuard('permission-denied-logger', { every: true });
const { spawnSync } = require('child_process');
const path = require('path');

async function main() {
  const input = await readStdinJson();
  if (!input) process.exit(0);

  const toolName = input.tool_name || 'unknown';
  const command = input.tool_input?.command || '';
  // The documented field is `reason`; `denial_reason` stays for older callers.
  const reason = input.reason || input.denial_reason || 'classifier denied';

  // Log to audit trail via the existing audit-trail.js
  const auditPayload = JSON.stringify({
    event_type: 'permission_denied',
    tool_name: toolName,
    tool_use_id: input.tool_use_id || '',
    // redact before truncating: a cut secret would no longer match its pattern
    command: redactForPrompt(command).substring(0, 200),
    denial_reason: reason,
    session_id: input.session_id || 'unknown',
  });

  try {
    const scriptDir = path.dirname(process.argv[1]);
    const auditScript = path.join(scriptDir, 'audit-trail.js');
    // Pass the payload via stdin — never through a shell. Interpolating untrusted
    // command text into `echo '...' | node` was a command-injection vector
    // (POSIX single-quote escaping with \\' does not actually escape the quote).
    spawnSync('node', [auditScript], {
      input: auditPayload,
      timeout: 5000,
      stdio: ['pipe', 'pipe', 'ignore'],
    });
  } catch (e) {
    log(`Failed to log denial to audit trail: ${e.message}`);
  }

  process.exit(0);
}

main().catch((e) => {
  hookFailed('permission-denied-logger', e);
  process.exit(0);
});

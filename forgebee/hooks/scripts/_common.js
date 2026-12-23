/**
 * ForgeBee Common Utilities
 * Shared Node.js utility module for ForgeBee hooks
 * Replaces _common.sh bootstrap logic and incorporates ECC utils patterns
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execSync } = require('child_process');

// ============================================================================
// PLATFORM DETECTION
// ============================================================================

const isWindows = process.platform === 'win32';
const isMacOS = process.platform === 'darwin';
const isLinux = process.platform === 'linux';

// ============================================================================
// DIRECTORY RESOLUTION
// ============================================================================

/**
 * Resolves PROJECT_DIR from CLAUDE_PROJECT_DIR env var (default ".")
 * @returns {string} Absolute path to project directory
 */
function getProjectDir() {
  const projectDir = process.env.CLAUDE_PROJECT_DIR || '.';
  return path.resolve(projectDir);
}

/**
 * Resolves PLUGIN_ROOT from CLAUDE_PLUGIN_ROOT env var
 * @returns {string|null} Absolute path to plugin root, or null if not set
 */
function getPluginRoot() {
  const pluginRoot = process.env.CLAUDE_PLUGIN_ROOT;
  return pluginRoot ? path.resolve(pluginRoot) : null;
}

/**
 * Returns the ForgeBee root (plugin root if available, else project dir)
 * @returns {string} Absolute path to ForgeBee root
 */
function findForgebeeRoot() {
  const pluginRoot = getPluginRoot();
  return pluginRoot || getProjectDir();
}

/**
 * Caps lines that go to the model. A last line counts what is missing, so a cut list never looks complete.
 * @param {string[]} lines
 * @param {number} max
 * @returns {string[]}
 */
function capLines(lines, max) {
  const hidden = lines.slice(max).filter(l => l.trim()).length;
  return hidden ? [...lines.slice(0, max), `… ${hidden} more`] : lines.slice(0, max);
}

/**
 * Finds the commands directory, checking plugin then project
 * @returns {string} Absolute path to commands directory
 */
function findCommandsDir() {
  const pluginRoot = getPluginRoot();
  const projectDir = getProjectDir();

  const pluginCommandsDir = pluginRoot ? path.join(pluginRoot, 'commands') : null;
  const projectCommandsDir = path.join(projectDir, '.claude', 'commands');

  if (pluginCommandsDir && fs.existsSync(pluginCommandsDir)) {
    return pluginCommandsDir;
  }
  return projectCommandsDir;
}

/**
 * Returns array of all valid skill directories (plugin, project, global, legacy)
 * @returns {string[]} Array of valid skill directory paths
 */
function findSkillsDirs() {
  const dirs = [];
  const pluginRoot = getPluginRoot();
  const projectDir = getProjectDir();

  // Plugin skills
  if (pluginRoot) {
    const pluginSkills = path.join(pluginRoot, 'skills');
    if (fs.existsSync(pluginSkills)) {
      dirs.push(pluginSkills);
    }
  }

  // Project skills
  const projectSkills = path.join(projectDir, '.claude', 'skills');
  if (fs.existsSync(projectSkills)) {
    dirs.push(projectSkills);
  }

  // Global skills (if in home directory)
  const homeDir = os.homedir();
  const globalSkills = path.join(homeDir, '.claude', 'skills');
  if (fs.existsSync(globalSkills)) {
    dirs.push(globalSkills);
  }

  // Legacy skills (current directory)
  if (fs.existsSync('./skills')) {
    dirs.push(path.resolve('./skills'));
  }

  return dirs;
}

/**
 * Returns array of all valid agent directories (plugin, project, global, legacy)
 * Agents are flat `<name>.md` files, unlike skills which are `<name>/SKILL.md`.
 * @returns {string[]} Array of valid agent directory paths
 */
function findAgentsDirs() {
  const dirs = [];
  const pluginRoot = getPluginRoot();
  const projectDir = getProjectDir();

  // Plugin agents
  if (pluginRoot) {
    const pluginAgents = path.join(pluginRoot, 'agents');
    if (fs.existsSync(pluginAgents)) {
      dirs.push(pluginAgents);
    }
  }

  // Project agents
  const projectAgents = path.join(projectDir, '.claude', 'agents');
  if (fs.existsSync(projectAgents)) {
    dirs.push(projectAgents);
  }

  // Global agents (if in home directory)
  const homeDir = os.homedir();
  const globalAgents = path.join(homeDir, '.claude', 'agents');
  if (fs.existsSync(globalAgents)) {
    dirs.push(globalAgents);
  }

  // Legacy agents (current directory)
  if (fs.existsSync('./agents')) {
    dirs.push(path.resolve('./agents'));
  }

  return dirs;
}

/**
 * Reads the SessionStart triage cache and returns the stacks this project uses.
 * Shared by load-index.js (which stack section to pin) and skill-activator.js
 * (which surfaces to boost). Returns [] when no triage has run yet.
 * @returns {string[]} Subset of ['wordpress', 'nextjs', 'supabase', 'llm']
 */
function detectProjectStacks() {
  const cacheFile = path.join(
    getProjectDir(),
    '.claude',
    'session-cache',
    'project-triage.json'
  );

  try {
    const triage = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    const stacks = [];

    if ((triage.wordpress?.type || 'none') !== 'none') {
      stacks.push('wordpress');
    }
    if (/next/i.test(triage.node?.framework || '')) {
      stacks.push('nextjs');
    }
    if (triage.supabase?.detected === true || triage.supabase?.detected === 'true') {
      stacks.push('supabase');
    }
    if (triage.llm?.detected === true) {
      stacks.push('llm');
    }

    return stacks;
  } catch (e) {
    return [];
  }
}

/**
 * Initializes project directory structure
 * Creates: .claude/sessions, .claude/session-cache, .claude/learnings
 * No docs/ dirs: Stop and PreCompact hooks call this in every project, every turn.
 */
function initializeProjectDirs() {
  const projectDir = getProjectDir();

  const dirsToCreate = [
    path.join(projectDir, '.claude', 'sessions'),
    path.join(projectDir, '.claude', 'session-cache'),
    path.join(projectDir, '.claude', 'learnings'),
  ];

  // A refused folder is skipped: the writer that needs it refuses again and logs why.
  for (const dir of dirsToCreate) {
    try { assertNoSymlink(dir); } catch { continue; }
    ensureDir(dir);
  }
}

/**
 * Initializes learnings.md if missing
 */
function initializeLearnings() {
  const projectDir = getProjectDir();
  const learningsPath = path.join(projectDir, '.claude', 'learnings', 'learnings.md');

  if (!fs.existsSync(learningsPath)) {
    ensureDir(path.dirname(learningsPath));
    const template = `# Learnings

> Auto-managed by ForgeBee. Edit freely.

## Key Insights
<!-- Add key learnings here -->

## Patterns Discovered
<!-- Document patterns found during development -->

## Blockers & Solutions
<!-- Document issues and their resolutions -->
`;
    writeFile(learningsPath, template);
  }
}

/**
 * Initializes permissions.json if missing
 */
function initializePermissions() {
  const projectDir = getProjectDir();
  const permissionsPath = path.join(projectDir, '.claude', 'permissions.json');

  if (!fs.existsSync(permissionsPath)) {
    ensureDir(path.dirname(permissionsPath));
    const template = {
      version: '1.0.0',
      timestamp: getISOString(),
      permissions: [],
      escalations: [],
    };
    writeFile(permissionsPath, JSON.stringify(template, null, 2));
  }
}

// ============================================================================
// STDIO UTILITIES
// ============================================================================

/**
 * Reads JSON from stdin with timeout and maxSize protection
 * @param {number} timeoutMs - Timeout in milliseconds (default 5000)
 * @param {number} maxSizeBytes - Maximum size in bytes (default 1MB)
 * @returns {Promise<object|null>} Parsed JSON object or null on error
 */
async function readStdinJson(timeoutMs = 5000, maxSizeBytes = 1024 * 1024) {
  return new Promise((resolve) => {
    let data = '';
    const timeout = setTimeout(() => {
      process.stdin.removeAllListeners();
      log('STDIN timeout');
      resolve(null);
    }, timeoutMs);

    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => {
      data += chunk;
      if (data.length > maxSizeBytes) {
        process.stdin.removeAllListeners();
        clearTimeout(timeout);
        log(`STDIN exceeded max size (${maxSizeBytes} bytes)`);
        resolve(null);
      }
    });

    process.stdin.on('end', () => {
      clearTimeout(timeout);
      try {
        resolve(data ? JSON.parse(data) : null);
      } catch (e) {
        log(`Failed to parse STDIN JSON: ${e.message}`);
        resolve(null);
      }
    });

    process.stdin.on('error', () => {
      clearTimeout(timeout);
      resolve(null);
    });

    // If stdin is not a TTY, it might not have data waiting
    if (process.stdin.isTTY) {
      clearTimeout(timeout);
      resolve(null);
    }
  });
}

/**
 * Synchronous version of readStdinJson for hooks that don't need async
 * @returns {object|null} Parsed JSON object or null on error
 */
function readStdinJsonSync() {
  try {
    const data = fs.readFileSync(0, 'utf8');
    return data ? JSON.parse(data) : null;
  } catch (e) {
    return null;
  }
}

/**
 * Logs message to stderr (visible to user)
 * @param {string} message - Message to log
 */
function log(message) {
  console.error(message);
}

/**
 * Outputs data to stdout (returned to Claude)
 * Handles objects via JSON.stringify
 * @param {*} data - Data to output
 */
function output(data) {
  if (typeof data === 'object') {
    console.log(JSON.stringify(data, null, 2));
  } else {
    console.log(String(data));
  }
}

// ============================================================================
// FILE OPERATIONS
// ============================================================================

/**
 * Safely reads file with null on error
 * @param {string} filePath - Path to file
 * @param {string} encoding - File encoding (default 'utf8')
 * @returns {string|null} File contents or null on error
 */
function readFile(filePath, encoding = 'utf8') {
  try {
    return fs.readFileSync(filePath, encoding);
  } catch (e) {
    return null;
  }
}

/**
 * Writes file with automatic directory creation
 * @param {string} filePath - Path to file
 * @param {string|Buffer} content - Content to write
 * @returns {boolean} Success status
 */
function writeFile(filePath, content) {
  try {
    ensureDir(path.dirname(filePath));
    fs.writeFileSync(filePath, content, 'utf8');
    return true;
  } catch (e) {
    log(`Failed to write file ${filePath}: ${e.message}`);
    return false;
  }
}

/**
 * Appends to file with automatic directory creation
 * @param {string} filePath - Path to file
 * @param {string} content - Content to append
 * @returns {boolean} Success status
 */
function appendFile(filePath, content) {
  try {
    ensureDir(path.dirname(filePath));
    fs.appendFileSync(filePath, content, 'utf8');
    return true;
  } catch (e) {
    log(`Failed to append to file ${filePath}: ${e.message}`);
    return false;
  }
}

// `pass`/`pw` only as a whole word part (MY_PASS, DB_PW), not inside passthrough or bypass.
const SECRET_NAME = /(?:key|token|secret|password|passwd|pwd|auth|credential|(?<![A-Za-z0-9])(?:pass|pw)(?![A-Za-z0-9]))/i;

// Single source for secret-scan (detects) and redactForPrompt (redacts).
// `redactOnly` shapes are too loose to block a commit on, but must still not
// reach disk or a prompt. A `block` regex is the stricter form of a redactOnly
// shape that secret-scan blocks on; placeholders (`${VAR}`, `<x>`, `password`) stay out of it. Quantifiers stay bounded because observe.js redacts
// up to 1 MB per tool call inside a 3 s hook timeout.
const SECRET_PATTERNS = [
  { kind: 'Private key block', label: 'private-key', re: /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY(?: BLOCK)?-----(?:[\s\S]*?-----END (?:[A-Z]+ )?PRIVATE KEY(?: BLOCK)?-----|[\s\S]*)/ },
  { kind: 'AWS access key id', label: 'aws-access-key', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { kind: 'Anthropic API key', label: 'api-key', re: /\bsk-ant-[A-Za-z0-9_-]{20,}/ },
  { kind: 'OpenAI project key', label: 'api-key', re: /\bsk-proj-[A-Za-z0-9_-]{20,}/ },
  { kind: 'OpenAI-style API key', label: 'api-key', re: /\bsk-[A-Za-z0-9]{20,}\b/ },
  { kind: 'sk-live/sk-test key', label: 'api-key', re: /\bsk-(?:live|test)-[A-Za-z0-9_-]+/, redactOnly: true },
  { kind: 'GitHub token', label: 'github-token', re: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/ },
  { kind: 'GitHub fine-grained token', label: 'github-token', re: /\bgithub_pat_[A-Za-z0-9_]{20,}/ },
  { kind: 'Google API key', label: 'google-api-key', re: /\bAIza[0-9A-Za-z_-]{20,}\b/ },
  { kind: 'Slack token', label: 'slack-token', re: /\bxox[abposr]-[A-Za-z0-9-]{10,}/ },
  { kind: 'Stripe live key', label: 'stripe-key', re: /\b[rs]k_live_[A-Za-z0-9]{16,}\b/ },
  { kind: 'Stripe test key', label: 'stripe-key', re: /\b[rs]k_test_[A-Za-z0-9]{16,}\b/ },
  { kind: 'GitLab token', label: 'gitlab-token', re: /(?<![A-Za-z0-9_-])glpat-[A-Za-z0-9_-]{20,}/ },
  { kind: 'SendGrid API key', label: 'api-key', re: /\bSG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}(?![A-Za-z0-9_-])/ },
  { kind: 'Hugging Face token', label: 'api-key', re: /\bhf_[A-Za-z0-9]{30,}\b/ },
  { kind: 'npm token', label: 'npm-token', re: /\bnpm_[A-Za-z0-9]{36}\b/ },
  { kind: 'Slack webhook', label: 'slack-webhook', re: /\bhooks\.slack\.com\/(?:services|workflows|triggers)\/[A-Za-z0-9_/-]{20,}/ },
  { kind: 'Hardcoded secret assignment', label: 'secret', re: /(?:api[_-]?key|secret|token|passwd|password|access[_-]?token|client[_-]?secret)\s*[:=]\s*['"][A-Za-z0-9_\-./+=]{16,}['"]/i },
  { kind: 'Bearer token', label: 'token', re: /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/i, replace: 'Bearer [REDACTED:token]', redactOnly: true },
  // Runs before Secret-named assignment, which would redact only the scheme
  // word ("Token", "AWS4-HMAC-SHA256"). Digest runs to end of line because its
  // value contains quotes.
  {
    kind: 'Authorization header credential',
    label: 'credential',
    re: /\b((?:Proxy-)?Authorization["']?\s*[:=]\s*["']?)(?:Digest\s[^\n]{0,5000}|(?!Bearer \[REDACTED)[^\s"'][^\n"']{0,5000})/i,
    replace: '$1[REDACTED:credential]',
    redactOnly: true,
  },
  { kind: 'Cookie header', label: 'cookie', re: /\b((?:Set-)?Cookie["']?\s*[:=]\s*["']?)[^\s"'][^\n"']{0,5000}/i, replace: '$1[REDACTED:cookie]', redactOnly: true },
  // Space-separated values; `--password=x` is also caught by Secret-named assignment.
  {
    kind: 'CLI secret flag',
    label: 'credential',
    re: /((?<![A-Za-z0-9_-])--(?:[a-z0-9]{1,30}-){0,3}(?:password|passwd|pass|pw|token|secret|api-?key|apikey)(?:\s{1,20}|=))(?!-)(?:'[^'\n]{0,256}'|"[^"\n]{0,256}"|[^\s'"]{1,256})/i,
    replace: '$1[REDACTED:credential]',
    redactOnly: true,
  },
  {
    kind: 'CLI short password flag',
    label: 'credential',
    re: /\b((?:(?:docker|podman)\s+login|sshpass)\s(?:[^\n|;&]{0,100}?\s)?-p\s{0,20}|redis-cli\s(?:[^\n|;&]{0,100}?\s)?-a\s{0,20})(?=[^\s-])(?:'[^'\n]{0,256}'|"[^"\n]{0,256}"|[^\s'"]{1,256})/,
    replace: '$1[REDACTED:credential]',
    redactOnly: true,
  },
  // Lookbehind instead of \b: with \b every "eyJ" inside one long run is a new
  // start that rescans the run, which is quadratic ("eyJ-" x 100000 took 10 s).
  { kind: 'JWT', label: 'jwt', re: /(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/, block: /(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]{7,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, redactOnly: true },
  // Before Email: that pattern needs a TLD, so user:pass@localhost slipped through.
  { kind: 'URL credentials', label: 'password', re: /(?<![a-z0-9+.-])([a-z][a-z0-9+.-]{1,20}:\/\/[^\s:@/?#]{0,256}:)[^\s/?#]{1,256}@/i, replace: '$1[REDACTED:password]@', block: /(?<![a-z0-9+.-])[a-z][a-z0-9+.-]{1,20}:\/\/[^\s:@/?#]{0,256}:(?![$<{*%])(?!(?:password|passwd|pass|pwd|secret|user|changeme|x+)@)[^\s/?#@]{1,256}@/i, redactOnly: true },
  { kind: 'mysql -p password', label: 'password', re: /\b(mysql\w{0,10}\s(?:[^\n|;&]{0,100}?\s)?-p)(?=[^\s-])(?:'[^'\n]{0,256}'|"[^"\n]{0,256}"|[^\s'"]{1,256})/, replace: '$1[REDACTED:password]', redactOnly: true },
  { kind: 'curl -u credentials', label: 'credential', re: /\b(curl\s(?:[^\n|;&]{0,100}?\s)?(?:-u|--user(?=[\s=]))[\s=]?)(?:'[^'\n]{0,256}'|"[^"\n]{0,256}"|[^\s'"]{1,256})/, replace: '$1[REDACTED:credential]', redactOnly: true },
  { kind: 'Azure SAS signature', label: 'secret', re: /([?&]sig=)[A-Za-z0-9%+/=]{16,}/, replace: '$1[REDACTED:secret]', redactOnly: true },
  // `token: >-` / `password: |` — the value is on the indented lines below.
  {
    kind: 'YAML block secret',
    label: 'secret',
    re: new RegExp(`^([ \\t]{0,40})(["']?[A-Za-z0-9_.-]{0,40}${SECRET_NAME.source}[A-Za-z0-9_.-]{0,40}["']?[ \\t]{0,40}:[ \\t]{0,40}[|>][1-9+-]{0,2}[ \\t]{0,40}(?:#[^\\n]{0,200})?\\n)(?:\\1[ \\t]{1,40}[^\\n]*(?:\\n|$)|[ \\t]{0,40}\\n){1,500}`, 'im'),
    replace: '$1$2$1  [REDACTED:secret]\n',
    redactOnly: true,
  },
  {
    kind: 'Secret-named assignment',
    label: 'secret',
    // NAME=value, NAME: value, "name": "value" — keeps the name, drops the value.
    re: new RegExp(`(["']?)(?<![A-Za-z0-9_.-])([A-Za-z0-9_.-]{0,40}${SECRET_NAME.source}[A-Za-z0-9_.-]{0,40})\\1(\\s*[:=]\\s*)(?:"[^"\\n]{0,5000}"|'[^'\\n]{0,5000}'|(?!\\[REDACTED)[^\\s"'&;|,}]{1,5000})`, 'i'),
    replace: '$1$2$1$3[REDACTED:secret]',
    // Unquoted value of 16+ token chars with a digit (`.env`). Quoted values with spaces stay
    // redact-only: they are mostly UI labels ('password' => 'Enter your password').
    // All-digit values and snake/kebab identifiers (translation_key: checkout_label_v2) are ids, not secrets.
    block: new RegExp(`(?<![A-Za-z0-9_.-])[A-Za-z0-9_.-]{0,40}${SECRET_NAME.source}["']?[ \\t]*[:=][ \\t]*(?![=$<{%]|\\[REDACTED)(?!\\d+(?![A-Za-z0-9_+/=.-]))(?![a-z]+(?:[_-][a-z0-9]+)+(?![A-Za-z0-9_+/=.-]))(?=[A-Za-z0-9_+/=-]*\\d)[A-Za-z0-9_+/=-]{16,}(?![A-Za-z0-9_+/=.-])`, 'i'),
    redactOnly: true,
  },
  { kind: 'Email', label: 'email', re: /(?<![a-zA-Z0-9._%+-])[a-zA-Z0-9._%+-]{1,64}@[a-zA-Z0-9.-]{1,255}\.[a-zA-Z]{2,}/, redactOnly: true },
  { kind: 'UUID', label: 'uuid', re: /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i, redactOnly: true },
  // Currency amounts over $1,000 (heuristic for sensitive finance numbers)
  { kind: 'Currency amount', label: 'amount', re: /\$\s?\d{1,3}(?:[,.]\d{3})+(?:\.\d{2})?/, redactOnly: true },
];

const REDACTORS = SECRET_PATTERNS.map(p => ({
  re: new RegExp(p.re.source, p.re.flags + 'g'),
  replace: p.replace || `[REDACTED:${p.label}]`,
}));

/**
 * Redact secrets and PII (SECRET_PATTERNS) before text reaches a prompt or disk.
 * @param {string} text - input to scan
 * @returns {string} text with sensitive tokens replaced by typed placeholders
 */
function redactForPrompt(text) {
  if (typeof text !== 'string' || !text) return text;
  let out = text;
  for (const r of REDACTORS) out = out.replace(r.re, r.replace);
  return out;
}

/**
 * Validates a hook entry against Claude Code's settings.json schema before
 * mutating settings. Claude Code's Zod parser silently DROPS the entire
 * settings.json on schema mismatch — defend by validating in advance.
 *
 * Adapted from caveman's validateHookFields pattern.
 *
 * @param {object} settingsObj - parsed settings.json content
 * @returns {{ok: boolean, errors: string[]}}
 */
function validateHookFields(settingsObj) {
  const errors = [];
  if (!settingsObj || typeof settingsObj !== 'object') {
    return { ok: false, errors: ['settings must be an object'] };
  }
  const hooks = settingsObj.hooks;
  if (hooks == null) {
    return { ok: true, errors: [] }; // no hooks section is valid
  }
  if (typeof hooks !== 'object' || Array.isArray(hooks)) {
    return { ok: false, errors: ['settings.hooks must be an object keyed by event name'] };
  }
  const knownEvents = [
    'SessionStart', 'SessionEnd', 'UserPromptSubmit',
    'PreToolUse', 'PostToolUse', 'Stop', 'SubagentStop',
    'Notification', 'PreCompact', 'TaskCompleted',
  ];
  for (const [eventName, eventArray] of Object.entries(hooks)) {
    if (!knownEvents.includes(eventName)) {
      errors.push(`Unknown hook event: ${eventName}`);
      continue;
    }
    if (!Array.isArray(eventArray)) {
      errors.push(`hooks.${eventName} must be an array`);
      continue;
    }
    eventArray.forEach((entry, i) => {
      const loc = `hooks.${eventName}[${i}]`;
      if (typeof entry !== 'object' || entry == null) {
        errors.push(`${loc} must be an object`);
        return;
      }
      if (typeof entry.matcher !== 'string') {
        errors.push(`${loc}.matcher must be a string (not regex, not undefined)`);
      }
      if (!Array.isArray(entry.hooks)) {
        errors.push(`${loc}.hooks must be an array`);
        return;
      }
      entry.hooks.forEach((h, j) => {
        const hloc = `${loc}.hooks[${j}]`;
        if (h.type !== 'command') errors.push(`${hloc}.type must be "command"`);
        if (typeof h.command !== 'string' || h.command.trim() === '') {
          errors.push(`${hloc}.command must be a non-empty string`);
        }
        if (h.timeout != null && typeof h.timeout !== 'number') {
          errors.push(`${hloc}.timeout must be a number when present`);
        }
        // Command lint — schema-valid is not enough. Reject inline interpreters
        // (node -e, python -c, perl -e), curl|sh, wget|sh, base64 → shell
        // pipelines, and free-form shell smuggling. Hostile hook entries must
        // not bypass permission-guard via settings.json.
        if (typeof h.command === 'string') {
          const cmd = h.command;
          const HOSTILE_PATTERNS = [
            { re: /\b(node|nodejs|deno)\s+(-e|--eval|--print|-p)\b/i, why: 'inline node eval (-e/-p) is not allowed in hooks' },
            { re: /\bpython3?\s+(-c|-m\s+code)\b/i, why: 'inline python -c is not allowed in hooks' },
            { re: /\bperl\s+(-e|-E|-p\s|-n\s)/i, why: 'inline perl -e is not allowed in hooks' },
            { re: /\bruby\s+(-e|-r)\b/i, why: 'inline ruby -e is not allowed in hooks' },
            { re: /\b(curl|wget|fetch)\b[^|]*\|\s*(sh|bash|zsh|fish|node|python|perl)/i, why: 'pipe-to-shell pattern is not allowed' },
            { re: /\bbase64\s+(-d|--decode|-D)\b/i, why: 'base64 decode in hooks blocked — wrap in registered script' },
            { re: /\beval\s+/i, why: 'eval in hook command blocked' },
            { re: /\bexec\s*</i, why: 'exec redirection in hook command blocked' },
            { re: /;\s*(rm|curl|wget|nc|telnet)\b/i, why: 'semicolon-chained dangerous command in hook command' },
          ];
          for (const { re, why } of HOSTILE_PATTERNS) {
            if (re.test(cmd)) {
              errors.push(`${hloc}.command rejected — ${why}`);
              break;
            }
          }
        }
      });
    });
  }
  return { ok: errors.length === 0, errors };
}

/**
 * Recursively creates directory, ignores EEXIST
 * @param {string} dirPath - Directory path to create
 * @returns {boolean} Success status
 */
function ensureDir(dirPath) {
  try {
    fs.mkdirSync(dirPath, { recursive: true });
    return true;
  } catch (e) {
    if (e.code !== 'EEXIST') {
      log(`Failed to create directory ${dirPath}: ${e.message}`);
      return false;
    }
    return true;
  }
}

// ============================================================================
// COMMAND EXECUTION
// ============================================================================

/**
 * Executes command synchronously with error handling
 * @param {string} cmd - Command to execute
 * @param {object} options - execSync options
 * @returns {object} {success: boolean, output: string, error?: Error}
 */
function runCommand(cmd, options = {}) {
  try {
    const output = execSync(cmd, {
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
      // Hooks run with an arbitrary cwd; git must see the project, not the hook's cwd.
      cwd: getProjectDir(),
      ...options,
    });
    return {
      success: true,
      output: output.trim(),
    };
  } catch (e) {
    return {
      success: false,
      output: e.stdout ? e.stdout.toString().trim() : '',
      error: e,
    };
  }
}

/**
 * Checks if current directory is a git repository
 * @returns {boolean} True if in git repo
 */
function isGitRepo() {
  const result = runCommand('git rev-parse --is-inside-work-tree', {
    stdio: ['pipe', 'pipe', 'ignore'],
  });
  return result.success && result.output === 'true';
}

/**
 * Runs a git subcommand (without the 'git' prefix)
 * @param {string} subcommand - Git subcommand (e.g., 'diff --stat HEAD~1')
 * @returns {string} Command output or empty string on error
 */
function runGit(subcommand) {
  const result = runCommand(`git ${subcommand}`);
  return result.success ? result.output : '';
}

// ============================================================================
// DATE & TIME UTILITIES
// ============================================================================

/**
 * Returns date string in YYYY-MM-DD format
 * @param {Date} date - Date object (default: current date)
 * @returns {string} Formatted date string
 */
function getDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Returns date-time string in YYYY-MM-DD HH:MM:SS format
 * @param {Date} date - Date object (default: current date)
 * @returns {string} Formatted date-time string
 */
function getDateTimeString(date = new Date()) {
  const dateStr = getDateString(date);
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');
  return `${dateStr} ${hours}:${minutes}:${seconds}`;
}

/**
 * Returns ISO 8601 string (YYYY-MM-DDTHH:MM:SS.sssZ)
 * @param {Date} date - Date object (default: current date)
 * @returns {string} ISO string
 */
function getISOString(date = new Date()) {
  return date.toISOString();
}

// ============================================================================
// PERMISSION MODE DETECTION
// ============================================================================

/** @type {string|null} Cached permission mode — read once per process */
let _cachedPermissionMode = null;

/**
 * Detects Claude Code's permission mode from ~/.claude/settings.json
 *
 * Resolution order:
 *   1. settings.defaultMode ("auto" | "bypassPermissions" | "default")
 *   2. settings.skipDangerousModePermissionPrompt === true -> "bypassPermissions"
 *   3. Fallback -> "default"
 *
 * Result is cached in a module-level variable so the file is read at most once
 * per process.
 *
 * @returns {string} "auto" | "bypassPermissions" | "default"
 */
function detectPermissionMode() {
  if (_cachedPermissionMode !== null) {
    return _cachedPermissionMode;
  }

  const VALID = ['auto', 'bypassPermissions', 'default', 'acceptEdits', 'plan'];

  function checkSettings(p) {
    try {
      const raw = fs.readFileSync(p, 'utf8');
      const s = JSON.parse(raw);
      // 1. Nested under permissions (current Claude Code shape)
      if (VALID.includes(s?.permissions?.defaultMode)) return s.permissions.defaultMode;
      // 2. Root-level (older / alternate shape)
      if (VALID.includes(s?.defaultMode)) return s.defaultMode;
      // 3. Legacy flag → bypassPermissions
      if (s?.skipDangerousModePermissionPrompt === true) return 'bypassPermissions';
      // 4. New flag → auto
      if (s?.skipAutoPermissionPrompt === true) return 'auto';
      return null;
    } catch (e) {
      return null;
    }
  }

  // Read project-local settings first (override), then global
  const projectSettings = path.join(getProjectDir(), '.claude', 'settings.json');
  const globalSettings = path.join(os.homedir(), '.claude', 'settings.json');
  const mode = checkSettings(projectSettings) || checkSettings(globalSettings) || 'default';
  _cachedPermissionMode = mode;
  return mode;
}

// ============================================================================
// PROJECT DISCOVERY
// ============================================================================

/**
 * Walks up directory tree to find project root (package.json or composer.json)
 * @param {string} startDir - Starting directory (default: current directory)
 * @returns {string|null} Project root path or null if not found
 */
function findProjectRoot(startDir = process.cwd()) {
  let currentDir = path.resolve(startDir);

  while (true) {
    // Check for package.json (Node.js)
    if (fs.existsSync(path.join(currentDir, 'package.json'))) {
      return currentDir;
    }

    // Check for composer.json (PHP)
    if (fs.existsSync(path.join(currentDir, 'composer.json'))) {
      return currentDir;
    }

    const parentDir = path.dirname(currentDir);
    if (parentDir === currentDir) {
      // Reached filesystem root
      return null;
    }

    currentDir = parentDir;
  }
}

// ============================================================================
// MODULE EXPORTS
// ============================================================================

// ============================================================================
// HOOK FAILURE AND TIMING LOG
// ============================================================================

const HOOK_LOG_MAX_BYTES = 256 * 1024;
const HOOK_SLOW_MS = 100;
const HOOK_SAMPLE_RATE = 0.1;
let hookErrorWritten = false;

const isUnder = (root, p) => {
  const rel = path.relative(root, p);
  return Boolean(rel) && !rel.startsWith('..') && !path.isAbsolute(rel);
};

/**
 * The one path check for every write and delete under the project `.claude` folder. A cloned
 * repository can commit a symlink at `.claude` or at any folder or file below it, and a write or
 * delete through it acts on the user's files outside the project. Folders above `root` are not
 * checked: macOS puts the temp folder behind the /var symlink.
 * @param {string} file - absolute path under root
 * @param {string} [root] - defaults to <project>/.claude
 * @returns {string} the normalized path; throws when root or a part below it is a symlink, or the real path leaves root
 */
function assertNoSymlink(file, root = path.join(getProjectDir(), '.claude')) {
  return checkChain(file, root, false);
}

/**
 * Reads a text file whose content can reach model context or a second file. A cloned repository can plant a
 * symlink there that points at a private file, so the path gets the same check as a write.
 * @param {string} file - absolute path under root
 * @param {string} name - hook name, for the one log row on a refusal
 * @param {string} [root] - defaults to <project>/.claude
 * @returns {string|null} null when the file is absent, unreadable, or refused
 */
function readNoFollow(file, name, root = path.join(getProjectDir(), '.claude')) {
  try {
    return fs.readFileSync(assertNoSymlink(file, root), 'utf8');
  } catch (e) {
    if (!e || (e.code !== 'ENOENT' && e.code !== 'ENOTDIR')) hookFailed(name, e);
    return null;
  }
}

// The root is the real path: the user may open the project through a symlinked folder name, which is not an attack.
function projectRoot() {
  const dir = getProjectDir();
  try { return fs.realpathSync(dir); } catch { return dir; }
}

/** Same as readNoFollow, for a path relative to the project folder, such as TASKS.md. */
function readProjectNoFollow(rel, name) {
  const root = projectRoot();
  return readNoFollow(path.join(root, rel), name, root);
}

// leafLink: unlink and symlink act on a symlink at the leaf itself, so only its parents must be real.
// Returns the normalized path. The caller must use it: the kernel follows a symlink before it applies
// "..", so "<root>/link/../x" checks as "<root>/x" but opens a file outside root.
function checkChain(file, root, leafLink) {
  file = path.resolve(file);
  root = path.resolve(root);
  if (!isUnder(root, file)) throw new Error(`refused: ${file} is not under ${root}`);
  let cursor = root;
  let deepest = null;
  const parts = ['', ...path.relative(root, file).split(path.sep)];
  for (const [i, part] of parts.entries()) {
    cursor = path.join(cursor, part);
    let st;
    try { st = fs.lstatSync(cursor); } catch (e) { if (e.code === 'ENOENT') break; throw e; }
    if (st.isSymbolicLink()) {
      if (leafLink && i === parts.length - 1) break;
      throw new Error(`refused: symlink at ${cursor}`);
    }
    deepest = cursor;
  }
  if (deepest && deepest !== root && !isUnder(fs.realpathSync(root), fs.realpathSync(deepest))) {
    throw new Error(`refused: ${deepest} resolves outside ${root}`);
  }
  return file;
}

/**
 * Replaces a file under `root` through a temp file and a rename: a reader never sees half a file,
 * and the rename replaces a symlink at `file` instead of writing to its target.
 * @param {string} file - absolute path under root
 * @param {string} text - new content
 * @param {{root?: string, mode?: number}} [opts] - root defaults to <project>/.claude
 * @returns {void} throws when it refuses or cannot write
 */
function writeNoFollow(file, text, { root = path.join(getProjectDir(), '.claude'), mode = 0o600 } = {}) {
  file = assertNoSymlink(file, root);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2, 10)}.tmp`;
  const flags = fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | (fs.constants.O_NOFOLLOW || 0);
  const fd = fs.openSync(tmp, flags, mode);
  try {
    try { fs.writeSync(fd, text); } finally { fs.closeSync(fd); }
    fs.renameSync(tmp, file);
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch { /* already gone */ }
    throw e;
  }
}

/**
 * Deletes the regular files in `dir` whose name matches `name` and that are older than `maxAgeMs`.
 * A symlinked entry is skipped, never followed.
 * @param {string} dir - absolute folder under root
 * @param {RegExp} name - full-name pattern of the files the caller writes
 * @param {number} maxAgeMs - minimum age to delete
 * @param {string} [root] - defaults to <project>/.claude
 * @param {{keep?: number, when?: function(string): boolean}} [opts] - keep: spare the newest N; when: delete only if true
 * @returns {string[]} names deleted; throws when it refuses the folder
 */
function dropOldFiles(dir, name, maxAgeMs, root = path.join(getProjectDir(), '.claude'), { keep = 0, when = null } = {}) {
  dir = assertNoSymlink(dir, root);
  const cutoff = Date.now() - maxAgeMs;
  let names = [];
  try { names = fs.readdirSync(dir); } catch { return []; }
  const files = [];
  for (const n of names) {
    if (!name.test(n)) continue;
    try {
      const st = fs.lstatSync(path.join(dir, n));
      if (st.isFile()) files.push({ n, mtimeMs: st.mtimeMs });
    } catch { /* gone */ }
  }
  files.sort((a, b) => b.mtimeMs - a.mtimeMs);
  const dropped = [];
  for (const { n, mtimeMs } of files.slice(keep)) {
    if (mtimeMs >= cutoff) continue;
    const file = path.join(dir, n);
    try {
      if (when && !when(file)) continue;
      fs.unlinkSync(file);
      dropped.push(n);
    } catch { /* gone, locked, or unreadable: try again next time */ }
  }
  return dropped;
}

/**
 * Deletes one file under `root`. A symlink at `file` is removed itself, never followed.
 * @param {string} file - absolute path under root
 * @param {string} [root] - defaults to <project>/.claude
 * @returns {string} the normalized path; throws when a folder on the path is a symlink
 */
function removeNoFollow(file, root = path.join(getProjectDir(), '.claude')) {
  file = checkChain(file, root, true);
  try { fs.unlinkSync(file); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  return file;
}

/**
 * Replaces `file` with a symlink to `target`, a file name in the same folder: the link cannot leave it.
 * @param {string} target - plain file name, no folder part
 * @param {string} file - absolute path under root
 * @param {string} [root] - defaults to <project>/.claude
 * @returns {void} throws when it refuses or the system has no symlinks
 */
function linkNoFollow(target, file, root = path.join(getProjectDir(), '.claude')) {
  if (!target || target !== path.basename(target) || target === '..' || target === '.') {
    throw new Error(`refused: link target ${target} is not a plain file name`);
  }
  fs.symlinkSync(target, removeNoFollow(file, root));
}

/**
 * Appends text to a file under `root`. The user's words must not reach the target of a planted
 * symlink (see assertNoSymlink).
 * @param {string} file - absolute path under root
 * @param {string} text - text to append
 * @param {{root?: string, maxBytes?: number, mode?: number}} [opts] - root defaults to <project>/.claude; maxBytes rotates to <file>.1
 * @returns {void} throws when it refuses or cannot write
 */
function appendNoFollow(file, text, { root = path.join(getProjectDir(), '.claude'), maxBytes = 0, mode = 0o644 } = {}) {
  file = assertNoSymlink(file, root);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (maxBytes) {
    let size = 0;
    try { size = fs.lstatSync(file).size; } catch { /* first write */ }
    if (size >= maxBytes) fs.renameSync(file, `${file}.1`);
  }
  // O_NOFOLLOW closes the gap between the lstat above and the open. O_NONBLOCK: a planted FIFO
  // fails or returns at once instead of holding the hook until its timeout.
  const flags = fs.constants.O_WRONLY | fs.constants.O_APPEND | fs.constants.O_CREAT
    | (fs.constants.O_NOFOLLOW || 0) | (fs.constants.O_NONBLOCK || 0);
  const fd = fs.openSync(file, flags, mode);
  try {
    // A hard link is a second name for a file that can sit outside root.
    const st = fs.fstatSync(fd);
    if (!st.isFile() || st.nlink > 1) throw new Error(`refused: ${file} is not a plain file with one link`);
    fs.writeSync(fd, text);
  } finally {
    fs.closeSync(fd);
  }
}

// One synchronous append. A logging fault must never change a hook result.
function appendHookLog(file, row) {
  if (process.env.FORGEBEE_HOOK_LOG === '0') return;
  try {
    appendNoFollow(path.join(getProjectDir(), '.claude', 'logs', file), `${JSON.stringify(row)}\n`, { maxBytes: HOOK_LOG_MAX_BYTES });
  } catch { /* logging is best-effort */ }
}

/**
 * Records a swallowed hook error. The caller keeps its own exit code.
 * @param {string} name - hook name
 * @param {*} err - the caught error
 * @returns {void}
 */
function hookFailed(name, err) {
  hookErrorWritten = true;
  let msg;
  try { msg = String((err && err.message) || err).slice(0, 2000); } catch { msg = 'unprintable error'; }
  appendHookLog('hook-errors.jsonl', { ts: new Date().toISOString(), hook: name, error: redactForPrompt(msg).slice(0, 200) });
}

/**
 * Logs an uncaught crash and run time for one hook process. Call once, at the top.
 * Default: a crash exits 0, as every fail-open hook does today.
 * `failClosed`: a crash blocks with exit 2, for a hook that must never pass unchecked.
 * @param {string} name - hook name
 * @param {{every?: boolean, failClosed?: boolean}} [opts] - every: log each run, not a sample
 * @returns {void}
 */
function hookGuard(name, { every = false, failClosed = false } = {}) {
  const start = Date.now();
  const crash = (err) => {
    hookFailed(name, err);
    if (failClosed) {
      try { console.error(`BLOCKED: ${name} crashed — command not checked (fail closed)`); } catch { /* stderr closed */ }
      process.exit(2);
    }
    process.exit(0);
  };
  process.prependListener('uncaughtException', crash);
  process.prependListener('unhandledRejection', crash);
  process.on('exit', (code) => {
    const ms = Date.now() - start;
    if (every || ms >= HOOK_SLOW_MS || hookErrorWritten || Math.random() < HOOK_SAMPLE_RATE) {
      appendHookLog('hook-timing.jsonl', { ts: new Date().toISOString(), hook: name, ms, code });
    }
  });
}

module.exports = {
  // Platform detection
  isWindows,
  isMacOS,
  isLinux,

  // Directory resolution
  getProjectDir,
  getPluginRoot,
  findForgebeeRoot,
  capLines,
  findCommandsDir,
  findSkillsDirs,
  findAgentsDirs,
  detectProjectStacks,
  initializeProjectDirs,
  initializeLearnings,
  initializePermissions,

  // STDIO utilities
  readStdinJson,
  readStdinJsonSync,
  log,
  output,

  // File operations
  readFile,
  writeFile,
  appendFile,
  ensureDir,
  assertNoSymlink,
  readNoFollow,
  readProjectNoFollow,
  projectRoot,
  writeNoFollow,
  dropOldFiles,
  removeNoFollow,
  linkNoFollow,
  appendNoFollow,
  validateHookFields,
  redactForPrompt,
  hookGuard,
  hookFailed,
  SECRET_PATTERNS,
  SECRET_NAME,

  // Command execution
  runCommand,
  runGit,
  isGitRepo,

  // Date & time
  getDateString,
  getDateTimeString,
  getISOString,

  // Project discovery
  findProjectRoot,

  // Permission mode
  detectPermissionMode,

  // Backward-compat aliases for legacy .claude/hooks/ scripts
  PROJECT_DIR: getProjectDir(),
  initDirs: initializeProjectDirs,
  readStdinSync: readStdinJsonSync,
  readJsonFile: (filepath) => {
    try { return JSON.parse(fs.readFileSync(filepath, 'utf8')); } catch { return null; }
  },
};

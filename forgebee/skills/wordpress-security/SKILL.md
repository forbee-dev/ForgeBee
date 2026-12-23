---
name: wordpress-security
description: Use when auditing WordPress code for security — sanitization, escaping, nonces, capability checks, SQL injection, REST permissions, or WPCS security sniffs.
version: 1.0.0
---

# WordPress Security

**Targets: WordPress 6.x / PHP 8.1+.** Besides the classic sanitize/escape/nonce/capability/`$wpdb->prepare()` rules, audit current surfaces: REST `permission_callback` (never `__return_true` on state-changing routes), Block Bindings sources, Interactivity API server state (`wp_interactivity_state` / `config` — escape before exposing), over-exposed `register_meta` / `register_rest_field` data, Application Passwords, and HPOS order access on WooCommerce.

## Steps

Scope: the files or range you were given, plus the code they call; else the whole plugin or theme. Report each finding as a finding block from `${CLAUDE_PLUGIN_ROOT}/skills/_review-finding-contract.md`, and verify it before you report it.

1. Find unescaped output in all PHP files.
2. Check every `$_GET` / `$_POST` / `$_REQUEST` read for `wp_unslash` + sanitization.
3. Verify nonces on form handlers and AJAX callbacks.
4. Check `$wpdb` queries for `prepare()`.
5. Check REST `permission_callback`s, including object ownership (IDOR).
6. Look for file-upload handling, open redirects, hardcoded secrets, debug output, exposed errors.

## Audit Commands

The rg patterns are candidates, not verdicts. Read each hit in context.

```bash
rg -n --type=php '\$_(GET|POST|REQUEST)\[' -g '!vendor' -g '!node_modules' | grep -v 'sanitize_\|absint\|intval\|wp_verify_nonce\|wp_kses'
rg -n --type=php '(echo|print|printf)\b.*\$' -g '!vendor' -g '!node_modules' | grep -v 'esc_html\|esc_attr\|esc_url\|wp_kses\|wp_json_encode'
rg -n --type=php '\$wpdb->(query|get_results|get_var|get_row|get_col)' -g '!vendor' -g '!node_modules' | grep -v 'prepare'
rg -n --type=php "add_action\(\s*'(wp_ajax_|admin_post_)" -g '!vendor' -g '!node_modules'
rg -n --type=php 'permission_callback.*(__return_true|return true)' -g '!vendor' -g '!node_modules'
rg -n --type=php 'var_dump|print_r|debug_backtrace|error_reporting' -g '!vendor' -g '!node_modules'
rg -n --type=php -i '(password|secret|api_key|token)\s*=' -g '!vendor' -g '!node_modules'
```

For each `wp_ajax_` / `admin_post_` hit, confirm `check_ajax_referer` or `wp_verify_nonce` plus `current_user_can` in the callback.

## Fix Recommendations

Show the fix as code. PHP samples follow WPCS with the minimum docblock: one summary line, typed `@param` / `@return`. No WHAT-comments.

## Severity Levels

| Level | Examples |
|-------|---------|
| **Critical** | SQL injection or `$wpdb` query without `prepare()`; missing capability or nonce check on a state-changing action; hardcoded secret in PHP; `__return_true` on a sensitive REST route |
| **High** | Unescaped output in admin; missing nonce or capability check on a non-destructive admin action; IDOR on a read route |
| **Medium** | Loose capability (`read` where `edit_posts` fits); unvalidated redirect target |
| **Low** | Debug output in dev code; permissive CORS; loose file permissions |

## Verification

- [ ] Zero unsanitized superglobal reads
- [ ] Zero unescaped output
- [ ] All `$wpdb` queries use `prepare()` placeholders
- [ ] Nonces on all form and AJAX handlers
- [ ] Every REST route has a meaningful `permission_callback`
- [ ] No hardcoded credentials; no `WP_DEBUG` true in production config
- [ ] `phpcs --standard=WordPress-Extra` security sniffs pass (if available)
- [ ] Suggested fixes: no WHAT-comments, no padded docblocks (P7)

**Evidence required:** command output for each check, not "I reviewed the code."

## Never
- Never approve unescaped output in any context.
- Never approve a missing capability check on an admin action.
- Never approve a superglobal read without sanitization.

## Failure Modes

| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| XSS via post content | Raw `echo` | Escape for the context (`wp_kses_post`, `esc_html`, …) |
| SQL injection | Concatenation in `$wpdb->query()` | `$wpdb->prepare()` with `%s` / `%d` / `%f` / `%i` |
| CSRF on settings page | No nonce | `wp_nonce_field()` in form, `check_admin_referer()` in handler |
| Privilege escalation | `current_user_can( 'read' )` on admin action | Specific capability (`manage_options`, `edit_post`, …) |
| IDOR on REST route | No ownership check | `current_user_can( 'edit_post', $id )` or owner match in `permission_callback` |
| Open redirect | Unvalidated URL | `wp_safe_redirect()` + `wp_validate_redirect()` |

## Stop, Ask, or Report

- **Critical finding** → tell the user immediately, because the site may be exploitable now. Put it first in the report.
- Vulnerable third-party plugin → report; recommend update or alternative.
- Secure fix breaks functionality → present both options (secure but breaking vs. workaround).

---
name: wordpress-backend
description: Use when writing or changing WordPress PHP, before the first edit — plugin logic, hooks, AJAX, REST endpoints, WP-Cron, custom tables, the Settings API, or ACF/SCF fields.
version: 1.0.0
---

# WordPress Backend

**Targets: WordPress 6.9 / 7.x, PHP 8.1+ (project target; WP 7.0 itself requires PHP 7.4+).** Use current idioms: block.json `apiVersion` 3 + `register_block_type_from_metadata`, `register_meta` / `register_rest_field`, `wp_interactivity_state` / `wp_interactivity_config`, Block Bindings (`register_block_bindings_source`), and HPOS-safe `wc_get_order` CRUD on WooCommerce. PHP 8 typed properties, enums, and `match` are fine. Use older patterns only when the plugin declares a lower `Requires PHP` / `Requires at least`, and say so.

## Reference Library

Working code for every section below: `${CLAUDE_PLUGIN_ROOT}/references/wordpress-backend.md`.

## Steps

1. Read existing code patterns (hooks, naming, file layout). Match them.
2. Write WPCS: tabs, Yoda conditions, spaces inside parentheses, snake_case, every function/class prefixed with the plugin slug.
3. Test with WP-CLI or PHPUnit where possible.

## Docblocks (WPCS minimum)

WPCS requires a docblock on each file, class, and function. Write the minimum the sniff accepts:
- File: one summary line + `@package`.
- Class: one summary line.
- Function/method: one summary line, then `@param <type> $name <short>` per parameter and `@return <type>` when it returns.
- `@since` only when the project already uses it.

No "This function…" prose, no restating the name, no `@author`, no changelog. Inline comments explain WHY only.

## Security

This code runs on public sites.

- Sanitize input after `wp_unslash`. Escape output.
- Verify a nonce in each form and AJAX handler. Check the capability before each privileged operation.
- Use `$wpdb->prepare()` on all direct SQL, with `%i` for table and column names.
- REST routes use `permission_callback` with `current_user_can()`. `__return_true` needs a stated reason.
- Put `defined( 'ABSPATH' ) || exit;` in every PHP file. Hardcode no secrets.

## ACF / SCF Field Architecture

Settle architecture before the first `get_field()` call.

1. **Detect the variant.** ACF free and ACF PRO come from WP Engine. Secure Custom Fields (SCF) is the WordPress.org fork. It includes Repeater, Flexible Content, and Options Pages, and defines `ACF_PRO`. ACF free has none of these. SCF deactivates ACF and ACF PRO on activation. All three define `class ACF` and keep `acf_*` function names. Tell SCF apart by `ACF_BASENAME` (contains `secure-custom-fields`). Probe features with `acf_get_field_type()`, not version numbers.
2. **Field groups live in code.** A UI-only group is an `acf-field-group` row in `wp_posts`: invisible to git, drifts between environments. Choose one: PHP `acf_add_local_field_group` (plugin-shipped, not editable) or JSON sync with a committed `acf-json/` (default when non-developers build groups).
3. **Field keys are immutable.** ACF writes the `key` into the `_<name>` reference row. Changing it orphans every saved value. Use `field_<group>_<field>`; never a bare `field_title`. Renaming `name` breaks templates and needs a meta migration.
4. **Know the storage shape before you promise a query.** Each field is two rows (`name` + `_name`). A Repeater flattens to `name_<i>_<sub>` plus a count row. So you cannot reliably `meta_query` a Repeater sub-field — the index is in the key, and `LIKE 'slides_%_caption'` is unindexed and breaks on reorder. Content that must be queried, sorted, filtered, or counted becomes a CPT + Relationship field or a custom table. Repeaters are for presentation-order content read through the parent.
5. **Write with `update_field` / `update_sub_field`, never `update_post_meta`.** Raw meta leaves the `_<name>` row stale, and `get_field()` then returns unformatted values (the "returns the ID, not the object" bug).
6. **Performance.**
   - Fields from N posts in a loop is an N+1. Prime once with `update_meta_cache( 'post', $post_ids )`, or keep `WP_Query`'s `update_post_meta_cache` on.
   - `get_fields()` formats every field. For 3 of 40 fields, call `get_field()` three times.
   - `get_field( 'x', $id, false )` returns the raw value and skips loading a `WP_Post`.
   - `get_field( 'x', 'option' )` is not per-post cached. Wrap repeated reads in a static or transient.
   - Use `acf/pre_load_value` to replace formatting in hot paths.
7. **Save hooks.** `acf/validate_value/name=<field>` for inline errors. `acf/save_post` priority below 10 sees old values; above 10 sees new ones.
8. **REST and blocks.** `show_in_rest => true` exposes raw values under `acf`. When the shape matters (image URL, not ID), add a computed `register_rest_field` with a schema. Prefer Block Bindings over an ACF Block when a core block only needs one attribute from a field. Use an ACF Block when output is truly custom.
9. **Migration risk — flag, do not proceed silently.**

| Move | What breaks |
|---|---|
| ACF PRO → SCF | Test on staging. Check that every field type and PRO-only feature in use exists in SCF. Report gaps before touching anything. |
| Change a field `key` | Every saved value orphans. Needs a `_<name>` meta migration. |
| Repeater → CPT | Data migration that walks `name_<i>_<sub>` keys in index order. |
| UI groups → JSON sync | Export existing groups first, or the load path overwrites them. |

## Self-Review (before marking done)

Fix what would be a finding under `${CLAUDE_PLUGIN_ROOT}/skills/_review-finding-contract.md`: a concrete failure or cost in your change. Show command output and snippets as evidence, not "I followed WPCS."

- [ ] `phpcs --standard=WordPress` passes (when available)
- [ ] Each rule in `## Security` holds
- [ ] Hook priority and accepted-args count match the callback
- [ ] No hardcoded paths (`plugin_dir_path()`, `get_template_directory()`)
- [ ] Every code path handles errors; no silent failures
- [ ] No WHAT-comments, no padded docblocks (P7)

## Failure Modes

| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| ACF field returns `false`/`null` | Wrong post ID or location rules | Check `$post_id` and group location rules |
| ACF field returns raw ID, not object | Written with `update_post_meta`; `_<name>` row stale | Rewrite with `update_field`; set `_<name>` to the field key |
| `meta_query` on Repeater sub-field finds nothing | Index is inside the key | Re-model as CPT + Relationship or custom table |
| Field group exists locally, not on staging | Group lives only in the DB | Move to PHP registration or JSON sync, then commit |
| Repeater empty after plugin switch | ACF free active, or a field type missing in the new plugin | Report. Restore PRO or SCF, or migrate data out of the Repeater |
| Slow archive with many ACF reads | Unprimed meta cache in loop | `update_meta_cache( 'post', $post_ids )` |
| Custom table not created | `dbDelta()` format | One field per line, two spaces after `PRIMARY KEY` |

## Stop, Ask, or Report

- ACF PRO feature needed but only ACF free installed → tell the user; do not substitute a serialized-array workaround silently.
- A Repeater sub-field must be queryable or sortable → stop; propose a CPT or custom table first.
- A field `key` must change on a site with content, and no approval names it → stop, report the migration cost, and get the user's approval.
- Security issue in existing code that your task is not to fix → do not fix it silently. Critical (exploitable now, or an exposed key) → stop and tell the user. Lower → list it in your report and continue.
- Conflict with another plugin → report it; do not edit third-party code.

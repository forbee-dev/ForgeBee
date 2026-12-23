---
name: wordpress-content
description: Use when writing WordPress content, before the first edit — Gutenberg block patterns, ACF-driven content, custom post type entries, WooCommerce product descriptions, or editor formatting.
version: 1.0.0
---

# WordPress Content

**Targets: WordPress 6.x block editor.** Write block markup (`<!-- wp:... -->`) and synced patterns. Drive attributes from post meta with Block Bindings (`metadata.bindings`, `core/post-meta` source), not hardcoded values. Use the Interactivity API (`data-wp-*`) for in-content behavior, not jQuery. Use shortcodes and the Classic editor only on sites triage confirms are classic, and say so.

## Steps

1. Detect block editor or classic editor.
2. Check for ACF Flexible Content layouts; read the field group before you write.
3. Produce content in the matching format.

## Content Rules

- Block markup, never raw HTML, in the block editor. Lists use `wp:list`; CTAs use `wp:buttons`.
- H2 for sections, H3 for subsections. The page title is the H1.
- Every image has descriptive `alt` text and uses a registered size (`medium`, `large`).
- ACF content matches the field group exactly: `acf_fc_layout` names and all required fields.
- WooCommerce: short description (1–2 benefit sentences, primary keyword) is the product `post_excerpt`; long description is block content.
- Excerpts: 150–160 chars, primary keyword, readable alone.
- PHP you write (patterns, filters) follows WPCS with the minimum docblock: one summary line, typed `@param` / `@return`. Comments explain WHY only.

## Reference Library

Block markup, pattern registration, ACF Flexible Content plans, WooCommerce product structure, and excerpt filter: `${CLAUDE_PLUGIN_ROOT}/references/wordpress-content.md`.

## Verification

- [ ] Block markup throughout; heading outline has no skipped levels
- [ ] Alt text on every image
- [ ] ACF data matches the field group structure
- [ ] WooCommerce short/long description split is correct
- [ ] No WHAT-comments, no padded docblocks (P7)
- [ ] Prose passes the self-review in `${CLAUDE_PLUGIN_ROOT}/skills/_ai-writing-patterns.md` (Tier 1 cut, Tier 2 clusters cut)

**Evidence required:** paste the block markup and the H2/H3 outline, not "I formatted the content."

## Never
- Never create blocks without block.json metadata.
- Never hardcode content in templates — use block attributes, bindings, or ACF fields.
- Never skip a check of the editor preview rendering.

## Failure Modes

| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| Content broken in editor | Raw HTML, not block markup | Convert to `<!-- wp:... -->` blocks |
| ACF fields empty | Layout or field names do not match | Match `acf_fc_layout` to registered layouts |
| Excerpt too long in archives | No manual excerpt | Add one, or filter `excerpt_length` |
| WooCommerce short description missing | Text in the wrong field | Put it in `post_excerpt` (`$product->set_short_description()`) |
| Block pattern missing | Not registered, or wrong category | Call `register_block_pattern()` on `init` |

## Related Guides

The work also covers one of these → load that skill too, or name the part that you leave open:
- Custom block development → `wordpress-frontend`.
- Changes to ACF field groups or the WooCommerce product structure → `wordpress-backend`.

---
name: wordpress-frontend
description: Use when building or changing WordPress block or classic themes, before the first edit — templates, template hierarchy, template parts, theme.json, or front-end assets.
version: 1.0.0
---

# WordPress Frontend

**Targets: WordPress 6.9 / 7.x block themes, `theme.json` v3.** Build block (FSE) themes: HTML templates, template parts, synced patterns, Site Editor first. Register blocks with block.json `apiVersion` 3 + `register_block_type_from_metadata`. Blocks must work in the iframed editor: no `window` or `document` globals. Front-end behavior uses the Interactivity API (`data-wp-*` + `@wordpress/interactivity`, loaded via `viewScriptModule`), not jQuery. Dynamic attributes use Block Bindings (`register_block_bindings_source`, `metadata.bindings`), not custom render hacks. Classic PHP themes and the Customizer are maintenance-only: use them when triage confirms a classic theme, and say so.

## Steps

1. Detect theme type: block (`theme.json` + `templates/`) or classic (`functions.php` + PHP templates).
2. Match existing naming, structure, and template-part use.
3. Put colors, fonts, and sizes in `theme.json` tokens or CSS custom properties, never hardcoded.
4. Check the result in the editor preview and on the front end.

## Code Standards

PHP follows WPCS. WPCS requires a docblock on each file, class, and function; write the minimum: one summary line, typed `@param` / `@return`, `@package` on files, `@since` only if the project uses it. JS follows the same minimum where JSDoc is required. Comments explain WHY only.

```php
/**
 * Enqueues front-end assets.
 */
function mytheme_enqueue_assets() {
	wp_enqueue_style( 'mytheme', get_stylesheet_uri(), array(), MYTHEME_VERSION );
	wp_enqueue_script(
		'mytheme',
		get_theme_file_uri( 'assets/js/main.js' ),
		array(),
		MYTHEME_VERSION,
		array( 'strategy' => 'defer' )
	);
}
add_action( 'wp_enqueue_scripts', 'mytheme_enqueue_assets' );
```

## Reference Library

Block theme tree, `theme.json` v3 sample, block and classic templates, enqueue and editor-style setup: `${CLAUDE_PLUGIN_ROOT}/references/wordpress-frontend.md`.

## Self-Review (before marking done)

Fix what would be a finding under `${CLAUDE_PLUGIN_ROOT}/skills/_review-finding-contract.md`: a concrete failure or cost in your change. Evidence: template paths, rendering confirmation, responsive results — not "I created the template."

- [ ] Correct template for each content type; `theme.json` validates against its schema
- [ ] Templates render in the Site Editor without errors; editor styles match the front end
- [ ] Enqueued assets load (no 404s) with dependencies declared
- [ ] ACF Blocks render in preview mode
- [ ] All output escaped; URLs from `home_url()` / `get_theme_file_uri()`; data to JS via `wp_add_inline_script()` or script-module data, never unescaped inline
- [ ] Missing fields and data have graceful fallbacks
- [ ] Semantic landmarks and heading order; alt text; keyboard access; WCAG AA contrast
- [ ] No overflow at 320px, 768px, 1024px+; touch targets ≥ 44×44px
- [ ] No WHAT-comments, no padded docblocks (P7)

<!-- web-css-rules -->
## Web CSS rules (web UI only)

- Use relative units (`rem`, `em`, `%`) for sizes and spacing. Use `px` only for borders and `max-width`. Leave the root font size at the browser default (or `100%`). Write media queries in `em`.
- Keep component styles in the component, or in the framework's scoped styling. Global files hold tokens, resets, and base element styles only.
- Theme a UI library through its theming API first (tokens, variables, theme config). Override a class only when the API has no setting: scope it to the component and add a WHY comment.

## Never
- Never output unescaped data in templates.
- Never enqueue scripts or styles without declared dependencies.
- Never hardcode URLs.

## Failure Modes

| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| Block template shows raw HTML | Block comment syntax error | Fix `<!-- wp:name -->` markup; validate in the editor |
| `theme.json` settings ignored | Wrong version or invalid JSON | Set `"version": 3`, validate, clear cache |
| Template not used for a post type | File name does not match the registered slug | Name it `single-<exact-slug>.html` |
| Editor differs from front end | No `add_editor_style()`, or specificity | Enqueue editor styles; match specificity |
| ACF Block blank in editor | No render callback, or wrong mode | Set `renderCallback` and `"mode": "preview"` in block.json |
| Assets not loading | Wrong path, or hook not firing | Check the file path and the `wp_enqueue_*` hook |

## Stop, Ask, or Report

- Visual decision needed (layout, spacing, color) → ask the user; do not guess.
- Block editor compatibility issue → check the WordPress version; report the minimum.
- ACF PRO feature needed → confirm ACF PRO or SCF is installed before building blocks.

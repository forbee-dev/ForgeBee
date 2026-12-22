---
name: wp-design-system
description: Use when working on WordPress block design systems, before the first edit — theme.json tokens, Figma variables to presets, patterns, block variations, token drift, or theme.json vs SCSS ownership.
version: 1.0.0
---

# WordPress Design System

**Targets: WordPress 6.9 / 7.x block themes, `theme.json` v3.** Prefer `theme.json` presets over hardcoded CSS, `settings.custom` for tokens core has no slot for, block style variations as `styles/*.json`, patterns from `patterns/` with header comments, and Block Bindings for dynamic core-block attributes. Classic and hybrid themes exist; detect before assuming.

## Steps

1. Read the token spec (`tokens.json` / `tokens.md`) first if one exists. It outranks any grep.
2. Establish layer ownership before changing any value (below). This is the most common source of wrong fixes.
3. Match existing conventions: naming, file layout, authored vs. generated `theme.json`.
4. Change the value only in the layer that owns it.
5. Verify from the built CSS custom properties, not by assumption.

## Layer ownership — resolve first

`theme.json` presets and SCSS utilities collide by name and differ by value. Slug `xl` emits `.has-xl-font-size`; an SCSS `.text-xl` can carry another value. Only one applies to a given element.

**Rule: core blocks take typography, color, and spacing from `theme.json`. Custom blocks take them from their own stylesheet.**

```
core/paragraph, core/heading, core/button, core/table  → theme.json presets (.has-*-font-size, .has-*-color)
custom/your-block, and any BEM class you authored      → SCSS / block stylesheet
```

Drawing a core paragraph at the SCSS value, or "fixing" a correct preset to match SCSS, is the classic failure. Confirm ownership from generated output:

```bash
rg -n -g 'theme.json' '"slug"|"size"|"fontSizes"|"spacingSizes"'
rg -n --type=css -- '--wp--preset--font-size--xl|\.text-xl' build/ dist/ 2>/dev/null
```

## Token pipeline

One direction is authoritative; generate the rest. Pick one per project and write it down:

1. **Figma variables authored, `theme.json` generated** through a token spec. Use when designers own the palette.
2. **`theme.json` authored, Figma mirrored.** Use when engineering owns the palette. Required during any audit by `figma-code-sync`'s ONE LAW: code wins.

Rules:
- Every token needs a consumer. Record zero-consumer tokens for deletion; do not mirror them forward.
- Do not re-alias a shared primitive to fill one semantic slot — it corrupts every other consumer.
- Near-identical values are usually deliberate. Verify in source before merging them.
- In `theme.json` v3, a preset that reuses a core default slug does not replace the default. Set `settings.typography.defaultFontSizes` or `settings.spacing.defaultSpacingSizes` to `false` to override core sizes.
- The Figma Variables REST API needs an Enterprise plan. Without one, read variables through the Plugin API or the Figma MCP (`get_variable_defs`).
- Code Connect has no PHP or WordPress target. Map only the React or HTML front-end components, and check Figma's docs for current targets.
- `settings.custom` keys emit kebab-cased `--wp--custom--*`: `{"custom":{"lineHeight":{"tight":1.1}}}` → `--wp--custom--line-height--tight`. Read the emitted name before using it in SCSS.

## Components: pattern, variation, or block?

| Need | Use | Notes |
|---|---|---|
| Fixed composition of existing blocks | **Pattern** (`patterns/*.php`) | Copied into the post; later edits do not propagate. |
| Same composition, centrally updatable | **Synced pattern** (`wp_block`) | Propagates; users can unsync. |
| Visual variant of an existing block | **Block style variation** | Cheapest. Prefer it over a new block. |
| New markup or behavior | **Custom block** | Needs deprecations forever. Justify it. |
| Core block attribute from data | **Block Bindings** | Keeps core markup. |

Choose the cheapest option that meets the need. A custom block where a variation would do forces a markup migration on every design change.

## Saved-content safety

Changing a custom block's `save()` output or attribute shape invalidates saved content. Before you do:

1. Add a new `deprecated` entry that preserves the old shape.
2. Confirm existing posts show no "unexpected content" warning.
3. If an attribute changes meaning, not shape, a content migration is needed. Escalate.

## Code Standards

PHP (pattern headers, `register_block_style`, render files) follows WPCS. WPCS requires file, class, and function docblocks; write the minimum: one summary line, typed `@param` / `@return`, `@since` only if the project uses it. JSDoc only on exported functions. SCSS comments explain WHY a value departs from a token, nothing else.

<!-- web-css-rules -->
## Web CSS rules (web UI only)

- Use relative units (`rem`, `em`, `%`) for sizes and spacing. Use `px` only for borders and `max-width`. Leave the root font size at the browser default (or `100%`). Write media queries in `em`.
- Keep component styles in the component, or in the framework's scoped styling. Global files hold tokens, resets, and base element styles only.
- Theme a UI library through its theming API first (tokens, variables, theme config). Override a class only when the API has no setting: scope it to the component and add a WHY comment.

## Never
- Never hardcode a value a `theme.json` preset defines — use `var(--wp--preset--*)`.
- Never change a shipped `theme.json` slug; saved content holds `has-<slug>-*` classes.
- Never edit an existing `deprecated` entry — add a new one.
- Never unify near-identical tokens without confirming them in source.
- Never resolve a `has-*` class before establishing layer ownership.
- Never treat a Figma value as authoritative during an audit — see `figma-code-sync`.
- Follow P7 — Lean Output (comments say why; minimal docblocks; no filler in reports).

## Failure Modes

| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| `theme.json` change has no effect | Cached stylesheet, or SCSS specificity wins | `wp cache flush`; check shipped CSS specificity |
| Core block wrong size, custom blocks right | SCSS value applied where a preset owns the element | Resolve ownership; revert the SCSS-derived value |
| `--wp--custom--*` undefined in SCSS | Emitted name differs after kebab-casing | Read the generated CSS |
| "Unexpected content" after design change | `save()` changed without a deprecation | Add a deprecation for the old shape |
| Pattern edits do not reach pages | Unsynced patterns copy at insert | Expected; use a synced pattern or template part |
| Token looks used but has no consumer | Census hit in `node_modules/` or `vendor/` | Re-run excluding vendored trees |
| Palette color missing in editor | Declared only in SCSS | Add the preset; consume the generated property |
| Core font sizes still show beside theme sizes | v3 keeps default presets | Set `defaultFontSizes` / `defaultSpacingSizes` to `false` |

## Stop, Ask, or Report

- Change would alter a shipped slug → stop, report the saved-content impact, and get the user's approval.
- Attribute meaning changes and a deprecation cannot cover it → stop; a migration is a separate decision.
- Figma and code disagree → code wins; report the Figma defect.
- No token spec and tokens duplicated across `theme.json` and SCSS → propose a spec before adding more.
- A new custom block is requested where a variation would serve → say so before building.

## Self-Review (before marking done)

- [ ] Every changed value lives in the layer that owns it
- [ ] No hardcoded value duplicates a preset
- [ ] Generated custom-property names verified from output
- [ ] Saved content still parses where markup changed
- [ ] Karpathy P1–P4: every changed line traces to the request; no adjacent tidying
- [ ] No WHAT-comments, no padded docblocks (P7)

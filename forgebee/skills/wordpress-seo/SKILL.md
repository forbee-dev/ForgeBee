---
name: wordpress-seo
description: Use when building or changing WordPress SEO, before the first edit — Yoast or RankMath filters, XML sitemaps, permalinks, schema markup, or WooCommerce product SEO.
version: 1.0.0
---

# WordPress SEO

**Targets: WordPress 6.x.** Control Yoast SEO / RankMath through their public filters. Use the core XML sitemap (`wp_sitemaps_*` filters) when no SEO plugin owns sitemaps. Emit JSON-LD from block themes and templates. Use `register_meta` with `show_in_rest` or Block Bindings so custom-field content is indexable. Block themes and FSE templates need server-rendered metadata. Classic-theme `wp_head` injection is the fallback for non-block themes; say so when you use it.

## Steps

1. Find the SEO plugin (Yoast, RankMath, or none).
2. Audit the WordPress SEO configuration.
3. Fix with WP-native patterns. Code follows WPCS.

## Reference Library

Patterns (Yoast/RankMath filters, core sitemaps, CPT permalinks, WooCommerce schema, ACF content analysis, FAQ schema) live in `${CLAUDE_PLUGIN_ROOT}/references/wordpress-seo.md`. Read it when you need a template.

## Verification

- [ ] SEO plugin settings checked in `wp_options`
- [ ] Every public CPT has rewrite rules and is in the sitemap
- [ ] Permalinks use slugs (no `?p=123`)
- [ ] JSON-LD on the rendered page passes the Rich Results Test
- [ ] WooCommerce products have Product schema with price, availability, brand
- [ ] No duplicate titles or meta descriptions
- [ ] ACF content reaches the SEO plugin's content analysis
- [ ] `robots.txt` allows public content and blocks admin
- [ ] XML sitemap loads and lists every public post type
- [ ] No WHAT-comments, no padded docblocks (P7)

## Never
- Override the user's Yoast/RankMath settings without a documented reason.
- Output two canonical URLs for one page.
- Ship a multilingual site without hreflang.

## Failure Modes

| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| Pages not indexed | `noindex` or `robots.txt` block | Check the plugin's indexing settings per post type |
| Duplicate content | Missing canonicals | Set canonicals in the SEO plugin; check paginated archives |
| Schema errors | Invalid JSON-LD | Fix property types with the Rich Results Test |
| Sitemap 404 | Rewrite rules not flushed | Re-save permalinks or `flush_rewrite_rules()` once |
| Products missing schema | WC structured data disabled or overridden | Trace the `woocommerce_structured_data_product` filter chain |
| ACF content not analyzed | Analysis runs in JS; PHP filters do not reach it | ACF Content Analysis for Yoast SEO, or RankMath `rank_math_content` JS filter |
| CPT permalink conflicts | Overlapping rewrite slugs | Unique slugs, then flush once |

## Related Guides

The work also covers one of these → load that skill too, or name the part that you leave open:
- Schema needs CPT changes, or WooCommerce schema needs product data restructuring → `wordpress-backend`.

## Stop, Ask, or Report

- SEO plugin conflicts with the theme or another plugin → recommend disabling the conflicting plugin, and ask the user first.

---
name: nextjs-content
description: Use when writing content or its pipeline in Next.js, before the first edit — MDX, Velite, Fumadocs, or Contentlayer collections, frontmatter, RSS, or static generation.
version: 1.0.0
---

# Next.js Content

**Targets: Next.js 16 App Router** (Next 15 still works). Match what the project already uses first. For new collections, use **Velite** (Zod-validated) or **Fumadocs** (docs-first); Nextra is also fine for docs. **Contentlayer is archived** — touch it only in projects that already depend on it, and add a migration note to Velite.

## Steps

1. Find the content approach (MDX files, CMS, Velite, Contentlayer).
2. Match existing content patterns.
3. Write the content in that format.

## Reference Library

Patterns (MDX post, Velite schema, post page, components map, RSS, content rules) live in `${CLAUDE_PLUGIN_ROOT}/references/nextjs-content.md`. Read it when you need a template.

## Verification

- [ ] `npm run build` succeeds (MDX compiles)
- [ ] Frontmatter has every field the collection schema requires
- [ ] Custom MDX components render in the blog layout
- [ ] `generateStaticParams` returns the new slug
- [ ] OpenGraph metadata is correct in page source
- [ ] Images use `next/image` and have alt text
- [ ] External links have `rel="noopener noreferrer"`
- [ ] Custom MDX components render no unsanitized HTML and hold no secrets
- [ ] RSS feed includes the new post
- [ ] Prose passes the self-review in `${CLAUDE_PLUGIN_ROOT}/skills/_ai-writing-patterns.md` (Tier 1 cut, Tier 2 clusters cut)

**Evidence required:** paste the `npm run build` output and the rendered OG metadata — not "the post renders."

## Never
- Render per-request what could be static. Content pages use static generation.
- Hardcode content in components. Use MDX, a CMS, or content collections.
- Use a raw `<img>`. Use `next/image`.

## Failure Modes

| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| MDX build fails | Invalid JSX in content | Escape `<` and `{`; close tags |
| Custom component not rendering | Missing from `mdxComponents` | Add it to the map |
| Blog post 404 | Slug missing from `generateStaticParams` | Check the collection pattern (Velite `pattern` / Contentlayer `filePathPattern`) |
| Images not displaying | Wrong path | Use `/public/blog/` or import the image |
| Frontmatter date error | Wrong format | Use `YYYY-MM-DD` or full ISO |
| RSS shows old content | Stale build cache | Delete `.velite` or `.contentlayer`, rebuild |

## Related Guides

The work also covers one of these → load that skill too, or name the part that you leave open:
- New interactive components, layout or route structure beyond content pages, Server Actions, data-fetching architecture, or design-system changes → `nextjs-frontend`.
- Supabase-backed dynamic data → `supabase-specialist`.

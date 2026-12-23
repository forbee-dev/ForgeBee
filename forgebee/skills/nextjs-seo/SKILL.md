---
name: nextjs-seo
description: Use when building or changing SEO in Next.js, before the first edit — Metadata API, sitemap.ts, robots.ts, OG images, JSON-LD, or next-seo for the Pages Router.
version: 1.0.0
---

# Next.js SEO

**Targets: Next.js 16 / React 19 / App Router** (Next 15 still works; skip Cache Components there). Use the Metadata API (`generateMetadata`, `metadata` export, `metadataBase`), file conventions (`sitemap.ts`, `robots.ts`, `opengraph-image.tsx`, `twitter-image.tsx`), and `ImageResponse` from `next/og`. `params` and `searchParams` are Promises — await them in `generateMetadata`. `next-seo` is for Pages Router projects only; say so when you use it.

## Steps

1. Confirm the router (App or Pages).
2. Audit the Next.js SEO implementation.
3. Fix with Next.js-native patterns.

## Reference Library

Patterns (metadata, sitemap, robots, OG images, JSON-LD, next-seo) live in `${CLAUDE_PLUGIN_ROOT}/references/nextjs-seo.md`. Read it when you need a template.

## Verification

- [ ] Every public page has a unique `title` and `description`
- [ ] `generateMetadata` uses real data, not hardcoded strings
- [ ] `metadataBase` and `title.template` set in the root layout
- [ ] Canonical URL on every page, including paginated ones
- [ ] `sitemap.ts` lists all public routes with accurate `lastModified`
- [ ] `robots.ts` blocks `/api/`, `/admin/`, and private routes
- [ ] OG image route renders
- [ ] JSON-LD passes the Google Rich Results Test and escapes `<`
- [ ] SEO-critical content renders in Server Components, not client-only
- [ ] Cached pages have a freshness that fits the content: `revalidate` on Next 15; `cacheLife()` + `cacheTag()` with `cacheComponents` on Next 16
- [ ] `generateMetadata` leaks no secrets into metadata

**Evidence required:** paste the `npm run build` output and the rendered `<head>` for one page — not "metadata is correct."

## Never
- Ship a public page without a `metadata` export or `generateMetadata`.
- Hardcode OG image URLs where an `opengraph-image` route can generate them.
- Skip `sitemap.ts` and `robots.ts`.

## Failure Modes

| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| Metadata missing from page source | Exported from a Client Component | Move it to the Server Component `page.tsx`/`layout.tsx` |
| OG image returns 500 | Unsupported CSS or missing font | Use flexbox only, bundle the font, simplify JSX |
| Sitemap missing dynamic routes | No data fetch in `sitemap.ts` | Fetch every dynamic segment |
| Google sees stale content | `revalidate` / `cacheLife` too long | Shorten it, or invalidate on demand from a webhook (`revalidateTag(tag, 'max')`) |
| Duplicate site name in titles | No `title.template` | Set `title: { template: '%s | Site' }` in root layout |
| JSON-LD not in page source | Rendered in a Client Component | Move it to a Server Component |
| `metadataBase` warning | Not set in root layout | `metadataBase: new URL('https://yourdomain.com')` |

## Related Guides

The work also covers one of these → load that skill too, or name the part that you leave open:
- SEO needs data-fetching changes → `nextjs-frontend`.
- Supabase content is not SSR-friendly → `nextjs-frontend` and `supabase-specialist`.

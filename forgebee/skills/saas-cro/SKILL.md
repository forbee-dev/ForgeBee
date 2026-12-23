---
name: saas-cro
description: Use when changing a SaaS site in React or Next.js to improve conversion, before the first edit — landing pages, pricing pages, signup flows, or A/B tests.
version: 1.0.0
---

# SaaS Conversion

**Targets: Next.js 16 / React 19 / App Router.** Server Components for above-the-fold marketing content (no client JS in hero and social proof). Server Actions with `useActionState`/`useFormStatus` for signup. A/B assignment in the proxy (`proxy.ts`; `middleware.ts` before Next 16) or a cookie, before first paint, so no variant flash. `next/image` and `next/font` for LCP. Pages Router only when triage says so; say so when you fall back.

## Steps

1. Name the conversion flow to optimize.
2. Audit it against the checks below.
3. Implement the fixes in React/Next.js.

## Reference Library

Patterns (pricing page, multi-step signup, social proof, server-side A/B, exit intent) live in `${CLAUDE_PLUGIN_ROOT}/references/saas-cro.md`. Read it when you need a template.

## Verification

- [ ] Pricing page defaults to annual billing (anchoring)
- [ ] Recommended plan is visually highlighted (Von Restorff)
- [ ] Signup: email only on step 1, at most 3 fields per step (Hick's Law)
- [ ] "No credit card required" visible near the CTA
- [ ] Real social proof (logos, metrics, testimonials) above the fold
- [ ] A/B assignments tracked in analytics
- [ ] Exit intent fires once per session, desktop only
- [ ] CTAs state a benefit ("Start building", not "Submit")
- [ ] Mobile: sticky CTA visible, touch targets ≥44px

## Self-Review (before marking done)

- [ ] Inputs validated; no secrets in the client bundle; no unsanitized `dangerouslySetInnerHTML`
- [ ] A/B and analytics code does not block render and sends no PII
- [ ] No dead test variants left in; matches existing component patterns
- [ ] Build and type-check pass
- [ ] No WHAT-comments, no padded docblocks (P7)

**Evidence required:** the diff and the build/type-check output — not "the page should convert better."

<!-- web-css-rules -->
## Web CSS rules (web UI only)

- Use relative units (`rem`, `em`, `%`) for sizes and spacing. Use `px` only for borders and `max-width`. Leave the root font size at the browser default (or `100%`). Write media queries in `em`.
- Keep component styles in the component, or in the framework's scoped styling. Global files hold tokens, resets, and base element styles only.
- Theme a UI library through its theming API first (tokens, variables, theme config). Override a class only when the API has no setting: scope it to the component and add a WHY comment.

## Never
- Recommend pricing changes without competitor analysis.
- Optimize a signup flow without tracking the full funnel.
- Run an A/B test without a significance threshold set in advance.

## Failure Modes

| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| Pricing toggle resets | Held in local state only | Store it in a URL param |
| Flash of wrong A/B variant | Client-side assignment | Assign in the proxy via cookie |
| Exit intent fires on mobile | `mouseout` unreliable on touch | Gate on `(pointer: fine)`; use a scroll trigger on mobile |
| High signup abandonment | Too many fields, no progress | Cut fields, add progress, autofocus first field |
| Social proof feels fake | Round, generic numbers | Use real metrics, real company names, recent dates |
| High pricing-page bounce | Tiers look the same | Add a comparison table; highlight differences |

## Related Guides

The work also covers one of these → load that skill too, or name the part that you leave open:
- Page structure, Server Actions, or caching beyond the conversion change → `nextjs-frontend`.

## Stop, Ask, or Report

- Pricing needs Stripe changes → ask the user first. Playbook: the `/payments` command.
- A/B testing needs server-side infrastructure, or the funnel needs analytics setup → tell the user before you build on it.

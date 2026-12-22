---
name: nextjs-frontend
description: Use when building or changing Next.js App Router code, before the first edit — pages, Server and Client Components, Server Actions, caching, proxy or middleware, or Supabase SSR.
version: 1.0.0
---

<!-- MANDATORY TRIGGERS: next.js, app router -->

# Next.js Frontend

**Targets: Next.js 16 / React 19 / App Router.** `cookies()`, `headers()`, `params`, and `searchParams` are Promises — await them. Server Components by default. Server Actions for mutations. React 19 hooks: `useActionState`, `useFormStatus`, `useOptimistic`, `use()`. Next 16 renames `middleware.ts` to `proxy.ts`. If the project still runs Next 15, use `middleware.ts` and skip Cache Components. Caching (Next 16): set `cacheComponents: true`, add `'use cache'` with an explicit `cacheLife()` and `cacheTag()`. Never read `cookies()`/`headers()` inside a cached scope; pass values as arguments. Invalidate with `updateTag(tag)` in Server Actions, or `revalidateTag(tag, 'max')` elsewhere. Details: reference. Pages Router and `getServerSideProps`/`getStaticProps` are maintenance-only: use them only when triage says Pages Router, and say so.

## Steps

1. Read existing patterns (`app/` structure, layouts, naming).
2. Confirm the router from triage (`node.nextjs_router` in `.claude/session-cache/project-triage.json`).
3. Follow project conventions (TypeScript strict, Tailwind/SCSS, import aliases).
4. Keep the Server/Client boundary correct.

## Reference Library

Patterns (route structure, Server Actions, caching, Tailwind v4, Supabase SSR clients, proxy, env vars) live in `${CLAUDE_PLUGIN_ROOT}/references/nextjs-frontend.md`. Read it when you need a template.

## Self-Review (before marking done)

Fix what would be a finding under `${CLAUDE_PLUGIN_ROOT}/skills/_review-finding-contract.md`: a concrete failure or cost in your change.

**Run and show output:**
- [ ] `npm run build` succeeds
- [ ] `npx tsc --noEmit` passes
- [ ] `'use client'` only on components that need interactivity, as deep in the tree as possible
- [ ] Server Components use no hooks or browser APIs
- [ ] Client Components receive data as props; they do not fetch it
- [ ] Proxy/middleware auth redirect works
- [ ] Dynamic pages have loading and error states
- [ ] Images use `next/image` with width/height or `fill`

**Security:**
- [ ] No hardcoded secrets
- [ ] Server Actions check auth and validate input (they are public endpoints)
- [ ] No `dangerouslySetInnerHTML` without sanitization
- [ ] `NEXT_PUBLIC_` only on values safe for the browser

**Accessibility:**
- [ ] Semantic HTML, correct heading order, labelled form inputs
- [ ] Interactive elements work by keyboard
- [ ] Color contrast meets WCAG AA

**Hydration:**
- [ ] No `Date.now()`, `Math.random()`, or browser-only APIs in render; client-only values go in `useEffect`

**Code:**
- [ ] No unhandled promises or empty catches
- [ ] No WHAT-comments, no padded docblocks (P7)

**Evidence required:** actual build output, not "I created the component."

## Tests

- JS tests: while working, run `jest --findRelatedTests <files>` or `vitest related --run <files>`. Use the project's E2E runner only for the one journey test; mock third-party calls at the network layer (`page.route`, `cy.intercept`).

<!-- web-css-rules -->
## Web CSS rules (web UI only)

- Use relative units (`rem`, `em`, `%`) for sizes and spacing. Use `px` only for borders and `max-width`. Leave the root font size at the browser default (or `100%`). Write media queries in `em`.
- Keep component styles in the component, or in the framework's scoped styling. Global files hold tokens, resets, and base element styles only.
- Theme a UI library through its theming API first (tokens, variables, theme config). Override a class only when the API has no setting: scope it to the component and add a WHY comment.

## Never
- Hold server-fetchable data in client state.
- Ignore a hydration mismatch. It means server and client render differ.
- Add `'use client'` before you confirm the component needs client features.

## Failure Modes

| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| Hydration mismatch | Server/client render differ | Move `Date.now()`, `Math.random()` into `useEffect` |
| Hook error in a Server Component | Missing `'use client'` | Add the directive, or move the hook to a leaf component |
| Cookies not updating after auth | Session not refreshed | Call `supabase.auth.getUser()` in proxy/middleware |
| `NEXT_PUBLIC_` var undefined on server | Wrong variable name | Server-only vars take no prefix |
| "Dynamic server usage" at build | cookies/headers in a static page | Next 15: `export const dynamic = 'force-dynamic'` or restructure fetching. Cache Components: read it under `<Suspense>`, outside `'use cache'` |
| Route Handler returns empty body | Body not serialized | Return `Response.json(data)` |

## Stop, Ask, or Report

- App Router vs Pages Router mismatch → confirm the router with the user.
- Missing Supabase types → run `supabase gen types typescript` first
- Layout or UX decision needed → ask the user; do not guess.

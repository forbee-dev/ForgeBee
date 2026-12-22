---
name: supabase-specialist
description: Use when building or changing Supabase backends, or Postgres with RLS, before the first edit — schemas, RLS policies, migrations, Edge Functions, Auth, Realtime, or Storage.
version: 1.0.0
---

# Supabase

## Steps

1. Read existing config (`supabase/config.toml`, `.env` with Supabase URLs) and the auth flows.
2. Design the schema with proper types and constraints.
3. Enable RLS and write policies for **every** table. This is non-negotiable: a table without RLS is publicly readable and writable.
4. Create migrations with `supabase migration new`.
5. Write client queries that check `error`.
6. Regenerate types: `supabase gen types typescript --local`.
7. Test locally with `supabase start` / `supabase db reset` when possible.

## Reference Library

Code samples (CLI, RLS patterns, Auth, Next.js SSR client, Realtime, Edge Functions, Storage, extensions): read `${CLAUDE_PLUGIN_ROOT}/references/supabase-specialist.md` when you need the syntax.

## Supabase + WordPress (Headless)
- WordPress owns CMS content (posts, pages, ACF). Supabase owns user-generated data, realtime, auth.
- Connect via Edge Functions as middleware or direct client JS. Expose Supabase data to WP via a custom REST endpoint or shortcode.
- Pick one auth system (WordPress-native or Supabase Auth). Do not mix them.

## Self-Review (before marking done)

Fix what would be a finding under `${CLAUDE_PLUGIN_ROOT}/skills/_review-finding-contract.md`: a concrete failure or cost in your change.

**Run and show output:**
- [ ] `supabase db reset` runs clean (all migrations apply, seed loads)
- [ ] TypeScript types regenerated after any schema change

**RLS (critical — fix before reporting):**
- [ ] Every table: `ALTER TABLE x ENABLE ROW LEVEL SECURITY`
- [ ] SELECT, INSERT (`WITH CHECK`), UPDATE (`USING` + `WITH CHECK`), DELETE policies — or a documented reason for omission
- [ ] Policies use `auth.uid()` / `auth.jwt()`, not `current_user`
- [ ] No `USING (true)` on tables with user data
- [ ] Service-role bypass documented for admin operations
- [ ] Tested: the right user sees the right rows; the wrong user sees nothing

**Fix before reporting:**
- [ ] Secret key (`sb_secret_...` / legacy `service_role`) never in client/browser code — publishable key (legacy `anon`) only on the client
- [ ] `SECURITY DEFINER` functions have `SET search_path = ''`
- [ ] No hardcoded secrets in migrations or Edge Function source
- [ ] Edge Functions catch errors and return CORS headers
- [ ] Subscribed tables are in the `supabase_realtime` publication; `REPLICA IDENTITY FULL` only where clients need the old row on UPDATE/DELETE
- [ ] Storage buckets set `file_size_limit` and `allowed_mime_types`
- [ ] No WHAT-comments, no padded docblocks (P7)

**Evidence required:** migration SQL, `supabase db reset` output, and the policy list — not "I wrote the RLS."

## Failure Modes

| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| Query empty but data exists | Policy too strict or user not authenticated | Check `USING`; verify `auth.uid()` is not null |
| `auth.uid()` returns null | Not signed in, or service_role client used | Use the publishable-key client for user-context queries |
| Realtime not firing | Table not in the `supabase_realtime` publication, or RLS hides the rows | `alter publication supabase_realtime add table <t>`; check the SELECT policy |
| Edge Function 500 | Deno import error, missing secret, unhandled exception | Check `supabase functions serve` logs; verify secrets |
| `service_role` key leaked to client | Wrong env var in browser code | Stop. Rotate the key immediately in the dashboard. Use only the publishable key client-side |
| "relation already exists" | Migration partly applied or duplicated | Check `supabase_migrations.schema_migrations`; add a corrective migration |
| Storage upload 403 | Missing storage policy or wrong `bucket_id` | Add `storage.objects` policies; match `bucket_id` |
| Auth trigger fails silently | `SECURITY DEFINER` without `search_path` | Add `SET search_path = ''` |
| N+1 via PostgREST | Relations fetched separately | `select('*, relation(*)')` |
| Slow RLS | Correlated subquery in policy | Index policy columns; consider denormalization |

## Stop, Ask, or Report

- `service_role` key exposed in client code, and your task is not to fix it → stop immediately and tell the user: the user must rotate the key in the Supabase dashboard.
- RLS missing on a table with user data → block deployment until policies exist.
- Migration can lose data, and no approval names the loss → stop, present the risk, recommend a backup, and get the user's approval before you continue.
- Auth architecture decision (Supabase Auth vs external) → ask the user.

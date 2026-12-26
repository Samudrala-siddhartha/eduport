# EduPort account-data security

## Scope

EduPort stores account data in the `public` schema. Row Level Security (RLS) is enabled on all account tables listed below. The app uses the signed-in user's session; database ownership policies apply to each request. Client-side navigation is not an authorization boundary.

## Access matrix

| Table                   | Signed-in table privileges     | RLS ownership rule                                          |
| ----------------------- | ------------------------------ | ----------------------------------------------------------- |
| `profiles`              | SELECT, INSERT, UPDATE         | `id = auth.uid()`; no user DELETE policy                    |
| `education`             | SELECT, INSERT, UPDATE, DELETE | `user_id = auth.uid()`                                      |
| `experience`            | SELECT, INSERT, UPDATE, DELETE | `user_id = auth.uid()`                                      |
| `skills`                | SELECT, INSERT, UPDATE, DELETE | `user_id = auth.uid()`                                      |
| `target_roles`          | SELECT, INSERT, UPDATE, DELETE | `user_id = auth.uid()`                                      |
| `skill_gap_assessments` | SELECT, INSERT, UPDATE, DELETE | `user_id = auth.uid()`                                      |
| `roadmaps`              | SELECT, INSERT, UPDATE, DELETE | `user_id = auth.uid()`                                      |
| `task_completions`      | SELECT, INSERT, UPDATE, DELETE | `user_id = auth.uid()`                                      |
| `portfolio`             | SELECT, INSERT, UPDATE, DELETE | `user_id = auth.uid()`                                      |
| `user_data`             | SELECT, INSERT, UPDATE, DELETE | `user_id = auth.uid()`                                      |
| `user_roles`            | SELECT only                    | `user_id = auth.uid()`; users cannot assign or change roles |

Anonymous visitors have no table privileges on these account tables. The trusted `service_role` has database privileges and bypasses RLS; its key must never be exposed to browsers or used for normal user requests.

The app-data policy shape is `USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid())`. Profiles use `id` as their owner column. `USING` restricts visible/targetable rows; `WITH CHECK` prevents inserts or updates that claim another user's ID.

## Roles

Roles are stored only in `public.user_roles`, never in profile fields or user-editable metadata. Authenticated users can read their own role rows, but cannot insert, update, or delete assignments. The `public.has_role(uuid, public.app_role)` security-definer helper is executable by authenticated users for role checks and uses a fixed `public` search path. The auth-user trigger creates the profile and initial student role. Admin checks must use this server-controlled table, never browser storage or hardcoded credentials.

## Portfolio shares

Portfolio rows and share-link metadata remain owner-only under current RLS. A share link is not itself a public read grant.

Public reads go through `public.get_shared_portfolio(text)` only:

- The token must match `^[0-9a-f]{64}$`. Tokens are generated from 32 CSPRNG bytes in the browser (`src/lib/share.ts`); legacy `share-...` ids can never resolve.
- `revoked` must not be `true`, and `expiresAt` must parse as a `timestamptz` after `statement_timestamp()`.
- Only sections with `enabled = 'true'` are returned.
- Evidence and project items require `visibleInPortfolio = true`.
- The response whitelist excludes email, phone, file names, storage paths, sizes, external URLs and any other private column.
- The function is `SECURITY DEFINER` with `search_path = pg_catalog, public`, revoked from `PUBLIC`, and granted to `anon` and `authenticated` only.
- There are no anonymous table grants.

Migration `0003_harden_portfolio_shares.sql` replaces the function with these checks.

## Evidence storage

The `evidence` bucket is private (`public = false`) with a 10 MB object limit and a MIME allowlist. `storage.objects` policies allow SELECT/INSERT/UPDATE/DELETE only when:

```sql
bucket_id = 'evidence'
and (storage.foldername(name))[1] = auth.uid()::text
```

There are no anonymous storage policies. The app never calls `getPublicUrl`; previews use short-lived signed URLs. File type, size, extension and magic bytes are validated client-side before upload, and the bucket repeats the MIME/size checks server-side. Migration `0004_evidence_storage.sql` creates the bucket and policies.

## AI server functions

`adaptRoadmap` and `refineResume` are `createServerFn` actions protected by `requireSupabaseAuth`. They use the caller's authenticated Supabase client, so RLS still applies to every read. The gateway key is server-only and never uses a `VITE_` prefix. Output is validated with strict Zod schemas before it reaches the browser, and nothing is written until the user approves.

`public.ai_usage` has RLS enabled and no privileges for `anon` or `authenticated`. Quota counting happens inside `public.consume_ai_quota(int)`, a `SECURITY DEFINER` function granted only to `authenticated`. Migration `0005_ai_usage.sql` creates both.

## Verification

The live database catalog was checked after migration `0001_lock_down_user_data_grants`: all eleven tables have RLS enabled; account-data policies are owner-scoped; `user_roles` is read-only to authenticated users; anonymous users have no table privileges. Recheck grants and policies after schema changes.

Catalog checks used for verification:

```sql
select c.relname, c.relrowsecurity, p.polname, p.polcmd,
       pg_get_expr(p.polqual, p.polrelid) as using_expression,
       pg_get_expr(p.polwithcheck, p.polrelid) as check_expression
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
left join pg_policy p on p.polrelid = c.oid
where n.nspname = 'public' and c.relname in (
  'profiles', 'education', 'experience', 'skills', 'target_roles',
  'skill_gap_assessments', 'roadmaps', 'task_completions',
  'portfolio', 'user_data', 'user_roles'
)
order by c.relname, p.polname;

select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in (
    'profiles', 'education', 'experience', 'skills', 'target_roles',
    'skill_gap_assessments', 'roadmaps', 'task_completions',
    'portfolio', 'user_data', 'user_roles'
  )
  and grantee in ('anon', 'authenticated', 'service_role')
order by table_name, grantee, privilege_type;
```

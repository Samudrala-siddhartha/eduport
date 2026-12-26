# Current work

- [x] Add all 19 requested learning resources with their exact provider links and working outbound links.
- [x] Apply one EduPort-themed logo across the app and browser tab.
- [x] Make resource source details and direct provider links clear across catalogue surfaces; retain exact user-supplied URLs.
- [x] Add secure public portfolio shares that expose only enabled sections and expire/revoke correctly.
- [x] Add private evidence file uploads with owner-only access and existing unsafe-file blocks.
- [x] Finish live AI assistance with schema validation and human approval.
- [ ] Plan the larger multi-role, institutional, and academic modules from the CTO roadmap.

## Implemented in this pass

### Public portfolio sharing

- Tokens are 32 CSPRNG bytes rendered as 64 lowercase hex characters (`src/lib/share.ts`).
- `createShareLink()` returns `{ id, expiresAt }` with a fixed 7-day lifetime.
- `/p/$token` is a public, view-only route outside `_shell`. It validates the token shape before calling `get_shared_portfolio`, renders only enabled sections, and shows a neutral not-found state for expired, revoked or invalid links.
- The portfolio page shows the full URL, copy-to-clipboard, open-preview and revoke actions, with active/expired/revoked chips.
- Migration `0003_harden_portfolio_shares.sql` adds a safe `timestamptz` expiry check and requires `visibleInPortfolio = true` for evidence/projects.

### Private evidence uploads

- Migration `0004_evidence_storage.sql` creates a private `evidence` bucket with a 10 MB limit, MIME allowlist and owner-only `storage.objects` policies scoped to `auth.uid()`.
- `src/lib/evidence.ts` validates size, extension, declared MIME and magic bytes; blocks executables, scripts, archives, SVG/HTML and macro-enabled documents.
- `uploadEvidenceFile()` writes to `<userId>/<uuid>/<safe-name>`, persists metadata, and removes the object if metadata persistence fails.
- Previews use `createSignedUrl` (5 minutes) only. `eraseAllRemoteData()` removes the user's stored objects.
- Evidence items have an explicit `visibleInPortfolio` opt-in.

### AI assistance

- `src/lib/ai/actions.ts` exposes `adaptRoadmap` and `refineResume` through `createServerFn` with `requireSupabaseAuth`, Zod validation, and a per-user daily quota (`0005_ai_usage.sql`).
- `src/lib/ai/gateway.server.ts` calls an OpenAI-compatible gateway using server-only `AI_GATEWAY_URL`, `AI_GATEWAY_API_KEY` and `AI_MODEL`.
- Roadmap suggestions are applied as a new plan via the existing deterministic engine; the previous plan is archived.
- Resume revisions update only the working draft; snapshots are never modified.
- Every AI output is shown for human approval before any write.

### Reliability fixes

- Store hydration now exposes `ready`, and profile/resume/portfolio screens initialize only after hydration.
- Onboarding persists education and stores the role title instead of the role id.
- Streaks use UTC day ordinals, so month and year boundaries no longer break them.
- Task completion no longer duplicates notifications.
- Save failures surface through a shell-level snackbar.

### Before deploying

1. Apply `drizzle/migrations/0003_harden_portfolio_shares.sql`, `0004_evidence_storage.sql` and `0005_ai_usage.sql` to the connected Supabase project. The app degrades safely without them (shares use `0002`, uploads and AI return clear errors), but the new features need the migrations.
2. Set server-only `AI_GATEWAY_URL`, `AI_GATEWAY_API_KEY` and `AI_MODEL` in the hosting environment. Never prefix them with `VITE_`.
3. Run `npm run build` and `npx tsc --noEmit`.
4. Verify with a second account and an anonymous browser: private files must 403, and `/p/<token>` must show only enabled sections.

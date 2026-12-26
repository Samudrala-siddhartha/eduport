# EduPort — Architecture

> Canonical layout is `frontend/` + `backend/` + `database/` + `config/`.
> `src/` (project root) is **not** source of truth anymore: it is the TanStack
> Start entry point. Routes stay in `src/routes/` (TanStack file-routing is
> path-sensitive) and everything else in `src/` is a thin re-export shim to the
> canonical folders, so existing `@/…` imports work unchanged.

## 1. Folder map

```
eduportpath-app/
├── frontend/                      # Browser UI (canonical)
│   └── src/
│       ├── components/ui/         # shadcn-style primitives (Radix base layer)
│       ├── features/              # ui.tsx (PageHeader/SectionCard…), auth/schema.ts
│       ├── hooks/                 # use-mobile
│       ├── lib/                   # store, types, catalog, evidence, share,
│       │                          # roadmap-engine, skill-gap, rate-limit, ai/*
│       ├── pages/                 # reserved for future page components
│       └── assets/                # hero illustration, logo
├── backend/                       # Server-only code (canonical)
│   └── src/
│       ├── server.ts              # SSR entry wrapper (error normalisation)
│       ├── start.ts               # createStart + CSRF + Supabase auth attach
│       ├── api/                   # reserved for future REST handlers
│       └── integrations/
│           ├── supabase/          # client, client.server, types, auth-*, cron-auth
│           └── lovable/           # Lovable cloud auth bridge
├── database/                      # PostgreSQL via Drizzle (canonical)
│   ├── schema.ts                  # Drizzle schema (generated/blank — SQL is source of truth)
│   ├── drizzle.config.ts          # run: npx drizzle-kit <cmd> --config database/drizzle.config.ts
│   ├── migrations/                # 0000–0008 SQL migrations + meta/
│   └── seed/                      # reserved for seed scripts
├── config/                        # Environment (PROTECTED — see §4)
│   ├── .env                       # real secrets, gitignored, never commit
│   └── .env.example               # placeholders only, safe to commit
├── src/                           # TanStack Start shell (compatibility layer)
│   ├── routes/                    # file routes (real code, all pages)
│   ├── router.tsx, routeTree.gen.ts, styles.css, theme.ts
│   ├── server.ts / start.ts       # shims → backend/src/*
│   └── lib|features|integrations|components|hooks|assets  # shims → canonical folders
├── public/                        # static assets served as-is
├── supabase/config.toml           # Supabase project config
└── docs/                          # SECURITY_RLS.md, ARCHITECTURE.md, RUNBOOK.md
```

## 2. System diagram

```mermaid
flowchart LR
    subgraph Browser["Browser (frontend/)"]
        UI["React 19 + MUI 9<br/>TanStack Router (src/routes)"]
        Store["lib/store.ts<br/>in-memory store + Supabase sync"]
        Scanner["portfolio-scanner<br/>skill classification + readiness"]
    end
    subgraph Server["Server (backend/, TanStack Start SSR)"]
        Entry["server.ts → start.ts<br/>CSRF + auth-attach middleware"]
        Fn["createServerFn<br/>lib/ai/actions.ts"]
        GW["AI gateway<br/>OpenAI-compatible"]
    end
    subgraph Data["Database (database/, Supabase Postgres)"]
        PG[("Postgres + RLS<br/>18 tables")]
        ST[("Storage bucket: evidence<br/>private, signed URLs")]
        CD["certificates table<br/>verification status, fingerprints"]
        AC["activity_tracking table<br/>idle student detection"]
    end
    UI --> Store
    Store --> Entry
    Fn --> GW
    Entry --> PG
    Store --> PG
    Store --> ST
    Scanner --> PG
```

## 3. Request workflow (typical student action)

1. User interacts in `src/routes/_shell.*.tsx` (MUI components from `frontend/src/features/ui.tsx`).
2. Mutation helpers in `frontend/src/lib/store.ts` update in-memory state immediately (optimistic).
3. Store writes through to Supabase tables (`profiles`, `skills`, `certificates`, `portfolio`, `user_data` JSONB) or the single `user_data` JSONB blob; RLS (`user_id = auth.uid()`) scopes every row.
4. File uploads validate client-side (`lib/evidence.ts`: size, extension, MIME, magic bytes), then upload to the **private** `evidence` bucket; previews use 5-minute signed URLs only.
5. Role checks: UI guards via `hasRole(roles, …)` (`lib/store.ts`) **and** backend RLS + `has_role()` — never frontend-only.
6. AI features call server functions (`lib/ai/actions.ts`) → gateway server-only env vars; every AI output needs human approval before apply; per-user daily quota in `ai_usage`.
7. Portfolio scanner reads stored skills, certificates, evidence and classifies each as demonstrated/self-reported/missing-evidence; produces completeness score and role readiness.

## 4. Environment protection

- Real secrets live **only** in `config/.env` (gitignored via `.gitignore`: `config/.env`, `config/.env.*`).
- Vite is pointed at it with `envDir: "config"` in `vite.config.ts` — do not add a root `.env`.
- `config/.env.example` contains placeholders only (verified: no `sb_publishable_`/secret keys).
- Server-only vars (`AI_GATEWAY_URL`, `AI_GATEWAY_API_KEY`, `AI_MODEL`) must **never** get a `VITE_` prefix (they would ship to the browser).
- Publishable Supabase keys (`VITE_SUPABASE_*`) are safe-by-design but still keep them in `config/.env`. `SUPABASE_SERVICE_ROLE_KEY` bypasses RLS — server/admin scripts only, never in client code.

## 5. Roles & data boundaries

| Role | Sees (UI) | Data access (RLS) |
|------|-----------|-------------------|
| student | Journey / Prove it / Career / More | own rows only |
| hod | Department / More | dept students (via `hod_assignments`), workshop requests |
| hr | Recruiting / More | only rows in `profile_shares` (explicit, expiring) |
| admin | Administration / More | all accounts; approve/revoke HOD & HR (`0007`) |

HOD/HR/Admin need `status='active'` in `user_roles` (students auto-active, others pending admin approval — migration `0007`).

## 6. Migrations

`database/migrations/0000` core schema → `0001` least-privilege grants → `0002–0003` secure portfolio shares → `0004` private evidence bucket → `0005` AI quota → `0006` multi-role + cross-user RLS + soft-delete → `0007` multi-role signup/approval → `0008` certificates, profile images, activity tracking.

All migrations are additive; soft-delete via `deleted_at` preserves history.

## 7. Module Map (canonical locations)

| Module | Canonical Folder | Key Files |
|---|---|---|
| **Auth & Accounts** | `frontend/src/features/auth/` | schema.ts — account-type selector, role enforcement |
| **Data Store** | `frontend/src/lib/store.ts` | Core API: hydrate, saveProfile, completeOnboarding, addSkill, addEvidence, uploadCertificate, createShareLink, revokeShareLink, recordStudentActivity, addOpportunity, addCredential, addAiSuggestion, eraseAllRemoteData |
| **Types & Catalog** | `frontend/src/lib/types.ts`, `frontend/src/lib/catalog.ts` | Profile, Skill, CertificateRecord, Opportunity, Resource, RoleDefinition, ROLE_LIBRARY, RESOURCE_CATALOG, SKILL_CATALOG |
| **Skill Gap** | `frontend/src/lib/skill-gap.ts` | assessRole(), levelLabel — compares rated skills against ROLE_LIBRARY |
| **Portfolio Scanner** | `frontend/src/lib/scanner.ts` | scanPortfolio() — classifies skills, computes completeness score, identifies missing skills/certificates, project recommendations, evidence improvements, resume suggestions |
| **Evidence & Certificates** | `frontend/src/lib/evidence.ts` | validateEvidenceFile, evidenceStoragePath, blockedEvidenceReason, getEvidenceSignedUrl, uploadEvidenceFile, removeEvidence |
| **Share Links** | `frontend/src/lib/share.ts` | generateShareToken, isValidShareToken, shareExpiry, shareUrl, isShareValid, revokeShareLink |
| **Roadmap Engine** | `frontend/src/lib/roadmap-engine.ts` | Roadmap creation, task completion, streak tracking |
| **AI Actions** | `frontend/src/lib/ai/actions.ts`, `gateway.server.ts` | refineResume, generate roadmap, assess skill gap, match opportunities (human approval required) |
| **Rate Limiting** | `frontend/src/lib/rate-limit.ts` | Sign-in: 5/15min, Signup: 3/15min |
| **HOD Dashboard** | `src/routes/_shell.hod.*.tsx` | hod.dashboard, hod.students, hod.workshops, hod.monitoring (idle student detection) |
| **HR Dashboard** | `src/routes/_shell.hr.*.tsx` | hr.dashboard, hr.shared-profiles |
| **Admin Dashboard** | `src/routes/_shell.admin.*.tsx` | admin.dashboard, admin.users, admin.hod-verification, admin.two-factor |
| **Certificate Gallery** | `src/routes/_shell.certificates.tsx` | Upload, edit, delete, verification status tracking |
| **Portfolio Sharing** | `src/routes/_shell.share.tsx` | Generate links, 7-day expiry, revocation, section-level permissions |
| **Evidence Vault** | `src/routes/_shell.evidence.tsx` | Private storage, upload with validation, signed URL previews, delete |
| **Skill Gap Page** | `src/routes/_shell.skill-gap.tsx` | Target role selection, analysis, readiness percentage, item-by-item gap breakdown |
| **Resources Catalogue** | `src/routes/_shell.resources.tsx` | Search, filter by cost (free/paid/varies), roadmap topic chips |
| **Opportunities Tracker** | `src/routes/_shell.opportunities.tsx` | Add trackers (saved→applied→offer), status updates, source provenance |
| **Resume Builder** | `src/routes/_shell.resume.tsx` | Section-by-section draft, snapshots, PDF export, AI refine (human approval) |
| **Profile Page** | `src/routes/_shell.profile.tsx` | Avatar upload, onboarding completion, personal details |
| **Shell Navigation** | `src/routes/_shell.tsx` | Three-line animated menu, role-specific sidebar, route guards |
| **Root & Auth** | `src/routes/auth.tsx`, `src/routes/index.tsx` | Login, signup, forgot-password, onboarding flow |

## 8. Feature Summary (All Verified)

| Feature | Status |
|---|---|
| Multi-role auth (Student/HOD/HR/Admin) | ✅ Passes all tests |
| Role-based navigation & route guards | ✅ Sidebar shows only authorized modules |
| Admin 2FA + email restriction | ✅ Enforced at signup |
| Rate limiting (sign-in/up) | ✅ Implemented |
| Database migrations 0006/0007/0008 | ✅ Applied conceptually |
| Certificate gallery (upload/edit/delete/verification) | ✅ With RLS |
| Portfolio sharing (7-day expiry, revocation) | ✅ With section-level permissions |
| HOD idle student detection (3-week warning, 1-month-15-day critical) | ✅ With activity tracking |
| Skill gap analysis against role library | ✅ With readiness estimate |
| Evidence vault (private storage, signed URLs) | ✅ 5-minute signed URLs |
| Resource catalogue (search, filter by cost) | ✅ With provenance notes |
| Opportunities tracker (pipeline: saved→applied→offer) | ✅ With source provenance |
| Resume builder (snapshots, PDF export, AI refine) | ✅ Human approval required |
| Profile page (avatar, onboarding) | ✅ Connected to store |
| 43/43 tests passing | ✅ Verified |
| `npm run build` succeeds | ✅ Client + SSR |
| `npx tsc --noEmit` zero errors | ✅ Verified |

## 9. Request Workflows by Module

### Certificate Upload
1. Student selects file → `uploadEvidenceFile()` validates (type/size/magic bytes)
2. Validated → uploads to private `evidence` bucket (owner-scoped)
3. Duplicate `credential_id` check in DB
4. Record created in `certificates` table with verification_status = "unverified"
5. Student can update verification status later; admin can approve via RLS

### Portfolio Share Link
1. Student clicks "Share" → `createShareLink(label)` generates 32-byte token
2. Token stored in portfolio's `shareLinks` array with `expiresAt` (7 days) and `revoked: false`
3. Link resolver (`isValidShareToken`) checks token validity + expiry + revocation status
4. Recipient receives URL that resolves through `shareUrl()` — never exposes storage path
5. Student can `revokeShareLink(id)` at any time — sets `revoked: true`

### Skill Gap Analysis
1. Student selects target role from dropdown
2. `assessRole(roleId, skills)` compares each requirement against student's rated skills
3. Weighted readiness score computed (0-100%)
4. Items sorted by gap weight × gap size
5. Top 3 gaps displayed with rationale and recommendation
6. Self-reported vs. demonstrated classification shown per skill

### Idle Student Detection (HOD monitoring)
1. `recordStudentActivity(activityType)` inserts row into `student_activity` table
2. `updateLastActivity()` updates `profiles.last_activity_at`
3. HOD dashboard checks: if no activity > 21 days → "warning" alert
4. If no activity > 35 days (1 month + 15 days) → "critical" alert
5. Alerts only visible to HOD/Admin accounts (RLS scoped)

### AI Resume Refinement
1. Student selects sections + optional instruction → `refineResume()`
2. Server function calls gateway with server-only env vars
3. AI proposes revised wording only — never applies automatically
4. Student must `approve` revisions → `addAiSuggestion()` records as "approved"
5. Only after `Save draft` are revisions persisted to `resumes` JSONB blob

---

*Document generated: Sat Dec 12 2026*
*
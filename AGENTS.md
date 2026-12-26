<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->
- EduPort UI is built exclusively with Material UI (MUI theme, `sx` prop, styled components). Do not use Tailwind utility classes in EduPort components or build shadcn screens — user explicitly chose MUI (master prompt prohibits Tailwind/HTML/CSS implementation). Tailwind remains only the platform base layer in `src/styles.css` for fonts/global tokens.
- Routing uses TanStack Router route files (platform-fixed); never `react-router-dom`, even though the EduPort spec names React Router — implement the spec's URLs as route files.
- Backend is the user's own external Supabase project (user connects it in Settings → External Supabase). No Fastify/Prisma/Node server; app logic uses TanStack `createServerFn`, external/webhook code under `src/routes/api/public/*`.
- MUI + Emotion SSR injects styles client-side (brief first-paint flash). Accepted trade-off for now; revisit with style extraction if the user reports flashing.
- EduPort spec requires human approval of AI output, no invented credentials/prices/links (label unverified), immutable application snapshots, idempotent task completion, and roles stored only in a `user_roles` table with `has_role()` — never on profiles.
- User-owned database access is authenticated-only and owner-scoped with RLS; app clients cannot assign roles, preventing cross-account access and privilege escalation.

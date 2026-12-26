# EduPort remaining work

## Milestone 1: Catalogue and portfolio sharing
- Keep all 19 user-supplied resource destinations exact and make source/provider details and a clear outbound action visible wherever resources appear.
- Implement share URLs for portfolios with the existing seven-day expiry and revocation rules. Public pages show only enabled sections and safe fields; never expose contact details, private files, or unrelated account data.
- Use a narrowly scoped database function for token-validated public reads rather than granting anonymous access to owner tables.

## Milestone 2: Remaining student essentials
- Add private evidence uploads with per-user storage access, file safety checks, and no permanent public URLs.
- Connect AI assistance only with validated output and an explicit approval step before content is applied.

## Milestone 3: Larger CTO roadmap
- Plan role-based student, HOD, HR, and admin experiences plus academic tracking, workshops, study scheduling, and support workflows as separate deliverables.

## Technical details
- Preserve Material UI and TanStack route conventions.
- Add database changes through Lovable Database migrations, with explicit grants and least-privilege policies.
- Keep role data in `user_roles`; keep user-owned records owner-scoped.
- Preserve every exact resource URL in the catalogue and its tests.
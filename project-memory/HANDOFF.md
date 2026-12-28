# SCS Platform handoff — 28 December 2026

## Immediate state
- Main testing branch: `main` at `f14a6916c4ff29230838271f294a9012e3010f8f`.
- Develop: `7f6bf38ba024b143eb640018407b3d21c8b7010d`.
- PR #361 shared localization foundation is merged to develop; exact-head CI run `52274423601` passed all 10 executed jobs.
- PR #362 web/admin locale routing shell is open/draft. Branch `feat/web-locale-routing-shell-20261228`, latest head `7249afda444dda3e5ee85bc29a10d5c812730cdd`.
- PR #362's initial CI run `52277658990` was queued on the preceding commit `08043641704c70f6937e562dc15277c89c07ffd4`. It is not evidence for the latest head. First action: inspect latest workflow runs and obtain exact-head CI for `7249afda444dda3e5ee85bc29a10d5c812730cdd`.

## Next actions
1. Inspect PR #362 diff and exact-head CI. Fix all failures; do not mark ready/merge until latest head is green.
2. Validate middleware redirect/rewrite behavior for `/`, `/ar`, `/en`, deep links, query strings, auth routes, Next static assets and API paths. Confirm client `usePathname` behavior under rewrite. Ensure merchant and admin guards see normalized route paths.
3. After exact-head CI and source review pass, mark PR #362 ready and merge to develop with a merge commit. Do not promote to main yet.
4. Implement API locale allowlist and new-account defaults (phone and email registration), plus authenticated profile persistence. Preserve all existing locale values. Author migration only if needed; do not execute migration without reviewed rollout plan.
5. Continue bilingual catalog display/edit/import/search and notification localization; then Flutter gen-l10n and app-wide locale wiring; complete RTL CSS/layout and accessibility audits.
6. Keep project-memory files current after each integration checkpoint.

## Safety and release constraints
- No database migrations, seeds, backfills, staging business-data writes or production data changes without a reviewed controlled plan.
- Do not run the release workflow or deploy staging for localization until the exact release scope is reviewed. Render staging auto-deploy is disabled.
- Do not send OTPs or call payment, shipping, notification or other external providers.
- Do not enable worker flags. Keep all four scheduled worker gates disabled.
- Do not change RLS, grants or security policies; the user deferred that review.
- Do not launch a production API/database.
- Authenticated browser acceptance remains NOT ACCEPTED pending the local agent's buyer, merchant, admin and role/permission evidence.
- Keep main unchanged until the complete localization work and acceptance are ready.

## Canonical decisions
See `LOCALIZATION-DECISIONS.md` and `docs/architecture/LOCALIZATION-ARABIC-FIRST-RTL.md`.

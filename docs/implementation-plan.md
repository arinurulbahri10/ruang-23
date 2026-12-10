# RUANG 23 — Implementation Plan

## Stage 0 — Verified baseline
- [x] Dedicated private repository is connected.
- [x] Dedicated Supabase project is ACTIVE_HEALTHY.
- [x] Confirmed public schema has no application tables.
- [x] Confirmed no migrations have been applied.
- [x] Confirmed Supabase security/performance/health checks currently report no findings.
- [ ] Confirm default branch protections and CI/deployment target.

## Stage 1 — Product and data design
- [x] Record product identity, scope, privacy, dues, cash pockets, and technical guardrails.
- [x] Draft entity relationship model and data dictionary (review gate remains).
- [x] Draft role-permission matrix (review gate remains).
- [ ] Define financial invariants, transaction correction/reversal rules, and audit events.
- [ ] Review schema and RLS policy design before any production DDL.

## Stage 2 — Application foundation
- [x] Create React + TypeScript + Vite app shell.
- [x] Establish responsive navigation and visual tokens.
- [x] Add Supabase client using Vite environment variables and publishable key only.
- [ ] Add login/session handling; disable public registration.
- [x] Add initial CI typecheck/build workflow (first run still needs verification).

## Stage 3 — Database and authorization
- [ ] Create versioned SQL migration(s) only after Stage 1 review.
- [ ] Enable RLS on every exposed table.
- [ ] Implement role-aware policies and audit logging.
- [ ] Add safe views/RPCs only where needed.
- [ ] Verify with SQL queries and Supabase issue/advisor checks.

## Stage 4 — Functional modules
- [ ] Household data.
- [ ] Dues periods, recipient snapshots, bills, and payments.
- [ ] Four cash pockets with cash/bank balances.
- [ ] Financial reports.
- [ ] Document archive and invitation generator.
- [ ] Announcements, officers, and settings.

## Stage 5 — Release readiness
- [ ] Configure repository secrets in GitHub (user-side action; never paste secrets into chat).
- [ ] Deploy preview and verify runtime Supabase connectivity.
- [ ] Test role boundaries, RLS, financial calculations, import/export, and mobile UX.
- [ ] Review backup/recovery and operational handover.

## Guardrails
- Do not modify the legacy portal repository or its Supabase project.
- Do not create public registration.
- Do not collect NIK or government-issued Nomor KK.
- Do not expose secret/service_role keys in frontend or Git.
- Do not apply incomplete schema drafts to Supabase.
- Keep all changes for this foundation on a dedicated feature branch until reviewed.

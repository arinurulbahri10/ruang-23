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
- [x] Draft financial invariants, transaction correction/reversal rules, and audit events.
- [x] Draft table-level RLS policy matrix.
- [x] Draft full table/column/constraint specification; SQL review remains a gate before production DDL.

## Stage 2 — Application foundation
- [x] Create React + TypeScript + Vite app shell.
- [x] Establish responsive navigation and visual tokens.
- [x] Add Supabase client using Vite environment variables and publishable key only.
- [x] Add staff-only email/password login and session gate; public registration is not exposed.
- [x] Connect the browser client to the RUANG-23 project with its publishable key (safe for browser use).
- [ ] Create the first staff account through Supabase Auth and assign the initial super_admin role after schema setup.
- [x] Verify CI TypeScript check and Vite production build successfully.
- [x] Commit generated npm lockfile and switch routine CI to reproducible npm ci.

## Stage 3 — Database and authorization
- [x] Apply initial schema to the dedicated RUANG-23 project (23 public tables; all 23 with RLS).
- [x] Apply explicit authenticated grants with no anonymous table access.
- [x] Add security-invoker financial views and role-aware RLS policies.
- [x] Add transactional billing/payment/cash/transfer/period RPCs.
- [x] Add audit triggers for role, household, settings, and document changes.
- [x] Add opening-balance maker-checker and financial reversal approval RPCs.
- [x] Add database guards against insufficient cash and concurrent outflows.
- [x] Verify Supabase security, performance, and health checks at warning severity (all complete; no findings).
- [x] Add version-matched SQL files for all 11 migrations recorded by Supabase; three historical financial-control migrations were reconstructed from live function/trigger definitions.\n- [ ] Replay the complete migration chain against a separate clean test project and compare schema, grants, RLS, functions, triggers and views.
- [ ] Run authenticated end-to-end financial tests using dedicated test users before production data; no real staff user is provisioned yet.

## Stage 4 — Functional modules
- [x] Household schema supports head of household, member count, Tetap/Kontrak occupancy, and Aktif/Pindah/Nonaktif lifecycle.
- [x] Household list, search, create form, and record-status updates connected to Supabase.
- [x] Dashboard connected to live financial, household, dues, and archive summaries.
- [x] Dues period draft, household recipient selection, publish via transactional RPC, and period closure UI.\n- [x] Payment entry UI with Tunai/QRIS account mapping, multi-bill allocation, and database RPC posting.\n- [ ] Receipt detail/export and reversal request/approval UI.
- [x] Four cash pockets with cash/bank balances UI.\n- [x] Cash book transaction entry, same-pocket cash/bank transfer, and recent ledger UI via transactional RPCs.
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

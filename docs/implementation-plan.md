# RUANG 23 — Implementation Plan

Status terakhir: 10 Desember 2026. Seluruh perubahan aplikasi dan migrasi dilakukan pada branch kerja khusus; branch utama dan project PORTAL DIGITAL RT lama tidak disentuh.

## Stage 0 — Project isolation and safeguards
- [x] Dedicated private GitHub repository and work branch.
- [x] Dedicated RUANG-23 Supabase project; independent from legacy portal.
- [x] Staff-only email/password login; no public registration.
- [x] Frontend uses publishable key only; no service-role key.
- [x] No NIK or government-issued Nomor KK collection.
- [x] CI runs TypeScript check and production build.
- [ ] Create first staff user and assign initial super_admin role.
- [ ] Confirm repository protection and deployment environment.

## Stage 1 — Product, data, and security design
- [x] Record product identity, privacy, roles, dues, cash pockets, and UI direction.
- [x] Draft entity model, data dictionary, role matrix, and RLS matrix.
- [x] Define financial invariants, approval workflow, reversals, and audit trail.
- [ ] Replay the complete migration chain in a clean test project and compare schema, grants, RLS, functions, triggers, and views.

## Stage 2 — Database and authorization
- [x] Apply initial application schema to the dedicated project.
- [x] Enable RLS on all public application tables and restrict browser grants.
- [x] Add role-aware policies and security-invoker financial views.
- [x] Add transactional RPCs for billing, payments, cash entries, transfers, opening balances, reversals, and period closure.
- [x] Add audit triggers and financial concurrency guards.
- [x] Apply private archive bucket with a 20 MB limit and role-gated Storage policies.
- [x] Grant authenticated archive metadata insert, still restricted by RLS.
- [x] Supabase security/performance/health checks at warning severity report no findings after archive changes.
- [ ] Run authenticated end-to-end tests with dedicated role accounts.

## Stage 3 — Connected application modules
- [x] Dashboard connected to live household, dues, archive, and cash summaries.
- [x] Household list, search, create, and status update.
- [x] Dues period draft, recipient selection, publish, and close.
- [x] Payment entry with Tunai/QRIS channel mapping and multi-bill allocation.
- [x] Cash book, four pockets, cash/bank balances, and same-pocket transfer.
- [x] Financial reports with date range, category summary, transaction detail, CSV export, and A4 print/PDF layout.
- [x] Private document archive with upload, metadata, signed download, and search.
- [x] Invitation template selection and print-to-PDF preview; generated PDF is manually uploaded into archive.
- [ ] Receipt detail/export and reversal request/approval UI.
- [ ] Template CRUD, announcements, officers, and settings UI.
- [ ] Excel import/export for household data and full report XLSX export.

## Stage 4 — Release readiness
- [ ] Add GitHub deployment secrets from the user's own settings; never paste secrets into chat.
- [ ] Deploy preview and verify runtime authentication/storage/API from a real browser.
- [ ] Test each role's access boundaries, Storage policies, RLS, and audit trail.
- [ ] Test financial calculations, payment allocations, reversals, and concurrent outflows.
- [ ] Verify mobile UX on iPhone and backup/recovery process.
- [ ] Review final scope before merge to main or production deployment.

## Guardrails
- Do not modify the legacy portal repository or its Supabase project.
- Do not create public registration.
- Do not collect NIK or government-issued Nomor KK.
- Do not expose secret/service_role keys in frontend or Git.
- Keep work on the dedicated foundation branch until review and explicit approval.
- Do not insert real resident or financial data during development tests.

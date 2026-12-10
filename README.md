# RUANG 23

**Administrasi & Keuangan RT 02 · RW 03**  
Kelurahan Pabuaran · Cibinong · Bogor

RUANG 23 is a mobile-first RT administration and finance portal. This repository is dedicated to RUANG 23 and separate from the legacy portal repository.

## Current implementation status

- React + TypeScript + Vite application with staff email/password login.
- Dedicated Supabase project is active; schema and 14 baseline migrations are applied.
- Browser client uses only the Supabase project URL and publishable key. No service-role key belongs in the frontend.
- RLS is enabled on all 22 inspected public tables; no `anon` table grants were found in the inspected public schema.
- Main modules implemented in the current foundation branch: Dashboard, Data Keluarga, Iuran, Pembayaran, Buku Kas, Laporan and Arsip Dokumen.
- Financial entries are posted through protected database RPCs. Finance audit triggers cover cash transactions, payment headers and allocations, opening balances, reversals and transfers.
- Initial Super Admin account is provisioned. Never commit or share its password.
- CI build has passed. GitHub Pages publication still requires repository Pages setup and a successful deployment run.

This is a foundation release candidate, not yet a declaration of production readiness. Test login and each operational workflow with representative roles before entering real resident or financial data.

## Local development

Requirements: Node.js 22.12+ and npm.

```bash
npm install
cp .env.example .env.local
npm run dev
```

The RUANG-23 project URL and publishable key are configured as browser-safe defaults in the client; optional Vite environment variables can override them locally. Publishable keys are designed for browser use and must be protected by grants and RLS. Never add a secret/service_role key to this repository.

## Product and technical documents

- [Product & data blueprint](docs/blueprint.md)
- [Relational data model](docs/data-model.md)
- [Role and permission matrix](docs/role-permission-matrix.md)
- [Table-level RLS policy matrix](docs/rls-policy-matrix.md)
- [Financial invariants](docs/financial-invariants.md)
- [Database schema specification](docs/schema-specification.md)
- [Staff account bootstrap](docs/auth-bootstrap.md)
- [Implementation plan](docs/implementation-plan.md)

## Safety guardrails

- Do not modify the legacy portal repository or its database.
- Do not store NIK or government-issued Nomor KK.
- Keep RLS enabled on every exposed table and grant no public access to staff data.
- Financial records must be corrected through audited reversal/adjustment workflows, never silent deletion.
- Review migrations, grants, RLS policies, functions and audit coverage before every production change.

# RUANG 23

**Administrasi & Keuangan RT 02 · RW 03**  
Kelurahan Pabuaran · Cibinong · Bogor

RUANG 23 is a mobile-first RT administration and finance portal. This repository is the dedicated application codebase and is intentionally separate from the legacy portal repository.

## Current status

- Product/data blueprint and implementation plan are documented in `docs/`.
- Initial React + TypeScript + Vite dashboard shell is on the `foundation/ruang23-blueprint` branch.
- Supabase project is provisioned and the browser client is connected using the publishable key; application schema and migrations have not yet been applied.
- Dashboard figures remain placeholders until the first database migration and seed data are applied.
- Staff-only email/password login is implemented; public sign-up is not exposed.
- No public resident registration is planned for the initial staff-only release.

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
- [Proposed relational data model](docs/data-model.md)
- [Role and permission matrix](docs/role-permission-matrix.md)
- [Table-level RLS policy matrix](docs/rls-policy-matrix.md)
- [Financial invariants](docs/financial-invariants.md)
- [Database schema specification](docs/schema-specification.md)
- [Initial staff account bootstrap](docs/auth-bootstrap.md)
- [Implementation plan](docs/implementation-plan.md)

## Safety guardrails

- Do not modify the legacy portal repository or its database.
- Do not store NIK or government-issued Nomor KK.
- Keep RLS enabled on every exposed table.
- Grant Data API privileges explicitly and minimally.
- Do not apply database migrations before the data model, permission matrix, and financial invariants are reviewed.

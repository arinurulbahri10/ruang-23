# Supabase project notes

Project: RUANG 23 (project ref: `aihbfgzhzpztdifeygnb`).

## Live migration history

The linked Supabase project reports 17 applied migrations. This repository currently contains three SQL migration files:
- `20261210021500_remove_duplicate_indexes.sql`
- `20261210121437_align_kategori_kas_and_cash_roles.sql`
- `20261210121515_index_jenis_iuran_kategori_kas.sql`

The other historical migration SQL files are not present in this repository. This is migration-history drift. Do not create placeholder files or guess historical SQL from migration names. Recover original files if available; otherwise create and review a verified schema baseline before relying on this repository as the sole migration source.

## Current verified alignment

- All 23 public tables have Row Level Security enabled.
- `kategori_kas` now includes the approved visible categories for income and expense, plus internal reversal categories.
- `jenis_iuran.kategori_kas_id` links each dues type to its income category.
- One active internal cash account, `Kas RT · Tunai`, is configured for the category-based cash-book workflow.
- Previous four-pocket accounts and pocket records are retained but inactive. They were not dropped, and historical foreign-key relationships remain intact.
- Payment and manual cash-transaction RPCs now authorize Super Admin, Ketua RT, and Bendahara. Payment RPC is cash-only for the initial release.
- Dues-period publishing is restricted to Super Admin, Ketua RT, and Bendahara.
- RLS policies, audit triggers, transactional RPCs, and private archive storage remain in place.

## Important remaining checks

- Auth leaked-password protection is currently disabled; enable it in Supabase Auth security settings.
- Test login with a real authorized Pengurus account; no production credentials are stored in this repository.
- Test household CRUD under each permitted role and verify that unauthorized roles are rejected by RLS.
- Test period publishing, partial payments, receipt numbering, category-based cash transactions, reversals, and balance guards with disposable test data.
- Do not expose QRIS in the first release; although the database enum retains it for compatibility, the current payment RPC rejects non-cash payments.
- Review the legacy account/pocket-dependent views and functions before considering any physical removal of legacy tables.

No historical records or legacy tables were deleted during this alignment. Keep Portal Digital RT 02 RW 03 and its Supabase project untouched.

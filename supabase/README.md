# Supabase project notes

Project: RUANG 23 (project ref: `aihbfgzhzpztdifeygnb`).

## Live migration history

The linked Supabase project reports 20 applied migrations. This repository now includes the four recent migration files that were applied during this work:
- `20261210121437_align_kategori_kas_and_cash_roles.sql`
- `20261210121515_index_jenis_iuran_kategori_kas.sql`
- `20261210121901_align_period_authorization_roles.sql`
- `20261210121923_restore_draft_period_staff_roles.sql`
- `20261210122453_align_authenticated_grants_and_household_integrity.sql`

The older local file `20261210021500_remove_duplicate_indexes.sql` is not present in the live migration history and remains pending/unreconciled. Do not apply it until its effects are checked against current indexes.

The original SQL for the first 15 historical migrations is not present in this repository. Do not create placeholders or guess historical SQL from migration names. Recover original files if available; otherwise create and review a verified baseline before relying on this repository as the sole migration source.

## Current verified alignment

- All 23 public tables have Row Level Security enabled.
- `kategori_kas` includes the approved visible income and expense categories, plus internal reversal categories.
- `jenis_iuran.kategori_kas_id` maps each dues type to its income category.
- Four active fund pockets are configured: `Dana Iuran Warga`, `Dana Iuran Warung`, `Dana Operasional`, and `Dana Sosial`.
- Eight active accounts are configured: Tunai and Bank for each of the four pockets. The legacy `Kas RT` pocket and its `Kas RT · Tunai` account remain inactive.
- The current live dues type `Kas RT Bulanan` maps to category `Iuran Warga` and pocket `Dana Iuran Warga`.
- Buku Kas classifies entries by `kategori_kas`; account selection and balances continue to resolve through the related fund pocket. No database records were changed during this UI alignment.
- Payment and manual cash-transaction RPCs authorize Super Admin, Ketua RT, and Bendahara. The initial payment flow is cash-only.
- Dues-period publication is restricted to Super Admin, Ketua RT, and Bendahara.
- Draft period creation/editing and recipient selection allow Super Admin, Ketua RT, Bendahara, and Admin/Petugas. Publishing remains restricted to Super Admin, Ketua RT, and Bendahara.
- Authenticated SQL grants now match the existing role-scoped RLS policies for household, dues setup, announcements, period draft, archive insert, and staff-maintained records. RLS remains enabled.
- A database unique index now enforces duplicate prevention by normalized Kepala Keluarga name + block + house number.
- RLS policies, audit triggers, transactional RPCs, and private archive storage remain enabled.

## Important remaining checks

- Auth leaked-password protection is currently disabled; enable it in Supabase Auth security settings.
- Test login with a real authorized Pengurus account; no production credentials are stored in this repository.
- Test household CRUD under each permitted role and verify unauthorized roles are rejected by RLS.
- Test period publication, partial payments, receipt numbering, category-based cash transactions, reversals, and balance guards with disposable test data.
- Do not expose QRIS in the first release; the database enum retains it for compatibility, but the payment RPC rejects non-cash payments.
- Review legacy account/pocket-dependent views and functions before considering any physical removal of legacy tables.

Portal Digital RT 02 RW 03 and its Supabase project remain separate and untouched.

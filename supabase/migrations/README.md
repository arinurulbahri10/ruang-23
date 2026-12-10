# Migration history reconciliation

The linked live RUANG 23 Supabase project currently reports 20 applied migrations:

| Version | Name |
|---|---|
| 20261210015154 | initial_schema |
| 20261210015322 | tighten_authenticated_grants |
| 20261210015800 | transactional_rpcs |
| 20261210020052 | audit_triggers |
| 20261210020106 | index_foreign_keys |
| 20261210020134 | remove_duplicate_indexes |
| 20261210020421 | financial_controls |
| 20261210020505 | non_negative_finance_guards |
| 20261210020633 | serialize_cash_outflows |
| 20261210021020 | dashboard_financial_summary |
| 20261210021122 | household_model_alignment |
| 20261210023106 | private_archive_storage |
| 20261210024914 | archive_metadata_insert_grant |
| 20261210025119 | seed_invitation_template |
| 20261210034203 | financial_row_audit_coverage |
| 20261210121437 | align_kategori_kas_and_cash_roles |
| 20261210121515 | index_jenis_iuran_kategori_kas |
| 20261210121901 | align_period_authorization_roles |
| 20261210121923 | restore_draft_period_staff_roles |
| 20261210122453 | align_authenticated_grants_and_household_integrity |

## Repository migration inventory

The repository contains six SQL migration files. Five match the recent applied migrations:
- `20261210121437_align_kategori_kas_and_cash_roles.sql` — applied.
- `20261210121515_index_jenis_iuran_kategori_kas.sql` — applied.
- `20261210121901_align_period_authorization_roles.sql` — applied.
- `20261210121923_restore_draft_period_staff_roles.sql` — applied.
- `20261210122453_align_authenticated_grants_and_household_integrity.sql` — applied.

One older local file, `20261210021500_remove_duplicate_indexes.sql`, is not present in the live migration history returned by Supabase. Treat it as pending/unreconciled and do not apply it until its effects are checked against current indexes. The historical SQL for the first 15 applied versions is also not present here. Do not create placeholder files or guess historical SQL from migration names. Recover original files if available; otherwise create and review a verified baseline from the live database before relying on this repository as the sole migration source.

## Current blueprint alignment

- The agreed cash-book interface is category-based. The visible category list is stored in `kategori_kas`.
- `jenis_iuran.kategori_kas_id` maps dues types to their income category.
- One active internal account, `Kas RT · Tunai`, is used for the first cash-only release.
- The old four pocket records and eight old accounts are retained but inactive; no historical rows or tables were deleted.
- The payment and manual cash-transaction RPCs authorize Super Admin, Ketua RT, and Bendahara.
- Publishing a dues period is restricted to Super Admin, Ketua RT, and Bendahara.
- The initial payment RPC accepts cash only. The QRIS enum is retained for compatibility but not enabled in the app.
- The household schema supports the approved data fields. Do not collect NIK, official KK number, or individual member names.
- SQL grants now permit policy-controlled insert/update actions for the intended authenticated staff roles. RLS remains enabled on all public tables.
- Duplicate Kepala Keluarga + block + house number is enforced by a normalized unique index.

## Remaining verification

1. Test authenticated household CRUD under each intended role and verify RLS denials for unauthorized roles.
2. Test dues publication, partial payments, receipt numbering, category-based cash transactions, balance guards, and reversals with disposable test data.
3. Review all legacy pocket/account-dependent views and functions before considering any physical removal.
4. Enable leaked-password protection in Supabase Auth security settings.
5. Reconcile historical migration files before future schema rollout.

Portal Digital RT 02 RW 03 and its Supabase project remain separate and must not be modified by RUANG 23 changes.

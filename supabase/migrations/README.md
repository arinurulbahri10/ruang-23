# Migration history reconciliation

The linked live RUANG 23 Supabase project reports these 15 applied migrations:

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

## Important repository drift

The repository currently contains only one SQL migration file:
`20261210021500_remove_duplicate_indexes.sql`.

That file does not represent the complete migration history above. Do not create placeholder SQL files with these names or mark them as applied: that would give a false migration history and could make future deployments unsafe.

Before any new schema migration is applied:
1. Recover the original SQL migration files from the source that created them, if available; otherwise create a verified schema baseline from the live database.
2. Compare the baseline against the live schema, including enums, constraints, indexes, triggers, policies, functions, views, grants, and Storage policies.
3. Reconcile Supabase migration history using a reviewed, documented process.
4. Test on a disposable development branch/database before production changes.

## Current blueprint alignment items

- The live schema has `kategori_kas`, which matches the agreed category-based cash-book direction.
- Legacy `kantong_dana` and `akun_kas` remain and are referenced by payment, opening-balance, transfer, and dues structures/functions/views. They are not dropped or altered in this scaffold.
- The household table includes the agreed head-of-household, household count, block/house number, optional WhatsApp, and residency/record status fields.
- `anggota_keluarga` remains in the database but has no records; the app should not collect member names under the approved data-minimization decision.
- The live payment enum includes QRIS although the agreed first implementation is cash-only. The frontend must not expose QRIS until that capability is approved and implemented end-to-end.

No production database objects were modified during this repository scaffold work.

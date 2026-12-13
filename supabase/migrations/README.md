# Migration history reconciliation

Last checked: 2026-12-11 against the linked RUANG 23 Supabase project.

## Live database migration history

Supabase reports **31 applied migrations**:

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
| 20261210140956 | add_private_profile_avatars |
| 20261210141819 | enforce_module_permissions_and_settings_rpcs |
| 20261210141840 | guard_publish_iuran_by_module_permission |
| 20261210142326 | require_explicit_module_permissions |
| 20261211002947 | harden_module_rls_and_finance_rpcs |
| 20261211003117 | activate_four_fund_pockets |
| 20261211003252 | harden_archive_storage_module_permissions |
| 20261211003324 | consolidate_module_permission_policies |
| 20261211003450 | align_supporting_table_module_permissions |
| 20261211003510 | restrict_financial_ledger_mutations_to_rpcs |
| 20261211003718 | restrict_profile_self_update_columns |

## Repository reconciliation status

The repository's migration directory is **not yet a complete historical record** of the live database.

- The six original baseline migrations through `20261210034203` are not all present in the current PR branch. Do not reconstruct SQL from migration names.
- The applied migrations `20261210140956`, `20261210141819`, `20261210141840`, `20261210142326`, and `20261211003117` do not have matching source files in the current PR file inventory.
- Several branch migration files use different version numbers from the live applied history (including `20261210140000`, `20261210140100`, `20261210143000`, and `20261210150000`). Treat them as staged/unreconciled; do not apply them just because their purpose resembles an applied migration.
- `20261210021500_remove_duplicate_indexes.sql` is an older local file not listed in the live migration history. Its effects must be checked against current indexes before any application.
- The later applied migrations with matching version numbers are present in the branch, but their presence alone does not prove that every earlier migration's original SQL has been recovered.

Before any future schema rollout, recover the original missing SQL files from a trusted source or create a reviewed, verified baseline from the live database. Do not create placeholder files, alter migration history, or re-run applied migrations to make the lists look aligned.

## Live cash configuration snapshot

Read-only checks of the linked project show:

- Four active fund pockets: Dana Iuran Warga, Dana Iuran Warung, Dana Operasional, and Dana Sosial.
- Eight active cash accounts: one bank account and one cash account for each of those four pockets.
- The legacy Kas RT pocket and Kas RT · Tunai account are inactive.
- Fourteen active cash categories are present.
- The combined current account balance is Rp0.

The agreed bookkeeping UI remains category-based through `kategori_kas`. The four fund pockets and their eight active accounts remain present in the database; do not deactivate or remove them as part of a UI/category adjustment.

## Security and application verification

- RLS remains enabled and the live project has restrictive module-permission policies on the principal application tables.
- Financial write paths use RPCs with role checks; the public wrappers use `SECURITY DEFINER` and an empty `search_path`. Supabase Security Advisor still reports these eight authenticated-callable wrappers as warnings; review their private implementations and grants before changing them.
- Supabase Auth leaked-password protection is currently disabled and should be enabled in project Auth security settings.
- The deployed `admin-users` Edge Function is active (version 2), but its source differs from the current PR branch source. The branch contains `assign_role` and `revoke_role` actions that are absent from the deployed version. Do not deploy until the request/response contract is checked against the frontend and the function is tested.
- The project also has an active `admin-user-management` Edge Function. Confirm which function is intended to be canonical before consolidating or removing either one.


## Follow-up read-only verification (2026-12-11)

- The `audit_logs` table columns match the branch Edge Function's current audit insert shape (`actor_user_id`, `event_key`, `entity_table`, `entity_id`, `reason`). This does not establish that every action succeeds end-to-end.
- The live project currently has **one** account with the `super_admin` role. Do not test deactivation or revocation of that role on the live account; use a disposable test account/environment and retain the last active Super Admin.
- The eight public finance RPC wrappers are `SECURITY DEFINER`, have `EXECUTE` for `authenticated`, and do not have `EXECUTE` for `anon`. The private implementations were inspected and contain identity plus role checks; payment, cash transaction, and publish also pass through module-permission checks in their wrappers. Keep the Security Advisor warning visible for review; do not blindly revoke execution because the signed-in app uses these RPC endpoints.
- Supabase documentation recommends testing Edge Functions in a non-production/local environment or via the Dashboard tester before deployment. The currently deployed function source and branch source remain different, so no live test or deployment was attempted.

## Remaining verification

1. Reconcile missing historical migration source and the staged/unapplied migration files.
2. Compare both Edge Function contracts with frontend callers; test create user, assign/revoke role, reset password, and activate/deactivate account in a safe test environment.
3. Test authenticated household CRUD and verify RLS denials for unauthorized roles.
4. Test dues publication, partial payments, receipt numbering, category-based cash transactions, balance guards, transfers, and reversals with disposable test data.
5. Review legacy pocket/account-dependent views and functions before considering any physical removal.
6. Enable leaked-password protection in Supabase Auth security settings.
7. Complete browser/mobile runtime testing before publishing.

Portal Digital RT 02 RW 03 and its Supabase project remain separate and must not be modified by RUANG 23 changes.

No database migration, RLS change, Edge Function deployment, PR merge, or application deployment was performed during this reconciliation.

## Edge Function frontend contract review (2026-12-11)

The frontend account-management page calls only `admin-users` and sends these payloads:

- `create_user`: `email`, `display_name`, `temporary_password`, `role`.
- `reset_password`: `user_id`, `temporary_password`.
- `assign_role`: `user_id`, `role`.
- `revoke_role`: `user_id`, `role`.
- `set_user_active`: `user_id`, `active`.

The current deployed `admin-users` version 2 supports `create_user`, `reset_password`, and `set_user_active`, but does **not** support `assign_role` or `revoke_role`. Therefore the two role-management controls in the frontend cannot complete against the deployed function yet. The branch source adds those two actions, but it has not been deployed or runtime-tested.

The separately deployed `admin-user-management` version 2 is not a drop-in replacement: its create/reset actions expect `password` rather than `temporary_password`, and its audit writes use `after_data` rather than the branch's `reason` field. The frontend does not call this second function. Do not switch the frontend endpoint or remove either deployed function until a canonical endpoint and a complete request/response contract are deliberately selected.

The frontend helper treats a returned `data.error` as failure and otherwise treats the invocation as success. The branch Edge Function returns an error object on failure; create returns a `user` object, while the other successful actions return `success` and target identifiers. This response shape is compatible with the current helper.

Security review note: both deployed functions currently use an `APP_ORIGIN` fallback of `*`. Before any deployment or production-facing use, set and verify an explicit allowed origin for the intended app origin. Continue to require JWT verification and the in-function active Super Admin check. Do not expose service-role credentials to the frontend.

No Edge Function was deployed, switched, or removed during this review.

## Branch-only hardening follow-up (2026-12-11)

- The `revoke_role` action now rejects attempts by the signed-in Super Admin to revoke any role from their own account, matching the frontend safeguard and preventing an in-flight request from removing the caller's access.
- The last-active-Super-Admin check now considers whether the target profile is active before blocking revocation. This avoids incorrectly blocking removal of a Super Admin role from an already inactive account while still protecting the last active Super Admin.
- These changes are committed only to `fix/security-module-rls`. They have not been deployed to Supabase. The live Edge Function still has its previously verified contract until a separately approved deployment.
- GitHub Actions Run #455 was triggered for this code commit; record its final result after completion. A successful frontend TypeScript/Vite build does not compile or runtime-test the Deno Edge Function.

## Additional Edge Function hardening and CI (2026-12-11)

- Fixed `set_user_active` rollback: if the Auth ban/unban update fails, the profile is restored to its actual pre-request `is_active` value rather than assuming the previous value is the inverse of the requested value.
- The last-active-Super-Admin deactivation guard now runs only when the target profile is currently active, allowing safe idempotent deactivation requests for already-inactive profiles.
- GitHub Actions now has a separate Deno check job for `supabase/functions/admin-users/index.ts`. This supplements, but does not replace, a safe runtime test with disposable accounts.
- No Edge Function deployment, live database mutation, Auth setting change, merge, or application deployment was performed.

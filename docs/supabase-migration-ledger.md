# RUANG 23 — Supabase migration ledger

Project: `aihbfgzhzpztdifeygnb` (dedicated RUANG-23 project).

This ledger records the migration versions confirmed in Supabase on 10 December 2026. It is an operational inventory, **not a substitute for the complete SQL migration source files**.

| Version | Applied migration | Scope |
|---|---|---|
| 20261210015154 | initial_schema | 23 application tables, enums, indexes, RLS policies, four security-invoker views, seed master data |
| 20261210015322 | tighten_authenticated_grants | Remove broad browser privileges; explicit least-privilege grants |
| 20261210015800 | transactional_rpcs | Publish dues periods, post payments, post cash transactions, transfer between accounts, close periods |
| 20261210020052 | audit_triggers | Audit role, profile, household, dues, settings, officers, announcements, categories, templates and archive changes |
| 20261210020106 | index_foreign_keys | Foreign-key supporting indexes |
| 20261210020134 | remove_duplicate_indexes | Remove five redundant indexes |
| 20261210020421 | financial_controls | Opening-balance requests and maker-checker approvals; financial reversal request and review workflows; audit repair for singleton RT settings |
| 20261210020505 | non_negative_finance_guards | Reject cash outflows and reversals that exceed available balance; restrict transfer to cash/bank channels within the same fund pocket |
| 20261210020633 | serialize_cash_outflows | Lock cash accounts while checking outflows and approving balance changes to reduce concurrent overspending |

| 20261210021020 | dashboard_financial_summary | Security-invoker dashboard totals excluding internal transfers from operating income/expense |\n| 20261210021122 | household_model_alignment | Household member count, occupancy status, record lifecycle and duplicate key on name + block + house number |\n\n## Verified database state

- 23 public application tables; RLS enabled on all 23. Household table includes member count, occupancy and record lifecycle fields.
- Four financial views configured with `security_invoker`.
- Seeded master data: four fund pockets, eight cash/bank accounts, nine cash categories and one initial dues type.
- Anonymous table access is revoked.
- Public RPC wrappers are SECURITY INVOKER; privileged implementation functions are in the non-exposed `private` schema and require an authenticated role check.
- Supabase security, performance and health checks returned no warning-or-higher findings at the latest check.

## Remaining verification gates

1. Reconcile the exact SQL text for every applied migration into `supabase/migrations/` and verify the Git migration chain against the live database before treating repository migrations as reproducible.
2. Run authenticated integration tests with dedicated temporary users. A rollback-based test attempt was blocked by the execution safety gate; no test users or sample financial transactions were created.
3. Test concurrent outflows, payment posting/reversal, transfer reversal, initial-balance approval and balance-adjustment reversal.\n4. Verify the dashboard summary view excludes internal transfers and all historical reversals reconcile correctly.
5. Create the first real `super_admin` account only after the owner supplies the intended administrator email through the secure Supabase Auth workflow. Do not request passwords or secret keys in chat.

No production resident data or opening balances have been inserted. The legacy portal repository and database remain untouched.

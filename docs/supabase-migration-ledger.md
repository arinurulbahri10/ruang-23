# RUANG 23 — Supabase migration ledger

Project: `aihbfgzhzpztdifeygnb` (dedicated RUANG-23 project).

The versions below were read from the live Supabase migration history on 10 December 2026. All 11 version-matched SQL files are now present in `supabase/migrations/`. Three historical files (financial controls and later balance guards) were reconstructed from the live PostgreSQL function definitions and trigger metadata. The repository chain still requires a clean-project replay test before it is treated as fully reproducible.

| Version | Applied migration | Scope |
|---|---|---|
| 20261210015154 | initial_schema | 23 application tables, enums, indexes, RLS policies, four security-invoker views, seed master data |
| 20261210015322 | tighten_authenticated_grants | Least-privilege grants; anonymous table access revoked |
| 20261210015800 | transactional_rpcs | Publish dues periods, post payments, post cash transactions, transfer between accounts, close periods |
| 20261210020052 | audit_triggers | Audit role, profile, household, dues, settings, officers, announcements, categories, templates and archive changes |
| 20261210020106 | index_foreign_keys | Supporting indexes for foreign-key columns |
| 20261210020134 | remove_duplicate_indexes | Remove five redundant indexes |
| 20261210020421 | financial_controls | Opening-balance requests and maker-checker approvals; financial reversal workflows; singleton RT settings audit repair |
| 20261210020505 | non_negative_finance_guards | Reject outflows and reversals that exceed available balance; restrict transfer to channels within the same fund pocket |
| 20261210020633 | serialize_cash_outflows | Lock cash accounts while checking outflows and approving balance changes |
| 20261210021020 | dashboard_financial_summary | Security-invoker dashboard totals excluding internal transfers from operating income/expense |
| 20261210021122 | household_model_alignment | Household member count, occupancy status, record lifecycle and duplicate key on name + block + house number |

## Verified database state

- 23 public application tables; RLS enabled on all 23.
- Household table includes member count, occupancy and record lifecycle fields.
- Four financial views use `security_invoker`.
- Seeded master data: four fund pockets, eight cash/bank accounts, nine cash categories and one initial dues type.
- Anonymous table access is revoked; authenticated users receive explicit grants with RLS still enforced.
- Public RPC wrappers are SECURITY INVOKER; privileged implementation functions are in the non-exposed `private` schema and perform authenticated role checks.
- Supabase security, performance and health checks returned no warning-or-higher findings at the latest check.

## Remaining verification gates

1. Replay all 11 migrations against a separate clean test project and compare resulting schema, functions, triggers, grants and policies with the live RUANG-23 project. Do not replay against the live project.
2. Run authenticated integration tests with dedicated temporary users. A prior rollback-based test attempt was blocked by the execution safety gate; no test users or sample financial transactions were created.
3. Test concurrent outflows, payment posting/reversal, transfer reversal, initial-balance approval and balance-adjustment reversal.
4. Verify dashboard totals exclude internal transfers and historical reversals reconcile correctly.
5. Create the first real `super_admin` account only through the secure Supabase Auth workflow. Do not request passwords or secret keys in chat.

No production resident data or opening balances have been inserted. The legacy portal repository and database remain untouched.

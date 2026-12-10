# RUANG 23 — Proposed Relational Data Model

Status: design draft only. This document is not an applied database migration. Finalize with the permission matrix and financial invariants before creating SQL.

## Conventions
- UUID primary keys; `created_at` / `updated_at` timestamps in timestamptz.
- Use Asia/Jakarta for display and business-date interpretation; store timestamps in UTC.
- Use numeric(14,2) or integer rupiah consistently for money; prefer integer rupiah to avoid fractional currency.
- Never store NIK or government-issued KK numbers.
- Use generated internal household codes, not government identifiers.
- Financial and published billing facts are append-only snapshots; corrections use reversal/adjustment records rather than silent edits.

## Identity and access
| Table | Purpose | Key relationships |
|---|---|---|
| profiles | App profile for an Auth user (display name, active state) | id = auth.users.id |
| user_roles | One or more assigned roles for a user, with assignment metadata | user_id -> profiles |
| audit_logs | Security-sensitive and business-critical change log | actor_user_id -> profiles; entity type/id |

Role values: `super_admin`, `ketua_rt`, `bendahara`, `sekretaris`, `admin_petugas`. The role source must be protected from self-assignment. Do not authorize using user-editable user_metadata.

## Household and members
| Table | Purpose | Key relationships |
|---|---|---|
| keluarga | Household record; internal generated `kode_kk`, head name, block/house number, address, status | primary entity |
| anggota_keluarga | People belonging to a household; name, family relationship, optional operational contact fields | keluarga_id -> keluarga |

A household is the unit for billing. Head-of-household is represented explicitly (for example, a designated head member or a head-name field with a clear single source of truth). Unique checks should prevent duplicate internal codes. Name similarity alone must not block different households.

## Dues and billing
| Table | Purpose | Key relationships |
|---|---|---|
| jenis_iuran | Dues type (monthly, incidental) and active state | — |
| periode_iuran | Draft/published/closed billing period, amount, due date, creator and publication metadata | jenis_iuran_id |
| periode_iuran_penerima | Snapshot of households selected for the period | periode_iuran_id, keluarga_id |
| tagihan_iuran | Published obligation snapshot per household; original amount and status metadata | periode_iuran_id, keluarga_id |
| pembayaran_iuran | Payment header: date, method/channel, amount, recorder, reference | — |
| pembayaran_iuran_alokasi | Allocates a payment to one or more bills; supports partial payments | pembayaran_iuran_id, tagihan_iuran_id |

Required constraints:
- Unique `(periode_iuran_id, keluarga_id)` for recipients and bills.
- Published amount and recipient set cannot be changed by later period edits.
- Sum of allocations cannot exceed payment amount or bill outstanding amount unless a separately approved credit/overpayment workflow is designed.
- A payment must not be deleted to correct an error; use reversal/void with reason and audit event.
- Derive outstanding balance from original bill amount less valid allocations. Keep status consistent with the facts; overdue can be derived from due date and remaining balance.

## Cash book and fund pockets
| Table | Purpose | Key relationships |
|---|---|---|
| kantong_dana | The four fixed fund pockets: Iuran Warga, Iuran Warung, Operasional, Sosial | — |
| akun_kas | Balance channel/account within a pocket: Tunai or Bank/QRIS | kantong_dana_id |
| kategori_kas | Income/expense categories; protected management permissions | — |
| saldo_awal_kas | Opening balance per account and effective date; auditable | akun_kas_id |
| transaksi_kas | Cash movement: date, direction, amount, account, category, description, recorder, source link | akun_kas_id, kategori_kas_id |
| transfer_kas | Optional transfer grouping for paired internal movements | paired transaction IDs |

Do not model the four pockets as four mutable balance columns. Keep account-level ledger entries and calculate balances from opening balances plus movements. A transfer between cash/bank or pockets must create linked debit/credit movements and must not inflate income or expense totals.

Dues payment to a specific pocket must have an explicit mapping rule (or a controlled posting operation) so that the payment record and cash ledger cannot diverge. Avoid writing payment and ledger rows independently from the browser.

## Documents and RT configuration
| Table | Purpose | Key relationships |
|---|---|---|
| pengaturan_rt | RT identity, address, letterhead and report configuration | — |
| susunan_pengurus_rt | Officer positions and signatory display information | profiles optional |
| pengumuman_rt | Announcements and publication state | creator |
| template_dokumen | Reusable invitation/document templates | creator |
| arsip_dokumen | Generated PDF metadata, storage path, type, creator, created time | template optional |

Generated invitation PDFs should be created by a trusted server-side process and archived with metadata. Do not place privileged storage credentials in the browser.

## Views and RPC candidates
Potential read views (all should use `security_invoker = true` on PostgreSQL 15+):
- `v_saldo_akun_kas`: opening balance plus valid ledger movements by account.
- `v_ringkasan_kantong_dana`: aggregated balance by fund pocket and channel.
- `v_ringkasan_tagihan`: bill amount, valid allocations, outstanding amount, derived status.
- `v_buku_kas`: chronological ledger view.

Potential transactional RPCs, to be reviewed before implementation:
- publish a dues period and create bill snapshots atomically.
- record a payment and allocations atomically, then post cash movement.
- reverse a payment/transaction with reason and linked compensating entry.
- close a period after validating outstanding/period rules.

## API exposure and grants
Supabase changed Data API exposure defaults: new public tables are not automatically exposed to Data/GraphQL APIs (enforced for existing projects from 30 October 2026). For each intended Data API table/function, explicitly grant only the needed privileges to `authenticated` (and do not grant `anon` for this staff-only app), while enabling RLS and writing restrictive policies. Verify project Data API settings after migration.

## Migration gate
Do not apply DDL until:
1. all table columns and constraints are specified;
2. role-permission matrix is approved;
3. RLS policies are mapped table-by-table;
4. transaction posting/reversal invariants are tested on paper;
5. explicit Data API grants are included;
6. rollback and verification queries are prepared.

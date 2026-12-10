# RUANG 23 — Relational Data Model

Status: implemented baseline, with this document serving as the maintained model reference. The live RUANG-23 Supabase project has the schema and migrations applied; this is not a migration script.

## Conventions
- UUID primary keys; timestamps use timestamptz.
- Asia/Jakarta for display and business-date interpretation; timestamps stored in UTC.
- Rupiah values use integer amounts.
- Never store NIK or government-issued KK numbers.
- Household codes are internal identifiers, not government identifiers.
- Published billing facts and financial records are corrected through controlled reversal/adjustment workflows, not silent edits.

## Identity and access
| Table | Purpose |
|---|---|
| profiles | App profile for an Auth user, including display name and active state |
| user_roles | Protected role assignments |
| audit_logs | Database-controlled audit trail for sensitive changes |

Roles: `super_admin`, `ketua_rt`, `bendahara`, `sekretaris`, `admin_petugas`. Authorization is based on protected database role records, never user-editable user metadata.

## Household
- `keluarga` stores head of household, internal code, block/house number, member count, occupancy and lifecycle status, optional WhatsApp and address.
- `anggota_keluarga` is a separate optional member table; the initial product workflow records only the head and member count.
- No NIK or government-issued KK number is collected.
- Duplicate checks use normalized head name + block + house number.

## Dues and billing
| Table | Purpose |
|---|---|
| jenis_iuran | Dues type and destination fund pocket |
| periode_iuran | Draft, published and closed billing period |
| periode_iuran_penerima | Selected household recipients |
| tagihan_iuran | Published obligation snapshot per household |
| pembayaran_iuran | Payment header, method, account, recorder and receipt |
| pembayaran_iuran_alokasi | Allocation of a payment to one or more bills |

The live schema enforces one bill per household per period. Published snapshots are protected from routine editing. Outstanding amounts and display statuses are derived from original bill amount and posted allocations. Payments are posted through a transactional RPC; corrections use a reversal workflow.

## Cash book and fund pockets
| Table | Purpose |
|---|---|
| kantong_dana | Four fixed fund pockets: Iuran Warga, Iuran Warung, Operasional, Sosial |
| akun_kas | Tunai and Bank/QRIS accounts within each pocket |
| kategori_kas | Controlled income/expense categories |
| saldo_awal_kas | Opening balance and approved adjustments |
| transaksi_kas | Immutable-by-client ledger movements with actor and source |
| transfer_kas | Linked internal transfers between channels in the same pocket |
| financial_reversals | Controlled financial reversal requests and decisions |

Balances are calculated from approved opening balances and ledger movements. Financial posting uses database RPCs with role checks, positive-amount validation, category/direction validation, insufficient-balance protection and idempotency request IDs. Browser roles have read-only table access to financial ledger rows; mutations go through RPCs. Transfers are paired ledger entries and excluded from income/expense totals.

## Audit and views
The database audit trigger records before/after snapshots for audited row mutations. Finance audit coverage includes cash transactions, payment headers and allocations, opening balances, reversal records and transfers. Additional RPC-level finance events record successful posting actions.

Read views include `v_saldo_akun_kas`, `v_ringkasan_kantong_dana`, `v_ringkasan_mutasi_kas`, `v_ringkasan_tagihan` and `v_buku_kas`; verified views use `security_invoker = true`.

## Documents and RT configuration
- `pengaturan_rt`: RT identity, address and letterhead configuration.
- `susunan_pengurus_rt`: officer positions and signatory information.
- `pengumuman_rt`: announcements.
- `template_dokumen`: reusable invitation/document templates.
- `arsip_dokumen`: private archive metadata and storage paths.

The `ruang23-arsip` bucket is private. Access is mediated by Storage policies and short-lived signed URLs.

## API exposure and grants
The live project grants the required Data API access to `authenticated` only; no `anon` table grants were found in the inspected public schema. RLS is enabled on all 22 inspected public tables. Continue to review table grants, RLS policies, views and function execute privileges whenever the schema changes.

## Operational caution
This reference documents the inspected baseline, not a guarantee that every future feature is complete. Verify the live database and test each workflow before operational use. Never run migrations against the legacy PORTAL DIGITAL database.

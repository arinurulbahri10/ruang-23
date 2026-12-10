# RUANG 23 — Table-Level RLS Policy Matrix

Status: live enforcement baseline. RLS is enabled on all 22 inspected tables in the public schema. No `anon` table grants were found in the inspected public schema. This matrix summarizes intended access and must be checked against live policy metadata after schema changes.

## Roles
- `super_admin`: application administration and audited sensitive actions.
- `ketua_rt`: oversight/read access and review workflows.
- `bendahara`: finance operations and household read access needed for billing.
- `sekretaris`: household, officer, announcement and document administration.
- `admin_petugas`: delegated household and operational data entry.

## Enforcement summary
| Resource | Live enforcement pattern |
|---|---|
| profiles | Authenticated staff profile lookup; active status checked at sign-in gate |
| user_roles | Own/admin read; INSERT/UPDATE/DELETE restricted by RLS to super_admin |
| audit_logs | Read scoped by role/event family or actor; writes are database-controlled |
| keluarga / anggota_keluarga | Staff read; insert/update limited to authorized operational roles |
| periode_iuran | Staff read; draft insert/update restricted to super_admin, bendahara and admin_petugas |
| tagihan_iuran / pembayaran_iuran / pembayaran_iuran_alokasi | Staff read; financial mutations use transactional RPCs |
| akun_kas / kantong_dana / kategori_kas | Staff read; category writes restricted to super_admin |
| saldo_awal_kas / transaksi_kas / transfer_kas / financial_reversals | Finance-scoped read; posting/review through protected RPCs |
| pengaturan_rt / susunan_pengurus_rt | Role-scoped administration |
| pengumuman_rt / template_dokumen / arsip_dokumen | Staff read with document-editor writes restricted by role |

## Enforcement requirements
1. RLS remains enabled on every table in exposed schemas.
2. Grant only the minimum required Data API privileges to `authenticated`; keep `anon` ungranted for staff data.
3. Authorization helpers read protected `user_roles` records.
4. Role assignment is restricted to `super_admin`.
5. UPDATE policies include both USING and WITH CHECK.
6. Financial table writes from browser roles are revoked; use narrowly scoped RPCs.
7. SECURITY DEFINER routines are kept in the non-exposed `private` schema, pin an empty search_path, validate the caller and role, and are wrapped by public invoker functions where needed.
8. Read views use `security_invoker = true`.
9. Sensitive RPCs validate the caller's current database role; never trust a role sent from the client.
10. Audit log writes are database-controlled. The browser role has read-only access to audit logs.

## Verification caution
RLS being enabled does not by itself prove every policy is correct. Test both allowed and denied operations using representative role accounts, including unauthenticated requests, before production use.

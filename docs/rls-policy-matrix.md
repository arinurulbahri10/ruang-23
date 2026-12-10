# RUANG 23 — Table-Level RLS Policy Matrix

Status: proposed authorization map. The final SQL must implement default-deny and table-specific policies; this matrix is not itself a grant.

## Roles
- super_admin: all application capabilities; sensitive actions remain audited.
- ketua_rt: oversight/read access; approval authority for financial reversals and opening-balance corrections.
- bendahara: full financial operations; read household information required for billing.
- sekretaris: household, officers, announcements and document administration; no financial mutation.
- admin_petugas: delegated household and operational data entry; no role management or financial reversal.

## Table access matrix
Legend: R = select; C = insert; U = update; D = delete (draft/unreferenced only); RPC = approved transactional function.

| Table / resource | super_admin | ketua_rt | bendahara | sekretaris | admin_petugas |
|---|---:|---:|---:|---:|---:|
| profiles | R/U | R | R | R | own R/U limited |
| user_roles | R/C/U/D | R | — | — | — |
| audit_logs | R | oversight R | financial R | administration R | own events limited |
| keluarga | R/C/U/D* | R | R | R/C/U | R/C/U |
| anggota_keluarga | R/C/U/D* | R | R | R/C/U | R/C/U |
| jenis_iuran | R/C/U | R | R/C/U | R | R |
| periode_iuran | R/C/U | R | R/C/U | R | R/C/U draft |
| periode_iuran_penerima | R/C/U* | R | R/C/U* | R | R/C/U* draft |
| tagihan_iuran | R | R | R | R | R |
| pembayaran_iuran | R/RPC | R | R/C/RPC | R | R/C delegated RPC |
| pembayaran_iuran_alokasi | R/RPC | R | R/RPC | R | R/RPC delegated |
| kantong_dana / akun_kas | R/U | R | R | — | — |
| kategori_kas | R/C/U/D | R | R | R | R |
| saldo_awal_kas | R/RPC | R/approve | R/propose | — | — |
| transaksi_kas | R/RPC | R | R/C/RPC | — | delegated RPC |
| transfer_kas | R/RPC | R | R/C/RPC | — | — |
| pengaturan_rt | R/U | R | R | R limited | — |
| susunan_pengurus_rt | R/U | R/approve | R | R/U | — |
| pengumuman_rt | R/U | R/U | R | R/C/U | delegated |
| template_dokumen | R/U | R | R | R/C/U | R |
| arsip_dokumen | R | R | R | R/C | R limited |

* Draft-only or controlled actions; never permit changes to published billing snapshots or referenced financial history.

## Enforcement requirements
1. RLS is enabled on every table in public; no policy means no access.
2. No grants to anon. Only grant the minimum table privileges needed to authenticated; RLS remains mandatory.
3. Authorization helpers read protected user_roles rows. Users cannot write their own roles or elevate themselves.
4. profiles and user_roles must be bootstrapped by a trusted admin workflow. No public signup or self-service role assignment.
5. Any UPDATE policy includes both USING and WITH CHECK; also define SELECT policy for rows that need updates.
6. Financial mutations are only via narrowly scoped RPCs. Direct INSERT/UPDATE/DELETE on payment allocations, opening balances, transfers and ledger rows is revoked from browser roles.
7. SECURITY DEFINER is not a shortcut for RLS. Prefer invoker functions; if a narrowly scoped definer function is unavoidable, place it in a non-exposed schema, pin search_path, validate auth.uid() and caller role, revoke PUBLIC execute, and audit it.
8. Read views use security_invoker = true. No view may accidentally bypass underlying RLS.
9. Use indexes for foreign keys and policy predicates such as user_id, role, household ID and period ID.
10. All sensitive RPCs validate the caller's current database role; never trust a role sent from the client.
11. For Data API, explicitly grant access to authenticated only where required; public schema table existence does not imply API access. Keep anon ungranted.
12. Audit log writes are server/database controlled; users cannot fabricate or delete audit events.

## Important implementation note
The matrix intentionally distinguishes UI capability from database authority. A hidden button is not a security boundary. Database grants, RLS, and transactional functions are the enforcement layer.

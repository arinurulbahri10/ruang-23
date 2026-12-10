# RUANG 23 — Role and Permission Matrix

Status: implemented baseline in Supabase RLS policies and database RPCs. The table below is the product-level target; consult `docs/rls-policy-matrix.md` for the currently inspected database enforcement. Any mismatch must be resolved before adding a role or feature.

## Roles
- `super_admin`: technical/system owner for RT portal configuration and access administration.
- `ketua_rt`: RT leadership, oversight and approval.
- `bendahara`: financial operations, payments, cash book and financial reports.
- `sekretaris`: household administration, officers, announcements and documents.
- `admin_petugas`: delegated day-to-day data entry and service operations.

## Capability matrix
| Capability | super_admin | ketua_rt | bendahara | sekretaris | admin_petugas |
|---|---:|---:|---:|---:|---:|
| View operational dashboard | Yes | Yes | Yes | Yes | Yes |
| View household records | Yes | Yes | Yes | Yes | Yes |
| Create/update household and members | Yes | Yes | Read | Yes | Yes |
| Delete household | Controlled | Controlled | No | No | No |
| Create dues draft and select recipients | Yes | Oversight | Yes | No | Yes |
| Publish dues period | Yes | Oversight | Yes | No | Yes |
| Record payments | Yes | Read | Yes | No | Delegated RPC |
| Reverse/void payment | Controlled approval workflow | Review | Request/review per RPC | No | No |
| Manage fund pockets and cash accounts | Yes | Read | Read | No | No |
| Manage cash categories | Yes | No | No (propose only) | No | No |
| Record cash transactions | Yes | Read | Yes | No | Delegated RPC |
| Set opening balances | Yes | Review | Request/review per RPC | No | No |
| View/export financial reports | Yes | Yes | Yes | Read | Limited |
| Manage RT identity and app settings | Yes | Read | No | Non-financial content only | No |
| Manage officer roster | Yes | Review | Read | Yes | No |
| Manage announcements/documents | Yes | Yes | Read | Yes | Delegated |
| Manage admin accounts and roles | Yes | No | No | No | No |
| View audit logs | Yes | Oversight | Financial scope | Admin/document scope | Own/limited scope |

## Authorization rules
1. Default deny. Every exposed table and RPC must have an explicit allow-list.
2. Staff sign in with manually provisioned Auth accounts; public sign-up is not part of the release.
3. Role assignment is protected by RLS and restricted to `super_admin`; users cannot self-assign roles.
4. Financial permissions are separate from household/document permissions.
5. Financial corrections use reversal/adjustment workflows with a reason, not silent edits or hard deletion.
6. Sensitive mutations are audited with actor, timestamp, action, entity and before/after data where applicable.
7. UI visibility is not authorization. Enforce permissions in RLS and trusted database functions.
8. UPDATE policies require both USING and WITH CHECK; update workflows also need SELECT access.
9. Never authorize from user-editable `user_metadata`.
10. The public `anon` role receives no staff-data access.

## Implementation note
The current Supabase policy set and RPC checks are the enforcement layer. The product-level matrix above is maintained as a target; review it against live policies after every permission change.

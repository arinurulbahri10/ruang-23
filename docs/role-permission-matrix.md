# RUANG 23 — Role and Permission Matrix

Status: proposed policy design; not yet implemented in Supabase.

## Roles
- `super_admin`: technical/system owner for RT portal configuration and access administration.
- `ketua_rt`: RT leadership, oversight, approvals and publication.
- `bendahara`: financial operations, payments, cash book and financial reports.
- `sekretaris`: household administration, officers, announcements, documents and invitations.
- `admin_petugas`: delegated day-to-day data entry and service operations.

## Capability matrix
| Capability | super_admin | ketua_rt | bendahara | sekretaris | admin_petugas |
|---|---:|---:|---:|---:|---:|
| View operational dashboard | Yes | Yes | Yes | Yes | Yes |
| View household records | Yes | Yes | Yes | Yes | Yes |
| Create/update household and members | Yes | Yes | Limited/read | Yes | Yes |
| Delete household | Controlled | Approve/controlled | No | No | No |
| Create dues draft and select recipients | Yes | Oversight | Yes | No | Yes |
| Publish dues period | Yes | Oversight | Yes | No | Yes |
| Record and view payments | Yes | Read | Yes | Read | Yes |
| Reverse/void payment | Controlled | Approve | Yes with reason | No | No |
| Manage fund pockets and cash accounts | Yes | Read | Yes | No | No |
| Manage cash categories | Yes | No | Propose only | No | No |
| Record cash transactions | Yes | Read | Yes | No | Delegated |
| Set opening balances | Yes | Approve | Propose/enter | No | No |
| View/export financial reports | Yes | Yes | Yes | Read | Limited |
| Manage RT identity and app settings | Yes | Read | No | Edit non-financial content | No |
| Manage officer roster | Yes | Approve | Read | Yes | No |
| Manage announcements/documents | Yes | Yes | Read | Yes | Delegated |
| Manage admin accounts and roles | Yes | No | No | No | No |
| View audit logs | Yes | Oversight | Financial scope | Admin scope | Own activity/limited |

## Authorization rules
1. Default deny. Every table and RPC has a documented allow-list.
2. Only authenticated staff accounts may use the application; no public sign-up.
3. A role assignment can only be created or changed by `super_admin`; users cannot assign themselves roles.
4. Financial permissions are separate from household/document permissions.
5. Destructive actions are restricted; financial history is corrected through reversal/compensation, not hard deletion.
6. Sensitive actions require audit log entries with actor, timestamp, action, entity, and reason where applicable.
7. A UI-hidden button is not authorization. Enforce permissions in RLS and trusted database functions.
8. For UPDATE, include both USING and WITH CHECK policies. For UPDATE workflows, ensure the actor also has the required SELECT policy.
9. Do not authorize from `raw_user_meta_data` / user-editable `user_metadata`. Use protected role tables or trusted app metadata.
10. Public `anon` role receives no access to staff data.

## Workflow decisions captured for schema design
- Ketua RT has oversight and visibility; routine period creation, recipient selection, publication, and period closure are delegated to Bendahara and authorized admin/petugas, with audit logging.
- Sekretaris receives only the household and document fields required for administration; financial operations remain restricted.
- super_admin can perform all operations, with audit logging.
- Payment reversal and opening-balance changes require a reason and an audit trail; Ketua RT oversight/approval should be represented explicitly if the final operating procedure requires it.

# RUANG 23 — Staff Account Bootstrap

The first Super Admin account has been provisioned in the dedicated RUANG-23 Supabase project and its role assignment was verified. This document is the procedure for future staff accounts.

## Current authentication model
- Supabase Auth email/password.
- Public sign-up is not exposed in the application.
- The application checks that the matching profile is active and that the user has an allowed role.
- Authorization is enforced again by database RLS and protected RPCs.

## Future staff accounts
1. A trusted project administrator creates the Auth user manually in Supabase Dashboard.
2. Confirm the account email and provide credentials through a secure channel; never store or send passwords in GitHub or chat.
3. Create/activate the matching profile.
4. Assign the least-privilege role in `public.user_roles` using the trusted administrator workflow.
5. Ask the staff member to sign in and test only the resources permitted by their role.
6. Review the audit log after role assignment.

## Security
- Never place a password, access token, service-role key or secret API key in this repository or chat.
- The browser uses only the Supabase project URL and publishable key.
- Never use user-editable Auth `user_metadata` as an authorization source.
- Disable public sign-up; do not create public resident accounts for this staff-only release.

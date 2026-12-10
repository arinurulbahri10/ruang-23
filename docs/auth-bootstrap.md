# RUANG 23 — Initial Staff Account Bootstrap

This is an operational checklist for the first staff login. It is intentionally not automated until the database schema and first administrator identity are confirmed.

## Before creating the first account
1. Apply the reviewed identity and authorization schema to the dedicated RUANG-23 Supabase project.
2. In Supabase Auth, keep public sign-ups disabled.
3. Create the first administrator user manually in Supabase Auth using the intended email address.
4. Confirm the account email and password recovery route with the account owner.

## Assigning the first super_admin
After the Auth user exists and the schema is applied, a trusted project owner must:
1. Create the matching public.profiles row using the Auth user's UUID.
2. Assign the super_admin role in public.user_roles using that same UUID.
3. Record the bootstrap action in public.audit_logs.
4. Confirm that the account can sign in and read only the staff resources allowed by its role.

Do not put a user's password, access token, service_role key, or secret API key in this repository or chat. The browser uses only the project's publishable key. Never use user-editable Auth user_metadata as an authorization source.

## Future staff accounts
Create accounts through a trusted administrator workflow. Only super_admin can assign or revoke roles. Staff accounts do not have public self-registration.

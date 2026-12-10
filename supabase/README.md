# Supabase project notes

Project: RUANG 23 (project ref: aihbfgzhzpztdifeygnb).

The linked Supabase project currently reports 15 applied migration entries, while this repository's supabase/migrations directory currently contains only one SQL file. This is migration-history drift and must be reconciled before applying further schema changes.

Do not recreate or guess historical migration SQL from names alone. First obtain a verified schema/migration baseline, compare it with the live project, then commit a reviewed baseline or recovery plan. Keep RLS enabled and test policies, functions, triggers, and storage access after changes.

The database still contains legacy kantong_dana and akun_kas structures. These are intentionally left untouched until dependencies and the agreed Kategori Kas-only direction are reviewed.

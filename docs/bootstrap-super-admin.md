# Provisioning akun Super Admin pertama — RUANG 23

Dokumen ini hanya berlaku untuk project Supabase **RUANG-23** (`aihbfgzhzpztdifeygnb`). Jangan jalankan pada project PORTAL DIGITAL lama.

## Kondisi awal yang sudah diverifikasi
- `auth.users`: 0 akun.
- `public.profiles` dan `public.user_roles`: belum memiliki akun pengurus.
- Trigger `on_auth_user_created` menjalankan `private.handle_new_auth_user()` dan otomatis membuat profil setelah user Auth dibuat.
- Pendaftaran publik tidak digunakan. Login aplikasi memeriksa `profiles.is_active` serta role pada `user_roles`.

## Buat akun pertama di Supabase Dashboard
1. Buka [Auth → Users](https://supabase.com/dashboard/project/aihbfgzhzpztdifeygnb/auth/users).
2. Pilih **Add user → Create new user** (bukan mengaktifkan public sign-up).
3. Isi email milik pengurus yang akan menjadi Super Admin.
4. Buat kata sandi kuat dan simpan di password manager. Jangan kirimkan kata sandi ke chat.
5. Aktifkan **Auto Confirm User** agar akun pertama dapat langsung login.
6. Simpan akun.

## Berikan role Super Admin
Setelah akun berhasil dibuat, jalankan bootstrap SQL berikut di SQL Editor project RUANG-23 saja. Ganti dua nilai contoh sebelum menjalankan:

```sql
do $$
declare
  v_user_id uuid;
begin
  select id into v_user_id
  from auth.users
  where lower(email) = lower('EMAIL_SUPER_ADMIN');

  if v_user_id is null then
    raise exception 'Auth user not found; create the user first.';
  end if;

  update public.profiles
  set display_name = 'NAMA PENGURUS',
      is_active = true,
      updated_at = now()
  where id = v_user_id;

  if not found then
    raise exception 'Profile trigger did not create a profile.';
  end if;

  insert into public.user_roles (user_id, role, assigned_by)
  values (v_user_id, 'super_admin'::public.app_role, null)
  on conflict (user_id, role) do nothing;
end $$;
```

## Verifikasi
```sql
select u.email, p.display_name, p.is_active, r.role
from auth.users u
join public.profiles p on p.id = u.id
join public.user_roles r on r.user_id = u.id
where lower(u.email) = lower('EMAIL_SUPER_ADMIN');
```

Hasil yang diharapkan: satu baris, `is_active = true`, `role = super_admin`.

## Catatan keamanan
- Jangan pernah menaruh service-role/secret key di browser, GitHub, atau chat.
- Jangan mengirim kata sandi melalui chat.
- Jangan memberi role `super_admin` melalui metadata Auth atau input pengguna.
- `user_roles` dilindungi RLS; bootstrap pertama harus dijalankan operator project yang berwenang.
- Setelah login, uji akses dan periksa audit log.
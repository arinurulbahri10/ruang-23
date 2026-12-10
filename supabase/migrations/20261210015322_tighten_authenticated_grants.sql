-- Tighten inherited browser grants after initial schema creation.
revoke all privileges on all tables in schema public from anon, authenticated;
revoke all privileges on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

alter default privileges in schema public
  revoke all on tables from public, anon, authenticated;
alter default privileges in schema public
  revoke all on sequences from public, anon, authenticated;
alter default privileges in schema public
  revoke execute on functions from public, anon, authenticated;

grant usage on schema public to authenticated;
grant select on all tables in schema public to authenticated;

grant update (display_name) on public.profiles to authenticated;
grant select, insert, update, delete on public.user_roles to authenticated;

grant insert (kepala_keluarga, blok, nomor_rumah, alamat, no_hp, status) on public.keluarga to authenticated;
grant update (kepala_keluarga, blok, nomor_rumah, alamat, no_hp, status) on public.keluarga to authenticated;

grant insert (keluarga_id, nama, hubungan, catatan, is_active) on public.anggota_keluarga to authenticated;
grant update (nama, hubungan, catatan, is_active) on public.anggota_keluarga to authenticated;

grant insert (kode, nama, tipe, kantong_dana_id, is_active) on public.jenis_iuran to authenticated;
grant update (nama, tipe, kantong_dana_id, is_active) on public.jenis_iuran to authenticated;

grant insert (jenis_iuran_id, nama_periode, tanggal_mulai, tanggal_akhir, jatuh_tempo, nominal, catatan) on public.periode_iuran to authenticated;
grant update (jenis_iuran_id, nama_periode, tanggal_mulai, tanggal_akhir, jatuh_tempo, nominal, catatan) on public.periode_iuran to authenticated;

grant insert (periode_iuran_id, keluarga_id) on public.periode_iuran_penerima to authenticated;
grant delete on public.periode_iuran_penerima to authenticated;

grant insert (kode, nama, arah, is_active) on public.kategori_kas to authenticated;
grant update (nama, arah, is_active) on public.kategori_kas to authenticated;

grant update (nama_portal, tagline, rt, rw, kelurahan, kecamatan, kabupaten, provinsi, alamat_surat, kontak_rt) on public.pengaturan_rt to authenticated;

grant insert (kode_jabatan, jabatan, nama_pengurus, urutan, tampil_tanda_tangan, is_active, profile_id) on public.susunan_pengurus_rt to authenticated;
grant update (jabatan, nama_pengurus, urutan, tampil_tanda_tangan, is_active, profile_id) on public.susunan_pengurus_rt to authenticated;

grant insert (judul, isi, status, published_at) on public.pengumuman_rt to authenticated;
grant update (judul, isi, status, published_at) on public.pengumuman_rt to authenticated;

grant insert (nama_template, jenis_dokumen, isi_template, is_active) on public.template_dokumen to authenticated;
grant update (nama_template, jenis_dokumen, isi_template, is_active) on public.template_dokumen to authenticated;

grant insert (judul, jenis_dokumen, storage_path, mime_type, ukuran_byte, template_id, metadata, status) on public.arsip_dokumen to authenticated;

grant usage, select on sequence public.keluarga_kode_seq to authenticated;

revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
revoke execute on function private.has_any_role(public.app_role[]) from public, anon;
grant execute on function private.has_any_role(public.app_role[]) to authenticated;

# RUANG 23

Administrasi & Keuangan RT 02 RW 03  
Kelurahan Pabuaran · Cibinong · Bogor

## Teknologi

- React + TypeScript
- Vite
- Supabase Auth + PostgreSQL + Row Level Security
- CSS responsif, mobile-first, Apple Minimalist

## Menjalankan aplikasi

1. Gunakan Node.js 22 atau versi LTS yang kompatibel.
2. Salin `.env.example` menjadi `.env.local`.
3. Isi URL proyek dan publishable key Supabase RUANG 23. Jangan pernah menaruh service-role key di frontend.
4. Jalankan `npm install`.
5. Jalankan `npm run dev`.
6. Validasi produksi dengan `npm run build`.

## Struktur

- `src/components`: komponen UI bersama
- `src/layouts`: layout aplikasi dan navigasi
- `src/pages`: halaman tiap modul (Keluarga mulai diimplementasikan)
- `src/hooks`: React hooks
- `src/lib`: klien dan konfigurasi integrasi
- `src/services`: akses data dan aturan layanan
- `src/types/database.types.ts`: tipe yang dihasilkan dari skema Supabase aktif
- `supabase/migrations`: migration SQL yang direkam pada repository

## Keamanan dan batas proyek

- RUANG 23 menggunakan repository dan proyek Supabase tersendiri dari PORTAL DIGITAL RT 02 RW 03.
- Jangan menghubungkan aplikasi ini ke Supabase Portal Digital.
- Pertahankan RLS. Jangan menonaktifkan atau menghapus policy untuk mengatasi error aplikasi.
- Frontend hanya boleh memakai publishable key. Service-role key tidak boleh masuk ke browser atau Git.
- Jangan commit file environment atau secret.
- Perubahan database harus melalui migration yang ditinjau dan diuji.
- Jangan mengubah branch `main` atau melakukan deployment tanpa persetujuan.

## Status pembangunan

- Fondasi React + TypeScript + Vite: tersedia.
- Klien Supabase bertipe: tersedia.
- Login pengurus berbasis Supabase Auth: diimplementasikan; perlu konfigurasi environment deployment dan uji akun nyata.
- Modul Data Keluarga: CRUD dasar, pencarian, pemeriksaan duplikasi, status hunian dan pendataan.
- Modul Iuran, Pembayaran, Buku Kas, Laporan, Arsip: tahap berikutnya.
- Build GitHub Actions: berhasil pada branch kerja.

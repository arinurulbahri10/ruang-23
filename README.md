# RUANG 23

Administrasi & Keuangan RT 02 RW 03  
Kelurahan Pabuaran · Cibinong · Bogor

## Teknologi

- React + TypeScript
- Vite
- Supabase (Auth, PostgreSQL, Row Level Security, Storage)
- CSS responsive dengan pendekatan mobile-first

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
- `src/pages`: halaman tiap modul
- `src/hooks`: React hooks
- `src/lib`: klien dan konfigurasi integrasi
- `src/services`: akses data dan aturan layanan
- `src/types`: tipe TypeScript
- `supabase/migrations`: riwayat perubahan skema database

## Prinsip keamanan dan perubahan

- Proyek ini terpisah dari PORTAL DIGITAL RT 02 RW 03.
- Gunakan hanya proyek Supabase RUANG 23.
- Pertahankan RLS; setiap perubahan kebijakan harus ditinjau dan diuji.
- Jangan commit file environment atau secret.
- Jangan mengubah database produksi, branch utama, atau melakukan deployment tanpa persetujuan.
- Selaraskan migration lokal dengan migration history Supabase sebelum menjalankan perubahan skema berikutnya.

## Status

Kerangka frontend awal sedang disiapkan pada branch `chore/ruang23-app-scaffold`. Modul bisnis akan dibangun dan diuji bertahap sesuai blueprint RUANG 23.

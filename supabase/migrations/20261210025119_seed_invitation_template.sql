-- Seed the first reusable invitation template for the RT.
insert into public.template_dokumen (nama_template,jenis_dokumen,isi_template,is_active)
select
  'Undangan Kegiatan Warga',
  'Undangan',
  E'Dengan hormat,\n\nKami mengundang Bapak/Ibu warga RT 02 RW 03 untuk hadir dalam kegiatan bersama.\n\nHari/Tanggal: [Hari, tanggal]\nWaktu: [Waktu]\nTempat: [Tempat]\nAgenda: [Agenda kegiatan]\n\nDemikian undangan ini disampaikan. Terima kasih atas perhatian dan kehadirannya.\n\nHormat kami,\nPengurus RT 02 / RW 03',
  true
where not exists (
  select 1 from public.template_dokumen
  where lower(btrim(nama_template)) = lower('Undangan Kegiatan Warga')
);

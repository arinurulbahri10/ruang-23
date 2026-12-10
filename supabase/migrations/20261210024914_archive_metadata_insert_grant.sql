-- Allow authenticated archive editors to insert metadata.
-- RLS policy arsip_editor_insert remains the authorization boundary.
grant insert (judul, jenis_dokumen, storage_path, mime_type, ukuran_byte, template_id, metadata, status)
on public.arsip_dokumen to authenticated;

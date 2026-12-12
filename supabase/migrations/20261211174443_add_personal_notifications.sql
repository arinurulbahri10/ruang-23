create table if not exists public.user_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  event_key text not null,
  title text not null,
  message text not null,
  module_key text,
  entity_id uuid,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint user_notifications_user_event_unique unique (user_id, event_key),
  constraint user_notifications_title_nonempty check (length(btrim(title)) > 0),
  constraint user_notifications_message_nonempty check (length(btrim(message)) > 0)
);

create index if not exists user_notifications_user_unread_created_idx
  on public.user_notifications (user_id, created_at desc)
  where read_at is null;
create index if not exists user_notifications_user_created_idx
  on public.user_notifications (user_id, created_at desc);

alter table public.user_notifications enable row level security;

revoke all on table public.user_notifications from anon, authenticated;
grant select on table public.user_notifications to authenticated;
grant update (read_at) on table public.user_notifications to authenticated;

drop policy if exists user_notifications_select_own on public.user_notifications;
create policy user_notifications_select_own
  on public.user_notifications for select
  to authenticated
  using (auth.uid() is not null and user_id = (select auth.uid()));

drop policy if exists user_notifications_update_own on public.user_notifications;
create policy user_notifications_update_own
  on public.user_notifications for update
  to authenticated
  using (auth.uid() is not null and user_id = (select auth.uid()))
  with check (auth.uid() is not null and user_id = (select auth.uid()));

create or replace function private.notify_active_staff(
  p_event_key text, p_title text, p_message text, p_module_key text, p_entity_id uuid, p_actor_id uuid
)
returns void language plpgsql security definer
set search_path = pg_catalog, public
as $$
begin
  insert into public.user_notifications (user_id, event_key, title, message, module_key, entity_id)
  select distinct p.id, p_event_key, p_title, p_message, p_module_key, p_entity_id
  from public.profiles p
  where p.is_active = true
    and (p_actor_id is null or p.id <> p_actor_id)
    and exists (select 1 from public.user_roles ur where ur.user_id = p.id)
  on conflict (user_id, event_key) do nothing;
end;
$$;

revoke all on function private.notify_active_staff(text, text, text, text, uuid, uuid) from public, anon, authenticated;

create or replace function private.create_staff_event_notification()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare
  v_actor_id uuid;
  v_event_key text;
  v_title text;
  v_message text;
  v_module_key text;
  v_entity_id uuid;
begin
  if tg_table_name = 'keluarga' then
    v_actor_id := new.created_by;
    v_event_key := 'keluarga.created:' || new.id::text;
    v_title := 'Data keluarga baru';
    v_message := 'Data keluarga ' || coalesce(new.kepala_keluarga, 'warga baru') || ' telah ditambahkan.';
    v_module_key := 'keluarga';
    v_entity_id := new.id;
  elsif tg_table_name = 'pembayaran_iuran' then
    if new.status <> 'posted' then return new; end if;
    v_actor_id := new.dicatat_oleh;
    v_event_key := 'pembayaran.posted:' || new.id::text;
    v_title := 'Pembayaran iuran tercatat';
    v_message := 'Pembayaran sebesar Rp' || to_char(new.nominal, 'FM999G999G999G999G999') || ' telah berhasil dicatat.';
    v_module_key := 'pembayaran';
    v_entity_id := new.id;
  elsif tg_table_name = 'transaksi_kas' then
    if new.source_type <> 'manual' then return new; end if;
    v_actor_id := new.dicatat_oleh;
    v_event_key := 'kas.manual:' || new.id::text;
    v_title := case when new.arah::text = 'income' then 'Pemasukan baru dicatat' else 'Pengeluaran baru dicatat' end;
    v_message := 'Transaksi sebesar Rp' || to_char(new.nominal, 'FM999G999G999G999G999') || ' telah dicatat di Buku Kas.';
    v_module_key := 'buku_kas';
    v_entity_id := new.id;
  elsif tg_table_name = 'periode_iuran' then
    if new.status::text <> 'published' or old.status::text = 'published' then return new; end if;
    v_actor_id := new.published_by;
    v_event_key := 'iuran.published:' || new.id::text;
    v_title := 'Tagihan iuran diterbitkan';
    v_message := 'Tagihan untuk periode ' || new.nama_periode || ' telah diterbitkan.';
    v_module_key := 'iuran';
    v_entity_id := new.id;
  elsif tg_table_name = 'pengumuman_rt' then
    if new.status::text <> 'published' or old.status::text = 'published' then return new; end if;
    v_actor_id := new.updated_by;
    v_event_key := 'pengumuman.published:' || new.id::text;
    v_title := 'Pengumuman baru';
    v_message := coalesce(new.judul, 'Pengumuman RT') || ' telah diterbitkan.';
    v_module_key := 'undangan';
    v_entity_id := new.id;
  else
    return new;
  end if;

  perform private.notify_active_staff(v_event_key, v_title, v_message, v_module_key, v_entity_id, v_actor_id);
  return new;
end;
$$;

revoke all on function private.create_staff_event_notification() from public, anon, authenticated;

drop trigger if exists notify_staff_on_family_created on public.keluarga;
create trigger notify_staff_on_family_created after insert on public.keluarga
for each row execute function private.create_staff_event_notification();

drop trigger if exists notify_staff_on_payment_posted on public.pembayaran_iuran;
create trigger notify_staff_on_payment_posted after insert on public.pembayaran_iuran
for each row execute function private.create_staff_event_notification();

drop trigger if exists notify_staff_on_manual_cash_transaction on public.transaksi_kas;
create trigger notify_staff_on_manual_cash_transaction after insert on public.transaksi_kas
for each row execute function private.create_staff_event_notification();

drop trigger if exists notify_staff_on_period_published on public.periode_iuran;
create trigger notify_staff_on_period_published after update of status on public.periode_iuran
for each row execute function private.create_staff_event_notification();

drop trigger if exists notify_staff_on_announcement_published on public.pengumuman_rt;
create trigger notify_staff_on_announcement_published after update of status on public.pengumuman_rt
for each row execute function private.create_staff_event_notification();

-- =============================================================================
-- Migrasi 3: identitas sekolah yang dapat dikelola administrator.
-- Data resmi tidak diisi otomatis; baris pengaturan dibuat saat admin menyimpan.
-- Logo disimpan di bucket Storage publik dengan jalur tetap agar mudah diganti.
-- =============================================================================

create table if not exists public.school_settings (
  id          text primary key default 'main' check (id = 'main'),
  school_name text not null check (char_length(btrim(school_name)) between 2 and 120),
  npsn        text check (npsn is null or npsn ~ '^[0-9]{6,12}$'),
  address     text check (address is null or char_length(btrim(address)) <= 500),
  phone       text check (phone is null or phone ~ '^[0-9+ -]{6,20}$'),
  email       text check (
    email is null or email ~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'
  ),
  website     text check (website is null or website ~ '^https?://[^[:space:]]+$'),
  logo_path   text check (logo_path is null or logo_path = 'logo/current'),
  updated_by  uuid references public.profiles (id) on delete set null,
  updated_at  timestamptz not null default now()
);

alter table public.school_settings enable row level security;

create or replace function public.set_school_settings_actor()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;

revoke all on function public.set_school_settings_actor() from public, anon;
grant execute on function public.set_school_settings_actor() to authenticated;

-- Supabase Auth tetap menjadi sumber email login. Saat perubahan email selesai
-- dikonfirmasi, profil ikut diperbarui oleh trigger ini.
create or replace function public.sync_profile_email_from_auth()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if new.email is not null and new.email is distinct from old.email then
    update public.profiles p
    set email = lower(new.email)
    where p.id = new.id;
  end if;
  return new;
end;
$$;

revoke all on function public.sync_profile_email_from_auth() from public, anon;
grant execute on function public.sync_profile_email_from_auth() to authenticated;

drop trigger if exists auth_users_sync_profile_email on auth.users;
create trigger auth_users_sync_profile_email
  after update of email on auth.users
  for each row execute function public.sync_profile_email_from_auth();

drop trigger if exists school_settings_updated_at on public.school_settings;
create trigger school_settings_updated_at
  before update on public.school_settings
  for each row execute function public.set_updated_at();

drop trigger if exists school_settings_actor on public.school_settings;
create trigger school_settings_actor
  before insert or update on public.school_settings
  for each row execute function public.set_school_settings_actor();

revoke all on public.school_settings from public, anon, authenticated;
grant select on public.school_settings to anon, authenticated;
grant insert, update, delete on public.school_settings to authenticated;

-- Identitas sekolah bersifat publik agar halaman login dapat menampilkan nama/logo.
drop policy if exists school_settings_select on public.school_settings;
create policy school_settings_select on public.school_settings
  for select to anon, authenticated using (true);

drop policy if exists school_settings_insert on public.school_settings;
create policy school_settings_insert on public.school_settings
  for insert to authenticated with check (public.is_admin());

drop policy if exists school_settings_update on public.school_settings;
create policy school_settings_update on public.school_settings
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists school_settings_delete on public.school_settings;
create policy school_settings_delete on public.school_settings
  for delete to authenticated using (public.is_admin());

-- Bucket logo. Ukuran dibatasi; jenis file divalidasi juga di frontend.
insert into storage.buckets (id, name, public, file_size_limit)
values ('school-assets', 'school-assets', true, 2097152)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit;

drop policy if exists school_assets_public_read on storage.objects;
create policy school_assets_public_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'school-assets');

drop policy if exists school_assets_admin_insert on storage.objects;
create policy school_assets_admin_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'school-assets'
    and name = 'logo/current'
    and public.is_admin()
  );

drop policy if exists school_assets_admin_update on storage.objects;
create policy school_assets_admin_update on storage.objects
  for update to authenticated
  using (bucket_id = 'school-assets' and name = 'logo/current' and public.is_admin())
  with check (bucket_id = 'school-assets' and name = 'logo/current' and public.is_admin());

drop policy if exists school_assets_admin_delete on storage.objects;
create policy school_assets_admin_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'school-assets' and name = 'logo/current' and public.is_admin());

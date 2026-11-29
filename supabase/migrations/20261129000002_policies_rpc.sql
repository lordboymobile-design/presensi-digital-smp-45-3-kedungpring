-- =============================================================================
-- Migrasi 2: RLS, kebijakan akses, dan RPC administratif.
-- Tidak ada service_role key di frontend: pembuatan akun guru memakai RPC
-- SECURITY DEFINER yang memeriksa peran administrator di database.
-- =============================================================================

-- Fungsi pembantu ------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'administrator' and p.is_active
  );
$$;

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_active
  );
$$;

create or replace function public.is_active_teacher()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_active and p.role = 'teacher'
  );
$$;

revoke all on function public.is_admin() from public;
revoke all on function public.is_active_user() from public;
revoke all on function public.is_active_teacher() from public;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.is_active_user() to anon, authenticated;
grant execute on function public.is_active_teacher() to anon, authenticated;

-- Aktifkan RLS pada SELURUH tabel aplikasi -----------------------------------
alter table public.academic_years        enable row level security;
alter table public.profiles              enable row level security;
alter table public.classes               enable row level security;
alter table public.students              enable row level security;
alter table public.student_qr_codes      enable row level security;
alter table public.attendance_schedules  enable row level security;
alter table public.devices               enable row level security;
alter table public.attendance_records    enable row level security;
alter table public.attendance_audit_logs enable row level security;

-- academic_years -------------------------------------------------------------
create policy academic_years_select on public.academic_years
  for select to authenticated using (public.is_admin() or public.is_active_user());
create policy academic_years_insert on public.academic_years
  for insert to authenticated with check (public.is_admin());
create policy academic_years_update on public.academic_years
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy academic_years_delete on public.academic_years
  for delete to authenticated using (public.is_admin());

-- profiles -------------------------------------------------------------------
create policy profiles_select on public.profiles
  for select to authenticated using (public.is_admin() or is_active or id = auth.uid());
create policy profiles_update_own on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_update_admin on public.profiles
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- classes --------------------------------------------------------------------
create policy classes_select on public.classes
  for select to authenticated using (public.is_admin() or public.is_active_user());
create policy classes_insert on public.classes
  for insert to authenticated with check (public.is_admin());
create policy classes_update on public.classes
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy classes_delete on public.classes
  for delete to authenticated using (public.is_admin());

-- students -------------------------------------------------------------------
create policy students_select on public.students
  for select to authenticated using (public.is_admin() or (public.is_active_user() and is_active));
create policy students_insert on public.students
  for insert to authenticated with check (public.is_admin());
create policy students_update on public.students
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy students_delete on public.students
  for delete to authenticated using (public.is_admin());

-- student_qr_codes -----------------------------------------------------------
create policy student_qr_codes_select on public.student_qr_codes
  for select to authenticated using (public.is_admin() or public.is_active_user());
create policy student_qr_codes_insert on public.student_qr_codes
  for insert to authenticated with check (public.is_admin());
create policy student_qr_codes_update on public.student_qr_codes
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy student_qr_codes_delete on public.student_qr_codes
  for delete to authenticated using (public.is_admin());

-- attendance_schedules -------------------------------------------------------
create policy attendance_schedules_select on public.attendance_schedules
  for select to authenticated using (public.is_admin() or public.is_active_user());
create policy attendance_schedules_insert on public.attendance_schedules
  for insert to authenticated with check (public.is_admin());
create policy attendance_schedules_update on public.attendance_schedules
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy attendance_schedules_delete on public.attendance_schedules
  for delete to authenticated using (public.is_admin());

-- devices --------------------------------------------------------------------
create policy devices_select on public.devices
  for select to authenticated using (public.is_admin() or (public.is_active_user() and is_active));
create policy devices_insert on public.devices
  for insert to authenticated with check (public.is_admin());
create policy devices_update on public.devices
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy devices_delete on public.devices
  for delete to authenticated using (public.is_admin());

-- attendance_records ---------------------------------------------------------
create policy attendance_records_select on public.attendance_records
  for select to authenticated using (public.is_admin() or public.is_active_user());
create policy attendance_records_insert on public.attendance_records
  for insert to authenticated with check (
    public.is_admin() or (public.is_active_teacher() and created_by = auth.uid())
  );
create policy attendance_records_update on public.attendance_records
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy attendance_records_delete on public.attendance_records
  for delete to authenticated using (public.is_admin());

-- attendance_audit_logs: hanya administrator yang dapat membaca -------------
create policy attendance_audit_logs_select on public.attendance_audit_logs
  for select to authenticated using (public.is_admin());

-- =============================================================================
-- RPC: pembuatan akun guru oleh administrator (tanpa service_role di browser)
-- =============================================================================
create or replace function public.create_teacher_account(
  p_email text,
  p_full_name text,
  p_password_hash text
)
returns uuid
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_email text := lower(btrim(p_email));
  v_name text := btrim(p_full_name);
  v_uid uuid;
begin
  if not public.is_admin() then
    raise exception 'Hanya administrator yang dapat membuat akun guru' using errcode = '42501';
  end if;
  if v_email !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' then
    raise exception 'Format email tidak valid' using errcode = '22023';
  end if;
  if char_length(v_name) not between 2 and 120 then
    raise exception 'Nama guru harus 2-120 karakter' using errcode = '22023';
  end if;
  if p_password_hash !~ '^\$2[aby]\$[0-9]{2}\$[./A-Za-z0-9]{53}$' then
    raise exception 'Hash kata sandi tidak valid' using errcode = '22023';
  end if;
  if exists (select 1 from auth.users u where lower(u.email) = v_email) then
    raise exception 'Email sudah terdaftar' using errcode = '23505';
  end if;

  v_uid := gen_random_uuid();

  insert into auth.users (
    id, email, encrypted_password, email_confirmed_at,
    raw_user_meta_data, created_at, updated_at, aud, role
  ) values (
    v_uid, v_email, p_password_hash, now(),
    jsonb_build_object('full_name', v_name, 'role', 'teacher'), now(), now(),
    'authenticated', 'authenticated'
  );

  insert into auth.identities (
    id, user_id, provider_id, identity_data, provider,
    last_sign_in_at, created_at, updated_at
  ) values (
    gen_random_uuid(), v_uid, v_uid::text,
    jsonb_build_object('sub', v_uid::text, 'email', v_email),
    'email', now(), now(), now()
  );

  insert into public.profiles (id, email, full_name, role, is_active)
  values (v_uid, v_email, v_name, 'teacher', true);

  return v_uid;
end;
$$;

-- RPC: mengaktifkan/menonaktifkan guru ---------------------------------------
create or replace function public.set_teacher_active(p_user_id uuid, p_active boolean)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not public.is_admin() then
    raise exception 'Hanya administrator yang dapat mengubah status guru' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'Status akun sendiri tidak dapat diubah' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_user_id and p.role = 'teacher') then
    raise exception 'Akun guru tidak ditemukan' using errcode = '22023';
  end if;

  update public.profiles p set is_active = p_active where p.id = p_user_id;

  -- Akun nonaktif juga diblokir oleh Supabase Auth (bukan sekadar disembunyikan).
  update auth.users u
  set banned_until = case when p_active then null else now() + interval '100 years' end
  where u.id = p_user_id;

  return p_active;
end;
$$;

-- RPC: menerbitkan kartu QR baru untuk siswa ---------------------------------
create or replace function public.issue_student_qr_code(p_student_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payload text;
begin
  if not public.is_admin() then
    raise exception 'Hanya administrator yang dapat menerbitkan kartu QR' using errcode = '42501';
  end if;
  if not exists (select 1 from public.students s where s.id = p_student_id and s.is_active) then
    raise exception 'Siswa aktif tidak ditemukan' using errcode = '22023';
  end if;

  update public.student_qr_codes
  set is_active = false, revoked_at = now()
  where student_id = p_student_id and is_active;

  insert into public.student_qr_codes (student_id, payload, is_active)
  values (p_student_id, gen_random_uuid()::text, true)
  returning payload into v_payload;

  return v_payload;
end;
$$;

revoke all on function public.create_teacher_account(text, text, text) from public, anon;
revoke all on function public.set_teacher_active(uuid, boolean) from public, anon;
revoke all on function public.issue_student_qr_code(uuid) from public, anon;
grant execute on function public.create_teacher_account(text, text, text) to authenticated;
grant execute on function public.set_teacher_active(uuid, boolean) to authenticated;
grant execute on function public.issue_student_qr_code(uuid) to authenticated;

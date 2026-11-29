-- =============================================================================
-- Presensi Digital SMP EMPAT LIMA 3 KEDUNGPRING
-- Migrasi 1: struktur tabel, constraint, index, trigger validasi backend.
-- Jalankan melalui Supabase SQL Editor / supabase db push.
-- =============================================================================

-- gen_random_uuid() tersedia bawaan PostgreSQL 13+; tidak ada ekstensi tambahan.

-- Fungsi bersama -------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- 1. Tahun pelajaran ---------------------------------------------------------
create table if not exists public.academic_years (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (name ~ '^[0-9]{4}/[0-9]{4}$'),
  semester     smallint not null check (semester in (1, 2)),
  start_date   date not null,
  end_date     date not null,
  is_active    boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint academic_years_name_semester_key unique (name, semester),
  constraint academic_years_period_check check (end_date > start_date),
  constraint academic_years_following_check check (right(name, 4)::int = left(name, 4)::int + 1)
);

create unique index if not exists academic_years_one_active_idx
  on public.academic_years (is_active) where is_active;

create trigger academic_years_updated_at
  before update on public.academic_years
  for each row execute function public.set_updated_at();

-- 2. Profil pengguna (mirror akun Supabase Auth) -----------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text not null check (email ~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'),
  full_name   text not null check (char_length(btrim(full_name)) between 2 and 120),
  role        text not null check (role in ('administrator', 'teacher')),
  is_active   boolean not null default true,
  phone       text check (phone is null or phone ~ '^[0-9+ -]{6,20}$'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint profiles_email_key unique (email)
);

create index if not exists profiles_role_active_idx
  on public.profiles (role, is_active);

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Pengaman: pengguna tidak dapat mengubah role/status dirinya sendiri.
create or replace function public.prevent_self_role_change()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.id = auth.uid() and (new.role <> old.role or new.is_active <> old.is_active) then
    raise exception 'Role dan status akun sendiri tidak dapat diubah';
  end if;
  return new;
end;
$$;

create trigger profiles_prevent_self_role_change
  before update on public.profiles
  for each row execute function public.prevent_self_role_change();

-- 3. Kelas -------------------------------------------------------------------
create table if not exists public.classes (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null check (name ~ '^[7-9][A-Za-z]{0,2}$'),
  grade_level         smallint generated always as (left(name, 1)::smallint) stored,
  academic_year_id    uuid not null references public.academic_years (id) on delete restrict,
  homeroom_teacher_id uuid references public.profiles (id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint classes_name_per_year_key unique (name, academic_year_id)
);

create index if not exists classes_year_idx on public.classes (academic_year_id);

create trigger classes_updated_at
  before update on public.classes
  for each row execute function public.set_updated_at();

-- 4. Siswa -------------------------------------------------------------------
create table if not exists public.students (
  id           uuid primary key default gen_random_uuid(),
  nis          text not null check (nis ~ '^[A-Za-z0-9.-]{3,30}$'),
  nisn         text check (nisn is null or nisn ~ '^[0-9]{10}$'),
  full_name    text not null check (char_length(btrim(full_name)) between 2 and 120),
  class_id     uuid references public.classes (id) on delete set null,
  gender       text check (gender in ('male', 'female')),
  date_of_birth date,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint students_nis_key unique (nis),
  constraint students_nisn_key unique (nisn)
);

create index if not exists students_class_idx on public.students (class_id);
create index if not exists students_active_name_idx
  on public.students (full_name) where is_active;

create trigger students_updated_at
  before update on public.students
  for each row execute function public.set_updated_at();

-- 5. Kartu QR siswa ----------------------------------------------------------
create table if not exists public.student_qr_codes (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.students (id) on delete cascade,
  payload     text not null unique default gen_random_uuid()::text,
  issued_at   timestamptz not null default now(),
  revoked_at  timestamptz,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  constraint student_qr_revocation_check check (
    (is_active and revoked_at is null) or (not is_active and revoked_at is not null)
  )
);

create unique index if not exists student_qr_one_active_idx
  on public.student_qr_codes (student_id) where is_active;
create index if not exists student_qr_history_idx
  on public.student_qr_codes (student_id, issued_at desc);

-- 6. Jadwal presensi ---------------------------------------------------------
create table if not exists public.attendance_schedules (
  id                uuid primary key default gen_random_uuid(),
  academic_year_id  uuid not null references public.academic_years (id) on delete restrict,
  class_id          uuid not null references public.classes (id) on delete restrict,
  attendance_date   date not null,
  session_type      text not null check (session_type in ('check_in', 'check_out')),
  expected_at       time not null,
  late_threshold_at time,
  is_active         boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint attendance_schedules_unique_key unique (class_id, attendance_date, session_type),
  constraint attendance_schedules_threshold_check check (
    late_threshold_at is null or late_threshold_at >= expected_at
  )
);

create index if not exists attendance_schedules_date_idx
  on public.attendance_schedules (attendance_date, session_type) where is_active;

create trigger attendance_schedules_updated_at
  before update on public.attendance_schedules
  for each row execute function public.set_updated_at();

-- 7. Perangkat ---------------------------------------------------------------
create table if not exists public.devices (
  id                uuid primary key default gen_random_uuid(),
  device_identifier text not null unique check (char_length(btrim(device_identifier)) between 4 and 128),
  label             text not null check (char_length(btrim(label)) between 2 and 120),
  registered_to     uuid references public.profiles (id) on delete set null,
  is_active         boolean not null default true,
  last_seen_at      timestamptz,
  created_at        timestamptz not null default now()
);

create index if not exists devices_active_idx on public.devices (is_active);

-- 8. Catatan presensi --------------------------------------------------------
create table if not exists public.attendance_records (
  id           uuid primary key default gen_random_uuid(),
  student_id   uuid not null references public.students (id) on delete restrict,
  schedule_id  uuid references public.attendance_schedules (id) on delete restrict,
  qr_code_id   uuid references public.student_qr_codes (id) on delete set null,
  session_type text not null check (session_type in ('check_in', 'check_out')),
  recorded_at  timestamptz not null default now(),
  status       text not null check (status in ('present', 'late', 'absent', 'sick', 'excused')),
  source       text not null check (source in ('scanner', 'manual', 'sync')),
  sync_id      text unique,
  device_id    uuid references public.devices (id) on delete set null,
  created_by   uuid references public.profiles (id) on delete set null,
  notes        text check (notes is null or char_length(notes) <= 500),
  created_at   timestamptz not null default now(),
  constraint attendance_records_sync_check check (source <> 'sync' or sync_id is not null)
);

create unique index if not exists attendance_records_once_per_schedule_idx
  on public.attendance_records (student_id, schedule_id, session_type)
  where schedule_id is not null;
create index if not exists attendance_records_recorded_at_idx
  on public.attendance_records (recorded_at desc);
create index if not exists attendance_records_student_idx
  on public.attendance_records (student_id, recorded_at desc);

-- Validasi backend: status hadir/terlambat dihitung dari jadwal dalam
-- zona waktu Asia/Jakarta, bukan dari klaim klien.
create or replace function public.set_attendance_status()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_threshold time;
begin
  if new.schedule_id is not null and new.status in ('present', 'late') then
    select s.late_threshold_at into v_threshold
    from public.attendance_schedules s
    where s.id = new.schedule_id;

    if v_threshold is not null
       and (new.recorded_at at time zone 'Asia/Jakarta')::time > v_threshold then
      new.status := 'late';
    else
      new.status := 'present';
    end if;
  end if;
  return new;
end;
$$;

create trigger attendance_records_set_status
  before insert or update of recorded_at, schedule_id, status
  on public.attendance_records
  for each row execute function public.set_attendance_status();

-- 9. Log audit ---------------------------------------------------------------
create table if not exists public.attendance_audit_logs (
  id          bigint generated always as identity primary key,
  table_name  text not null,
  record_id   uuid not null,
  action      text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  actor_id    uuid references public.profiles (id) on delete set null,
  changes     jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now()
);

create index if not exists attendance_audit_logs_record_idx
  on public.attendance_audit_logs (table_name, record_id, occurred_at desc);
create index if not exists attendance_audit_logs_actor_idx
  on public.attendance_audit_logs (actor_id, occurred_at desc);

create or replace function public.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_record_id uuid;
  v_old jsonb := null;
  v_new jsonb := null;
begin
  if tg_op <> 'INSERT' then
    v_record_id := old.id;
    v_old := to_jsonb(old);
  end if;
  if tg_op <> 'DELETE' then
    v_record_id := new.id;
    v_new := to_jsonb(new);
  end if;

  insert into public.attendance_audit_logs (table_name, record_id, action, actor_id, changes)
  values (tg_table_name, v_record_id, tg_op, auth.uid(), jsonb_build_object('old', v_old, 'new', v_new));

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger attendance_records_audit
  after insert or update or delete on public.attendance_records
  for each row execute function public.write_audit_log();

create trigger student_qr_codes_audit
  after insert or update or delete on public.student_qr_codes
  for each row execute function public.write_audit_log();

-- Hak akses tabel: RLS yang dalam migrasi 2 yang menentukan hasil akhirnya.
grant usage on schema public to authenticated, anon;
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage on all sequences in schema public to authenticated;

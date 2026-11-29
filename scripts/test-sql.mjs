// Uji migrasi SQL pada PostgreSQL dalam-memory (PGlite).
// Stub auth dibuat hanya di memori untuk meniru auth.users Supabase.
// Tidak ada data dummy yang dipakai aplikasi produksi.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hash } from 'bcryptjs';
import { PGlite } from '@electric-sql/pglite';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');

const teacherId = '11111111-1111-4111-8111-111111111111';
const adminId = '22222222-2222-4222-8222-222222222222';

const stubSql = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create schema storage;
  create table storage.buckets (
    id text primary key,
    name text not null,
    public boolean not null default false,
    file_size_limit bigint
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text not null,
    name text not null,
    owner uuid,
    created_at timestamptz default now(),
    updated_at timestamptz default now()
  );
  alter table storage.objects enable row level security;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text,
    encrypted_password text,
    email_confirmed_at timestamptz,
    raw_user_meta_data jsonb,
    banned_until timestamptz,
    aud text,
    role text,
    created_at timestamptz,
    updated_at timestamptz
  );
  create table auth.identities (
    id uuid primary key default gen_random_uuid(),
    user_id uuid,
    provider_id text,
    identity_data jsonb,
    provider text,
    last_sign_in_at timestamptz,
    created_at timestamptz,
    updated_at timestamptz
  );
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
  $$;
`;

async function createDatabase() {
  const instance = new PGlite();
  await instance.exec(stubSql);
  await instance.exec(read('supabase/migrations/20261129000001_foundation.sql'));
  await instance.exec(read('supabase/migrations/20261129000002_policies_rpc.sql'));
  await instance.exec(read('supabase/migrations/20261129000003_school_settings.sql'));
  return instance;
}

const db = await createDatabase();

async function fails(label, fn) {
  try {
    await fn();
  } catch {
    console.log(`  ok  ${label}`);
    return;
  }
  throw new Error(`Gagal: ${label} seharusnya ditolak`);
}

async function claim(userId, fn) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${userId}', false); set role authenticated;`);
  try {
    return await fn();
  } finally {
    await db.exec('reset role;');
  }
}

console.log('Struktur dan RLS');
const structure = await db.query(`
  select count(*)::int as total,
         count(*) filter (where c.relrowsecurity)::int as rls
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and c.relname in (
    'profiles','students','classes','academic_years','student_qr_codes',
    'attendance_records','attendance_schedules','devices','attendance_audit_logs',
    'school_settings'
  );
`);
assert.equal(structure.rows[0].total, 10);
assert.equal(structure.rows[0].rls, 10);
const policies = await db.query("select count(*)::int as n from pg_policies where schemaname = 'public'");
assert.equal(policies.rows[0].n, 36);
const bucket = await db.query("select public, file_size_limit from storage.buckets where id = 'school-assets'");
assert.equal(bucket.rows[0].public, true);
console.log('  ok  10 tabel, RLS aktif pada semua tabel, 36 kebijakan publik, bucket logo publik');

console.log('Data master dan validasi backend');
const seeded = await db.query(`
  insert into academic_years (name, semester, start_date, end_date, is_active)
  values ('2026/2027', 1, '2026-07-01', '2027-06-30', true)
  returning id;
`);
const yearId = seeded.rows[0].id;
await db.exec(`
  insert into classes (name, academic_year_id) values ('7A', '${yearId}');
  insert into students (nis, full_name, class_id)
  values ('UJI001', 'Siswa Uji', (select id from classes where name = '7A'));
  insert into student_qr_codes (student_id, payload)
  values ((select id from students where nis = 'UJI001'), 'QR-UJI-1');
  insert into attendance_schedules (academic_year_id, class_id, attendance_date, session_type, expected_at, late_threshold_at)
  values ('${yearId}', (select id from classes where name = '7A'), '2026-01-01', 'check_in', '07:00', '07:15');
`);
const record = await db.query(`
  insert into attendance_records (student_id, schedule_id, session_type, recorded_at, status, source)
  select s.id, sc.id, 'check_in', '2026-01-01T01:00:00Z', 'present', 'manual'
  from students s, attendance_schedules sc
  where s.nis = 'UJI001' and sc.session_type = 'check_in'
  returning status;
`);
assert.equal(record.rows[0].status, 'late');
console.log('  ok  status terlambat dihitung database dari jadwal WIB');

await fails('satu QR aktif per siswa', () =>
  db.query(`
    insert into student_qr_codes (student_id, payload)
    select id, 'QR-UJI-2' from students where nis = 'UJI001'
  `)
);
await fails('hanya satu tahun pelajaran aktif', () =>
  db.query(`
    insert into academic_years (name, semester, start_date, end_date, is_active)
    values ('2028/2029', 1, '2028-07-01', '2029-06-30', true)
  `)
);
const audit = await db.query('select count(*)::int as n from attendance_audit_logs');
assert.ok(audit.rows[0].n >= 2);
console.log('  ok  constraint unik dan log audit berfungsi');

console.log('RLS dan RPC');
await db.exec(`
  insert into auth.users (id, email, encrypted_password, aud, role, created_at, updated_at)
  values
    ('${teacherId}', 'guru@uji.example', 'hash', 'authenticated', 'authenticated', now(), now()),
    ('${adminId}', 'admin@uji.example', 'hash', 'authenticated', 'authenticated', now(), now());
  insert into public.profiles (id, email, full_name, role, is_active)
  values
    ('${teacherId}', 'guru@uji.example', 'Guru Uji', 'teacher', true),
    ('${adminId}', 'admin@uji.example', 'Admin Uji', 'administrator', true);
`);

await db.exec('reset role; set role anon;');
let publicSettings;
try {
  publicSettings = await db.query('select count(*)::int as n from public.school_settings');
} finally {
  await db.exec('reset role;');
}
assert.equal(publicSettings.rows[0].n, 0);
console.log('  ok  identitas sekolah dapat dibaca publik sebelum data diisi');

await claim(teacherId, () =>
  fails('guru tidak dapat mengubah identitas sekolah', () =>
    db.query("insert into public.school_settings (school_name, npsn) values ('Sekolah Uji', '12345678')")
  )
);
const settingsRow = await claim(adminId, () =>
  db.query(`
    insert into public.school_settings (school_name, npsn, logo_path)
    values ('Sekolah Uji', '12345678', 'logo/current')
    returning id, updated_by
  `)
);
assert.equal(settingsRow.rows[0].id, 'main');
assert.equal(settingsRow.rows[0].updated_by, adminId);
await fails('format NPSN tidak valid ditolak database', () =>
  db.query("update public.school_settings set npsn = 'abc' where id = 'main'")
);
console.log('  ok  hanya administrator yang menulis identitas sekolah; constraint NPSN aktif');

const teacherRead = await claim(teacherId, () => db.query('select count(*)::int as n from students'));
assert.ok(teacherRead.rows[0].n >= 1);
await claim(teacherId, () =>
  fails('guru tidak dapat menambah siswa', () =>
    db.query("insert into students (nis, full_name) values ('UJI999', 'Tidak boleh')")
  )
);
const auditAsTeacher = await claim(teacherId, () =>
  db.query('select * from attendance_audit_logs')
);
assert.equal(auditAsTeacher.rows.length, 0);
console.log('  ok  guru tidak dapat membaca log audit');
await claim(teacherId, () =>
  fails('guru tidak dapat membuat akun guru', () =>
    db.query("select public.create_teacher_account('baru@uji.example', 'Guru Baru', '$2b$12$abcdefghijklmnopqrstuvABCDEFGHIJKLMNOPQRSTUVWXYZabcd12')")
  )
);
console.log('  ok  guru hanya membaca data; tulis dan RPC admin ditolak');

const validHash = await hash('KataSandiUji2026', 10);
const created = await claim(adminId, () =>
  db.query(`select public.create_teacher_account('guru2@uji.example', 'Guru Baru', '${validHash}') as id`)
);
const newUserId = created.rows[0].id;
const newProfile = await db.query('select role, is_active from public.profiles where id = $1', [newUserId]);
assert.equal(newProfile.rows[0].role, 'teacher');
assert.equal(newProfile.rows[0].is_active, true);

await claim(adminId, () =>
  db.query(`select public.set_teacher_active('${newUserId}', false)`)
);
const inactive = await db.query('select is_active from public.profiles where id = $1', [newUserId]);
const banned = await db.query('select banned_until from auth.users where id = $1', [newUserId]);
assert.equal(inactive.rows[0].is_active, false);
assert.ok(banned.rows[0].banned_until);
console.log('  ok  administrator dapat membuat dan menonaktifkan guru');

const studentId = (await db.query("select id from students where nis = 'UJI001'")).rows[0].id;
const newPayload = await claim(adminId, () =>
  db.query(`select public.issue_student_qr_code('${studentId}') as payload`)
);
assert.notEqual(newPayload.rows[0].payload, 'QR-UJI-1');
const qrStates = await db.query('select is_active from student_qr_codes where student_id = $1 order by issued_at', [studentId]);
assert.deepEqual(qrStates.rows.map((row) => row.is_active), [false, true]);
console.log('  ok  penerbitan ulang QR mencabut kartu lama');

await db.query("update auth.users set email = 'admin-baru@uji.example' where id = $1", [adminId]);
const syncedEmail = await db.query('select email from public.profiles where id = $1', [adminId]);
assert.equal(syncedEmail.rows[0].email, 'admin-baru@uji.example');
console.log('  ok  email profil mengikuti email Auth setelah perubahan dikonfirmasi');

console.log('Bootstrap administrator');
const bootstrapDb = await createDatabase();
const bootstrapSql = read('supabase/bootstrap-admin.sql.template')
  .replace('REPLACE_WITH_EMAIL', 'admin@uji.example')
  .replace('REPLACE_WITH_BCRYPT_HASH', await hash('BootstrapAdmin2026', 10))
  .replace('REPLACE_WITH_FULL_NAME', 'Administrator Uji');
await bootstrapDb.exec(bootstrapSql);
const bootProfile = await bootstrapDb.query(
  "select email, full_name, role, is_active from public.profiles where role = 'administrator'"
);
assert.equal(bootProfile.rows.length, 1);
assert.equal(bootProfile.rows[0].email, 'admin@uji.example');
await fails('bootstrap administrator hanya sekali', () => bootstrapDb.exec(bootstrapSql));
await bootstrapDb.close();
console.log('  ok  administrator pertama dibuat sekali dengan hash bcrypt');

await db.close();
console.log('\nSemua pengujian SQL berhasil.');

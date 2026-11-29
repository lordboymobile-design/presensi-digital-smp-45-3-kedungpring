// Menyiapkan project Supabase sungguhan lewat koneksi Postgres (pooler).
// Kredensial masuk lewat kartu rahasia, tidak pernah ditulis ke repo.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { hash } from 'bcryptjs';
import pg from 'pg';

const REF = 'murcpzbqsoptjnbkuzky';
const PROJECT_URL = `https://${REF}.supabase.co`;
const dbPassword = (process.env.SUPABASE_DB_PASSWORD ?? '').trim();
const anonKey = (process.env.SUPABASE_ANON_KEY ?? '').trim();
const adminEmail = (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();

if (!dbPassword) throw new Error('SUPABASE_DB_PASSWORD tidak ada.');
if (!anonKey || !/^eyJ[A-Za-z0-9._-]+$/.test(anonKey)) {
  throw new Error('SUPABASE_ANON_KEY tidak valid. Anon/public key diawali eyJ.');
}
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
  throw new Error('ADMIN_EMAIL tidak valid.');
}

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');

const client = new pg.Client({
  host: 'aws-0-ap-southeast-1.pooler.supabase.com',
  port: 5432,
  user: `postgres.${REF}`,
  password: dbPassword,
  database: 'postgres',
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 20000
});

console.log('1. Menghubungkan ke database Supabase');
await client.connect();
try {
  const version = await client.query('select version() as v');
  console.log('  ok  tersambung:', version.rows[0].v.split(',')[0]);

  console.log('2. Migrasi');
  const tables = await client.query("select to_regclass('public.profiles') is not null as ready");
  if (!tables.rows[0].ready) {
    await client.query(read('supabase/migrations/20261129000001_foundation.sql'));
    console.log('  ok  struktur 9 tabel');
    await client.query(read('supabase/migrations/20261129000002_policies_rpc.sql'));
    console.log('  ok  RLS 9 tabel dan RPC');
  } else {
    const policies = await client.query("select count(*)::int as n from pg_policies where schemaname = 'public'");
    if (policies.rows[0].n === 0) {
      await client.query(read('supabase/migrations/20261129000002_policies_rpc.sql'));
      console.log('  ok  RLS dan RPC ditambahkan');
    } else {
      console.log('  ok  tabel dan kebijakan sudah ada, dilewati');
    }
  }

  console.log('3. Administrator pertama');
  const admins = await client.query("select count(*)::int as n from public.profiles where role = 'administrator'");
  const password = `Adm${randomBytes(12).toString('base64url')}!`;
  if (admins.rows[0].n > 0) {
    console.log('  ok  administrator sudah ada, bootstrap dilewati (kata sandi tidak diubah)');
  } else {
    const sql = read('supabase/bootstrap-admin.sql.template')
      .replace('REPLACE_WITH_EMAIL', adminEmail)
      .replace('REPLACE_WITH_BCRYPT_HASH', await hash(password, 12))
      .replace('REPLACE_WITH_FULL_NAME', 'Administrator');
    await client.query(sql);
    console.log('  ok  administrator dibuat');
    console.log(`  KATA SANDI ADMINISTRATOR: ${password}`);
  }

  console.log('4. Verifikasi');
  const structure = await client.query(`select count(*)::int as total,
       count(*) filter (where c.relrowsecurity)::int as rls
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
      and c.relname in ('profiles','students','classes','academic_years','student_qr_codes',
                        'attendance_records','attendance_schedules','devices','attendance_audit_logs')`);
  assert.equal(structure.rows[0].total, 9);
  assert.equal(structure.rows[0].rls, 9);
  console.log('  ok  9 tabel, RLS aktif 9/9');

  const policies = await client.query("select count(*)::int as n from pg_policies where schemaname = 'public'");
  assert.ok(policies.rows[0].n >= 30);
  console.log(`  ok  ${policies.rows[0].n} kebijakan RLS`);

  const admin = await client.query("select full_name, role, is_active from public.profiles where role = 'administrator'");
  assert.equal(admin.rows[0].role, 'administrator');
  assert.equal(admin.rows[0].is_active, true);
  console.log('  ok  administrator aktif');

  console.log('5. Menulis .env');
  writeFileSync(new URL('.env', root),
    `# Diisi otomatis oleh scripts/setup-supabase-db.mjs\nVITE_SUPABASE_URL=${PROJECT_URL}\nVITE_SUPABASE_ANON_KEY=${anonKey}\n`, 'utf8');
  console.log('  ok  .env siap');

  console.log('\nSelesai untuk database dan .env.');
  console.log('Satu langkah tersisa di dashboard: Authentication → Providers → Email → matikan "Allow new users to sign up".');
} finally {
  await client.end();
}

// Menjalankan migrasi Tahap 3 ke project Supabase sungguhan lewat koneksi Postgres.
// Kredensial masuk lewat kartu rahasia dan tidak pernah ditulis ke repo.
// Menerima kata sandi saja ATAU connection string (Direct maupun Session pooler).
// Koneksi Direct memakai IPv6 dan tidak bisa dijangkau dari lingkungan ini,
// maka kata sandinya tetap dipakai dengan host Session pooler.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const REF = 'murcpzbqsoptjnbkuzky';
const POOLER_HOST = 'aws-0-ap-southeast-1.pooler.supabase.com';
const input = (
  process.env.SUPABASE_DB_URL ||
  process.env.SUPABASE_DB_PASSWORD ||
  ''
).trim();

if (!input) {
  throw new Error('Isi SUPABASE_DB_URL atau SUPABASE_DB_PASSWORD lewat kartu rahasia.');
}

let password = input;
let host = POOLER_HOST;
let user = `postgres.${REF}`;

if (/^postgres(ql)?:\/\//i.test(input)) {
  let parsed;
  try {
    parsed = new URL(input);
  } catch {
    throw new Error('Connection string Postgres tidak valid.');
  }
  password = decodeURIComponent(parsed.password);
  if (parsed.hostname.includes('pooler.supabase.com')) {
    host = parsed.hostname;
    const fromUrl = decodeURIComponent(parsed.username);
    if (fromUrl && fromUrl !== 'postgres') user = fromUrl;
  }
  // Host Direct (db....supabase.co) sengaja diabaikan; kata sandinya dipakai bersama pooler.
}

if (!password || /YOUR[-_ ]?PASSWORD|\[password\]/i.test(password)) {
  throw new Error('Kata sandi belum diganti dari placeholder. Salin kata sandi baru dari Dashboard → Database settings.');
}

const config = {
  host,
  port: 5432,
  user,
  password,
  database: 'postgres',
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 20000
};

console.log(`1. Menghubungkan ke ${host} sebagai ${user}`);

const sql = readFileSync(
  new URL('../supabase/migrations/20261129000003_school_settings.sql', import.meta.url),
  'utf8'
);

// Supavisor bisa menyimpan kredensial lama beberapa saat setelah reset password.
async function connectWithRetry() {
  const attempts = 4;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const client = new pg.Client(config);
    try {
      await client.connect();
      return client;
    } catch (error) {
      await client.end().catch(() => {});
      if (attempt === attempts) {
        if (error.code === '28P01') {
          throw new Error(
            'Kata sandi database ditolak. Cek kembali di Dashboard → Project Settings → Database → Database password, ' +
            'lalu pastikan tidak ada spasi di awal/akhir saat menyalin. Jika baru di-reset, tunggu beberapa menit agar Supavisor memperbarui kredensial.'
          );
        }
        throw error;
      }
      const delay = attempt * 5000;
      console.log(`  koneksi gagal, mencoba lagi dalam ${delay / 1000} detik…`);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw new Error('Tidak dapat terhubung ke database.');
}

const client = await connectWithRetry();
try {
  const version = await client.query('select version() as v');
  console.log('  ok  tersambung:', version.rows[0].v.split(',')[0]);

  console.log('2. Menjalankan migrasi 20261129000003_school_settings');
  await client.query(sql);
  console.log('  ok  migrasi selesai');

  console.log('3. Verifikasi');
  const table = await client.query(`
    select c.relrowsecurity as rls
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'school_settings'
  `);
  assert.equal(table.rows.length, 1, 'Tabel school_settings tidak ditemukan');
  assert.equal(table.rows[0].rls, true, 'RLS school_settings belum aktif');

  const policies = await client.query(
    "select count(*)::int as n from pg_policies where schemaname = 'public'"
  );
  assert.equal(policies.rows[0].n, 36, 'Jumlah kebijakan publik tidak sesuai');

  const bucket = await client.query(
    "select public, file_size_limit from storage.buckets where id = 'school-assets'"
  );
  assert.equal(bucket.rows.length, 1, 'Bucket school-assets tidak ditemukan');
  assert.equal(bucket.rows[0].public, true, 'Bucket school-assets tidak publik');

  const storagePolicies = await client.query(`
    select count(*)::int as n
    from pg_policies
    where schemaname = 'storage' and policyname like 'school_assets_%'
  `);
  assert.equal(storagePolicies.rows[0].n, 4, 'Kebijakan Storage belum lengkap');

  const trigger = await client.query(`
    select count(*)::int as n
    from pg_trigger
    where tgname = 'auth_users_sync_profile_email' and not tgisinternal
  `);
  assert.equal(trigger.rows[0].n, 1, 'Trigger sinkronisasi email belum ada');

  const settings = await client.query(
    'select count(*)::int as n from public.school_settings'
  );
  console.log(`  ok  RLS aktif; ${policies.rows[0].n} kebijakan publik; 4 kebijakan Storage`);
  console.log(`  ok  bucket logo publik, batas ${bucket.rows[0].file_size_limit} byte`);
  console.log(`  ok  trigger email Auth aktif; ${settings.rows[0].n} baris identitas sekolah`);

  console.log('\nSelesai. Buka halaman Pengaturan untuk mengisi data resmi sekolah.');
} finally {
  await client.end();
}

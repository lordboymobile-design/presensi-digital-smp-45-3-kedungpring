// Menyiapkan project Supabase sungguhan dari sesi ini.
// Dijalankan lewat kartu rahasia: token akses dan email administrator tidak pernah
// ditulis ke repo. Hanya anon/public key yang ditulis ke .env (memang untuk frontend).
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { hash } from 'bcryptjs';

const REF = 'murcpzbqsoptjnbkuzky';
const PROJECT_URL = `https://${REF}.supabase.co`;
const API = 'https://api.supabase.com';
const token = (process.env.SUPABASE_PAT ?? '').trim();
const adminEmail = (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();

if (!token) throw new Error('SUPABASE_PAT tidak ada.');
if (token.startsWith('eyJ')) {
  throw new Error('Yang Anda tempel adalah anon/public key (diawali eyJ), bukan token akses. Buka https://supabase.com/dashboard/account/tokens → New token → Legacy → Copy.');
}
if (!/^sbp_[A-Za-z0-9._-]+$/.test(token)) {
  throw new Error('Token akses tidak valid. Token Supabase diawali sbp_. Buka https://supabase.com/dashboard/account/tokens → New token → Legacy → Copy.');
}
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
  throw new Error('ADMIN_EMAIL tidak valid. Isi email yang Anda pakai untuk login.');
}

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');

async function api(method, path, body) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const text = await response.text();
  let payload;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = text;
  }
  if (!response.ok) {
    const detail = typeof payload === 'string' ? payload : payload?.message ?? payload?.error ?? JSON.stringify(payload);
    throw new Error(`${method} ${path} gagal (${response.status}): ${detail}`);
  }
  return payload;
}

async function runSql(label, query) {
  console.log(`  -> ${label}`);
  await api('POST', `/v1/projects/${REF}/database/query`, {
    query,
    read_only: false,
    disable_statement_timeout: true
  });
  console.log(`  ok ${label}`);
}

console.log('1. Memeriksa akses dan project');
const projects = await api('GET', '/v1/projects');
assert.ok(projects.some((project) => project.ref === REF), 'Project tidak ditemukan pada akun ini. Periksa kembali token/akun Supabase.');
console.log('  ok  token valid, project ditemukan');

const existing = await api('POST', `/v1/projects/${REF}/database/query`, {
  query: "select to_regclass('public.profiles') is not null as ready",
  read_only: true
});
const tablesReady = existing?.[0]?.ready === true;

console.log('2. Migrasi database');
if (!tablesReady) {
  await runSql('migrasi struktur (9 tabel)', read('supabase/migrations/20261129000001_foundation.sql'));
  await runSql('migrasi RLS dan RPC', read('supabase/migrations/20261129000002_policies_rpc.sql'));
} else {
  const policyCount = await api('POST', `/v1/projects/${REF}/database/query`, {
    query: "select count(*)::int as n from pg_policies where schemaname = 'public'",
    read_only: true
  });
  if ((policyCount?.[0]?.n ?? 0) === 0) {
    await runSql('migrasi RLS dan RPC', read('supabase/migrations/20261129000002_policies_rpc.sql'));
  } else {
    console.log('  ok  tabel dan kebijakan sudah ada, migrasi dilewati');
  }
}

const password = `Adm${randomBytes(12).toString('base64url')}!`;
const hashValue = await hash(password, 12);
const bootstrap = read('supabase/bootstrap-admin.sql.template')
  .replace('REPLACE_WITH_EMAIL', adminEmail)
  .replace('REPLACE_WITH_BCRYPT_HASH', hashValue)
  .replace('REPLACE_WITH_FULL_NAME', 'Administrator');

console.log('3. Administrator pertama');
const adminExists = await api('POST', `/v1/projects/${REF}/database/query`, {
  query: "select count(*)::int as n from public.profiles where role = 'administrator'",
  read_only: true
});
if ((adminExists?.[0]?.n ?? 0) > 0) {
  console.log('  ok  administrator sudah ada, bootstrap dilewati (kata sandi tidak diubah)');
} else {
  await runSql('bootstrap administrator', bootstrap);
  console.log(`  kata sandi administrator yang dibuat: ${password}`);
}

console.log('4. Mematikan pendaftaran publik');
await api('PATCH', `/v1/projects/${REF}/config/auth`, { disable_signup: true });
console.log('  ok  allow new users to sign up = false');

console.log('5. Menulis .env');
const keys = await api('GET', `/v1/projects/${REF}/api-keys`);
const publishable = keys.find((key) => key.type === 'publishable' && key.api_key) ?? keys.find((key) => key.api_key && !/^sb_secret/.test(key.api_key));
assert.ok(publishable, 'Public/anon key tidak ditemukan pada daftar API key.');
writeFileSync(new URL('.env', root),
  `# Diisi otomatis oleh scripts/setup-supabase.mjs\nVITE_SUPABASE_URL=${PROJECT_URL}\nVITE_SUPABASE_ANON_KEY=${publishable.api_key}\n`, 'utf8');
console.log('  ok  VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY tersimpan di .env');

console.log('6. Verifikasi');
const structure = await api('POST', `/v1/projects/${REF}/database/query`, {
  query: `select count(*)::int as total,
                 count(*) filter (where c.relrowsecurity)::int as rls
          from pg_class c join pg_namespace n on n.oid = c.relnamespace
          where n.nspname = 'public' and c.relkind = 'r'
            and c.relname in ('profiles','students','classes','academic_years','student_qr_codes',
                              'attendance_records','attendance_schedules','devices','attendance_audit_logs')`,
  read_only: true
});
assert.equal(structure?.[0]?.total, 9, 'Jumlah tabel tidak sesuai.');
assert.equal(structure?.[0]?.rls, 9, 'RLS tidak aktif pada semua tabel.');
console.log('  ok  9 tabel, RLS aktif 9/9');

const policies = await api('POST', `/v1/projects/${REF}/database/query`, {
  query: "select count(*)::int as n from pg_policies where schemaname = 'public'",
  read_only: true
});
console.log(`  ok  ${policies?.[0]?.n ?? 0} kebijakan RLS`);

const admin = await api('POST', `/v1/projects/${REF}/database/query`, {
  query: "select full_name, role, is_active from public.profiles where role = 'administrator'",
  read_only: true
});
assert.equal(admin?.[0]?.role, 'administrator', 'Administrator tidak ditemukan.');
console.log('  ok  administrator aktif');

console.log('\nSelesai. Jalankan: npm run dev');

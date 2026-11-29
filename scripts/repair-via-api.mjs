// Memperbaiki akun administrator dan mematikan pendaftaran publik lewat API.
// Token akses masuk lewat kartu rahasia, tidak pernah ditulis ke proyek.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';

const REF = 'murcpzbqsoptjnbkuzky';
const PROJECT_URL = `https://${REF}.supabase.co`;
const API = 'https://api.supabase.com';
const token = (process.env.SUPABASE_PAT ?? '').trim();

if (!token.startsWith('sbp_') || token.length < 30 || token === 'sbp_...') {
  throw new Error('Token akses tidak valid. Buka https://supabase.com/dashboard/account/tokens → New token → Legacy → Create.');
}

const envText = readFileSync(new URL('.env', new URL('../', import.meta.url)), 'utf8');
const publicKey = envText.match(/^VITE_SUPABASE_ANON_KEY=(.*)$/m)?.[1]?.trim();
assert.ok(publicKey, 'Publishable key tidak ditemukan di .env.');

async function api(method, path, body) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const text = await response.text();
  let payload;
  try { payload = text ? JSON.parse(text) : null; } catch { payload = text; }
  if (!response.ok) {
    const detail = typeof payload === 'string' ? payload : payload?.message ?? payload?.error ?? JSON.stringify(payload);
    throw new Error(`${method} ${path} gagal (${response.status}): ${detail}`);
  }
  return payload;
}

const sql = (query) => api('POST', `/v1/projects/${REF}/database/query`, {
  query, read_only: true, disable_statement_timeout: true
});

async function authAdmin(method, path, key, body) {
  const response = await fetch(`${PROJECT_URL}/auth/v1/admin${path}`, {
    method,
    headers: { apikey: key, Authorization: `Bearer ${key}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const text = await response.text();
  let payload;
  try { payload = text ? JSON.parse(text) : null; } catch { payload = text; }
  return { ok: response.ok, status: response.status, payload };
}

async function testLogin(email, password) {
  const response = await fetch(`${PROJECT_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: publicKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  return response.ok;
}

console.log('1. Memeriksa token dan project');
const projects = await api('GET', '/v1/projects');
assert.ok(projects.some((project) => project.ref === REF), 'Project tidak ditemukan.');
console.log('  ok  token valid');

console.log('2. Membaca data administrator di database');
const admins = await sql(`select u.id, u.email from public.profiles p join auth.users u on u.id = p.id where p.role = 'administrator'`);
assert.ok(Array.isArray(admins) && admins.length > 0, 'Administrator tidak ditemukan.');
const admin = admins[0];
console.log(`  ok  ${admin.email} (${admin.id})`);

console.log('3. Mengambil kunci layanan');
const keys = await api('GET', `/v1/projects/${REF}/api-keys?reveal=true`);
const secret = keys.find((key) => key.type === 'secret' && key.api_key);
assert.ok(secret, 'Secret key tidak tersedia.');
const serviceKey = secret.api_key;
console.log('  ok  kunci layanan didapat (hanya dipakai di memori)');

const password = `Adm${randomBytes(12).toString('base64url')}!`;
console.log('4. Memeriksa daftar pengguna di Auth');
const listed = await authAdmin('GET', '/users?per_page=100', serviceKey);
console.log(`  status ${listed.status}, jumlah pengguna: ${Array.isArray(listed.payload?.users) ? listed.payload.users.length : JSON.stringify(listed.payload).slice(0, 200)}`);
if (Array.isArray(listed.payload?.users)) {
  for (const item of listed.payload.users) console.log(`   - ${item.id} | ${item.email}`);
}

console.log('5. Memperbarui kata sandi');
let loginEmail = admin.email;
let updated = false;

const update = await authAdmin('PUT', `/users/${admin.id}`, serviceKey, { password, email_confirm: true });
console.log(`  PUT /users/${admin.id}: ${update.status} ${JSON.stringify(update.payload).slice(0, 160)}`);
if (update.ok && await testLogin(admin.email, password)) {
  updated = true;
  loginEmail = admin.email;
}

if (!updated) {
  const alias = admin.email.includes('+')
    ? admin.email.replace(/\+(.*)@/, `+admin${Date.now().toString().slice(-5)}@`)
    : admin.email.replace('@', '+admin@');
  console.log(`  mencoba membuat akun administrator dengan email ${alias}`);
  const created = await authAdmin('POST', '/users', serviceKey, { email: alias, password, email_confirm: true });
  console.log(`  POST /users: ${created.status} ${JSON.stringify(created.payload).slice(0, 160)}`);
  if (created.ok && created.payload?.id) {
    const newId = created.payload.id;
    const profile = await fetch(`${PROJECT_URL}/rest/v1/profiles`, {
      method: 'POST',
      headers: {
        apikey: serviceKey, Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json', Prefer: 'return=minimal'
      },
      body: JSON.stringify({ id: newId, email: alias, full_name: 'Administrator', role: 'administrator', is_active: true })
    });
    console.log(`  POST /profiles: ${profile.status} ${(await profile.text()).slice(0, 160)}`);
    const oldProfile = await fetch(`${PROJECT_URL}/rest/v1/profiles?id=eq.${admin.id}`, {
      method: 'PATCH',
      headers: {
        apikey: serviceKey, Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json', Prefer: 'return=minimal'
      },
      body: JSON.stringify({ role: 'teacher', is_active: false })
    });
    console.log(`  nonaktifkan profil lama: ${oldProfile.status}`);
    loginEmail = alias;
    updated = await testLogin(alias, password);
  }
}

if (!updated) {
  throw new Error('Gagal memperbaiki akun lewat API. Periksa keluaran di atas.');
}
console.log('  ok  login berhasil (HTTP 200)');

console.log('6. Mematikan pendaftaran publik');
try {
  await api('PATCH', `/v1/projects/${REF}/config/auth`, { disable_signup: true });
  const settings = await fetch(`${PROJECT_URL}/auth/v1/settings`, { headers: { apikey: publicKey } });
  const config = await settings.json();
  console.log(`  ok  disable_signup = ${config.disable_signup}`);
} catch (error) {
  console.log(`  perlu manual: ${error.message.slice(0, 160)}`);
}

console.log('\nEMAIL LOGIN:', loginEmail);
console.log('KATA SANDI:', password);
console.log('Selesai. Buka http://localhost:5173/login.');

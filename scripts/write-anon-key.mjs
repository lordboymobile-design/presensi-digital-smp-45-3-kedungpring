// Menulis anon/public key ke .env setelah memvalidasinya ke project sungguhan.
import { readFileSync, writeFileSync } from 'node:fs';

const REF = 'murcpzbqsoptjnbkuzky';
const PROJECT_URL = `https://${REF}.supabase.co`;
const key = (process.env.SUPABASE_ANON_KEY ?? '').trim();

const shapeValid = (key.startsWith('eyJ') && key.length >= 100) || (key.startsWith('sb_publishable_') && key.length >= 30);
if (!shapeValid) {
  throw new Error('Nilai bukan kunci publik yang valid. Salin "Publishable key" (sb_publishable_...) atau "anon public" (eyJ...) dengan tombol Copy.');
}

// /rest/v1/ pada project dengan API key baru mensyaratkan secret key;
// /auth/v1/settings menerima kunci publik dan cocok untuk validasi.
const check = await fetch(`${PROJECT_URL}/auth/v1/settings`, {
  headers: { apikey: key, Authorization: `Bearer ${key}` }
});
if (!check.ok) {
  const body = await check.text();
  throw new Error(`Kunci ditolak Supabase (${check.status}): ${body.slice(0, 200)}. Pastikan menyalin "anon public", bukan service_role.`);
}

writeFileSync(new URL('.env', new URL('../', import.meta.url)),
  `# Diisi otomatis oleh scripts/setup-supabase-db.mjs\nVITE_SUPABASE_URL=${PROJECT_URL}\nVITE_SUPABASE_ANON_KEY=${key}\n`, 'utf8');
console.log('ok  kunci valid, .env diperbarui');
console.log('ok  Auth API:', check.status);
console.log('Sisa satu langkah: matikan "Allow new users to sign up" di Authentication → Providers → Email.');

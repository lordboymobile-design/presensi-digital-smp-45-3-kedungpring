// Deploy Edge Function pembuat akun guru.
// Membutuhkan SUPABASE_PAT dengan izin edge_functions:write di lingkungan proses.
import { readFile } from 'node:fs/promises';

const REF = 'murcpzbqsoptjnbkuzky';
const SLUG = 'create-teacher';
const token = (process.env.SUPABASE_PAT ?? '').trim();
if (!token) throw new Error('SUPABASE_PAT tidak ada.');

const body = await readFile(new URL('../supabase/functions/create-teacher/index.ts', import.meta.url), 'utf8');
const headers = { Authorization: `Bearer ${token}` };
const base = `https://api.supabase.com/v1/projects/${REF}/functions`;

async function request(path, init) {
  const response = await fetch(`${base}${path}`, { ...init, headers: { ...headers, ...init.headers } });
  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = { raw: text };
  }
  return { status: response.status, payload };
}

const existing = await request(`/${SLUG}`, { method: 'GET' });
let result;

if (existing.status === 200) {
  result = await request(`/${SLUG}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Buat akun guru',
      body,
      verify_jwt: true,
      entrypoint_path: 'index.ts'
    })
  });
} else if (existing.status === 404) {
  result = await request('', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      slug: SLUG,
      name: 'Buat akun guru',
      body,
      verify_jwt: true,
      entrypoint_path: 'index.ts'
    })
  });
} else {
  throw new Error(`Gagal memeriksa function (${existing.status}): ${JSON.stringify(existing.payload)}`);
}

if (![200, 201].includes(result.status)) {
  throw new Error(`Deploy gagal (${result.status}): ${JSON.stringify(result.payload)}`);
}
console.log(`OK: function ${SLUG} aktif (versi ${result.payload?.version ?? '-'}).`);

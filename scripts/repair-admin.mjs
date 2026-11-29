// Memperbaiki akun administrator yang sudah ada: kata sandi, konfirmasi email, identitas.
import { randomBytes } from 'node:crypto';
import { hash } from 'bcryptjs';
import pg from 'pg';

const REF = 'murcpzbqsoptjnbkuzky';
const dbPassword = (process.env.SUPABASE_DB_PASSWORD ?? '').trim();
if (!dbPassword) throw new Error('SUPABASE_DB_PASSWORD tidak ada.');

const client = new pg.Client({
  host: 'aws-0-ap-southeast-1.pooler.supabase.com',
  port: 5432,
  user: `postgres.${REF}`,
  password: dbPassword,
  database: 'postgres',
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 20000
});

await client.connect();
try {
  const found = await client.query(`
    select u.id, u.email, u.encrypted_password
    from public.profiles p join auth.users u on u.id = p.id
    where p.role = 'administrator'
  `);
  if (!found.rows.length) throw new Error('Administrator tidak ditemukan di database.');

  const admin = found.rows[0];
  const password = `Adm${randomBytes(12).toString('base64url')}!`;
  const encrypted = await hash(password, 12);

  await client.query(`
    update auth.users
    set encrypted_password = $2,
        email_confirmed_at = coalesce(email_confirmed_at, now()),
        banned_until = null,
        aud = 'authenticated',
        role = 'authenticated'
    where id = $1
  `, [admin.id, encrypted]);

  await client.query(`
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at)
    values (gen_random_uuid(), $1, $1::text,
            jsonb_build_object('sub', $1::text, 'email', $2), 'email', now(), now())
    on conflict (provider_id, provider) do update
      set identity_data = excluded.identity_data, updated_at = now()
  `, [admin.id, admin.email]);

  console.log('EMAIL ADMINISTRATOR:', admin.email);
  console.log('KATA SANDI BARU:', password);
  console.log('ok  akun administrator diperbaiki');
} finally {
  await client.end();
}

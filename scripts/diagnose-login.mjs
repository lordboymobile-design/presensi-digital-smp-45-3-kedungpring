// Memeriksa akun administrator di database Supabase sungguhan.
import { compare } from 'bcryptjs';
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
  const users = await client.query(`
    select u.id, u.email, u.encrypted_password, u.email_confirmed_at,
           u.banned_until, u.aud, u.role, u.raw_app_meta_data, u.raw_user_meta_data,
           p.full_name, p.role as profile_role, p.is_active
    from auth.users u
    left join public.profiles p on p.id = u.id
    where p.role = 'administrator'
  `);
  for (const u of users.rows) {
    console.log('EMAIL:', u.email);
    console.log('NAMA:', u.full_name, '| ROLE:', u.profile_role, '| AKTIF:', u.is_active);
    console.log('AUD:', u.aud, '| ROLE AUTH:', u.role, '| EMAIL CONFIRMED:', !!u.email_confirmed_at, '| BANNED:', u.banned_until);
    console.log('HASH:', u.encrypted_password?.slice(0, 7));
    console.log('APP META:', JSON.stringify(u.raw_app_meta_data));
    console.log('COCOK DENGAN KATA SANDI YANG DIBERIKAN:',
      await compare('Adm0stZ0wo3NY5Fh5wV!', u.encrypted_password ?? ''));
    const identities = await client.query(
      'select provider, provider_id, identity_data from auth.identities where user_id = $1', [u.id]
    );
    console.log('IDENTITIES:', JSON.stringify(identities.rows));
  }
  if (!users.rows.length) console.log('Tidak ada administrator di database.');
} finally {
  await client.end();
}

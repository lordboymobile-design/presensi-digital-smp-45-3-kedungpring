// Edge Function: pembuatan akun guru oleh administrator.
// Kunci service_role hanya tersedia di server Supabase, tidak pernah dikirim ke browser.
import { createClient } from 'npm:@supabase/supabase-js@2.119.2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

function respond(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
  });
}

function fail(message: string, status: number): Response {
  return respond({ error: message }, status);
}

function validEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

function validPassword(value: string): boolean {
  return (
    value.length >= 10 &&
    /[a-z]/.test(value) &&
    /[A-Z]/.test(value) &&
    /[0-9]/.test(value)
  );
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return fail('Metode tidak diizinkan.', 405);

  const authHeader = req.headers.get('Authorization') ?? '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) return fail('Autentikasi diperlukan.', 401);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceKey) {
    return fail('Edge Function belum dikonfigurasi dengan benar.', 500);
  }

  const adminClient = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  const { data: callerData, error: callerError } = await adminClient.auth.getUser(token);
  if (callerError || !callerData.user) return fail('Sesi tidak valid atau kedaluwarsa.', 401);

  const { data: callerProfile, error: profileError } = await adminClient
    .from('profiles')
    .select('role, is_active')
    .eq('id', callerData.user.id)
    .maybeSingle();
  if (profileError) return fail('Profil pengguna tidak dapat diperiksa.', 500);
  if (
    !callerProfile ||
    callerProfile.role !== 'administrator' ||
    !callerProfile.is_active
  ) {
    return fail('Hanya administrator aktif yang dapat membuat akun guru.', 403);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return fail('Isi permintaan tidak valid.', 400);
  }

  const email = String(body.email ?? '').trim().toLowerCase();
  const fullName = String(body.full_name ?? body.fullName ?? '').trim();
  const password = String(body.password ?? '');

  if (!validEmail(email)) return fail('Format email tidak valid.', 400);
  if (fullName.length < 2 || fullName.length > 120) {
    return fail('Nama harus 2-120 karakter.', 400);
  }
  if (!validPassword(password)) {
    return fail('Kata sandi minimal 10 karakter dan memuat huruf besar, kecil, serta angka.', 400);
  }

  const { data: created, error: createError } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName }
  });
  if (createError) {
    const message = createError.message.toLowerCase();
    if (message.includes('already') || message.includes('duplicate')) {
      return fail('Email tersebut sudah terdaftar.', 409);
    }
    return fail('Akun Auth gagal dibuat.', 500);
  }

  const userId = created.user.id;
  const { error: profileInsertError } = await adminClient.from('profiles').upsert(
    {
      id: userId,
      email,
      full_name: fullName,
      role: 'teacher',
      is_active: true
    },
    { onConflict: 'id' }
  );
  if (profileInsertError) {
    await adminClient.auth.admin.deleteUser(userId);
    return fail('Profil guru gagal dibuat; akun dibatalkan.', 500);
  }

  return respond({ id: userId, email }, 201);
});

const rawUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const rawAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? '';

function validUrl(value: string): boolean {
  try {
    const url = new URL(value);
    const isLocal = ['localhost', '127.0.0.1'].includes(url.hostname);
    return url.protocol === 'https:' || (isLocal && url.protocol === 'http:');
  } catch {
    return false;
  }
}

export const supabaseConfig = {
  url: rawUrl,
  anonKey: rawAnonKey,
  configured: Boolean(rawUrl && rawAnonKey && validUrl(rawUrl))
};

export const SCHOOL_NAME = 'SMP EMPAT LIMA 3 KEDUNGPRING';
export const SCHOOL_TIME_ZONE = 'Asia/Jakarta';

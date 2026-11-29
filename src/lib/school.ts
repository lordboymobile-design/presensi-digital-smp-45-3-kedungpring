import { supabaseConfig } from './env';

export const SCHOOL_ASSETS_BUCKET = 'school-assets';
export const SCHOOL_LOGO_PATH = 'logo/current';
export const MAX_LOGO_BYTES = 2 * 1024 * 1024;
export const ALLOWED_LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;

/** URL publik logo sekolah; versi memaksa browser mengambil file yang baru diunggah. */
export function schoolLogoUrl(path: string | null, version?: string | null): string | null {
  if (!path || !supabaseConfig.url) return null;
  const segments = path.split('/').map((segment) => encodeURIComponent(segment));
  const base = `${supabaseConfig.url}/storage/v1/object/public/${SCHOOL_ASSETS_BUCKET}/${segments.join('/')}`;
  return version ? `${base}?v=${encodeURIComponent(version)}` : base;
}

export function logoFileError(file: File): string | null {
  if (!ALLOWED_LOGO_TYPES.includes(file.type as (typeof ALLOWED_LOGO_TYPES)[number])) {
    return 'Logo harus berformat PNG, JPEG, atau WebP.';
  }
  if (file.size > MAX_LOGO_BYTES) return 'Ukuran logo maksimal 2 MB.';
  if (file.size === 0) return 'File logo kosong.';
  return null;
}

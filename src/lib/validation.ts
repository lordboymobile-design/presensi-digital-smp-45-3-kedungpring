export function emailError(value: string): string | null {
  const email = value.trim();
  if (!email) return 'Email wajib diisi.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return 'Format email tidak valid.';
  return null;
}

export function passwordError(value: string): string | null {
  if (value.length < 10) return 'Kata sandi minimal 10 karakter.';
  if (!/[a-z]/.test(value) || !/[A-Z]/.test(value) || !/[0-9]/.test(value)) {
    return 'Kata sandi harus memuat huruf kecil, huruf besar, dan angka.';
  }
  return null;
}

export function nameError(value: string): string | null {
  const name = value.trim();
  if (name.length < 2 || name.length > 120) return 'Nama harus 2-120 karakter.';
  return null;
}

export function nisError(value: string): string | null {
  const nis = value.trim();
  if (!/^[A-Za-z0-9.-]{3,30}$/.test(nis)) return 'NIS 3-30 karakter (huruf, angka, titik, atau tanda hubung).';
  return null;
}

export function nisnError(value: string): string | null {
  const nisn = value.trim();
  if (nisn && !/^[0-9]{10}$/.test(nisn)) return 'NISN harus 10 digit angka atau dikosongkan.';
  return null;
}

export function classNameError(value: string): string | null {
  if (!/^[7-9][A-Za-z]{0,2}$/.test(value.trim())) return 'Format kelas tidak valid. Contoh: 7A, 8B, 9.';
  return null;
}

export function academicYearNameError(value: string): string | null {
  const name = value.trim();
  if (!/^[0-9]{4}\/[0-9]{4}$/.test(name)) return 'Format tahun pelajaran tidak valid. Contoh: 2026/2027.';
  const [first, second] = name.split('/').map(Number);
  if (second !== first + 1) return 'Tahun kedua harus tahun pertama + 1.';
  return null;
}

export function dateRangeError(start: string, end: string): string | null {
  if (!start || !end) return 'Tanggal mulai dan akhir wajib diisi.';
  if (start > end) return 'Tanggal mulai tidak boleh setelah tanggal akhir.';
  return null;
}

export function schoolNameError(value: string): string | null {
  const name = value.trim();
  if (name.length < 2 || name.length > 120) return 'Nama sekolah harus 2-120 karakter.';
  return null;
}

export function npsnError(value: string): string | null {
  const npsn = value.trim();
  if (npsn && !/^[0-9]{6,12}$/.test(npsn)) {
    return 'NPSN harus 6-12 digit angka atau dikosongkan.';
  }
  return null;
}

export function contactEmailError(value: string): string | null {
  const email = value.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return 'Format email sekolah tidak valid atau dikosongkan.';
  }
  return null;
}

export function contactPhoneError(value: string): string | null {
  const phone = value.trim();
  if (phone && !/^[0-9+ -]{6,20}$/.test(phone)) {
    return 'Nomor telepon harus 6-20 karakter angka, spasi, tanda +, atau tanda hubung.';
  }
  return null;
}

export function websiteError(value: string): string | null {
  const website = value.trim();
  if (!website) return null;
  try {
    const url = new URL(website);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return 'Alamat website harus diawali http:// atau https://.';
    }
  } catch {
    return 'Alamat website tidak valid atau dikosongkan.';
  }
  return null;
}

export function addressError(value: string): string | null {
  const address = value.trim();
  if (address.length > 500) return 'Alamat maksimal 500 karakter.';
  return null;
}

export function isBcryptHash(value: string): boolean {
  return /^\$2[aby]\$[0-9]{2}\$[./A-Za-z0-9]{53}$/.test(value);
}

export function sessionLabel(value: 'check_in' | 'check_out'): string {
  return value === 'check_in' ? 'Presensi Masuk' : 'Presensi Pulang';
}

export function statusLabel(value: string): string {
  const labels: Record<string, string> = {
    present: 'Hadir',
    late: 'Terlambat',
    absent: 'Alfa',
    sick: 'Sakit',
    excused: 'Izin'
  };
  return labels[value] ?? value;
}

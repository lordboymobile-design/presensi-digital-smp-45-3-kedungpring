import { describe, expect, it } from 'vitest';
import {
  academicYearNameError,
  classNameError,
  dateRangeError,
  emailError,
  isBcryptHash,
  nisError,
  npsnError,
  passwordError,
  schoolNameError,
  websiteError
} from '../lib/validation';

describe('validasi input', () => {
  it('menolak email dan kata sandi yang tidak memenuhi syarat', () => {
    expect(emailError('guru@sekolah.example')).toBeNull();
    expect(emailError('bukan-email')).not.toBeNull();
    expect(passwordError('Sekolah2026')).toBeNull();
    expect(passwordError('pendek')).not.toBeNull();
    expect(passwordError('semurahsemua')).not.toBeNull();
  });

  it('memvalidasi data master sekolah', () => {
    expect(nisError('2026001')).toBeNull();
    expect(nisError('!')).not.toBeNull();
    expect(classNameError('7A')).toBeNull();
    expect(classNameError('kelas tujuh')).not.toBeNull();
    expect(academicYearNameError('2026/2027')).toBeNull();
    expect(academicYearNameError('2026/2028')).not.toBeNull();
    expect(dateRangeError('2026-01-02', '2026-01-01')).not.toBeNull();
  });

  it('memvalidasi identitas sekolah yang dapat diedit', () => {
    expect(schoolNameError('SMP EMPAT LIMA 3 KEDUNGPRING')).toBeNull();
    expect(schoolNameError('')).not.toBeNull();
    expect(npsnError('12345678')).toBeNull();
    expect(npsnError('')).toBeNull();
    expect(npsnError('NPSN')).not.toBeNull();
    expect(websiteError('https://sekolah.example')).toBeNull();
    expect(websiteError('sekolah.example')).not.toBeNull();
  });

  it('mengenali format hash bcrypt', () => {
    const hash = '$2b$12$C6UzMDM.H6dfI/f/IKcEe.4V8w1Qp0QyLp1Ubs6Wg8YQq5C7a1Aqy';
    expect(isBcryptHash(hash)).toBe(true);
    expect(isBcryptHash('plaintext')).toBe(false);
  });
});

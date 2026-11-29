import { describe, expect, it } from 'vitest';
import { formatDateTimeJakarta, formatTimeJakarta, todayInJakarta } from '../lib/time';

describe('zona waktu Asia/Jakarta', () => {
  it('menggeser tanggal sesuai WIB (UTC+7)', () => {
    expect(todayInJakarta(new Date('2026-01-01T17:30:00Z'))).toBe('2026-01-02');
    expect(todayInJakarta(new Date('2026-01-01T16:30:00Z'))).toBe('2026-01-01');
  });

  it('memformat waktu menjadi WIB', () => {
    expect(formatTimeJakarta('2026-01-01T00:30:00Z')).toBe('07.30');
    expect(formatDateTimeJakarta('2026-01-01T00:30:00Z')).toContain('01 Jan 2026');
  });
});

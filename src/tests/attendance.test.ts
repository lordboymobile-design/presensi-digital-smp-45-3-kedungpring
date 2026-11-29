import { describe, expect, it } from 'vitest';
import {
  buildAttendanceInput,
  isDuplicateRecordError,
  normalizeQrPayload,
  scanDate,
  type QrResolution
} from '../lib/attendance';
import type { QrCodeRow, Student } from '../lib/types';

const resolution = {
  student: { id: 'student-1', is_active: true } as Student,
  qr: { id: 'qr-1', is_active: true } as QrCodeRow,
  schedule: { id: 'schedule-1' },
  duplicate: null,
  date: '2026-01-01',
  sessionType: 'check_in'
} as QrResolution;

describe('aturan presensi', () => {
  it('membersihkan payload QR dari spasi dan karakter tak terlihat', () => {
    expect(normalizeQrPayload('  kartu\u0001-1 \n')).toBe('kartu-1');
    expect(normalizeQrPayload('   ')).toBe('');
  });

  it('menentukan tanggal pemindaian menurut Asia/Jakarta', () => {
    expect(scanDate('2026-01-01T17:30:00Z')).toBe('2026-01-02');
    expect(scanDate('tanggal-tidak-valid')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('membangun input dengan created_by dan sync_id yang sesuai sumber', () => {
    const scanner = buildAttendanceInput(resolution, {
      createdBy: 'guru-1',
      scannedAt: '2026-01-01T00:00:00Z',
      source: 'scanner'
    });
    expect(scanner).toMatchObject({
      student_id: 'student-1',
      schedule_id: 'schedule-1',
      qr_code_id: 'qr-1',
      source: 'scanner',
      sync_id: null,
      created_by: 'guru-1',
      status: 'present'
    });

    const sync = buildAttendanceInput(resolution, {
      createdBy: 'guru-1',
      scannedAt: '2026-01-01T00:00:00Z',
      source: 'sync',
      syncId: 'sync-1'
    });
    expect(sync.sync_id).toBe('sync-1');
    expect(() =>
      buildAttendanceInput(resolution, {
        createdBy: 'guru-1',
        scannedAt: '2026-01-01T00:00:00Z',
        source: 'sync'
      })
    ).toThrow(/sync_id/);
  });

  it('mengenali duplikat dari database tanpa mengira kesalahan lain', () => {
    expect(isDuplicateRecordError({ code: '23505' })).toBe(true);
    expect(isDuplicateRecordError(new Error('duplicate key value violates unique constraint'))).toBe(true);
    expect(isDuplicateRecordError(new Error('jaringan terputus'))).toBe(false);
  });
});

import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  insert: vi.fn(),
  resolve: vi.fn(),
  build: vi.fn(),
  duplicateError: vi.fn(() => false)
}));

vi.mock('../lib/api', () => ({ insertAttendanceRecord: mocks.insert }));
vi.mock('../lib/attendance', () => ({
  buildAttendanceInput: mocks.build,
  isDuplicateRecordError: mocks.duplicateError,
  resolveQrPayload: mocks.resolve,
  scanDate: () => '2026-01-01'
}));

import {
  countPendingAttendance,
  enqueueAttendance,
  listPendingAttendance,
  removePendingAttendance,
  type PendingAttendance
} from '../lib/offline/db';
import { MAX_SYNC_ATTEMPTS, syncPendingAttendance } from '../lib/offline/sync';

const entry = (syncId: string, attempts = 0): PendingAttendance => ({
  sync_id: syncId,
  student_id: `student-${syncId}`,
  qr_payload: `payload-${syncId}`,
  session_type: 'check_in',
  scanned_at: '2026-01-01T00:00:00Z',
  status: 'pending',
  attempts,
  last_error: null,
  created_at: `2026-01-01T00:00:0${syncId.slice(-1)}Z`
});

beforeEach(async () => {
  vi.clearAllMocks();
  mocks.duplicateError.mockReturnValue(false);
  for (const item of await listPendingAttendance()) {
    if (item.id !== undefined) await removePendingAttendance(item.id);
  }
});

describe('sinkronisasi antrean presensi', () => {
  it('mengirim entri lalu menghapusnya dari antrean', async () => {
    await enqueueAttendance(entry('sync-1'));
    mocks.resolve.mockResolvedValue({ id: 'resolution-1' });
    mocks.build.mockReturnValue({ student_id: 'student-1', sync_id: 'sync-1' });
    mocks.insert.mockResolvedValue({ id: 'record-1' });

    const report = await syncPendingAttendance('guru-1');

    expect(report).toEqual({ total: 1, synced: 1, duplicate: 0, failed: 0 });
    expect(await countPendingAttendance()).toBe(0);
    expect(mocks.insert).toHaveBeenCalledTimes(1);
  });

  it('membuang duplikat tanpa menulis ulang catatan', async () => {
    await enqueueAttendance(entry('sync-2'));
    mocks.resolve.mockResolvedValue({ duplicate: { id: 'record-lama' } });

    const report = await syncPendingAttendance('guru-1');

    expect(report.duplicate).toBe(1);
    expect(mocks.insert).not.toHaveBeenCalled();
    expect(await countPendingAttendance()).toBe(0);
  });

  it('menandai entri gagal beserta alasannya', async () => {
    await enqueueAttendance(entry('sync-3'));
    mocks.resolve.mockRejectedValue(new Error('Kartu QR sudah dicabut.'));

    const report = await syncPendingAttendance('guru-1');
    const items = await listPendingAttendance();

    expect(report.failed).toBe(1);
    expect(items[0]).toMatchObject({
      status: 'failed',
      attempts: 1,
      last_error: 'Kartu QR sudah dicabut.'
    });
  });

  it('berhenti mencoba setelah batas percobaan', async () => {
    await enqueueAttendance(entry('sync-4', MAX_SYNC_ATTEMPTS));
    const report = await syncPendingAttendance('guru-1');
    const items = await listPendingAttendance();

    expect(report.failed).toBe(1);
    expect(mocks.resolve).not.toHaveBeenCalled();
    expect(items[0]?.last_error).toMatch(/Percobaan mencapai/);
  });
});

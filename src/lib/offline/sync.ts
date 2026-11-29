// Pengirim antrean presensi offline ke Supabase.
// Setiap entri divalidasi ulang terhadap data sungguhan sebelum ditulis.
import { insertAttendanceRecord } from '../api';
import {
  buildAttendanceInput,
  isDuplicateRecordError,
  resolveQrPayload,
  scanDate
} from '../attendance';
import { errorMessage } from '../supabase';
import {
  listPendingAttendance,
  markPendingAttendanceFailed,
  removePendingAttendance,
  setSyncState
} from './db';

export const MAX_SYNC_ATTEMPTS = 5;

export interface SyncReport {
  total: number;
  synced: number;
  duplicate: number;
  failed: number;
}

let running = false;

export function isSyncRunning(): boolean {
  return running;
}

export async function syncPendingAttendance(userId: string): Promise<SyncReport> {
  if (running) throw new Error('Sinkronisasi masih berjalan.');
  running = true;

  const report: SyncReport = { total: 0, synced: 0, duplicate: 0, failed: 0 };

  try {
    const entries = await listPendingAttendance();
    report.total = entries.length;

    for (const entry of entries) {
      if (entry.id === undefined) continue;

      if (entry.attempts >= MAX_SYNC_ATTEMPTS) {
        await markPendingAttendanceFailed(
          entry.id,
          `Percobaan mencapai ${MAX_SYNC_ATTEMPTS} kali. Periksa kartu/jadwal lalu hapus atau ulangi.`
        );
        report.failed += 1;
        continue;
      }

      try {
        const date = scanDate(entry.scanned_at);
        const resolution = await resolveQrPayload(entry.qr_payload, entry.session_type, date);

        if (resolution.duplicate) {
          await removePendingAttendance(entry.id);
          report.duplicate += 1;
          continue;
        }

        await insertAttendanceRecord(
          buildAttendanceInput(resolution, {
            createdBy: userId,
            scannedAt: entry.scanned_at,
            source: 'sync',
            syncId: entry.sync_id
          })
        );
        await removePendingAttendance(entry.id);
        report.synced += 1;
      } catch (error) {
        if (isDuplicateRecordError(error)) {
          await removePendingAttendance(entry.id);
          report.duplicate += 1;
        } else {
          await markPendingAttendanceFailed(entry.id, errorMessage(error));
          report.failed += 1;
        }
      }
    }

    const finishedAt = new Date().toISOString();
    await setSyncState('last_sync', finishedAt);
    await setSyncState('last_sync_result', JSON.stringify(report));
    return report;
  } finally {
    running = false;
  }
}

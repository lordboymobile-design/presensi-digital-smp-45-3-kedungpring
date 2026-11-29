import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { SessionType } from '../types';

export interface PendingAttendance {
  id?: number;
  sync_id: string;
  student_id: string;
  qr_payload: string;
  session_type: SessionType;
  scanned_at: string;
  status: 'pending' | 'failed';
  attempts: number;
  last_error: string | null;
  created_at: string;
}

export interface SyncState {
  key: string;
  value: string;
}

interface PresensiDB extends DBSchema {
  pending_attendance: {
    key: number;
    value: PendingAttendance;
    indexes: {
      'by-sync-id': string;
      'by-status': string;
      'by-created-at': string;
    };
  };
  sync_state: {
    key: string;
    value: SyncState;
  };
}

export const DB_NAME = 'presensi-digital-smp-45-3';
export const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<PresensiDB>> | null = null;

export function getPresensiDb(): Promise<IDBPDatabase<PresensiDB>> {
  if (!dbPromise) {
    dbPromise = openDB<PresensiDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('pending_attendance')) {
          const store = db.createObjectStore('pending_attendance', {
            keyPath: 'id',
            autoIncrement: true
          });
          store.createIndex('by-sync-id', 'sync_id', { unique: true });
          store.createIndex('by-status', 'status');
          store.createIndex('by-created-at', 'created_at');
        }
        if (!db.objectStoreNames.contains('sync_state')) {
          db.createObjectStore('sync_state', { keyPath: 'key' });
        }
      }
    });
  }
  return dbPromise;
}

export async function enqueueAttendance(entry: PendingAttendance): Promise<number> {
  const db = await getPresensiDb();
  return db.add('pending_attendance', entry);
}

export async function listPendingAttendance(): Promise<PendingAttendance[]> {
  const db = await getPresensiDb();
  return db.getAllFromIndex('pending_attendance', 'by-created-at');
}

export async function countPendingAttendance(): Promise<number> {
  const db = await getPresensiDb();
  return db.count('pending_attendance');
}

export async function removePendingAttendance(id: number): Promise<void> {
  const db = await getPresensiDb();
  await db.delete('pending_attendance', id);
}

export async function markPendingAttendanceFailed(
  id: number,
  error: string
): Promise<void> {
  const db = await getPresensiDb();
  const tx = db.transaction('pending_attendance', 'readwrite');
  const entry = await tx.store.get(id);
  if (entry) {
    entry.status = 'failed';
    entry.attempts += 1;
    entry.last_error = error;
    await tx.store.put(entry);
  }
  await tx.done;
}

export async function getSyncState(key: string): Promise<string | null> {
  const db = await getPresensiDb();
  const row = await db.get('sync_state', key);
  return row?.value ?? null;
}

export async function setSyncState(key: string, value: string): Promise<void> {
  const db = await getPresensiDb();
  await db.put('sync_state', { key, value });
}

import { useEffect, useRef, useState } from 'react';
import { countPendingAttendance } from '../lib/offline/db';
import { isSyncRunning, syncPendingAttendance } from '../lib/offline/sync';
import { errorMessage } from '../lib/supabase';
import { useAuth } from './useAuth';
import { useOnline } from './useOnline';

/**
 * Mengirim antrean otomatis saat guru membuka panel atau saat koneksi kembali.
 * Tidak ada pengiriman saat offline; status tiap entri tetap terlihat di halaman Sinkronisasi.
 */
export function useAutoSync(): { error: string | null } {
  const online = useOnline();
  const { user } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const lastRunRef = useRef<string | null>(null);

  useEffect(() => {
    const key = user?.id ?? null;
    if (!online) {
      lastRunRef.current = null;
      return;
    }
    if (!key || isSyncRunning() || lastRunRef.current === key) return;

    let active = true;
    lastRunRef.current = key;
    void (async () => {
      try {
        if ((await countPendingAttendance()) === 0) return;
        await syncPendingAttendance(key);
        if (active) setError(null);
      } catch (caught) {
        if (active) setError(errorMessage(caught));
      }
    })();

    return () => {
      active = false;
    };
  }, [online, user?.id]);

  return { error };
}

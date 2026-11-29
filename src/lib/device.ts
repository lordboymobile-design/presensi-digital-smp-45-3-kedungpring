const STORAGE_KEY = 'presensi-device-id';

/** ID perangkat lokal untuk antrean offline; bukan kredensial dan bukan data sekolah. */
export function getDeviceIdentifier(): string {
  if (typeof localStorage === 'undefined') return 'unavailable';
  let id = localStorage.getItem(STORAGE_KEY);
  if (!id) {
    id =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `device-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    localStorage.setItem(STORAGE_KEY, id);
  }
  return id;
}

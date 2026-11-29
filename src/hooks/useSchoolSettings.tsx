import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from 'react';
import { getSchoolSettings } from '../lib/api';
import { SCHOOL_NAME } from '../lib/env';
import { schoolLogoUrl } from '../lib/school';
import type { SchoolSettings } from '../lib/types';

interface SchoolSettingsContextValue {
  settings: SchoolSettings | null;
  schoolName: string;
  logoUrl: string | null;
  loading: boolean;
  refresh: () => Promise<void>;
}

const SchoolSettingsContext = createContext<SchoolSettingsContextValue | null>(null);

export function SchoolSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<SchoolSettings | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setSettings(await getSchoolSettings());
    } catch {
      // Halaman tetap memakai nama sekolah bawaan bila pengaturan belum bisa dibaca.
      setSettings(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo<SchoolSettingsContextValue>(
    () => ({
      settings,
      schoolName: settings?.school_name?.trim() || SCHOOL_NAME,
      logoUrl: schoolLogoUrl(settings?.logo_path ?? null, settings?.updated_at ?? null),
      loading,
      refresh
    }),
    [settings, loading, refresh]
  );

  return <SchoolSettingsContext.Provider value={value}>{children}</SchoolSettingsContext.Provider>;
}

export function useSchoolSettings(): SchoolSettingsContextValue {
  const context = useContext(SchoolSettingsContext);
  if (!context) throw new Error('useSchoolSettings harus dipakai di dalam SchoolSettingsProvider');
  return context;
}

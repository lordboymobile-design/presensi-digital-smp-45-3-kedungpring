import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { errorMessage, requireSupabase } from '../lib/supabase';
import type { Profile } from '../lib/types';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function fetchProfile(userId: string): Promise<Profile> {
  const { data, error } = await requireSupabase()
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) throw new Error(errorMessage(error));
  if (!data) throw new Error('Akun ini belum memiliki profil. Hubungi administrator.');

  const profile = data as Profile;
  if (!profile.is_active) throw new Error('Akun ini sedang nonaktif. Hubungi administrator.');
  return profile;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadSession = useCallback(async (nextSession: Session | null) => {
    setSession(nextSession);
    if (!nextSession?.user) {
      setProfile(null);
      return;
    }
    try {
      setProfile(await fetchProfile(nextSession.user.id));
    } catch (error) {
      setProfile(null);
      await requireSupabase().auth.signOut();
      throw error;
    }
  }, []);

  useEffect(() => {
    let active = true;
    const supabase = requireSupabase();

    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      try {
        await loadSession(data.session);
      } catch {
        // Akun nonaktif/tanpa profil sudah dikeluarakan oleh loadSession.
      } finally {
        if (active) setLoading(false);
      }
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      if (!nextSession?.user) {
        setProfile(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      fetchProfile(nextSession.user.id)
        .then((nextProfile) => {
          if (active) setProfile(nextProfile);
        })
        .catch(() => {
          if (active) setProfile(null);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, [loadSession]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const { error } = await requireSupabase().auth.signInWithPassword({
        email: email.trim(),
        password
      });
      if (error) throw new Error(errorMessage(error));
    },
    []
  );

  const signOut = useCallback(async () => {
    const { error } = await requireSupabase().auth.signOut();
    if (error) throw new Error(errorMessage(error));
    setProfile(null);
    setSession(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!session?.user) return;
    setProfile(await fetchProfile(session.user.id));
  }, [session?.user]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      loading,
      signIn,
      signOut,
      refreshProfile
    }),
    [session, profile, loading, signIn, signOut, refreshProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth harus dipakai di dalam AuthProvider');
  return context;
}

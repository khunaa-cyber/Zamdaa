import { create } from 'zustand';

import { isSupabaseConfigured, supabase } from '@/features/database/supabase';

export type AuthUser = { id: string; email: string | null; fullName: string; role: 'passenger' | 'driver' | 'admin' };

type SessionState = {
  user: AuthUser | null;
  status: 'signed_out' | 'signing_in' | 'signed_in';
  error: string | null;
  signIn: (email: string, password: string) => Promise<AuthUser | null>;
  signOut: () => Promise<void>;
};

/**
 * Supabase Auth session for the driver side. The team's client keeps sessions in
 * memory (persistSession: false), so a reload returns to demo mode.
 */
export const useSessionStore = create<SessionState>((set) => ({
  user: null,
  status: 'signed_out',
  error: null,

  signIn: async (email, password) => {
    if (!supabase || !isSupabaseConfigured) {
      set({ error: 'Supabase тохируулаагүй байна. .env файлд EXPO_PUBLIC_SUPABASE_URL болон EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY нэмнэ үү.' });
      return null;
    }
    set({ status: 'signing_in', error: null });
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error || !data.user) {
      set({ status: 'signed_out', error: error?.message === 'Invalid login credentials' ? 'Имэйл эсвэл нууц үг буруу байна.' : `Нэвтэрч чадсангүй: ${error?.message ?? 'алдаа'}` });
      return null;
    }
    const { data: profile, error: profileError } = await supabase.from('profiles').select('full_name, role').eq('id', data.user.id).maybeSingle();
    if (profileError) {
      await supabase.auth.signOut();
      set({ status: 'signed_out', error: `Профайл уншиж чадсангүй: ${profileError.message}` });
      return null;
    }
    const role = profile?.role === 'driver' || profile?.role === 'admin' ? profile.role : 'passenger';
    const user: AuthUser = { id: data.user.id, email: data.user.email ?? null, fullName: (profile?.full_name as string | null)?.trim() || 'Жолооч', role };
    set({ user, status: 'signed_in', error: null });
    return user;
  },

  signOut: async () => {
    if (supabase) await supabase.auth.signOut();
    set({ user: null, status: 'signed_out', error: null });
  },
}));

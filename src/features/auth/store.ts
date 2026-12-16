import type { Session } from '@supabase/supabase-js';
import { create } from 'zustand';

/**
 * loading: restoring a saved session on start-up.
 * signedOut: Supabase is configured and nobody is signed in → show sign-in.
 * signedIn: a Supabase session exists.
 * demo: the user chose demo mode, or Supabase is not configured.
 */
export type AuthStatus = 'loading' | 'signedOut' | 'signedIn' | 'demo';
export type EmailConfirmationState = { status: 'idle' | 'pending' | 'complete' } | { status: 'error'; message: string };

type AuthStore = {
  status: AuthStatus;
  session: Session | null;
  emailConfirmation: EmailConfirmationState;
  setEmailConfirmation: (state: EmailConfirmationState) => void;
  setSession: (session: Session | null) => void;
  enterDemo: () => void;
  leaveDemo: () => void;
};

export const useAuthStore = create<AuthStore>((set, get) => ({
  status: 'loading',
  session: null,
  emailConfirmation: { status: 'idle' },
  setEmailConfirmation: (emailConfirmation) => set({ emailConfirmation }),
  setSession: (session) => {
    if (session) {
      set({ session, status: 'signedIn' });
      return;
    }
    // Keep demo mode when a sign-out event arrives while the user is browsing as a guest.
    set({ session: null, status: get().status === 'demo' ? 'demo' : 'signedOut' });
  },
  enterDemo: () => set({ session: null, status: 'demo' }),
  leaveDemo: () => set({ session: null, status: 'signedOut' }),
}));

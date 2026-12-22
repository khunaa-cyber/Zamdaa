import type { Session } from '@supabase/supabase-js';
import { create } from 'zustand';

import { DEMO_ALLOWED } from '@/features/demo/guard';

/**
 * loading: restoring a saved session on start-up.
 * signedOut: Supabase is configured and nobody is signed in → show sign-in.
 * signedIn: a Supabase session exists.
 * demo: the user chose demo mode, or Supabase is not configured (development and demo builds only).
 * unavailable: a production build without Supabase: nothing real to show, and demo data is not allowed.
 */
export type AuthStatus = 'loading' | 'signedOut' | 'signedIn' | 'demo' | 'unavailable';
export type EmailConfirmationState = { status: 'idle' | 'pending' | 'complete' } | { status: 'error'; message: string };
/**
 * A password reset opened from its e-mail link: pending while the link is
 * checked, ready while the new password is typed, done once it is saved.
 */
export type PasswordRecoveryState = { status: 'idle' | 'pending' | 'ready' | 'done' } | { status: 'error'; message: string };

type AuthStore = {
  status: AuthStatus;
  session: Session | null;
  emailConfirmation: EmailConfirmationState;
  setEmailConfirmation: (state: EmailConfirmationState) => void;
  passwordRecovery: PasswordRecoveryState;
  setPasswordRecovery: (state: PasswordRecoveryState) => void;
  setSession: (session: Session | null) => void;
  enterDemo: () => void;
  leaveDemo: () => void;
};

export const useAuthStore = create<AuthStore>((set, get) => ({
  status: 'loading',
  session: null,
  emailConfirmation: { status: 'idle' },
  setEmailConfirmation: (emailConfirmation) => set({ emailConfirmation }),
  passwordRecovery: { status: 'idle' },
  setPasswordRecovery: (passwordRecovery) => set({ passwordRecovery }),
  setSession: (session) => {
    if (session) {
      set({ session, status: 'signedIn' });
      return;
    }
    // Keep demo mode when a sign-out event arrives while the user is browsing as a guest.
    set({ session: null, status: get().status === 'demo' ? 'demo' : 'signedOut' });
  },
  // Demo mode never starts in a build that does not allow demo data (features/demo/guard).
  enterDemo: () => set({ session: null, status: DEMO_ALLOWED ? 'demo' : 'signedOut' }),
  leaveDemo: () => set({ session: null, status: 'signedOut' }),
}));

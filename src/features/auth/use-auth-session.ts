import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { isSupabaseConfigured, supabase } from '@/features/database/supabase';
import { useAuthStore } from './store';

/** Restores the saved session and keeps the auth store in sync. Mount once in the root layout. */
export function useAuthSession(): void {
  const setSession = useAuthStore((state) => state.setSession);
  const enterDemo = useAuthStore((state) => state.enterDemo);

  useEffect(() => {
    const client = supabase;
    if (!client || !isSupabaseConfigured) {
      enterDemo();
      return;
    }

    let active = true;
    client.auth.getSession()
      .then(({ data }) => { if (active) setSession(data.session); })
      .catch(() => { if (active) setSession(null); });

    const { data: listener } = client.auth.onAuthStateChange((_event, session) => setSession(session));

    // React Native has no visibility events: refresh tokens only while the app is in the foreground.
    const appState = Platform.OS === 'web' ? null : AppState.addEventListener('change', (state) => {
      if (state === 'active') void client.auth.startAutoRefresh();
      else void client.auth.stopAutoRefresh();
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
      appState?.remove();
    };
  }, [enterDemo, setSession]);
}

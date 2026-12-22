import { useEffect } from 'react';
import * as Linking from 'expo-linking';
import { AppState, Platform } from 'react-native';

import { isSupabaseConfigured, supabase } from '@/features/database/supabase';
import { DEMO_ALLOWED } from '@/features/demo/guard';
import { useAuthStore } from './store';
import { isEmailConfirmationUrl } from './email-confirmation';
import { clearEmailConfirmationUrl } from './email-redirect';
import { clearPasswordResetUrl } from './password-reset';
import { isPasswordResetUrl } from './password-reset-link';
import { completeEmailConfirmation, completePasswordResetLink } from './service';

/** Restores the saved session and keeps the auth store in sync. Mount once in the root layout. */
export function useAuthSession(): void {
  const setSession = useAuthStore((state) => state.setSession);
  const enterDemo = useAuthStore((state) => state.enterDemo);

  useEffect(() => {
    const client = supabase;
    if (!client || !isSupabaseConfigured) {
      if (DEMO_ALLOWED) enterDemo();
      else useAuthStore.setState({ status: 'unavailable', session: null });
      return;
    }

    let active = true;
    let receivedAuthEvent = false;
    const { data: listener } = client.auth.onAuthStateChange((event, session) => {
      receivedAuthEvent = true;
      if (!active) return;
      setSession(session);
      // Supabase reports a recovery link it handled itself; the new password is still to be set.
      if (event === 'PASSWORD_RECOVERY' && useAuthStore.getState().passwordRecovery.status === 'idle') {
        useAuthStore.getState().setPasswordRecovery({ status: 'ready' });
      }
    });
    client.auth.getSession()
      .then(({ data }) => { if (active && !receivedAuthEvent) setSession(data.session); })
      .catch(() => { if (active && !receivedAuthEvent) setSession(null); });

    let linkSequence = 0;
    async function handleResetLink(url: string) {
      const sequence = ++linkSequence;
      useAuthStore.getState().setPasswordRecovery({ status: 'pending' });
      const result = await completePasswordResetLink(url);
      if (!active || sequence !== linkSequence) return;
      clearPasswordResetUrl();
      useAuthStore.getState().setPasswordRecovery(result.ok ? { status: 'ready' } : { status: 'error', message: result.message });
    }
    async function handleEmailLink(url: string | null) {
      if (!active || !url) return;
      if (isPasswordResetUrl(url)) {
        // Opening /auth/reset by hand (no proof in it) just shows the screen's own help.
        if (/[#?&](access_token|code|token_hash|error)/.test(url)) await handleResetLink(url);
        return;
      }
      if (!isEmailConfirmationUrl(url)) return;
      const sequence = ++linkSequence;
      useAuthStore.getState().setEmailConfirmation({ status: 'pending' });
      const result = await completeEmailConfirmation(url);
      if (!active || sequence !== linkSequence) return;
      clearEmailConfirmationUrl();
      useAuthStore.getState().setEmailConfirmation(result.ok
        ? { status: 'complete' }
        : { status: 'error', message: result.message });
    }
    const initialUrl = Platform.OS === 'web' && typeof window !== 'undefined'
      ? Promise.resolve(window.location.href)
      : Linking.getInitialURL();
    void initialUrl.then(handleEmailLink).catch(() => {
      if (active) useAuthStore.getState().setEmailConfirmation({ status: 'error', message: 'Холбоосыг нээж чадсангүй. Шинэ холбоос аваад дахин оролдоно уу.' });
    });
    const linkListener = Linking.addEventListener('url', ({ url }) => { void handleEmailLink(url); });

    // React Native has no visibility events: refresh tokens only while the app is in the foreground.
    const appState = Platform.OS === 'web' ? null : AppState.addEventListener('change', (state) => {
      if (state === 'active') void client.auth.startAutoRefresh();
      else void client.auth.stopAutoRefresh();
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
      linkListener.remove();
      appState?.remove();
    };
  }, [enterDemo, setSession]);
}

import { router, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { useAuthStore } from '@/features/auth/store';
import { useAuthSession } from '@/features/auth/use-auth-session';
import { colors, spacing } from '@/theme/tokens';

/** Restores the session and keeps signed-out users on the auth screens. Render after the root Stack. */
export function AuthGate() {
  useAuthSession();
  const status = useAuthStore((state) => state.status);
  const confirmation = useAuthStore((state) => state.emailConfirmation);
  const segments = useSegments();
  const inAuthGroup = segments[0] === 'auth';
  const inCallback = inAuthGroup && segments[1] === 'callback';

  useEffect(() => {
    if (status === 'loading') return;
    if (confirmation.status === 'complete') {
      useAuthStore.getState().setEmailConfirmation({ status: 'idle' });
      router.replace('/');
      return;
    }
    if (inCallback) return;
    if (confirmation.status === 'pending' || confirmation.status === 'error') {
      router.replace('/auth/callback');
      return;
    }
    if (status === 'signedOut' && !inAuthGroup) router.replace('/auth/sign-in');
    else if (status !== 'signedOut' && inAuthGroup) router.replace('/');
  }, [status, inAuthGroup, inCallback, confirmation.status]);

  if (status !== 'loading') return null;
  return (
    <View style={styles.overlay} accessibilityLabel="Нэвтрэлт шалгаж байна">
      <ActivityIndicator color={colors.primary} />
      <AppText tone="secondary">Түр хүлээнэ үү…</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', gap: spacing.md, backgroundColor: colors.background },
});

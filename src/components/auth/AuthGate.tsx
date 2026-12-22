import { useQueryClient } from '@tanstack/react-query';
import { router, useSegments } from 'expo-router';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { useAuthStore } from '@/features/auth/store';
import { useAuthSession } from '@/features/auth/use-auth-session';
import { restoreDriverApproval } from '@/features/demo/driver-approval';
import { useDemoStore } from '@/features/demo/store';
import { useDriverStore } from '@/features/driver/store';
import { colors, spacing } from '@/theme/tokens';

/** Restores the session and keeps signed-out users on the auth screens. Render after the root Stack. */
export function AuthGate() {
  useAuthSession();
  const status = useAuthStore((state) => state.status);
  const userId = useAuthStore((state) => state.session?.user.id ?? null);
  const previousUser = useRef(userId);
  const queryClient = useQueryClient();
  const confirmation = useAuthStore((state) => state.emailConfirmation);
  const passwordRecovery = useAuthStore((state) => state.passwordRecovery);
  const segments: readonly string[] = useSegments();
  const onResetScreen = segments[1] === 'reset-password';
  const inAuthGroup = segments[0] === 'auth';
  const inCallback = inAuthGroup && segments[1] === 'callback';

  useEffect(() => {
    if (status === 'loading') return;
    if (confirmation.status === 'complete') {
      useAuthStore.getState().setEmailConfirmation({ status: 'idle' });
      router.replace(passwordRecovery ? '/auth/reset-password' : '/');
      return;
    }
    if (inCallback) return;
    if (confirmation.status === 'pending' || confirmation.status === 'error') {
      router.replace('/auth/callback');
      return;
    }
    // A reset link signs the user in, but they still have to choose a password.
    if (status === 'signedIn' && passwordRecovery) {
      if (!onResetScreen) router.replace('/auth/reset-password');
      return;
    }
    if (status === 'signedOut' && !inAuthGroup) router.replace('/auth/sign-in');
    else if (status !== 'signedOut' && inAuthGroup) router.replace('/');
  }, [status, inAuthGroup, inCallback, confirmation.status, passwordRecovery, onResetScreen]);

  // Two people may try the app on one device: nothing of the previous account stays behind.
  useEffect(() => {
    if (previousUser.current && previousUser.current !== userId) {
      useDemoStore.getState().resetDemo();
      useDriverStore.getState().reset();
      queryClient.clear();
    }
    previousUser.current = userId;
  }, [queryClient, userId]);

  // Runs after the reset above, so a returning driver does not repeat the checklist.
  useEffect(() => {
    if (status === 'signedIn' || status === 'demo') restoreDriverApproval();
  }, [status, userId]);

  if (status === 'unavailable') {
    return (
      <View style={styles.overlay} accessibilityRole="alert">
        <AppText size={18} weight="900">Апп тохируулагдаагүй байна</AppText>
        <AppText tone="secondary" style={styles.center}>Сервертэй холбогдох тохиргоо дутуу тул одоогоор ашиглах боломжгүй. Дараа дахин оролдоно уу.</AppText>
      </View>
    );
  }
  if (status !== 'loading') return null;
  return (
    <View style={styles.overlay} accessibilityLabel="Нэвтрэлт шалгаж байна">
      <ActivityIndicator color={colors.primary} />
      <AppText tone="secondary">Түр хүлээнэ үү…</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center', paddingHorizontal: spacing.xl },
  overlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', gap: spacing.md, backgroundColor: colors.background },
});

import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuthStore } from '@/features/auth/store';
import { colors, spacing } from '@/theme/tokens';
import { EmptyState } from './StateView';

/**
 * A screen that only has made-up data so far. Guests in demo mode see it;
 * everyone else gets an honest "not available yet" instead of fake drivers.
 */
export function DemoOnly({ title, children }: { title: string; children: ReactNode }) {
  const status = useAuthStore((state) => state.status);
  if (status === 'demo') return <>{children}</>;
  return (
    <SafeAreaView style={styles.page}>
      <View style={styles.body}>
        <EmptyState
          title={title}
          description="Энэ боломж одоогоор бодит өгөгдөлтэй ажиллахгүй байна. Нүүр хуудаснаас очих газраа сонгоод тохирох жолооч хайна уу."
          actionLabel="Нүүр хуудас руу"
          onAction={() => router.replace('/')}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  body: { flex: 1, justifyContent: 'center', padding: spacing.lg },
});

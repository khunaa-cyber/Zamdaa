import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateView';
import { markNotificationsRead, type AppNotification } from '@/features/database/notification-repository';
import { useNotifications } from '@/features/notifications/use-notifications';
import { formatBookingTime } from '@/features/passenger/selectors';
import { useUserId } from '@/features/passenger/use-booking';
import { colors, radii, shadows, spacing } from '@/theme/tokens';

/** Marks what is on screen as read; the "new" look fades with the next refresh. */
function useMarkRead(notifications: readonly AppNotification[] | undefined): void {
  const queryClient = useQueryClient();
  const unreadIds = (notifications ?? []).filter((item) => !item.read).map((item) => item.id).join(',');
  useEffect(() => {
    // On failure they simply stay unread and are tried again on the next visit.
    if (unreadIds) markNotificationsRead(unreadIds.split(',')).catch(() => undefined);
  }, [unreadIds]);
  // Leaving the screen refreshes the count on the bell.
  useEffect(() => () => void queryClient.invalidateQueries({ queryKey: ['notifications'] }), [queryClient]);
}

export default function NotificationsScreen() {
  const signedIn = useUserId() !== null;
  const query = useNotifications();
  useMarkRead(query.data);

  return (
    <ScreenContainer bottomInset={false}>
      <ScreenHeader back title="Мэдэгдэл" />
      {!signedIn ? (
        <EmptyState title="Мэдэгдэл алга" description="Нэвтэрсний дараа захиалгын мэдэгдлүүд энд харагдана." />
      ) : query.data ? (
        query.data.length === 0 ? (
          <EmptyState title="Мэдэгдэл алга" description="Захиалгын өөрчлөлтүүд энд харагдана." />
        ) : (
          <View style={styles.list}>
            {query.data.map((item) => (
              <View key={item.id} accessible style={[styles.card, !item.read && styles.unread]}>
                <AppText size={16} weight="800">{item.title}</AppText>
                <AppText size={14} tone="secondary">{item.body}</AppText>
                <AppText size={12} tone="secondary">{formatBookingTime(new Date(item.createdAt))}</AppText>
              </View>
            ))}
          </View>
        )
      ) : query.isError ? (
        <ErrorState title="Мэдэгдэл уншиж чадсангүй" description={query.error.message} actionLabel="Дахин оролдох" onAction={() => void query.refetch()} />
      ) : (
        <LoadingState label="Мэдэгдэл уншиж байна…" />
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  card: { gap: spacing.xs, padding: spacing.lg, borderRadius: radii.lg, backgroundColor: colors.surface, ...shadows.card },
  unread: { borderWidth: 1.5, borderColor: colors.indigoLine, backgroundColor: colors.indigoSoft },
});

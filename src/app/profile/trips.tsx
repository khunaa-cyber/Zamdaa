import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SegmentedControl } from '@/components/profile/ProfileParts';
import { AppText } from '@/components/ui/AppText';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateView';
import { formatTripDate } from '@/features/profile/selectors';
import type { TripRecord } from '@/features/profile/types';
import { useTripHistory } from '@/features/profile/use-trip-history';
import { useAddressLabel } from '@/features/maps/device-location';
import { formatMnt } from '@/features/ui/format';
import { colors, radii, shadows, spacing } from '@/theme/tokens';
import { AppIcon } from '@/components/ui/AppIcon';

type Filter = 'all' | 'passenger' | 'driver';
const filterOptions = [
  { value: 'all', label: 'Бүгд' },
  { value: 'passenger', label: 'Зорчигч' },
  { value: 'driver', label: 'Жолооч' },
] as const satisfies readonly { value: Filter; label: string }[];

function TripCard({ trip }: { trip: TripRecord }) {
  const from = useAddressLabel(trip.fromPoint, trip.from);
  const to = useAddressLabel(trip.toPoint, trip.to);
  const cancelled = trip.status === 'cancelled';
  const isDriver = trip.role === 'driver';
  return (
    <View style={[styles.card, cancelled && styles.cardMuted]}>
      <View style={styles.header}>
        <AppText size={12} tone="secondary">{formatTripDate(trip.dateIso)}</AppText>
        <View style={[styles.tag, cancelled ? styles.tagCancelled : isDriver ? styles.tagDriver : styles.tagPassenger]}>
          <AppText size={11} weight="900" style={cancelled ? styles.tagCancelledText : undefined}>
            {cancelled ? 'Цуцлагдсан' : isDriver ? 'Жолооч' : 'Зорчигч'}
          </AppText>
        </View>
      </View>
      <AppText size={16} weight="900">{from} → {to}</AppText>
      <View style={styles.footer}>
        <AppText size={12} tone="secondary" style={styles.flex} numberOfLines={1}>
          {isDriver ? `${trip.counterpartName} · ${trip.seats} суудал` : `Жолооч ${trip.counterpartName}`.trim()}
        </AppText>
        <AppText weight="900" style={cancelled ? styles.strike : styles.amount}>
          {trip.estimated ? '≈ ' : ''}{isDriver ? '+' : ''}{formatMnt(trip.amountMnt)}
        </AppText>
      </View>
      {!cancelled && trip.co2SavedKg > 0 ? (
        <View style={styles.impactRow}><AppIcon name="leaf" size={12} color={colors.primary} /><AppText size={11} style={styles.impact}>{trip.co2SavedKg.toFixed(1)} кг CO₂ бууруулсан</AppText></View>
      ) : null}
    </View>
  );
}

export default function TripHistoryScreen() {
  const params = useLocalSearchParams<{ role?: string }>();
  const [filter, setFilter] = useState<Filter>(params.role === 'passenger' || params.role === 'driver' ? params.role : 'all');
  const history = useTripHistory();
  const trips = history.trips.filter((trip) => filter === 'all' || trip.role === filter);

  return (
    <ScreenContainer bottomInset={false}>
      <ScreenHeader back title="Аяллын түүх" />
      <SegmentedControl options={filterOptions} value={filter} onChange={setFilter} />
      {history.isLoading ? <LoadingState label="Аяллын түүх уншиж байна…" /> : history.errorMessage ? (
        <ErrorState title="Түүх уншиж чадсангүй" description={history.errorMessage} actionLabel="Дахин оролдох" onAction={history.retry} />
      ) : trips.length === 0 ? (
        <EmptyState title="Аялал алга" description="Энэ ангилалд хийсэн аялал хараахан байхгүй байна." />
      ) : (
        <View style={styles.list}>
          {trips.map((trip) => <TripCard key={trip.id} trip={trip} />)}
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  card: { backgroundColor: colors.surface, borderRadius: radii.lg, padding: spacing.lg, gap: spacing.sm, ...shadows.card },
  cardMuted: { opacity: 0.7 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tag: { borderRadius: radii.pill, paddingHorizontal: spacing.sm, paddingVertical: 3 },
  tagPassenger: { backgroundColor: colors.mint },
  tagDriver: { backgroundColor: colors.highlight },
  tagCancelled: { backgroundColor: colors.dangerSoft },
  tagCancelledText: { color: colors.danger },
  footer: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  amount: { color: colors.primaryDark },
  strike: { color: colors.textSecondary, textDecorationLine: 'line-through' },
  impact: { color: colors.primary },
  impactRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});

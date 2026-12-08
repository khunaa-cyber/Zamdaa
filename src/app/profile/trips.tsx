import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SegmentedControl } from '@/components/profile/ProfileParts';
import { AppText } from '@/components/ui/AppText';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { EmptyState } from '@/components/ui/StateView';
import { demoTripHistory } from '@/features/profile/fixtures';
import { formatMnt, formatTripDate } from '@/features/profile/selectors';
import type { TripRecord } from '@/features/profile/types';
import { colors, radii, shadows, spacing } from '@/theme/tokens';

type Filter = 'all' | 'passenger' | 'driver';
const filterOptions = [
  { value: 'all', label: 'Бүгд' },
  { value: 'passenger', label: 'Зорчигч' },
  { value: 'driver', label: 'Жолооч' },
] as const satisfies readonly { value: Filter; label: string }[];

function TripCard({ trip }: { trip: TripRecord }) {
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
      <AppText size={16} weight="900">{trip.from} → {trip.to}</AppText>
      <View style={styles.footer}>
        <AppText size={12} tone="secondary" style={styles.flex} numberOfLines={1}>
          {isDriver ? `${trip.counterpartName} · ${trip.seats} суудал` : `Жолооч ${trip.counterpartName}`}
        </AppText>
        <AppText weight="900" style={cancelled ? styles.strike : styles.amount}>
          {isDriver ? '+' : ''}{formatMnt(trip.amountMnt)}
        </AppText>
      </View>
      {!cancelled ? (
        <AppText size={11} style={styles.impact}>🌱 {trip.co2SavedKg.toFixed(1)} кг CO₂ бууруулсан</AppText>
      ) : null}
    </View>
  );
}

export default function TripHistoryScreen() {
  const [filter, setFilter] = useState<Filter>('all');
  const trips = demoTripHistory.filter((trip) => filter === 'all' || trip.role === filter);

  return (
    <ScreenContainer bottomInset={false}>
      <ScreenHeader back title="Аяллын түүх" />
      <SegmentedControl options={filterOptions} value={filter} onChange={setFilter} />
      {trips.length === 0 ? (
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
});

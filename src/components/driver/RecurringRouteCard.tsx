import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppIcon } from '@/components/ui/AppIcon';
import { weekdayLabels, type RecurringRoute, type Weekday } from '@/features/driver/fixtures';
import { driverColors as c } from '@/theme/tokens';

const allDays: Weekday[] = [1, 2, 3, 4, 5, 6, 7];

export function daysLabel(days: readonly Weekday[]): string {
  if (days.length === 5 && [1, 2, 3, 4, 5].every((day) => days.includes(day as Weekday))) return 'Даваа–Баасан';
  if (days.length === 7) return 'Өдөр бүр';
  return allDays.filter((day) => days.includes(day)).map((day) => weekdayLabels[day]).join(', ');
}

/** "3-р хороолол — Баянзүрх" → "3-р хороолол". */
export const shortPlace = (place: string) => place.split(' — ')[0];

type Props = {
  route: RecurringRoute;
  today?: boolean;
  onEdit: () => void;
  onToggle: () => void;
  style?: StyleProp<ViewStyle>;
};

/**
 * One recurring route: time, from → to, days and seats. Tapping the card edits
 * it; the switch pauses or resumes it without leaving the screen.
 */
export function RecurringRouteCard({ route, today = false, onEdit, onToggle, style }: Props) {
  const label = `${route.departureTime}, ${shortPlace(route.from)} → ${shortPlace(route.to)}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}. Засах`}
      onPress={onEdit}
      style={({ pressed }) => [styles.card, !route.active && styles.paused, pressed && styles.pressed, style]}>
      <View style={styles.top}>
        <Text style={styles.time}>{route.departureTime}</Text>
        {today && route.active ? <View style={styles.todayTag}><Text style={styles.todayText}>Өнөөдөр</Text></View> : null}
        <View style={styles.grow} />
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: route.active }}
          accessibilityLabel={`${label}: ${route.active ? 'идэвхтэй' : 'зогсоосон'}`}
          hitSlop={8}
          onPress={onToggle}
          style={styles.switchHit}>
          <View style={[styles.track, route.active && styles.trackOn]}><View style={[styles.thumb, route.active && styles.thumbOn]} /></View>
        </Pressable>
      </View>

      <View style={styles.stops}>
        <View style={styles.rail}>
          <View style={[styles.dot, styles.dotFrom]} />
          <View style={styles.railLine} />
          <View style={[styles.dot, styles.dotTo]} />
        </View>
        <View style={styles.places}>
          <Text numberOfLines={1} style={styles.place}>{shortPlace(route.from)}</Text>
          <Text numberOfLines={1} style={styles.place}>{shortPlace(route.to)}</Text>
        </View>
      </View>

      <View style={styles.meta}>
        <Text numberOfLines={1} style={styles.metaText}>{daysLabel(route.days)}</Text>
        <Text style={styles.metaDot}>·</Text>
        <AppIcon name="people" size={14} color={c.muted} />
        <Text style={styles.metaText}>{route.seats}</Text>
        <Text style={styles.metaDot}>·</Text>
        <Text style={styles.metaText}>{route.routeKm} км</Text>
      </View>
      {route.active ? null : <Text style={styles.pausedText}>Зогсоосон</Text>}
    </Pressable>
  );
}

/** Dashed tile at the end of the row that opens a new recurring route. */
export function AddRouteTile({ onPress, style }: { onPress: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Шинэ давтагдах маршрут нэмэх" onPress={onPress} style={({ pressed }) => [styles.add, pressed && styles.pressed, style]}>
      <View style={styles.addIcon}><Text style={styles.addPlus}>+</Text></View>
      <Text style={styles.addText}>Шинэ маршрут</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  pressed: { opacity: 0.8 },
  card: { gap: 12, padding: 16, borderRadius: 20, borderWidth: 1, borderColor: c.line, backgroundColor: c.card },
  paused: { backgroundColor: c.cardMuted },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  time: { fontSize: 26, fontWeight: '900', color: c.text, fontVariant: ['tabular-nums'] },
  todayTag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: c.lime },
  todayText: { fontSize: 11, fontWeight: '800', color: c.ink },
  switchHit: { minWidth: 44, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  track: { width: 44, height: 26, borderRadius: 13, padding: 3, backgroundColor: c.handle },
  trackOn: { backgroundColor: c.success },
  thumb: { width: 20, height: 20, borderRadius: 10, backgroundColor: c.card },
  thumbOn: { transform: [{ translateX: 18 }] },
  stops: { flexDirection: 'row', gap: 10 },
  rail: { width: 10, alignItems: 'center', paddingVertical: 6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  dotFrom: { backgroundColor: c.indigo },
  dotTo: { backgroundColor: c.danger },
  railLine: { flex: 1, width: 2, marginVertical: 3, backgroundColor: c.line },
  places: { flex: 1, gap: 8 },
  place: { fontSize: 15, fontWeight: '700', color: c.text },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaText: { fontSize: 12, fontWeight: '600', color: c.muted, flexShrink: 1 },
  metaDot: { fontSize: 12, color: c.muted },
  pausedText: { fontSize: 12, fontWeight: '800', color: c.muted },
  add: { alignItems: 'center', justifyContent: 'center', gap: 10, padding: 16, borderRadius: 20, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.indigoBorder, backgroundColor: c.indigoSoft },
  addIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.indigo },
  addPlus: { fontSize: 26, lineHeight: 28, fontWeight: '700', color: c.card },
  addText: { fontSize: 14, fontWeight: '800', color: c.indigo, textAlign: 'center' },
});

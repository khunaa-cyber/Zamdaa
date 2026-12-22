import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { LimeButton } from '@/components/passenger/PassengerUI';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { EmptyState } from '@/components/ui/StateView';
import { daysLabel, routeTitle, type SavedRoute } from '@/features/passenger/saved-routes';
import { useSavedRoutesStore } from '@/features/passenger/saved-routes-store';
import { useOpenSavedRoute } from '@/features/passenger/use-saved-routes';
import { colors, radii, spacing } from '@/theme/tokens';

function RouteCard({ route, onGo }: { route: SavedRoute; onGo: () => void }) {
  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${routeTitle(route)}, ${route.time}. Засах`}
        onPress={() => router.push({ pathname: '/passenger/saved-route', params: { id: route.id } })}
        style={({ pressed }) => [styles.cardMain, pressed && styles.pressed]}>
        <View style={styles.time}>
          <AppText size={18} weight="900">{route.time}</AppText>
        </View>
        <View style={styles.grow}>
          <AppText size={16} weight="900" numberOfLines={1}>{routeTitle(route)}</AppText>
          <View style={styles.meta}>
            <AppText size={13} tone="secondary">{daysLabel(route.days)}</AppText>
            <AppIcon name="bell" size={14} color={route.remindMinutes ? colors.indigo : colors.textSecondary} />
            <AppText size={13} tone="secondary">{route.remindMinutes ? `${route.remindMinutes} мин өмнө` : 'Сануулахгүй'}</AppText>
          </View>
        </View>
        <AppIcon name="edit" size={18} color={colors.textSecondary} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`${routeTitle(route)}: жолооч хайх`} onPress={onGo} style={({ pressed }) => [styles.go, pressed && styles.pressed]}>
        <AppIcon name="search" size={16} />
        <AppText size={14} weight="800">Жолооч хайх</AppText>
      </Pressable>
    </View>
  );
}

export default function SavedRoutesScreen() {
  const routes = useSavedRoutesStore((state) => state.routes);
  const openRoute = useOpenSavedRoute();
  const sorted = [...routes].sort((a, b) => a.time.localeCompare(b.time));

  return (
    <ScreenContainer bottomInset={false}>
      <ScreenHeader back eyebrow="Зорчигч" title="Хадгалсан маршрут" />
      {sorted.length === 0 ? (
        <>
          <EmptyState title="Хадгалсан маршрут алга" description="Нүүр хуудаснаас авах цэг, очих газраа сонгоод «Маршрут хадгалах» дарна уу. Хөдлөх цагаас өмнө сануулна." />
          <LimeButton icon="search" title="Маршрут сонгох" onPress={() => router.replace('/')} />
        </>
      ) : (
        <View style={styles.list}>
          {sorted.map((route) => (
            <RouteCard key={route.id} route={route} onGo={() => { openRoute(route); router.replace('/'); }} />
          ))}
          <AppText size={12} tone="secondary" style={styles.footnote}>Маршрут болон сануулга энэ төхөөрөмж дээр хадгалагдана.</AppText>
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, gap: 2 },
  pressed: { opacity: 0.7 },
  list: { gap: spacing.md },
  card: { backgroundColor: colors.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  cardMain: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, minHeight: 64 },
  time: { minWidth: 64, paddingVertical: spacing.sm, borderRadius: radii.md, backgroundColor: colors.indigoSoft, alignItems: 'center' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' },
  go: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, backgroundColor: colors.highlightSoft, borderTopWidth: 1, borderTopColor: colors.border },
  footnote: { textAlign: 'center', marginTop: spacing.sm },
});

import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { DriverScreen, LimeButton, TopBar, driverText } from '@/components/driver/DriverUi';
import { RecurringRouteCard } from '@/components/driver/RecurringRouteCard';
import { toggleRoute } from '@/features/driver/actions';
import type { RecurringRoute } from '@/features/driver/fixtures';
import { todaysRoutes } from '@/features/driver/logic';
import { useDriverStore } from '@/features/driver/store';
import { goBack } from '@/features/ui/navigation';
import { driverColors as c } from '@/theme/tokens';

function editRoute(route?: RecurringRoute) {
  router.push(route ? { pathname: '/driver/publish', params: { id: route.id } } : { pathname: '/driver/publish', params: { mode: 'recurring' } });
}

/** Every recurring route, in departure order: active first, paused after. */
export default function DriverRoutesScreen() {
  const routes = useDriverStore((state) => state.routes);
  const recurring = routes
    .filter((route) => !route.oneOff)
    .sort((a, b) => Number(b.active) - Number(a.active) || a.departureTime.localeCompare(b.departureTime));
  const next = todaysRoutes(recurring, new Date()).next;
  const active = recurring.filter((route) => route.active).length;

  return (
    <DriverScreen
      top={<TopBar title="Давтагдах маршрут" onBack={() => goBack('/driver')} />}
      footer={<LimeButton title="Шинэ давтагдах маршрут" icon="pin" onPress={() => editRoute()} />}>
      <View style={styles.body}>
        <Text style={driverText.small}>
          {recurring.length === 0 ? 'Өдөр бүр явдаг замаа нэг удаа хадгалбал зорчигчид таныг автоматаар олно.' : `${recurring.length} маршрут · ${active} идэвхтэй`}
        </Text>
        {recurring.length === 0 ? (
          <View style={styles.empty}>
            <Text style={driverText.h3}>Давтагдах маршрут алга</Text>
            <Text style={driverText.small}>Доорх товчоор ажил, сургууль руугаа явдаг замаа нэмээрэй.</Text>
          </View>
        ) : recurring.map((route) => (
          <RecurringRouteCard key={route.id} route={route} today={next?.id === route.id} onEdit={() => editRoute(route)} onToggle={() => void toggleRoute(route.id)} />
        ))}
      </View>
    </DriverScreen>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12, paddingTop: 4, paddingHorizontal: 16 },
  empty: { gap: 6, padding: 20, borderRadius: 20, backgroundColor: c.cardMuted },
});

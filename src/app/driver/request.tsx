import { router } from 'expo-router';
import { Alert, StyleSheet, View } from 'react-native';

import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { BottomNav } from '@/components/ui/BottomNav';
import { CountdownTimer } from '@/components/ui/CountdownTimer';
import { RouteMap } from '@/components/ui/RouteMap';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { demoFare, demoPassenger } from '@/features/demo/fixtures';
import { useDemoStore } from '@/features/demo/store';
import { useCountdown } from '@/hooks/use-countdown';
import { colors, radii, spacing } from '@/theme/tokens';

export default function IncomingRequestScreen() {
  const seconds = useCountdown(15);
  const setBookingStatus = useDemoStore((state) => state.setBookingStatus);

  function accept() {
    if (seconds === 0) return;
    setBookingStatus('ACCEPTED');
    router.push('/driver/active');
  }

  function reject() {
    setBookingStatus('REJECTED');
    Alert.alert('Хүсэлтээс татгалзлаа', 'Демо хүсэлт хаагдлаа.', [{ text: 'Шинэ маршрут', onPress: () => router.replace('/driver/publish') }]);
  }

  return (
    <View style={styles.page}>
      <ScreenContainer>
        <ScreenHeader eyebrow="Шинэ хүсэлт" title="Зорчигч авах уу?" />
        <CountdownTimer seconds={seconds} label={seconds > 0 ? 'Хариулах хугацаа' : 'Хугацаа дууссан'} />
        <View style={styles.map}><RouteMap compact showCar={false} /></View>
        <View style={styles.card}>
          <View style={styles.avatar}><AppText size={24} weight="900">{demoPassenger.name.slice(0, 1)}</AppText></View>
          <AppText size={20} weight="900">{demoPassenger.name} · ★ {demoPassenger.rating}</AppText>
          <AppText size={12} tone="secondary">{demoPassenger.completedTrips} баталгаажсан аялал</AppText>
          <View style={styles.divider} />
          <View style={styles.routeRow}><AppText size={12} tone="secondary">Авах</AppText><AppText weight="800">3-р хороолол</AppText></View>
          <View style={styles.routeRow}><AppText size={12} tone="secondary">Хүргэх</AppText><AppText weight="800">Эрдэнэ хотхон</AppText></View>
          <View style={styles.metrics}>
            <View><AppText size={11} tone="secondary">Нэмэлт зам</AppText><AppText weight="900">0.8 км</AppText></View>
            <View style={styles.right}><AppText size={11} tone="secondary">Зардлын хувь нэмэр</AppText><AppText size={22} weight="900">{demoFare.farePerPassenger.toLocaleString('mn-MN')}₮</AppText></View>
          </View>
        </View>
        <View style={styles.actions}>
          <AppButton title={seconds > 0 ? 'Зөвшөөрөх' : 'Хугацаа дууссан'} disabled={seconds === 0} onPress={accept} />
          <AppButton title="Татгалзах" variant="secondary" onPress={reject} />
        </View>
        <AppText size={11} tone="secondary" style={styles.center}>Production орчинд хугацаа дуусах төлөвийг сервер баталгаажуулна.</AppText>
      </ScreenContainer>
      <BottomNav />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  map: { marginVertical: spacing.md },
  card: { alignItems: 'center', backgroundColor: colors.surface, borderRadius: radii.xl, padding: spacing.lg, gap: spacing.xs },
  avatar: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.mint },
  divider: { width: '100%', height: 1, backgroundColor: colors.border, marginVertical: spacing.md },
  routeRow: { width: '100%', flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing.xs },
  metrics: { width: '100%', flexDirection: 'row', justifyContent: 'space-between', backgroundColor: colors.mint, borderRadius: radii.md, padding: spacing.md, marginTop: spacing.md },
  right: { alignItems: 'flex-end' },
  actions: { gap: spacing.sm, marginTop: spacing.md },
  center: { textAlign: 'center', marginTop: spacing.sm },
});

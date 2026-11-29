import { canTransitionBooking, type BookingStatus } from '@domain/state-machines/booking';
import { router } from 'expo-router';
import { Alert, StyleSheet, View } from 'react-native';

import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { BottomNav } from '@/components/ui/BottomNav';
import { PinInput } from '@/components/ui/PinInput';
import { RouteMap } from '@/components/ui/RouteMap';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SOSButton } from '@/components/ui/SOSButton';
import { demoPassenger, demoRoute } from '@/features/demo/fixtures';
import { useDemoStore } from '@/features/demo/store';
import { colors, radii, spacing } from '@/theme/tokens';

const nextStatus: Partial<Record<BookingStatus, BookingStatus>> = {
  ACCEPTED: 'DRIVER_ARRIVING',
  DRIVER_ARRIVING: 'DRIVER_ARRIVED',
  DRIVER_ARRIVED: 'PIN_VERIFIED',
  PIN_VERIFIED: 'IN_PROGRESS',
  IN_PROGRESS: 'COMPLETED',
};

const actionLabels: Partial<Record<BookingStatus, string>> = {
  ACCEPTED: 'Зорчигч руу хөдөлсөн',
  DRIVER_ARRIVING: 'Авах цэгт ирсэн',
  DRIVER_ARRIVED: 'PIN 4712 баталгаажуулах',
  PIN_VERIFIED: 'Аялал эхлүүлэх',
  IN_PROGRESS: 'Аялал дуусгах',
};

export default function DriverActiveRideScreen() {
  const status = useDemoStore((state) => state.bookingStatus);
  const setBookingStatus = useDemoStore((state) => state.setBookingStatus);
  const next = nextStatus[status];

  function advance() {
    if (!next || !canTransitionBooking(status, next)) return;
    setBookingStatus(next);
    if (next === 'COMPLETED') {
      Alert.alert('Аялал дууслаа', 'Демо аяллын төлөв амжилттай шинэчлэгдлээ.', [{ text: 'Орлого харах', onPress: () => router.replace('/driver/earnings') }]);
    }
  }

  return (
    <View style={styles.page}>
      <ScreenContainer>
        <ScreenHeader eyebrow={`${demoPassenger.name} · Зорчигч`} title="Идэвхтэй аялал" />
        <View style={styles.status}><View style={styles.statusDot} /><AppText tone="inverse" size={12} weight="800">{status.replaceAll('_', ' ')}</AppText></View>
        <View style={styles.map}><RouteMap /></View>
        <View style={styles.passengerCard}>
          <View style={styles.avatar}><AppText size={20} weight="900">С</AppText></View>
          <View style={styles.grow}><AppText weight="900">{demoPassenger.name} · ★ {demoPassenger.rating}</AppText><AppText size={12} tone="secondary">Авах цэг: 3-р хорооллын автобусны буудал</AppText></View>
        </View>
        {status === 'DRIVER_ARRIVED' ? <PinInput pin={demoRoute.ridePin} label="Зорчигчийн PIN" /> : null}
        {status === 'IN_PROGRESS' ? <View style={styles.notice}><AppText weight="900">Аялал үргэлжилж байна</AppText><AppText size={12} tone="secondary">Очих газар хүртэл 12 мин · 5.2 км</AppText></View> : null}
        {actionLabels[status] ? <View style={styles.action}><AppButton title={actionLabels[status] ?? ''} onPress={advance} /></View> : null}
        <SOSButton />
      </ScreenContainer>
      <BottomNav />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  status: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.primaryDark, borderRadius: radii.pill, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
  map: { marginVertical: spacing.md },
  passengerCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderRadius: radii.lg, padding: spacing.md, marginBottom: spacing.md },
  avatar: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.mint },
  grow: { flex: 1 },
  notice: { padding: spacing.lg, backgroundColor: colors.mint, borderRadius: radii.lg },
  action: { marginVertical: spacing.md },
});

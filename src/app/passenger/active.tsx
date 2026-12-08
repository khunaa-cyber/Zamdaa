import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { GoogleRouteMap } from '@/components/maps/GoogleRouteMap';
import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { BottomNav } from '@/components/ui/BottomNav';
import { CountdownTimer } from '@/components/ui/CountdownTimer';
import { DriverCard } from '@/components/ui/DriverCard';
import { PinInput } from '@/components/ui/PinInput';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SOSButton } from '@/components/ui/SOSButton';
import { EmptyState } from '@/components/ui/StateView';
import { demoRoute } from '@/features/demo/fixtures';
import { findDemoDriver, quoteTrip } from '@/features/demo/selectors';
import { useDemoStore } from '@/features/demo/store';
import { confirmAction, showNotice } from '@/features/ui/dialogs';
import { finishFlow } from '@/features/ui/navigation';
import { useCountdown } from '@/hooks/use-countdown';
import { colors, radii, spacing } from '@/theme/tokens';

export default function ActiveRideScreen() {
  const selectedDriverId = useDemoStore((state) => state.selectedDriverId);
  const setBookingStatus = useDemoStore((state) => state.setBookingStatus);
  const resetTrip = useDemoStore((state) => state.resetTrip);
  const pickupPlace = useDemoStore((state) => state.pickupPlace);
  const destinationPlace = useDemoStore((state) => state.destinationPlace);
  const routeDetails = useDemoStore((state) => state.routeDetails);
  const driver = findDemoDriver(selectedDriverId);
  const seconds = useCountdown(driver.arrivalMinutes * 60);
  const quote = quoteTrip(driver, routeDetails?.distanceKm);

  if (!selectedDriverId) {
    return (
      <View style={styles.page}>
        <ScreenContainer>
          <ScreenHeader title="Идэвхтэй аялал" back backFallback="/" />
          <EmptyState title="Идэвхтэй аялал алга" description="Эхлээд чиглэлээ оруулаад жолооч сонгоно уу." actionLabel="Жолооч хайх" onAction={() => router.replace('/')} />
        </ScreenContainer>
        <BottomNav />
      </View>
    );
  }

  function completeRide() {
    setBookingStatus('COMPLETED');
    router.push('/payment/checkout');
  }

  async function cancelRide() {
    const confirmed = await confirmAction('Аялал цуцлах уу?', 'Жолооч хөдлөөгүй тул демо горимд төлбөр гарахгүй.', 'Цуцлах');
    if (!confirmed) return;
    setBookingStatus('CANCELLED');
    resetTrip();
    finishFlow('/');
  }

  return (
    <View style={styles.page}>
      <ScreenContainer>
        <ScreenHeader eyebrow="Идэвхтэй аялал" title={seconds > 0 ? 'Жолооч ирж байна' : 'Жолооч ирлээ'} back backFallback="/passenger/matches" />
        <CountdownTimer seconds={seconds} label={seconds > 0 ? 'Ирэх хугацаа' : 'Авах цэгт хүлээж байна'} />
        <View style={styles.map}>
          <GoogleRouteMap origin={pickupPlace?.location} destination={destinationPlace?.location} routeCoordinates={routeDetails?.coordinates} encodedPolyline={routeDetails?.encodedPolyline} />
        </View>
        <DriverCard driver={driver} fareMnt={quote.farePerPassenger} distanceKm={quote.distanceKm} />

        <View style={styles.contactRow}>
          <AppButton title="Залгах" variant="secondary" style={styles.flex} onPress={() => { void showNotice('Демо дуудлага', `${driver.name} руу бодит утасны дуудлага хийхгүй.`); }} />
          <AppButton title="Мессеж" variant="secondary" style={styles.flex} onPress={() => { void showNotice('Демо мессеж', 'Бодит SMS илгээхгүй.'); }} />
        </View>

        <PinInput pin={demoRoute.ridePin} />
        <View style={styles.notice}>
          <AppText weight="800">Аюулгүй зорчих</AppText>
          <AppText size={12} tone="secondary">Машины дугаар {driver.plateNumber} болон жолоочийн нэрийг тулгаж шалгаарай. PIN-ээ зөвхөн машинд суухдаа хэлнэ.</AppText>
        </View>
        <AppButton title="Аялал дуусгах · Төлбөр" onPress={completeRide} />
        <View style={styles.contactRow}>
          <AppButton title="Аялал хуваалцах" variant="secondary" style={styles.flex} onPress={() => { void showNotice('Демо холбоос', 'Хугацаатай демо хуваалцах холбоос үүсгэлээ. Бодит мессеж илгээгдэхгүй.'); }} />
          <View style={styles.flex}><SOSButton /></View>
        </View>
        <AppButton title="Аялал цуцлах" variant="ghost" onPress={cancelRide} />
      </ScreenContainer>
      <BottomNav />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  map: { marginVertical: spacing.md },
  contactRow: { flexDirection: 'row', gap: spacing.sm, marginVertical: spacing.md },
  flex: { flex: 1 },
  notice: { backgroundColor: colors.warningSoft, borderRadius: radii.lg, padding: spacing.md, marginVertical: spacing.md },
});

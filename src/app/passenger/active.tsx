import { router } from 'expo-router';
import { Alert, StyleSheet, View } from 'react-native';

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
import { demoDrivers, demoRoute, selectedDemoDriver } from '@/features/demo/fixtures';
import { calculateDemoFare } from '@/features/demo/selectors';
import { useDemoStore } from '@/features/demo/store';
import { useCountdown } from '@/hooks/use-countdown';
import { colors, radii, spacing } from '@/theme/tokens';

export default function ActiveRideScreen() {
  const seconds = useCountdown(240);
  const selectedDriverId = useDemoStore((state) => state.selectedDriverId);
  const setBookingStatus = useDemoStore((state) => state.setBookingStatus);
  const pickupPlace = useDemoStore((state) => state.pickupPlace);
  const destinationPlace = useDemoStore((state) => state.destinationPlace);
  const routeDetails = useDemoStore((state) => state.routeDetails);
  const driver = demoDrivers.find((item) => item.id === selectedDriverId) ?? selectedDemoDriver;
  const fare = calculateDemoFare(routeDetails?.distanceKm, driver.additionalDetourKm);

  function completeRide() {
    setBookingStatus('COMPLETED');
    router.push('/payment/checkout');
  }

  return (
    <View style={styles.page}>
      <ScreenContainer>
        <ScreenHeader eyebrow="Идэвхтэй аялал" title="Жолооч ирж байна" back />
        <CountdownTimer seconds={seconds} label="Ирэх хугацаа" />
        <View style={styles.map}>
          <GoogleRouteMap origin={pickupPlace?.location} destination={destinationPlace?.location} routeCoordinates={routeDetails?.coordinates} encodedPolyline={routeDetails?.encodedPolyline} />
        </View>
        <DriverCard driver={driver} fareMnt={fare.farePerPassenger} distanceKm={routeDetails?.distanceKm} />

        <View style={styles.contactRow}>
          <AppButton title="Залгах" variant="secondary" style={styles.flex} onPress={() => Alert.alert('Демо дуудлага', 'Бодит утасны дуудлага хийхгүй.')} />
          <AppButton title="Мессеж" variant="secondary" style={styles.flex} onPress={() => Alert.alert('Демо мессеж', 'Бодит SMS илгээхгүй.')} />
        </View>

        <PinInput pin={demoRoute.ridePin} />
        <View style={styles.notice}>
          <AppText weight="800">Аюулгүй зорчих</AppText>
          <AppText size={12} tone="secondary">Машины улсын дугаар болон жолоочийн мэдээллийг тулгаж шалгаарай.</AppText>
        </View>
        <AppButton title="Аялал дуусгах · Төлбөр" onPress={completeRide} />
        <View style={styles.contactRow}>
          <AppButton title="Аялал хуваалцах" variant="secondary" style={styles.flex} onPress={() => Alert.alert('Демо холбоос', 'Хугацаатай демо хуваалцах холбоос үүсгэлээ.')} />
          <View style={styles.flex}><SOSButton /></View>
        </View>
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

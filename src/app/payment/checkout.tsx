import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { DemoQrCode } from '@/components/ui/DemoQrCode';
import { FareBreakdown } from '@/components/ui/FareBreakdown';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import type { DemoPaymentMethod } from '@/features/demo/fixtures';
import { findDemoDriver, quoteTrip } from '@/features/demo/selectors';
import { NothingToPay } from '@/components/payment/NothingToPay';
import { useAuthStore } from '@/features/auth/store';
import { useDemoStore } from '@/features/demo/store';
import { hasTripToPay } from '@/features/passenger/trip-to-pay';
import { confirmAction } from '@/features/ui/dialogs';
import { formatMnt } from '@/features/ui/format';
import { colors, radii, spacing } from '@/theme/tokens';

const methods: readonly { value: DemoPaymentMethod; title: string; description: string }[] = [
  { value: 'qpay', title: 'Демо QPay', description: 'QR кодоор симуляци хийх' },
  { value: 'cash', title: 'Бэлэн', description: 'Жолоочид өгсөн гэж тэмдэглэх' },
] as const;

export default function PaymentScreen() {
  const status = useAuthStore((state) => state.status);
  const selectedDriverId = useDemoStore((state) => state.selectedDriver?.id ?? null);
  if (!hasTripToPay(status, selectedDriverId)) return <NothingToPay title="Төлбөр" />;
  return <PaymentScreenContent />;
}

function PaymentScreenContent() {
  const method = useDemoStore((state) => state.paymentMethod);
  const selectedDriver = useDemoStore((state) => state.selectedDriver);
  const setPaymentMethod = useDemoStore((state) => state.setPaymentMethod);
  const completePayment = useDemoStore((state) => state.completePayment);
  const [paying, setPaying] = useState(false);
  const driver = selectedDriver ?? findDemoDriver(null);
  const settledFareMnt = useDemoStore((state) => state.settledFareMnt);
  // A live booking pays the fare the database settled at drop-off; the demo flow keeps its estimate.
  // The driver's shared distance is the part ridden (set by the matches screen).
  const estimate = quoteTrip(driver);
  const quote = settledFareMnt === null ? estimate : { ...estimate, farePerPassenger: settledFareMnt };

  async function confirm() {
    const confirmed = await confirmAction(
      method === 'qpay' ? 'Демо QPay' : 'Демо бэлэн төлбөр',
      `${formatMnt(quote.farePerPassenger)} төлсөн гэж симуляци хийнэ. Энэ нь бодит мөнгөн гүйлгээ биш.`,
    );
    if (!confirmed) return;
    setPaying(true);
    completePayment();
    router.replace('/payment/receipt');
  }

  return (
    <ScreenContainer>
      <ScreenHeader eyebrow="Аялал дууслаа" title="Төлбөр" back backFallback="/passenger/active" />
      <FareBreakdown
        rows={[
          { label: `Аялал · ${quote.distanceKm.toFixed(1)} км · ${quote.passengerCount} зорчигч`, value: formatMnt(quote.farePerPassenger), emphasized: true },
          { label: 'Үүнээс жолоочид (90%)', value: formatMnt(quote.driverSharePerPassenger) },
          { label: 'Үүнээс Замдаа үйлчилгээ (10%)', value: formatMnt(quote.platformFeePerPassenger) },
          { label: `Такси ≈ ${formatMnt(quote.taxiMnt)}-тай харьцуулахад хэмнэсэн`, value: formatMnt(quote.passengerSavings), positive: true },
        ]}
        totalLabel="Нийт төлөх"
        total={formatMnt(quote.farePerPassenger)}
      />
      <AppText size={11} tone="secondary" style={styles.note}>Зорчигчоос нэмэлт шимтгэл авахгүй. 10%-ийг жолоочийн хэсгээс суутгана.</AppText>

      <AppText style={styles.sectionTitle} weight="900">Төлбөрийн арга</AppText>
      <View style={styles.methods}>
        {methods.map((item) => {
          const selected = method === item.value;
          return (
            <Pressable key={item.value} accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={() => setPaymentMethod(item.value)} style={[styles.method, selected && styles.selected]}>
              <View style={[styles.radio, selected && styles.radioSelected]} />
              <View style={styles.grow}><AppText weight="800">{item.title}</AppText><AppText size={11} tone="secondary">{item.description}</AppText></View>
            </Pressable>
          );
        })}
      </View>
      {method === 'qpay' ? <View style={styles.qr}><DemoQrCode /></View> : (
        <View style={styles.cashNotice}><AppText weight="800">Бэлэн төлбөрийн демо</AppText><AppText size={12} tone="secondary">Жолооч баталгаажуулсны дараа төлөгдсөн гэж тэмдэглэгдэх ёстой.</AppText></View>
      )}
      <AppButton title={`${formatMnt(quote.farePerPassenger)} төлсөн гэж симуляци хийх`} loading={paying} onPress={confirm} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  note: { marginTop: spacing.sm },
  sectionTitle: { marginTop: spacing.xl, marginBottom: spacing.sm },
  methods: { gap: spacing.sm },
  method: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, backgroundColor: colors.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border },
  selected: { borderColor: colors.primary, backgroundColor: colors.mint },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.border },
  radioSelected: { borderWidth: 6, borderColor: colors.primary, backgroundColor: colors.surface },
  grow: { flex: 1 },
  qr: { alignItems: 'center', marginVertical: spacing.xl },
  cashNotice: { backgroundColor: colors.warningSoft, padding: spacing.lg, borderRadius: radii.lg, marginVertical: spacing.xl, gap: spacing.xs },
});

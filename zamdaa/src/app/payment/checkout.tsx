import { router } from 'expo-router';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { DemoQrCode } from '@/components/ui/DemoQrCode';
import { FareBreakdown } from '@/components/ui/FareBreakdown';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import type { DemoPaymentMethod } from '@/features/demo/fixtures';
import { calculateDemoFare } from '@/features/demo/selectors';
import { useDemoStore } from '@/features/demo/store';
import { colors, radii, spacing } from '@/theme/tokens';

const methods: readonly { value: DemoPaymentMethod; title: string; description: string }[] = [
  { value: 'qpay', title: 'Демо QPay', description: 'QR кодоор симуляци хийх' },
  { value: 'cash', title: 'Бэлэн', description: 'Жолоочид өгсөн гэж тэмдэглэх' },
] as const;

export default function PaymentScreen() {
  const method = useDemoStore((state) => state.paymentMethod);
  const routeDistanceKm = useDemoStore((state) => state.routeDetails?.distanceKm);
  const setPaymentMethod = useDemoStore((state) => state.setPaymentMethod);
  const completePayment = useDemoStore((state) => state.completePayment);
  const fare = calculateDemoFare(routeDistanceKm);

  function confirm() {
    Alert.alert(
      method === 'qpay' ? 'Демо QPay' : 'Демо бэлэн төлбөр',
      'Энэ нь бодит мөнгөн гүйлгээ биш. Амжилттай болсон гэж симуляци хийнэ.',
      [{ text: 'Цуцлах', style: 'cancel' }, { text: 'Баталгаажуулах', onPress: () => { completePayment(); router.replace('/payment/receipt'); } }],
    );
  }

  return (
    <ScreenContainer>
      <ScreenHeader eyebrow="Аялал дууслаа" title="Төлбөр" back />
      <FareBreakdown
        rows={[
          { label: 'Аяллын хөлс', value: `${(fare.farePerPassenger - fare.platformRevenue / 2).toLocaleString('mn-MN')}₮` },
          { label: 'Платформын шимтгэл', value: `${Math.round(fare.platformRevenue / 2).toLocaleString('mn-MN')}₮` },
          { label: 'Такситай харьцуулсан хэмнэлт', value: `${fare.passengerSavings.toLocaleString('mn-MN')}₮`, positive: true },
        ]}
        totalLabel="Нийт төлөх"
        total={`${fare.farePerPassenger.toLocaleString('mn-MN')}₮`}
      />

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
      <AppButton title={`${fare.farePerPassenger.toLocaleString('mn-MN')}₮ төлсөн гэж симуляци хийх`} onPress={confirm} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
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

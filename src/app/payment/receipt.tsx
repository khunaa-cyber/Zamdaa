import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { FareBreakdown } from '@/components/ui/FareBreakdown';
import { ImpactCard } from '@/components/ui/ImpactCard';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { impactOptions } from '@/features/demo/fixtures';
import { calculateTripImpactKg, findDemoDriver, quoteTrip } from '@/features/demo/selectors';
import { NothingToPay } from '@/components/payment/NothingToPay';
import { useAuthStore } from '@/features/auth/store';
import { useDemoStore } from '@/features/demo/store';
import { hasTripToPay } from '@/features/passenger/trip-to-pay';
import { finishFlow } from '@/features/ui/navigation';
import { formatMnt } from '@/features/ui/format';
import { colors, radii, spacing } from '@/theme/tokens';
import { AppIcon } from '@/components/ui/AppIcon';

export default function ReceiptScreen() {
  const status = useAuthStore((state) => state.status);
  const selectedDriverId = useDemoStore((state) => state.selectedDriver?.id ?? null);
  if (!hasTripToPay(status, selectedDriverId)) return <NothingToPay title="Баримт ба нөлөөлөл" />;
  return <ReceiptScreenContent />;
}

function ReceiptScreenContent() {
  const answer = useDemoStore((state) => state.impactAnswer);
  const selectedDriver = useDemoStore((state) => state.selectedDriver);
  const paymentMethod = useDemoStore((state) => state.paymentMethod);
  const setImpactAnswer = useDemoStore((state) => state.setImpactAnswer);
  const resetTrip = useDemoStore((state) => state.resetTrip);
  const [rating, setRating] = useState(0);
  const driver = selectedDriver ?? findDemoDriver(null);
  const settledFareMnt = useDemoStore((state) => state.settledFareMnt);
  // A live booking pays the fare the database settled at drop-off; the demo flow keeps its estimate.
  // The driver's shared distance is the part ridden (set by the matches screen).
  const estimate = quoteTrip(driver);
  const quote = settledFareMnt === null ? estimate : { ...estimate, farePerPassenger: settledFareMnt };
  const impact = answer ? calculateTripImpactKg(answer, quote.distanceKm, quote.detourKm) : 0;

  function finish() {
    resetTrip();
    finishFlow('/');
  }

  return (
    <ScreenContainer>
      <ScreenHeader title="Баримт ба нөлөөлөл" demo={false} />
      <View style={styles.success}>
        <View style={styles.check}><AppIcon name="check" size={24} color={colors.surface} /></View>
        <View><AppText size={19} weight="900">Төлбөр амжилттай</AppText><AppText size={12} tone="secondary">Демо гүйлгээ · {paymentMethod === 'qpay' ? 'QPay' : 'Бэлэн'} · {driver.name}</AppText></View>
      </View>
      <FareBreakdown
        rows={[
          { label: `Аяллын төлбөр · ${quote.distanceKm.toFixed(1)} км`, value: formatMnt(quote.farePerPassenger) },
          { label: `${driver.name}-д (90%)`, value: formatMnt(quote.driverSharePerPassenger) },
          { label: 'Таксинаас хэмнэсэн', value: formatMnt(quote.passengerSavings), positive: true },
        ]}
        totalLabel="Төлсөн"
        total={formatMnt(quote.farePerPassenger)}
      />

      <AppText style={styles.ratingTitle} weight="900">{driver.name}-г үнэлэх</AppText>
      <View style={styles.rating}>
        {[1, 2, 3, 4, 5].map((star) => (
          <Pressable key={star} accessibilityRole="button" accessibilityLabel={`${star} од`} accessibilityState={{ selected: star <= rating }} onPress={() => setRating(star)} style={styles.star}>
            <AppIcon name={star <= rating ? 'star' : 'starEmpty'} size={34} color={star <= rating ? colors.accent : colors.controlLine} />
          </Pressable>
        ))}
        {rating ? <AppText size={12} tone="secondary" style={styles.ratingLabel}>{rating}/5 · баярлалаа!</AppText> : null}
      </View>

      <AppText style={styles.question} size={17} weight="900">Замдаа байгаагүй бол та юугаар зорчих байсан бэ?</AppText>
      <AppText size={12} weight="700" tone="secondary">Заавал биш · хариулахгүйгээр дуусгаж болно</AppText>
      <AppText size={12} tone="secondary">Хариултаар CO₂-ийг шударгаар тооцно: такси/машиныг орлосон үед л хэмнэлт, тойруу замыг хасна.</AppText>
      <View style={styles.options}>
        {impactOptions.map((option) => {
          const selected = answer === option.value;
          return <Pressable key={option.value} accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={() => setImpactAnswer(option.value)} style={[styles.option, selected && styles.selected]}><AppText weight="800" tone={selected ? 'inverse' : 'primary'}>{option.label}</AppText></Pressable>;
        })}
      </View>
      {answer ? <ImpactCard valueKg={impact} /> : <View style={styles.placeholder}><AppText size={12} tone="secondary">Хариултаа сонгосны дараа тооцоолсон CO₂ нөлөө харагдана.</AppText></View>}
      <AppButton title="Дуусгах" onPress={finish} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  success: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.mint, padding: spacing.lg, borderRadius: radii.lg, marginBottom: spacing.md },
  check: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 23, backgroundColor: colors.primary },
  question: { marginTop: spacing.xl },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginVertical: spacing.md },
  option: { minHeight: 42, justifyContent: 'center', paddingHorizontal: spacing.lg, borderRadius: radii.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  selected: { backgroundColor: colors.primaryDark, borderColor: colors.primaryDark },
  placeholder: { minHeight: 90, justifyContent: 'center', padding: spacing.lg, borderRadius: radii.lg, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border, marginBottom: spacing.md },
  ratingTitle: { marginTop: spacing.xl },
  rating: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: spacing.xs },
  star: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  ratingLabel: { marginLeft: spacing.sm },
});

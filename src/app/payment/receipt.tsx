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
import { useDemoStore } from '@/features/demo/store';
import { finishFlow } from '@/features/ui/navigation';
import { colors, radii, spacing } from '@/theme/tokens';
import { AppIcon } from '@/components/ui/AppIcon';

const mnt = (value: number) => `${value.toLocaleString('mn-MN')}₮`;

export default function ReceiptScreen() {
  const answer = useDemoStore((state) => state.impactAnswer);
  const routeDistanceKm = useDemoStore((state) => state.routeDetails?.distanceKm);
  const selectedDriver = useDemoStore((state) => state.selectedDriver);
  const paymentMethod = useDemoStore((state) => state.paymentMethod);
  const setImpactAnswer = useDemoStore((state) => state.setImpactAnswer);
  const resetTrip = useDemoStore((state) => state.resetTrip);
  const [rating, setRating] = useState(0);
  const driver = selectedDriver ?? findDemoDriver(null);
  const settledFareMnt = useDemoStore((state) => state.settledFareMnt);
  // A live booking pays the fare the database settled at drop-off; the demo flow keeps its estimate.
  const estimate = quoteTrip(driver, routeDistanceKm);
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
          { label: `Аяллын төлбөр · ${quote.distanceKm.toFixed(1)} км`, value: mnt(quote.farePerPassenger) },
          { label: `${driver.name}-д (90%)`, value: mnt(quote.driverSharePerPassenger) },
          { label: 'Таксинаас хэмнэсэн', value: mnt(quote.passengerSavings), positive: true },
        ]}
        totalLabel="Төлсөн"
        total={mnt(quote.farePerPassenger)}
      />

      <AppText style={styles.question} size={17} weight="900">Замдаа байгаагүй бол та юугаар зорчих байсан бэ?</AppText>
      <AppText size={12} tone="secondary">Хариултаар CO₂-ийг шударгаар тооцно: такси/машиныг орлосон үед л хэмнэлт, тойруу замыг хасна.</AppText>
      <View style={styles.options}>
        {impactOptions.map((option) => {
          const selected = answer === option.value;
          return <Pressable key={option.value} accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={() => setImpactAnswer(option.value)} style={[styles.option, selected && styles.selected]}><AppText weight="800" tone={selected ? 'inverse' : 'primary'}>{option.label}</AppText></Pressable>;
        })}
      </View>
      {answer ? <ImpactCard valueKg={impact} /> : <View style={styles.placeholder}><AppText size={12} tone="secondary">Хариултаа сонгосны дараа тооцоолсон CO₂ нөлөө харагдана.</AppText></View>}

      <AppText style={styles.ratingTitle} weight="900">{driver.name}-г үнэлэх</AppText>
      <View style={styles.rating}>
        {[1, 2, 3, 4, 5].map((star) => (
          <Pressable key={star} accessibilityRole="button" accessibilityLabel={`${star} од`} accessibilityState={{ selected: star <= rating }} hitSlop={8} onPress={() => setRating(star)}>
            <AppIcon name="star" size={30} color={star <= rating ? colors.accent : colors.border} />
          </Pressable>
        ))}
        {rating ? <AppText size={12} tone="secondary" style={styles.ratingLabel}>{rating}/5 · баярлалаа!</AppText> : null}
      </View>
      <AppButton title={answer ? 'Дуусгах' : 'Асуултад хариулаад дуусгана уу'} disabled={!answer} onPress={finish} />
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
  placeholder: { minHeight: 90, justifyContent: 'center', padding: spacing.lg, borderRadius: radii.lg, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border },
  ratingTitle: { marginTop: spacing.xl },
  rating: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginVertical: spacing.md },
  ratingLabel: { marginLeft: spacing.sm },
});

import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { FareBreakdown } from '@/components/ui/FareBreakdown';
import { ImpactCard } from '@/components/ui/ImpactCard';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { demoImpactByAnswer, impactOptions } from '@/features/demo/fixtures';
import { calculateDemoFare } from '@/features/demo/selectors';
import { useDemoStore } from '@/features/demo/store';
import { colors, radii, spacing } from '@/theme/tokens';

export default function ReceiptScreen() {
  const answer = useDemoStore((state) => state.impactAnswer);
  const routeDistanceKm = useDemoStore((state) => state.routeDetails?.distanceKm);
  const setImpactAnswer = useDemoStore((state) => state.setImpactAnswer);
  const impact = answer ? demoImpactByAnswer[answer] : 0;
  const fare = calculateDemoFare(routeDistanceKm);

  return (
    <ScreenContainer>
      <ScreenHeader title="Баримт ба нөлөөлөл" demo={false} />
      <View style={styles.success}>
        <View style={styles.check}><AppText tone="inverse" size={24} weight="900">✓</AppText></View>
        <View><AppText size={19} weight="900">Төлбөр амжилттай</AppText><AppText size={12} tone="secondary">Демо гүйлгээ · ZM-2026-1125</AppText></View>
      </View>
      <FareBreakdown rows={[{ label: 'Аяллын төлбөр', value: `${fare.farePerPassenger.toLocaleString('mn-MN')}₮` }, { label: 'Таксинаас хэмнэсэн', value: `${fare.passengerSavings.toLocaleString('mn-MN')}₮`, positive: true }]} totalLabel="Төлсөн" total={`${fare.farePerPassenger.toLocaleString('mn-MN')}₮`} />

      <AppText style={styles.question} size={17} weight="900">Замдаа байгаагүй бол та юугаар зорчих байсан бэ?</AppText>
      <AppText size={12} tone="secondary">Таны хариултаар байгаль орчны тооцоог шинэчилнэ.</AppText>
      <View style={styles.options}>
        {impactOptions.map((option) => {
          const selected = answer === option.value;
          return <Pressable key={option.value} accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={() => setImpactAnswer(option.value)} style={[styles.option, selected && styles.selected]}><AppText weight="800" tone={selected ? 'inverse' : 'primary'}>{option.label}</AppText></Pressable>;
        })}
      </View>
      {answer ? <ImpactCard valueKg={impact} /> : <View style={styles.placeholder}><AppText size={12} tone="secondary">Хариултаа сонгосны дараа тооцоолсон CO₂ нөлөө харагдана.</AppText></View>}

      <AppText style={styles.ratingTitle} weight="900">Жолоочийг үнэлэх</AppText>
      <View style={styles.rating}>{[1, 2, 3, 4, 5].map((star) => <Pressable key={star} accessibilityLabel={`${star} од`} hitSlop={8}><AppText size={28} style={styles.star}>★</AppText></Pressable>)}</View>
      <AppButton title="Дуусгах" disabled={!answer} onPress={() => router.replace('/')} />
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
  rating: { flexDirection: 'row', gap: spacing.sm, marginVertical: spacing.md },
  star: { color: colors.accent },
});

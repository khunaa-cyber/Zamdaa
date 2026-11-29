import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { BottomNav } from '@/components/ui/BottomNav';
import { ImpactCard } from '@/components/ui/ImpactCard';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { driverEarnings } from '@/features/demo/fixtures';
import { colors, radii, spacing } from '@/theme/tokens';

const dayLabels = ['Да', 'Мя', 'Лх', 'Пү', 'Ба', 'Бя', 'Ня'] as const;

export default function EarningsScreen() {
  const maximum = Math.max(...driverEarnings.dailyMnt);
  return (
    <View style={styles.page}>
      <ScreenContainer>
        <ScreenHeader eyebrow="Жолоочийн горим" title="Орлого" />
        <View style={styles.hero}>
          <AppText tone="inverse" size={12}>Энэ долоо хоног</AppText>
          <AppText tone="inverse" size={34} weight="900">{driverEarnings.weeklyMnt.toLocaleString('mn-MN')}₮</AppText>
          <View style={styles.recovery}><View style={[styles.recoveryFill, { width: `${driverEarnings.expenseRecoveryPercent}%` }]} /></View>
          <AppText tone="inverse" size={11}>Тээврийн зардлын {driverEarnings.expenseRecoveryPercent}%-ийг нөхөв</AppText>
        </View>
        <View style={styles.chartCard}>
          <AppText weight="900">Өдрийн орлого</AppText>
          <View style={styles.chart}>
            {driverEarnings.dailyMnt.map((value, index) => (
              <View key={dayLabels[index]} style={styles.barColumn}>
                <View style={[styles.bar, { height: 26 + (value / maximum) * 74 }]} />
                <AppText size={10} tone="secondary">{dayLabels[index]}</AppText>
              </View>
            ))}
          </View>
        </View>
        <View style={styles.metrics}>
          <View style={styles.metric}><AppText size={22} weight="900">{driverEarnings.completedRides}</AppText><AppText size={11} tone="secondary">Дууссан аялал</AppText></View>
          <View style={styles.metric}><AppText size={22} weight="900">{driverEarnings.fuelContributionMnt.toLocaleString('mn-MN')}₮</AppText><AppText size={11} tone="secondary">Шатахууны хувь нэмэр</AppText></View>
        </View>
        <View style={styles.refund}><AppText weight="800">Буцаалтын бүртгэл</AppText><AppText weight="900">{driverEarnings.refundMnt.toLocaleString('mn-MN')}₮</AppText></View>
        <ImpactCard compact valueKg={driverEarnings.estimatedCo2Kg} />
        <View style={styles.action}><AppButton title="Дахин маршрут нийтлэх" onPress={() => router.replace('/driver/publish')} /></View>
        <AppText size={11} tone="secondary" style={styles.center}>Бүх дүн синтетик демо өгөгдөл.</AppText>
      </ScreenContainer>
      <BottomNav />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  hero: { backgroundColor: colors.primaryDark, borderRadius: radii.xl, padding: spacing.xl, gap: spacing.xs },
  recovery: { height: 8, borderRadius: 4, backgroundColor: colors.overlay, overflow: 'hidden', marginTop: spacing.sm },
  recoveryFill: { height: '100%', borderRadius: 4, backgroundColor: colors.accent },
  chartCard: { backgroundColor: colors.surface, borderRadius: radii.lg, padding: spacing.lg, marginTop: spacing.md },
  chart: { height: 140, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingTop: spacing.md },
  barColumn: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: spacing.xs },
  bar: { width: 20, borderRadius: 6, backgroundColor: colors.primary },
  metrics: { flexDirection: 'row', gap: spacing.sm, marginVertical: spacing.md },
  metric: { flex: 1, backgroundColor: colors.surface, borderRadius: radii.lg, padding: spacing.lg },
  refund: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: colors.surface, borderRadius: radii.lg, padding: spacing.lg, marginBottom: spacing.md },
  action: { marginTop: spacing.md },
  center: { textAlign: 'center', marginTop: spacing.sm },
});

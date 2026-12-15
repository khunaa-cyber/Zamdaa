import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { BottomNav } from '@/components/ui/BottomNav';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { approveCurrentDriver } from '@/features/demo/driver-approval';
import { demoVerificationSteps } from '@/features/demo/fixtures';
import { useDemoStore } from '@/features/demo/store';
import { goBack } from '@/features/ui/navigation';
import { colors, radii, spacing } from '@/theme/tokens';

export default function DriverOnboardingScreen() {
  const [step, setStep] = useState(0);
  const setRole = useDemoStore((state) => state.setRole);
  const item = demoVerificationSteps[step];
  const lastStep = step === demoVerificationSteps.length - 1;

  function next() {
    if (lastStep) {
      approveCurrentDriver();
      setRole('driver');
      router.replace('/driver');
      return;
    }
    setStep((value) => value + 1);
  }

  // Back steps through the checklist first, then leaves driver mode.
  function back() {
    if (step > 0) {
      setStep((value) => value - 1);
      return;
    }
    setRole('passenger');
    goBack('/');
  }

  return (
    <View style={styles.page}>
      <ScreenContainer>
        <ScreenHeader eyebrow="Жолооч болох" title="Демо баталгаажуулалт" back onBack={back} />
        <View style={styles.notice}>
          <AppText weight="900">Бодит мэдээлэл бүү оруулаарай</AppText>
          <AppText size={12} tone="secondary">Энэ MVP нь зөвхөн синтетик демо баримт ашиглана.</AppText>
        </View>
        <View style={styles.progress}>
          {demoVerificationSteps.map((verification, index) => <View key={verification.id} style={[styles.progressItem, index <= step && styles.progressActive]} />)}
        </View>
        <AppText size={12} tone="secondary">Алхам {step + 1} / {demoVerificationSteps.length}</AppText>
        <View style={styles.card}>
          <View style={styles.document}><AppText size={42}>▧</AppText><AppText size={11} tone="secondary">ДЕМО БАРИМТ</AppText></View>
          <AppText size={21} weight="900">{item.title}</AppText>
          <AppText tone="secondary" style={styles.center}>{item.description}</AppText>
          <View style={styles.checkRow}><View style={styles.check}><AppText tone="inverse" weight="900">✓</AppText></View><AppText size={12}>Демо баримт бэлэн</AppText></View>
        </View>
        <AppButton title={lastStep ? 'Демо зөвшөөрөл авах' : 'Баталгаажуулаад үргэлжлүүлэх'} onPress={next} />
        {step > 0 ? <AppButton title="Өмнөх алхам" variant="ghost" onPress={() => setStep((value) => value - 1)} /> : null}
        <AppButton title="Дараа нь · Зорчигч руу буцах" variant="ghost" onPress={() => { setRole('passenger'); router.replace('/'); }} />
      </ScreenContainer>
      <BottomNav />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  notice: { backgroundColor: colors.warningSoft, borderRadius: radii.lg, padding: spacing.md, gap: spacing.xs },
  progress: { flexDirection: 'row', gap: spacing.xs, marginVertical: spacing.lg },
  progressItem: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.border },
  progressActive: { backgroundColor: colors.primary },
  card: { alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderRadius: radii.xl, padding: spacing.xl, marginVertical: spacing.md, borderWidth: 1, borderColor: colors.border },
  document: { width: 150, height: 112, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.mint, borderRadius: radii.lg, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.primary },
  center: { textAlign: 'center' },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  check: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
});

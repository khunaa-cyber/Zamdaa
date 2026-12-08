import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { BottomNav } from '@/components/ui/BottomNav';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { demoPassenger } from '@/features/demo/fixtures';
import { useDemoStore } from '@/features/demo/store';
import { useSessionStore } from '@/features/auth/session-store';
import { useDriverStore } from '@/features/driver/store';
import { colors, radii, spacing } from '@/theme/tokens';

export default function ProfileScreen() {
  const role = useDemoStore((state) => state.role);
  const driverApproved = useDemoStore((state) => state.driverApproved);
  const setRole = useDemoStore((state) => state.setRole);
  const resetDemo = useDemoStore((state) => state.resetDemo);

  function openPassenger() { setRole('passenger'); router.replace('/'); }
  function openDriver() { setRole('driver'); router.replace(driverApproved ? '/driver' : '/driver/onboarding'); }

  return (
    <View style={styles.page}>
      <ScreenContainer>
        <ScreenHeader title="Миний профайл" back={role === 'driver' && driverApproved} backFallback="/driver" />
        <View style={styles.profile}>
          <View style={styles.avatar}><AppText size={28} weight="900">{demoPassenger.name.slice(0, 1)}</AppText></View>
          <AppText size={22} weight="900">{demoPassenger.name}</AppText>
          <AppText tone="secondary">★ {demoPassenger.rating} · {demoPassenger.completedTrips} аялал</AppText>
        </View>
        <View style={styles.card}>
          <AppText weight="900">Ашиглах горим</AppText>
          <AppText size={12} tone="secondary">Демо дүр солиход бодит бүртгэл, баталгаажуулалт үүсэхгүй.</AppText>
          <View style={styles.roleRow}>
            <AppButton title="Зорчигч" variant={role === 'passenger' ? 'primary' : 'secondary'} style={styles.flex} onPress={openPassenger} />
            <AppButton title="Жолооч" variant={role === 'driver' ? 'primary' : 'secondary'} style={styles.flex} onPress={openDriver} />
          </View>
          <View style={styles.status}><AppText size={12} tone="secondary">Жолоочийн төлөв</AppText><AppText size={12} weight="900" style={driverApproved ? styles.green : undefined}>{driverApproved ? 'Демо зөвшөөрөгдсөн' : 'Баталгаажуулаагүй'}</AppText></View>
        </View>
        <View style={styles.card}>
          <AppText weight="900">Демо горимын тухай</AppText>
          <AppText size={12} tone="secondary">Өгөгдөл зөвхөн энэ апп нээлттэй байх хугацаанд хадгалагдана. Supabase, QPay, SMS, SOS болон төрийн KYC үйлчилгээтэй холбогдоогүй.</AppText>
        </View>
        <AppButton title="Демо төлөвийг шинэчлэх" variant="secondary" onPress={() => { resetDemo(); useDriverStore.getState().reset(); void useSessionStore.getState().signOut(); router.replace('/'); }} />
      </ScreenContainer>
      <BottomNav />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  profile: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xl },
  avatar: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.mint },
  card: { backgroundColor: colors.surface, borderRadius: radii.lg, padding: spacing.lg, gap: spacing.sm, marginBottom: spacing.md },
  roleRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  flex: { flex: 1 },
  status: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  green: { color: colors.primary },
});

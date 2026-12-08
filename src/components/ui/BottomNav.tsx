import { router, usePathname } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDemoStore } from '@/features/demo/store';
import { colors, spacing } from '@/theme/tokens';

export function BottomNav() {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const role = useDemoStore((state) => state.role);
  const setRole = useDemoStore((state) => state.setRole);
  const driverApproved = useDemoStore((state) => state.driverApproved);
  const passenger = role === 'passenger';
  const items = [
    { label: 'Нүүр', icon: '⌂', active: pathname === '/', onPress: () => { setRole('passenger'); router.replace('/'); } },
    { label: passenger ? 'Жолооч' : 'Зорчигч', icon: '◈', active: pathname.startsWith('/driver'), onPress: () => { setRole(passenger ? 'driver' : 'passenger'); router.replace(passenger ? (driverApproved ? '/driver/publish' : '/driver/onboarding') : '/'); } },
    { label: 'Профайл', icon: '●', active: pathname.startsWith('/profile'), onPress: () => router.push('/profile') },
  ] as const;
  return (
    <View style={[styles.nav, { paddingBottom: Math.max(insets.bottom, spacing.sm), height: 64 + Math.max(insets.bottom, spacing.sm) }]}>
      {items.map((item) => (
        <Pressable key={item.label} accessibilityRole="button" accessibilityLabel={item.label} style={styles.item} onPress={item.onPress}>
          <View style={[styles.iconWrap, item.active && styles.iconWrapActive]}><Text style={[styles.icon, item.active && styles.active]}>{item.icon}</Text></View>
          <Text style={[styles.label, item.active && styles.activeLabel]}>{item.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}
const styles = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  item: { flex: 1, alignItems: 'center', gap: 1, minHeight: 48 },
  iconWrap: { minWidth: 48, height: 26, alignItems: 'center', justifyContent: 'center', borderRadius: 13 },
  iconWrapActive: { backgroundColor: colors.mint },
  icon: { color: colors.textSecondary, fontSize: 18, fontWeight: '900' },
  active: { color: colors.primary },
  label: { color: colors.textSecondary, fontSize: 10, fontWeight: '700' },
  activeLabel: { color: colors.primaryDark, fontWeight: '900' },
});

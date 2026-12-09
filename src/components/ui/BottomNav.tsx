import { router, usePathname, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDemoStore } from '@/features/demo/store';
import { useDriverStore } from '@/features/driver/store';
import { colors, driverColors, spacing } from '@/theme/tokens';

type NavItem = { label: string; icon: string; href: Href; active: boolean; badge?: number; onPress?: () => void };

/**
 * Passenger mode: Зорчигч · Жолооч · Профайл.
 * Approved driver mode: Нүүр · Хүсэлт · Аялал · Орлого (profile — from the driver home header).
 */
export function BottomNav() {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const role = useDemoStore((state) => state.role);
  const setRole = useDemoStore((state) => state.setRole);
  const driverApproved = useDemoStore((state) => state.driverApproved);
  const pendingRequests = useDriverStore((state) => (state.online ? state.requests.filter((request) => request.status === 'pending').length : 0));
  const tripActive = useDriverStore((state) => state.trip !== null);

  const driverTabs = role === 'driver' && driverApproved;
  const inDriver = pathname.startsWith('/driver');
  const inProfile = pathname.startsWith('/profile');

  const items: NavItem[] = driverTabs
    ? [
        { label: 'Нүүр', icon: '⌂', href: '/driver', active: pathname === '/driver' || pathname === '/driver/publish' },
        { label: 'Хүсэлт', icon: '✉', href: '/driver/requests', active: pathname === '/driver/requests', badge: pendingRequests },
        { label: 'Аялал', icon: '➤', href: '/driver/trip', active: pathname === '/driver/trip', badge: tripActive ? -1 : 0 },
        { label: 'Орлого', icon: '₮', href: '/driver/earnings', active: pathname === '/driver/earnings' },
      ]
    : [
        { label: 'Зорчигч', icon: '⌂', href: '/', active: !inDriver && !inProfile, onPress: () => setRole('passenger') },
        { label: 'Жолооч', icon: '◈', href: driverApproved ? '/driver' : '/driver/onboarding', active: inDriver, onPress: () => setRole('driver') },
        { label: 'Профайл', icon: '●', href: '/profile', active: inProfile },
      ];

  return (
    <View style={[styles.nav, { paddingBottom: Math.max(insets.bottom, spacing.sm), height: 64 + Math.max(insets.bottom, spacing.sm) }]}>
      {items.map((item) => (
        <Pressable
          key={item.label}
          accessibilityRole="tab"
          accessibilityState={{ selected: item.active }}
          accessibilityLabel={item.badge && item.badge > 0 ? `${item.label}, ${item.badge} шинэ` : item.label}
          style={styles.item}
          onPress={() => {
            item.onPress?.();
            if (!item.active) router.replace(item.href);
          }}>
          <View style={[styles.iconWrap, item.active && (driverTabs ? styles.iconWrapDriver : styles.iconWrapActive)]}>
            <Text style={[styles.icon, item.active && (driverTabs ? styles.activeDriver : styles.active)]}>{item.icon}</Text>
            {item.badge && item.badge > 0 ? <View style={styles.badge}><Text style={styles.badgeText}>{item.badge}</Text></View> : null}
            {item.badge === -1 ? <View style={styles.dot} /> : null}
          </View>
          <Text style={[styles.label, item.active && (driverTabs ? styles.activeLabelDriver : styles.activeLabel)]}>{item.label}</Text>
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
  iconWrapDriver: { backgroundColor: driverColors.lime },
  activeDriver: { color: driverColors.ink },
  activeLabelDriver: { color: driverColors.ink, fontWeight: '900' },
  badge: { position: 'absolute', top: -4, right: 2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.danger },
  badgeText: { color: colors.surface, fontSize: 10, fontWeight: '900' },
  dot: { position: 'absolute', top: 0, right: 8, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
});

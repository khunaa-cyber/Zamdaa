import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { colors, radii, spacing } from '@/theme/tokens';
import { AppIcon } from '@/components/ui/AppIcon';

type Props = {
  eyebrow: string;
  name: string;
  initials: string;
  subtitle: string;
  rating: number;
  verified: boolean;
  onEdit: () => void;
};

export function ProfileHero({ eyebrow, name, initials, subtitle, rating, verified, onEdit }: Props) {
  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.eyebrow}>
          <View style={styles.eyebrowDot} />
          <AppText size={11} weight="900" style={styles.eyebrowText}>{eyebrow}</AppText>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Профайл засах" hitSlop={8} onPress={onEdit} style={({ pressed }) => [styles.edit, pressed && styles.pressed]}>
          <AppText size={12} weight="900" style={styles.editText}>Засах</AppText>
        </Pressable>
      </View>
      <View style={styles.identity}>
        <View style={styles.avatar}>
          <AppText size={30} weight="900" style={styles.avatarText}>{initials}</AppText>
        </View>
        <View style={styles.flex}>
          <AppText size={24} weight="900" tone="inverse" numberOfLines={1}>{name}</AppText>
          <AppText size={13} style={styles.muted}>{subtitle}</AppText>
          <View style={styles.badges}>
            <View style={styles.badge}><AppIcon name="star" size={12} color={colors.highlight} /><AppText size={12} weight="900" style={styles.badgeHighlight}>{rating.toFixed(1)}</AppText></View>
            <View style={[styles.badge, verified ? styles.badgeVerified : null]}>
              {verified ? <AppIcon name="check" size={12} color={colors.primary} /> : null}
              <AppText size={12} weight="800" style={verified ? styles.badgeVerifiedText : styles.muted}>{verified ? 'Баталгаажсан' : 'Баталгаажаагүй'}</AppText>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.primaryDark, borderRadius: radii.xl, padding: spacing.xl, gap: spacing.xl, marginBottom: spacing.md },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(214, 245, 91, 0.12)', borderRadius: radii.pill, paddingHorizontal: spacing.md, paddingVertical: 6 },
  eyebrowDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.highlight },
  eyebrowText: { color: colors.highlight, letterSpacing: 1 },
  edit: { minHeight: 44, minWidth: 64, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill, backgroundColor: colors.highlight, paddingHorizontal: spacing.lg },
  editText: { color: colors.primaryDark },
  pressed: { opacity: 0.8 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  avatar: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.highlight },
  avatarText: { color: colors.primaryDark },
  flex: { flex: 1, gap: 2 },
  muted: { color: colors.textOnDarkMuted },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: radii.pill, paddingHorizontal: spacing.sm, paddingVertical: 3, backgroundColor: 'rgba(255, 255, 255, 0.08)' },
  badgeHighlight: { color: colors.highlight },
  badgeVerified: { backgroundColor: colors.mint },
  badgeVerifiedText: { color: colors.primary },
});

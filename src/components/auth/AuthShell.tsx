import { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { colors, radii, shadows, spacing } from '@/theme/tokens';

type Props = {
  eyebrow: string;
  title: string;
  highlight: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
};

export function AuthShell({ eyebrow, title, highlight, subtitle, children, footer }: Props) {
  return (
    <ScreenContainer bottomInset={false}>
      <View style={styles.hero}>
        <View style={styles.eyebrow}>
          <View style={styles.dot} />
          <AppText size={11} weight="900" style={styles.eyebrowText}>{eyebrow}</AppText>
        </View>
        <AppText size={28} weight="900" tone="inverse">{title}</AppText>
        <AppText size={28} weight="900" style={styles.highlight}>{highlight}</AppText>
        <AppText size={13} style={styles.subtitle}>{subtitle}</AppText>
      </View>
      <View style={styles.card}>{children}</View>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </ScreenContainer>
  );
}

export function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={label} hitSlop={8} onPress={onPress} style={styles.link}>
      <AppText weight="900" style={styles.linkText}>{label}</AppText>
    </Pressable>
  );
}

export function FormMessage({ message, tone }: { message: string; tone: 'error' | 'info' }) {
  return (
    <View style={[styles.message, tone === 'error' ? styles.messageError : styles.messageInfo]} accessibilityLiveRegion="polite">
      <AppText size={12} weight="700" style={tone === 'error' ? styles.messageErrorText : undefined}>{message}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.primaryDark, borderRadius: radii.xl, padding: spacing.xl, gap: 2, marginTop: spacing.lg, marginBottom: spacing.md },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: 'rgba(214, 245, 91, 0.12)', borderRadius: radii.pill, paddingHorizontal: spacing.md, paddingVertical: 6, marginBottom: spacing.md },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.highlight },
  eyebrowText: { color: colors.highlight, letterSpacing: 1 },
  highlight: { color: colors.highlight },
  subtitle: { color: colors.textOnDarkMuted, marginTop: spacing.sm },
  card: { backgroundColor: colors.surface, borderRadius: radii.lg, padding: spacing.lg, gap: spacing.md, marginBottom: spacing.md, ...shadows.card },
  footer: { alignItems: 'center', gap: spacing.sm },
  link: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.sm },
  linkText: { color: colors.primary },
  message: { borderRadius: radii.md, padding: spacing.md },
  messageError: { backgroundColor: colors.dangerSoft },
  messageErrorText: { color: colors.danger },
  messageInfo: { backgroundColor: colors.mint },
});

import { ActivityIndicator, Pressable, StyleProp, StyleSheet, Text, ViewStyle } from 'react-native';
import { colors, radii, spacing } from '@/theme/tokens';

type Props = {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'dark' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

export function AppButton({ title, onPress, variant = 'primary', disabled, loading, accessibilityLabel, style }: Props) {
  const isDisabled = disabled || loading;
  const greyed = disabled && !loading;
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [styles.base, styles[variant], pressed && styles.pressed, greyed && styles.disabled, style]}>
      {loading ? (
        <ActivityIndicator color={variant === 'secondary' || variant === 'ghost' ? colors.primaryDark : colors.surface} />
      ) : (
        <Text style={[styles.text, (variant === 'secondary' || variant === 'ghost') && styles.secondaryText, greyed && styles.disabledText]}>{title}</Text>
      )}
    </Pressable>
  );
}
const styles = StyleSheet.create({
  base: { minHeight: 52, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xl },
  primary: { backgroundColor: colors.primary },
  secondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  danger: { backgroundColor: colors.danger },
  dark: { backgroundColor: colors.primaryDark },
  ghost: { backgroundColor: colors.transparent },
  text: { color: colors.surface, fontSize: 15, fontWeight: '800' },
  secondaryText: { color: colors.textPrimary },
  pressed: { opacity: 0.8, transform: [{ scale: 0.99 }] },
  disabled: { backgroundColor: colors.disabled, borderColor: colors.disabled },
  disabledText: { color: colors.disabledText },
});

import { StyleSheet, TextInput, TextInputProps, View } from 'react-native';

import { colors, radii, spacing } from '@/theme/tokens';
import { AppText } from './AppText';

type Props = TextInputProps & {
  label?: string;
  error?: string;
  leadingColor?: string;
};

export function AppInput({ label, error, leadingColor, style, ...props }: Props) {
  return (
    <View style={styles.wrapper}>
      {label ? <AppText size={12} tone="secondary" weight="700">{label}</AppText> : null}
      <View style={[styles.field, error ? styles.fieldError : null]}>
        {leadingColor ? <View style={[styles.dot, { backgroundColor: leadingColor }]} /> : null}
        <TextInput
          // Screen readers (and tests) find the field by its visible label.
          accessibilityLabel={label}
          placeholderTextColor={colors.textSecondary}
          style={[styles.input, style]}
          {...props}
        />
      </View>
      {error ? <AppText size={11} style={styles.error}>{error}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: spacing.xs },
  field: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
  },
  fieldError: { borderColor: colors.danger },
  dot: { width: 10, height: 10, borderRadius: 5, marginRight: spacing.md },
  input: { flex: 1, color: colors.textPrimary, fontSize: 14, fontWeight: '700', paddingVertical: spacing.md },
  error: { color: colors.danger },
});

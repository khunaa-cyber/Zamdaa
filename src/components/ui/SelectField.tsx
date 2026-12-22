import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { colors, radii, spacing } from '@/theme/tokens';
import { AppIcon } from './AppIcon';
import { AppText } from './AppText';

export type SelectOption<T extends string | number> = { value: T; label: string };

type Props<T extends string | number> = {
  label: string;
  value: T | null;
  options: readonly SelectOption<T>[];
  placeholder?: string;
  error?: string;
  disabled?: boolean;
  onChange: (value: T) => void;
};

/** A dropdown that opens a list in a card; works the same on phones and the web. */
export function SelectField<T extends string | number>({ label, value, options, placeholder = 'Сонгох', error, disabled = false, onChange }: Props<T>) {
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);

  return (
    <View style={styles.wrapper}>
      <AppText size={12} tone="secondary" weight="700">{label}</AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected?.label ?? placeholder}`}
        accessibilityState={{ disabled, expanded: open }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.field, error ? styles.fieldError : null, disabled && styles.disabled, pressed && styles.pressed]}>
        <AppText size={14} weight="700" tone={selected ? 'primary' : 'secondary'} style={styles.grow}>{selected?.label ?? placeholder}</AppText>
        <AppIcon name="forward" size={16} color={colors.textSecondary} />
      </Pressable>
      {error ? <AppText size={11} style={styles.error}>{error}</AppText> : null}

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)} statusBarTranslucent>
        <Pressable accessibilityLabel="Хаах" style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.card} accessibilityViewIsModal onPress={() => undefined}>
            <View style={styles.header}>
              <AppText size={18} weight="800" accessibilityRole="header" style={styles.grow}>{label}</AppText>
              <Pressable accessibilityRole="button" accessibilityLabel="Хаах" onPress={() => setOpen(false)} style={styles.close}>
                <AppIcon name="close" size={20} />
              </Pressable>
            </View>
            <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
              {options.map((option) => {
                const active = option.value === value;
                return (
                  <Pressable
                    key={String(option.value)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: active }}
                    onPress={() => { onChange(option.value); setOpen(false); }}
                    style={({ pressed }) => [styles.option, active && styles.optionActive, pressed && styles.pressed]}>
                    <AppText size={15} weight={active ? '800' : '500'} style={styles.grow}>{option.label}</AppText>
                    {active ? <AppIcon name="check" size={18} color={colors.primary} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: spacing.xs },
  grow: { flex: 1 },
  field: {
    minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radii.md, borderWidth: 1,
    borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: spacing.md,
  },
  fieldError: { borderColor: colors.danger },
  disabled: { backgroundColor: colors.disabled },
  error: { color: colors.danger },
  pressed: { opacity: 0.75 },
  backdrop: { flex: 1, justifyContent: 'center', padding: spacing.lg, backgroundColor: 'rgba(17, 17, 26, 0.45)' },
  card: { width: '100%', maxWidth: 420, maxHeight: '80%', alignSelf: 'center', borderRadius: radii.xl, backgroundColor: colors.surface, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', paddingLeft: spacing.xl, paddingRight: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  list: { flexGrow: 0 },
  listContent: { padding: spacing.sm },
  option: { minHeight: 48, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, borderRadius: radii.md },
  optionActive: { backgroundColor: colors.mint },
});

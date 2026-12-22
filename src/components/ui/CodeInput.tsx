import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { colors, radii, spacing } from '@/theme/tokens';
import { AppText } from './AppText';

type Props = {
  value: string;
  onChange: (digits: string) => void;
  label: string;
  length?: number;
  editable?: boolean;
  invalid?: boolean;
};

/**
 * One box per digit over a single invisible field. Taps go to the boxes, not to
 * the field: its hidden caret would otherwise land between two digits.
 */
export function CodeInput({ value, onChange, label, length = 4, editable = true, invalid = false }: Props) {
  const [focused, setFocused] = useState(false);
  const field = useRef<ComponentRef<typeof TextInput>>(null);
  const current = Math.min(value.length, length - 1);

  function openKeyboard() {
    // A field that kept its focus after the keyboard was closed ignores focus() on Android.
    if (field.current?.isFocused()) field.current.blur();
    field.current?.focus();
  }

  return (
    <Pressable accessible={false} disabled={!editable} onPress={openKeyboard} style={styles.wrapper}>
      <View style={styles.row} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {Array.from({ length }, (_, index) => (
          <View key={index} style={[styles.cell, focused && index === current && styles.cellActive, invalid && styles.cellInvalid, !editable && styles.cellOff]}>
            <AppText size={26} weight="900">{value[index] ?? ''}</AppText>
          </View>
        ))}
      </View>
      <TextInput
        ref={field}
        pointerEvents="none"
        accessibilityLabel={label}
        value={value}
        onChangeText={(text) => onChange(text.replace(/\D/g, '').slice(0, length))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType="number-pad"
        autoComplete="off"
        maxLength={length}
        editable={editable}
        caretHidden
        style={styles.field}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrapper: { alignSelf: 'center' },
  row: { flexDirection: 'row', gap: spacing.sm },
  cell: { width: 52, height: 60, alignItems: 'center', justifyContent: 'center', borderRadius: radii.md, borderWidth: 1.5, borderColor: colors.controlLine, backgroundColor: colors.surface },
  cellActive: { borderColor: colors.indigoBright, borderWidth: 2 },
  cellInvalid: { borderColor: colors.danger },
  cellOff: { backgroundColor: colors.disabled },
  // Not `opacity: 0`: iOS ignores touches on fully transparent views.
  field: { ...StyleSheet.absoluteFill, color: colors.transparent, backgroundColor: colors.transparent, textAlign: 'center' },
});

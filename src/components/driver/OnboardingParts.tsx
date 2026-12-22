import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AppButton } from '@/components/ui/AppButton';
import { AppIcon, type IconName } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { colors, radii, spacing } from '@/theme/tokens';

/** "Алхам 2/3" with a bar per step. */
export function StepProgress({ step, total, title }: { step: number; total: number; title: string }) {
  return (
    <View style={styles.progressWrap} accessibilityLabel={`Алхам ${step}/${total}: ${title}`}>
      <View style={styles.progress}>
        {Array.from({ length: total }, (_, index) => <View key={index} style={[styles.bar, index < step && styles.barOn]} />)}
      </View>
      <AppText size={12} weight="800" tone="secondary">Алхам {step}/{total}</AppText>
    </View>
  );
}

export function FieldLabel({ children }: { children: ReactNode }) {
  return <AppText size={12} tone="secondary" weight="700">{children}</AppText>;
}

export function FieldError({ message }: { message?: string }) {
  return message ? <AppText size={11} style={styles.error}>{message}</AppText> : null;
}

/** Round or wide photo with take/retake buttons. Library is offered only where an old picture is fine. */
export function PhotoSlot({
  label, hint, uri, icon, round = false, busy = false, error, allowLibrary, onCamera, onLibrary,
}: {
  label: string;
  hint: string;
  uri: string | null;
  icon: IconName;
  round?: boolean;
  busy?: boolean;
  error?: string;
  allowLibrary: boolean;
  onCamera: () => void;
  onLibrary?: () => void;
}) {
  return (
    <View style={[styles.photoCard, error ? styles.photoCardError : null]}>
      <View style={round ? styles.faceRow : styles.wideRow}>
        {uri
          ? <Image source={{ uri }} contentFit="cover" accessibilityLabel={`${label}, авсан зураг`} style={round ? styles.face : styles.wide} />
          : <View style={[round ? styles.face : styles.wide, styles.empty]}><AppIcon name={icon} size={round ? 40 : 34} color={colors.textSecondary} /></View>}
        <View style={round ? styles.grow : styles.wideText}>
          <AppText weight="800">{label}</AppText>
          <AppText size={12} tone="secondary">{hint}</AppText>
        </View>
      </View>
      <View style={styles.row}>
        <AppButton style={styles.grow} variant="secondary" title={uri ? 'Дахин авах' : 'Зураг авах'} accessibilityLabel={`${label}: ${uri ? 'дахин авах' : 'зураг авах'}`} loading={busy} disabled={busy} onPress={onCamera} />
        {allowLibrary && onLibrary ? <AppButton style={styles.grow} variant="secondary" title="Сангаас" accessibilityLabel={`${label}: зургийн сангаас сонгох`} disabled={busy} onPress={onLibrary} /> : null}
      </View>
      <FieldError message={error} />
    </View>
  );
}

/** Two or more equal choices in a row, e.g. Эрэгтэй / Эмэгтэй. */
export function ChoiceRow<T extends string | number>({ options, value, onChange, label }: { options: readonly { value: T; label: string }[]; value: T | null; onChange: (value: T) => void; label: string }) {
  return (
    <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={String(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            accessibilityLabel={`${label}: ${option.label}`}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [styles.chip, active && styles.chipOn, pressed && styles.pressed]}>
            <AppText size={15} weight="800" style={active ? styles.chipOnText : undefined}>{option.label}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function ColorSwatches<T extends string>({ colors: options, swatches, value, onChange }: { colors: readonly T[]; swatches: Record<T, string>; value: T | null; onChange: (value: T) => void }) {
  return (
    <View style={styles.swatches} accessibilityRole="radiogroup" accessibilityLabel="Өнгө">
      {options.map((name) => {
        const active = name === value;
        return (
          <Pressable key={name} accessibilityRole="radio" accessibilityState={{ checked: active }} accessibilityLabel={`Өнгө: ${name}`} onPress={() => onChange(name)} style={({ pressed }) => [styles.swatchItem, pressed && styles.pressed]}>
            <View style={[styles.swatch, { backgroundColor: swatches[name] }, active && styles.swatchOn]}>
              {active ? <AppIcon name="check" size={16} color={name === 'Цагаан' || name === 'Шар' || name === 'Мөнгөлөг' || name === 'Бусад' ? colors.ink : colors.surface} /> : null}
            </View>
            <AppText size={11} weight={active ? '800' : '500'}>{name}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Mongolian plate: the MNG strip on the left, then 4 digits and 3 letters. */
export function PlateInput({ value, onChangeText, error }: { value: string; onChangeText: (value: string) => void; error?: string }) {
  return (
    <View style={styles.plateWrap}>
      <FieldLabel>Улсын дугаар</FieldLabel>
      <View style={[styles.plate, error ? styles.plateError : null]}>
        <View style={styles.flag}>
          <View style={styles.flagStripes}>
            <View style={[styles.stripe, styles.red]} />
            <View style={[styles.stripe, styles.blue]} />
            <View style={[styles.stripe, styles.red]} />
          </View>
          <AppText size={10} weight="900" style={styles.mng}>MNG</AppText>
        </View>
        <TextInput
          accessibilityLabel="Улсын дугаар"
          value={value}
          onChangeText={onChangeText}
          placeholder="1234УБА"
          placeholderTextColor={colors.handle}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={8}
          style={styles.plateText}
        />
      </View>
      <AppText size={11} tone="secondary">4 тоо, 3 үсэг. Латинаар бичвэл кирилл болгоно.</AppText>
      <FieldError message={error} />
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  row: { flexDirection: 'row', gap: spacing.md },
  pressed: { opacity: 0.75 },
  error: { color: colors.danger },
  progressWrap: { gap: spacing.xs, marginBottom: spacing.md },
  progress: { flexDirection: 'row', gap: spacing.xs },
  bar: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.border },
  barOn: { backgroundColor: colors.primary },
  photoCard: { gap: spacing.md, padding: spacing.lg, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  photoCardError: { borderColor: colors.danger },
  faceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  wideRow: { gap: spacing.md },
  wideText: { gap: spacing.xs },
  face: { width: 96, height: 96, borderRadius: 48, backgroundColor: colors.surfaceMuted },
  wide: { width: '100%', height: 170, borderRadius: radii.md, backgroundColor: colors.surfaceMuted },
  empty: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderStyle: 'dashed', borderColor: colors.controlLine },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { minHeight: 48, minWidth: 56, flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.lg, borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipOnText: { color: colors.surface },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  swatchItem: { width: 64, minHeight: 64, alignItems: 'center', gap: spacing.xs },
  swatch: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.controlLine },
  swatchOn: { borderWidth: 3, borderColor: colors.primary },
  plateWrap: { gap: spacing.xs },
  plate: { minHeight: 64, flexDirection: 'row', alignItems: 'stretch', borderRadius: radii.md, borderWidth: 3, borderColor: colors.ink, backgroundColor: colors.surface, overflow: 'hidden' },
  plateError: { borderColor: colors.danger },
  flag: { width: 52, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: '#0066B3' },
  flagStripes: { flexDirection: 'row', width: 30, height: 18 },
  stripe: { flex: 1 },
  red: { backgroundColor: '#DA2032' },
  blue: { backgroundColor: '#015197' },
  mng: { color: colors.surface, letterSpacing: 1 },
  plateText: { flex: 1, paddingHorizontal: spacing.lg, fontSize: 30, fontWeight: '900', letterSpacing: 3, color: colors.ink },
});

import { useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';

import { AppIcon } from '@/components/ui/AppIcon';
import { clockHours, clockMinuteOptions, shiftClock, withHour, withMinute } from '@/features/driver/clock';
import { driverColors as c } from '@/theme/tokens';

const STEP = 5;
/** The times most commutes start at; one tap each. */
const popular = ['07:00', '07:30', '08:00', '18:00'] as const;

type Props = { label: string; value: string; onChange: (value: string) => void };

/**
 * Departure time: a big clock with −5 / +5 buttons, a tap on the clock opens
 * hour and minute lists, and a row of common times below.
 */
export function TimePicker({ label, value, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [hour, minute] = value.split(':');

  return (
    <View style={styles.wrapper}>
      <View style={styles.row}>
        <StepButton label={`${label}: ${STEP} минут өмнө`} sign="−" onPress={() => onChange(shiftClock(value, -STEP))} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${value}. Цаг, минут сонгох`}
          onPress={() => setOpen(true)}
          style={({ pressed }) => [styles.clock, pressed && styles.pressed]}>
          <Text style={styles.clockText}>{value}</Text>
          <Text style={styles.clockHint}>Дарж өөрчлөх</Text>
        </Pressable>
        <StepButton label={`${label}: ${STEP} минут хойш`} sign="+" onPress={() => onChange(shiftClock(value, STEP))} />
      </View>
      <View style={styles.popular}>
        {popular.map((time) => {
          const active = time === value;
          return (
            <Pressable key={time} accessibilityRole="radio" accessibilityState={{ checked: active }} accessibilityLabel={`${label}: ${time}`} onPress={() => onChange(time)} style={[styles.chip, active && styles.chipOn]}>
              <Text style={[styles.chipText, active && styles.chipTextOn]}>{time}</Text>
            </Pressable>
          );
        })}
      </View>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)} statusBarTranslucent>
        <Pressable accessibilityLabel="Хаах" style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.sheet} accessibilityViewIsModal onPress={() => undefined}>
            <View style={styles.sheetHead}>
              <Text accessibilityRole="header" style={styles.sheetTitle}>{label}</Text>
              <Text style={styles.sheetValue}>{value}</Text>
            </View>
            <View style={styles.columns}>
              <Column title="Цаг" selected={Number(hour)} values={clockHours} onPick={(next) => onChange(withHour(value, next))} />
              <Column title="Минут" selected={Number(minute)} values={clockMinuteOptions(value)} onPick={(next) => onChange(withMinute(value, next))} />
            </View>
            <Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={({ pressed }) => [styles.done, pressed && styles.pressed]}>
              <Text style={styles.doneText}>Болсон</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function StepButton({ label, sign, onPress }: { label: string; sign: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.step, pressed && styles.pressed]}>
      <Text style={styles.stepSign}>{sign}</Text>
      <Text style={styles.stepText}>5 мин</Text>
    </Pressable>
  );
}

/** Option height + gap, to open each list on the chosen value. */
const ROW = 48;

function Column({ title, values, selected, onPick }: { title: string; values: readonly number[]; selected: number; onPick: (value: number) => void }) {
  const list = useRef<ScrollViewInstance>(null);
  const index = Math.max(0, values.indexOf(selected));
  return (
    <View style={styles.column}>
      <Text style={styles.columnTitle}>{title}</Text>
      <ScrollView
        ref={list}
        onLayout={() => list.current?.scrollTo({ y: Math.max(0, (index - 2) * ROW), animated: false })}
        style={styles.list} contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
        {values.map((item) => {
          const active = item === selected;
          return (
            <Pressable
              key={item}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              accessibilityLabel={`${title}: ${item}`}
              onPress={() => onPick(item)}
              style={({ pressed }) => [styles.option, active && styles.optionOn, pressed && styles.pressed]}>
              <Text style={[styles.optionText, active && styles.optionTextOn]}>{String(item).padStart(2, '0')}</Text>
              {active ? <AppIcon name="check" size={16} color={c.card} /> : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 10, marginBottom: 8 },
  pressed: { opacity: 0.75 },
  row: { flexDirection: 'row', alignItems: 'stretch', gap: 10 },
  step: { width: 64, minHeight: 76, alignItems: 'center', justifyContent: 'center', borderRadius: 18, borderWidth: 1, borderColor: c.line, backgroundColor: c.card },
  stepSign: { fontSize: 24, lineHeight: 26, fontWeight: '800', color: c.text },
  stepText: { fontSize: 11, fontWeight: '700', color: c.muted },
  clock: { flex: 1, minHeight: 76, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: c.ink },
  clockText: { fontSize: 36, lineHeight: 40, fontWeight: '900', color: c.lime, fontVariant: ['tabular-nums'], letterSpacing: 1 },
  clockHint: { fontSize: 11, fontWeight: '700', color: c.handle },
  popular: { flexDirection: 'row', gap: 8 },
  chip: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 999, borderWidth: 1, borderColor: c.line, backgroundColor: c.card },
  chipOn: { backgroundColor: c.indigo, borderColor: c.indigo },
  chipText: { fontSize: 14, fontWeight: '800', color: c.text, fontVariant: ['tabular-nums'] },
  chipTextOn: { color: c.card },
  backdrop: { flex: 1, justifyContent: 'center', padding: 16, backgroundColor: 'rgba(17, 17, 26, 0.45)' },
  sheet: { width: '100%', maxWidth: 380, maxHeight: '85%', alignSelf: 'center', gap: 14, padding: 18, borderRadius: 24, backgroundColor: c.card },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: c.text },
  sheetValue: { fontSize: 22, fontWeight: '900', color: c.indigo, fontVariant: ['tabular-nums'] },
  columns: { flexDirection: 'row', gap: 12, flexShrink: 1 },
  column: { flex: 1, gap: 6, flexShrink: 1 },
  columnTitle: { fontSize: 12, fontWeight: '800', color: c.muted, textAlign: 'center' },
  list: { maxHeight: 300, borderRadius: 14, backgroundColor: c.cardMuted },
  listContent: { padding: 6, gap: 4 },
  option: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 10 },
  optionOn: { backgroundColor: c.indigo },
  optionText: { fontSize: 17, fontWeight: '700', color: c.text, fontVariant: ['tabular-nums'] },
  optionTextOn: { color: c.card, fontWeight: '900' },
  done: { minHeight: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 999, backgroundColor: c.lime },
  doneText: { fontSize: 16, fontWeight: '900', color: c.ink },
});

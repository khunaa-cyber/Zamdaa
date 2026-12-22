import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { colors, radii, spacing } from '@/theme/tokens';

/** Why a passenger cancels before boarding. Shown to help them pause; not stored yet. */
export const CANCEL_REASONS = [
  'Жолооч хэт хол байна',
  'Жолооч хөдлөхгүй байна',
  'Жолоочтой холбогдож чадсангүй',
  'Суух цэгээ буруу сонгосон',
  'Төлөвлөгөө өөрчлөгдсөн',
  'Өөр унаа олсон',
  'Бусад',
] as const;
export type CancelRideReason = (typeof CANCEL_REASONS)[number];

type Props = {
  visible: boolean;
  /** One sentence on what happens: e.g. the driver is already on the way. */
  message: string;
  busy?: boolean;
  onClose: () => void;
  onConfirm: (reason: CancelRideReason) => void;
};

/**
 * Asks the passenger to confirm a cancellation and pick why, in one card. The
 * red button stays off until a reason is chosen, so a stray tap never cancels.
 */
export function CancelRideSheet({ visible, message, busy = false, onClose, onConfirm }: Props) {
  const [reason, setReason] = useState<CancelRideReason | null>(null);

  function close() {
    setReason(null);
    onClose();
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={styles.card} accessibilityViewIsModal>
          <AppText size={24} weight="800" accessibilityRole="header">Аяллыг цуцлах уу?</AppText>
          <AppText size={16} tone="secondary">{message} Яагаад цуцалж байгаагаа сонгоно уу.</AppText>
          <View style={styles.reasons} accessibilityRole="radiogroup">
            {CANCEL_REASONS.map((item) => {
              const selected = item === reason;
              return (
                <Pressable
                  key={item}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  onPress={() => setReason(item)}
                  style={({ pressed }) => [styles.reason, selected && styles.reasonSelected, pressed && styles.pressed]}>
                  {selected ? <AppIcon name="check" size={16} color={colors.surface} /> : null}
                  <AppText size={15} weight={selected ? '700' : '500'} style={selected ? styles.reasonSelectedText : undefined}>{item}</AppText>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" onPress={close} style={({ pressed }) => [styles.button, styles.secondary, pressed && styles.pressed]}>
              <AppText size={17} weight="800">Үгүй</AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !reason || busy, busy }}
              disabled={!reason || busy}
              onPress={() => { if (reason) onConfirm(reason); }}
              style={({ pressed }) => [styles.button, reason && !busy ? styles.danger : styles.off, pressed && styles.pressed]}>
              <AppText size={17} weight="800" style={reason && !busy ? styles.dangerText : styles.offText}>{busy ? 'Цуцалж байна…' : 'Цуцлах'}</AppText>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', padding: spacing.lg, backgroundColor: 'rgba(17, 17, 26, 0.45)' },
  card: { width: '100%', maxWidth: 480, alignSelf: 'center', gap: spacing.md, padding: spacing.xl, borderRadius: radii.xl, backgroundColor: colors.surface },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginVertical: spacing.xs },
  reason: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.lg, borderRadius: radii.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  reasonSelected: { backgroundColor: colors.indigoBright, borderColor: colors.indigoBright },
  reasonSelectedText: { color: colors.surface },
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.sm },
  button: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', borderRadius: radii.lg },
  secondary: { borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface },
  danger: { backgroundColor: colors.danger },
  dangerText: { color: colors.surface },
  off: { backgroundColor: colors.disabled },
  offText: { color: colors.disabledText },
  pressed: { opacity: 0.75 },
});

import { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing } from '@/theme/tokens';
/** maxWidth: wider for desk pages such as the admin dashboard; phones are narrower anyway. */
export function ScreenContainer({ children, scroll = true, bottomInset = true, maxWidth = 560 }: { children: ReactNode; scroll?: boolean; bottomInset?: boolean; maxWidth?: number }) {
  const width = { maxWidth };
  return (
    <SafeAreaView edges={bottomInset ? ['top', 'left', 'right'] : ['top', 'left', 'right', 'bottom']} style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.fill}>
        {scroll ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, width]} showsVerticalScrollIndicator={false}>{children}</ScrollView> : <View style={[styles.content, width, styles.fill]}>{children}</View>}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.background }, content: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: spacing.lg, paddingBottom: 36 }, fill: { flex: 1 } });

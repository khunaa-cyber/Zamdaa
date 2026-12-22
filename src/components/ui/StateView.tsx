import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { plainError } from '@/features/ui/errors';
import { colors, radii, spacing } from '@/theme/tokens';
import { AppButton } from './AppButton';
import { AppText } from './AppText';

type Props = { title: string; description: string; actionLabel?: string; onAction?: () => void };

function StateCard({ title, description, actionLabel, onAction }: Props) {
  return (
    <View style={styles.card}>
      <AppText size={18} weight="900">{title}</AppText>
      <AppText tone="secondary" style={styles.center}>{description}</AppText>
      {actionLabel && onAction ? <AppButton title={actionLabel} onPress={onAction} /> : null}
    </View>
  );
}

export function EmptyState(props: Props) { return <StateCard {...props} />; }
export function ErrorState(props: Props) { return <StateCard {...props} description={plainError(props.description)} />; }
export function LoadingState({ label = 'Уншиж байна…' }: { label?: string }) {
  return <View style={styles.card}><ActivityIndicator color={colors.primary} /><AppText tone="secondary">{label}</AppText></View>;
}

const styles = StyleSheet.create({
  card: { minHeight: 180, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl, backgroundColor: colors.surface, borderRadius: radii.lg },
  center: { textAlign: 'center' },
});

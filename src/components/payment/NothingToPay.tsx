import { StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/ui/StateView';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { finishFlow } from '@/features/ui/navigation';
import { spacing } from '@/theme/tokens';

/** Shown instead of a demo driver and price when no finished ride is waiting to be paid. */
export function NothingToPay({ title }: { title: string }) {
  return (
    <ScreenContainer>
      <ScreenHeader title={title} back backFallback="/" />
      <View style={styles.body}>
        <EmptyState
          title="Төлөх аялал алга"
          description="Аялал дуусмагц жолоочийн тогтоосон үнэ энд гарна. Одоогоор төлөх зүйл алга."
          actionLabel="Нүүр хуудас руу"
          onAction={() => finishFlow('/')}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({ body: { marginTop: spacing.xl } });

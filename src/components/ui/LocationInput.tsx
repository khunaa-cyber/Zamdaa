import { StyleSheet, View } from 'react-native';

import { colors, radii, spacing } from '@/theme/tokens';
import { AppInput } from './AppInput';

type Props = {
  pickup: string;
  destination: string;
  onPickupChange: (value: string) => void;
  onDestinationChange: (value: string) => void;
  pickupError?: string;
  destinationError?: string;
};

export function LocationInput({ pickup, destination, onPickupChange, onDestinationChange, pickupError, destinationError }: Props) {
  return (
    <View style={styles.card}>
      <AppInput
        accessibilityLabel="Авах газар"
        value={pickup}
        onChangeText={onPickupChange}
        placeholder="Авах газар"
        leadingColor={colors.primary}
        error={pickupError}
      />
      <View style={styles.connector} />
      <AppInput
        accessibilityLabel="Очих газар"
        value={destination}
        onChangeText={onDestinationChange}
        placeholder="Очих газар"
        leadingColor={colors.accent}
        error={destinationError}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radii.lg, padding: spacing.sm, gap: spacing.xs },
  connector: { position: 'absolute', width: 2, height: 34, left: 25, top: 45, backgroundColor: colors.border, zIndex: 2 },
});

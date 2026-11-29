import { StyleSheet, View } from 'react-native';

import { RouteMap } from '@/components/ui/RouteMap';
import type { GeoPoint } from '@/features/maps/types';
import { colors, radii, spacing } from '@/theme/tokens';
import { AppText } from '../ui/AppText';

export type GoogleRouteMapProps = {
  origin?: GeoPoint | null;
  destination?: GeoPoint | null;
  routeCoordinates?: readonly GeoPoint[];
  encodedPolyline?: string;
  compact?: boolean;
};

export function GoogleRouteMap({ compact = false }: GoogleRouteMapProps) {
  return (
    <View style={styles.wrapper}>
      <RouteMap compact={compact} showCar={false} />
      <View style={styles.badge}><AppText size={10} weight="800">Газрын зургийг mobile дээр нээнэ үү</AppText></View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { position: 'relative', borderRadius: radii.xl, overflow: 'hidden' },
  badge: { position: 'absolute', left: spacing.md, bottom: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.pill, backgroundColor: colors.surface },
});

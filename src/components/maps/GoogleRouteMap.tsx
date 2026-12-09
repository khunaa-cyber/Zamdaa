import { StyleSheet, View } from 'react-native';

import { RouteMap } from '@/components/ui/RouteMap';
import type { GeoPoint } from '@/features/maps/types';
import { colors, radii, spacing } from '@/theme/tokens';
import { AppText } from '../ui/AppText';

export type MapMarkerSpec = {
  id: string;
  coordinate: GeoPoint;
  title: string;
  color: string;
  /** Short text inside the pin (web glyph / native badge). */
  glyph?: string;
  onPress?: () => void;
  /** Include in the camera fit. Set false for moving markers (e.g. a live car). */
  fit?: boolean;
};

export type GoogleRouteMapProps = {
  origin?: GeoPoint | null;
  destination?: GeoPoint | null;
  routeCoordinates?: readonly GeoPoint[];
  encodedPolyline?: string;
  compact?: boolean;
  /** Stretch to the parent instead of the fixed card height (full-screen maps). */
  fill?: boolean;
  routeColor?: string;
  markers?: readonly MapMarkerSpec[];
  /** Called with the tapped coordinate; used for picking a point on the map. */
  onPressMap?: (point: GeoPoint) => void;
};

export function GoogleRouteMap({ compact = false, fill = false }: GoogleRouteMapProps) {
  return (
    <View style={[styles.wrapper, fill && styles.fill]}>
      <RouteMap compact={compact} fill={fill} showCar={false} />
      <View style={styles.badge}><AppText size={10} weight="800">Газрын зургийг mobile дээр нээнэ үү</AppText></View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { position: 'relative', borderRadius: radii.xl, overflow: 'hidden' },
  fill: { flex: 1, borderRadius: 0 },
  badge: { position: 'absolute', left: spacing.md, bottom: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.pill, backgroundColor: colors.surface },
});

import { StyleSheet, View } from 'react-native';
import { colors, radii, shadows } from '@/theme/tokens';

export function RouteMap({ compact = false, fill = false, showCar = true }: { compact?: boolean; fill?: boolean; showCar?: boolean }) {
  return (
    <View accessibilityLabel="3-р хорооллоос Эрдэнэ хотхон хүрэх замын зураг" style={[styles.map, compact && styles.compact, fill && styles.fill]}>
      <View style={styles.roadA} />
      <View style={styles.roadB} />
      <View style={styles.roadC} />
      <View style={styles.blockA} />
      <View style={styles.blockATop} />
      <View style={styles.blockB} />
      <View style={styles.blockBTop} />
      <View style={styles.blockC} />
      <View style={styles.routeSegmentA} />
      <View style={styles.routeSegmentB} />
      <View style={styles.routeSegmentC} />
      <View style={[styles.marker, styles.pickup]}><View style={styles.markerCenter} /></View>
      <View style={[styles.marker, styles.destination]}><View style={[styles.markerCenter, styles.destinationCenter]} /></View>
      {showCar ? <View style={styles.car}><View style={styles.windshield} /></View> : null}
    </View>
  );
}
const styles = StyleSheet.create({
  map: { height: 244, backgroundColor: colors.mapBackground, borderRadius: radii.xl, overflow: 'hidden', position: 'relative', ...shadows.card },
  compact: { height: 184 },
  fill: { flex: 1, height: undefined, borderRadius: 0 },
  roadA: { position: 'absolute', width: '130%', height: 26, backgroundColor: colors.surface, left: -45, top: 112, transform: [{ rotate: '-12deg' }] },
  roadB: { position: 'absolute', width: 30, height: '120%', backgroundColor: colors.surface, left: '56%', top: -20, transform: [{ rotate: '22deg' }] },
  roadC: { position: 'absolute', width: 24, height: '80%', backgroundColor: colors.surface, left: 60, top: -10, transform: [{ rotate: '-32deg' }] },
  blockA: { position: 'absolute', width: 72, height: 42, backgroundColor: colors.mapBuilding, left: 20, top: 55, transform: [{ rotate: '-8deg' }] },
  blockATop: { position: 'absolute', width: 66, height: 10, backgroundColor: colors.mapBuildingLight, left: 24, top: 47, transform: [{ rotate: '-8deg' }, { skewX: '-28deg' }] },
  blockB: { position: 'absolute', width: 90, height: 48, backgroundColor: colors.mapBuildingMuted, right: 22, bottom: 30, transform: [{ rotate: '7deg' }] },
  blockBTop: { position: 'absolute', width: 82, height: 11, backgroundColor: colors.mapBuildingTop, right: 25, bottom: 74, transform: [{ rotate: '7deg' }, { skewX: '-24deg' }] },
  blockC: { position: 'absolute', width: 42, height: 62, backgroundColor: colors.mapBuildingStrong, right: 16, top: 39, transform: [{ rotate: '7deg' }] },
  routeSegmentA: { position: 'absolute', width: 118, height: 4, backgroundColor: colors.accent, left: 63, top: 145, transform: [{ rotate: '-12deg' }] },
  routeSegmentB: { position: 'absolute', width: 105, height: 4, backgroundColor: colors.accent, left: 151, top: 112, transform: [{ rotate: '-48deg' }] },
  routeSegmentC: { position: 'absolute', width: 55, height: 4, backgroundColor: colors.accent, right: 40, top: 73, transform: [{ rotate: '9deg' }] },
  marker: { position: 'absolute', width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.primary },
  markerCenter: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary },
  destinationCenter: { backgroundColor: colors.accent },
  pickup: { left: 55, bottom: 53 },
  destination: { right: 32, top: 55, borderColor: colors.accent },
  car: { position: 'absolute', left: 98, bottom: 34, width: 30, height: 20, borderRadius: 7, borderWidth: 2, borderColor: colors.surface, backgroundColor: colors.primaryDark, transform: [{ rotate: '-13deg' }], ...shadows.card },
  windshield: { width: 13, height: 5, marginTop: 3, alignSelf: 'center', borderRadius: 2, backgroundColor: colors.mintStrong },
});

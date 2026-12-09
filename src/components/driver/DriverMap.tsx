import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type DimensionValue } from 'react-native';

import { driverColors as c } from '@/theme/tokens';

import { DriverGeoMap, hasRealDriverMap } from './DriverGeoMap';
import type { DriverGeoMapProps } from './DriverGeoMap.types';

export type MapPoint = { x: number; y: number };
export type MapStop = MapPoint & { id: string; label: string; tone?: 'stop' | 'pickup' | 'dropoff' | 'done'; badge?: string };

type Props = {
  height: number;
  stops?: readonly MapStop[];
  route?: readonly MapPoint[];
  car?: MapPoint | null;
  radius?: (MapPoint & { size: number }) | null;
  /** Free overlays (floating pills, search bar) laid over the map. */
  children?: ReactNode;
  accessibilityLabel?: string;
  rounded?: boolean;
  /** Real coordinates: when a real map is available (phones; web with a Google key) it is drawn instead. */
  geo?: Omit<DriverGeoMapProps, 'height' | 'children' | 'accessibilityLabel'>;
};

const pct = (value: number): DimensionValue => `${Math.max(0, Math.min(1, value)) * 100}%`;

const verticalStreets = [0.14, 0.38, 0.62, 0.84];
const horizontalStreets = [0.16, 0.64, 0.86];
const blocks: { x: number; y: number; w: number; h: number }[] = [
  { x: 0.02, y: 0.02, w: 0.1, h: 0.12 }, { x: 0.17, y: 0.02, w: 0.19, h: 0.12 }, { x: 0.41, y: 0.02, w: 0.19, h: 0.12 }, { x: 0.65, y: 0.02, w: 0.17, h: 0.12 },
  { x: 0.17, y: 0.19, w: 0.19, h: 0.15 }, { x: 0.41, y: 0.19, w: 0.08, h: 0.15 }, { x: 0.51, y: 0.19, w: 0.09, h: 0.15 }, { x: 0.65, y: 0.19, w: 0.17, h: 0.15 },
  { x: 0.41, y: 0.48, w: 0.19, h: 0.13 }, { x: 0.65, y: 0.48, w: 0.17, h: 0.13 }, { x: 0.02, y: 0.48, w: 0.1, h: 0.13 },
  { x: 0.41, y: 0.67, w: 0.19, h: 0.16 }, { x: 0.65, y: 0.89, w: 0.17, h: 0.1 }, { x: 0.41, y: 0.89, w: 0.19, h: 0.1 },
];

/**
 * A stylised Ulaanbaatar-like street map drawn with plain Views (no native map,
 * no API key). Routes are drawn as right-angle segments between points.
 */
export function DriverMap({ height, stops = [], route = [], car, radius, children, accessibilityLabel = 'Газрын зураг', rounded = false, geo }: Props) {
  if (geo && hasRealDriverMap) {
    return <DriverGeoMap height={height} accessibilityLabel={accessibilityLabel} {...geo}>{children}</DriverGeoMap>;
  }

  const segments: { left: DimensionValue; top: DimensionValue; width?: DimensionValue; height?: DimensionValue; horizontal: boolean }[] = [];
  for (let index = 1; index < route.length; index += 1) {
    const a = route[index - 1];
    const b = route[index];
    segments.push({ left: pct(Math.min(a.x, b.x)), top: pct(a.y), width: pct(Math.abs(b.x - a.x)), horizontal: true });
    segments.push({ left: pct(b.x), top: pct(Math.min(a.y, b.y)), height: pct(Math.abs(b.y - a.y)), horizontal: false });
  }

  return (
    <View accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={[styles.map, { height }, rounded && styles.rounded]}>
      <View style={styles.park} />
      <View style={styles.water} />
      {blocks.map((block, index) => <View key={index} style={[styles.block, { left: pct(block.x), top: pct(block.y), width: pct(block.w), height: pct(block.h) }]} />)}
      {verticalStreets.map((x) => <View key={`v${x}`} style={[styles.streetV, { left: pct(x) }]} />)}
      {horizontalStreets.map((y) => <View key={`h${y}`} style={[styles.streetH, { top: pct(y) }]} />)}
      <View style={styles.arterial}>
        {Array.from({ length: 14 }).map((_, index) => <View key={index} style={styles.dash} />)}
      </View>
      <View style={styles.arterialLabelWrap}><Text style={styles.arterialLabel}>Энх тайвны өргөн чөлөө</Text></View>
      <View style={styles.parkLabelWrap}><Text style={styles.parkLabel}>Үндэсний цэцэрлэг</Text></View>

      {segments.map((segment, index) => (
        <View key={index} style={[segment.horizontal ? styles.routeH : styles.routeV, { left: segment.left, top: segment.top, width: segment.width, height: segment.height }]} />
      ))}

      {radius ? <View pointerEvents="none" style={[styles.radius, { left: pct(radius.x), top: pct(radius.y), width: radius.size, height: radius.size, borderRadius: radius.size / 2, marginLeft: -radius.size / 2, marginTop: -radius.size / 2 }]} /> : null}

      {stops.map((stop) => (
        <View key={stop.id} pointerEvents="none" style={[styles.stopAnchor, stop.x > 0.72 ? styles.anchorRight : stop.x < 0.28 ? styles.anchorLeft : null, { left: pct(stop.x), top: pct(stop.y) }]}>
          <View style={[styles.stopLabel, stop.tone === 'pickup' && styles.labelPickup, stop.tone === 'dropoff' && styles.labelDropoff, stop.tone === 'done' && styles.labelDone]}>
            {stop.tone === 'stop' || !stop.tone ? <View style={styles.labelDot} /> : null}
            <Text numberOfLines={1} style={[styles.stopText, (stop.tone === 'dropoff' || stop.tone === 'done') && styles.stopTextInverse]}>{stop.label}</Text>
            {stop.badge ? <View style={styles.badge}><Text style={styles.badgeText}>{stop.badge}</Text></View> : null}
          </View>
          <View style={[styles.pin, stop.tone === 'pickup' && styles.pinPickup, stop.tone === 'dropoff' && styles.pinDropoff, stop.tone === 'done' && styles.pinDone]} />
        </View>
      ))}

      {car ? (
        <View pointerEvents="none" style={[styles.carAnchor, { left: pct(car.x), top: pct(car.y) }]}>
          <View style={styles.carHalo} />
          <View style={styles.car}><View style={styles.carGlass} /></View>
        </View>
      ) : null}

      {children}
    </View>
  );
}

/** Floating pill used over the map ("3 хүн хүлээж байна"). */
export function MapPill({ label, tone = 'lime', style }: { label: string; tone?: 'lime' | 'ink'; style?: object }) {
  return (
    <View style={[styles.pill, tone === 'ink' && styles.pillInk, style]}>
      <Text style={[styles.pillText, tone === 'ink' && styles.pillTextInk]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  map: { width: '100%', backgroundColor: c.mapLand, overflow: 'hidden', position: 'relative' },
  rounded: { borderRadius: 20 },
  park: { position: 'absolute', left: '-4%', top: '66%', width: '40%', height: '40%', borderRadius: 40, backgroundColor: c.mapPark },
  parkLabelWrap: { position: 'absolute', left: '17%', top: '74%' },
  parkLabel: { fontSize: 9, color: '#8A9783', fontWeight: '600' },
  water: { position: 'absolute', left: '92%', top: '-5%', width: 16, height: '110%', borderRadius: 8, backgroundColor: c.mapWater, transform: [{ rotate: '6deg' }] },
  block: { position: 'absolute', borderRadius: 4, backgroundColor: c.mapBlock },
  streetV: { position: 'absolute', top: 0, bottom: 0, width: 12, marginLeft: -6, backgroundColor: c.mapMinor, borderLeftWidth: 2, borderRightWidth: 2, borderColor: '#FFFFFF' },
  streetH: { position: 'absolute', left: 0, right: 0, height: 10, marginTop: -5, backgroundColor: '#FFFFFF' },
  arterial: { position: 'absolute', left: 0, right: 0, top: '40%', height: 18, marginTop: -9, backgroundColor: c.mapArterial, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  dash: { width: 14, height: 2, borderRadius: 1, backgroundColor: 'rgba(255,255,255,0.75)' },
  arterialLabelWrap: { position: 'absolute', left: '40%', top: '34%' },
  arterialLabel: { fontSize: 9, color: '#9A8C7C', fontWeight: '600' },
  routeH: { position: 'absolute', height: 5, marginTop: -2.5, borderRadius: 3, backgroundColor: c.indigo },
  routeV: { position: 'absolute', width: 5, marginLeft: -2.5, borderRadius: 3, backgroundColor: c.indigo },
  radius: { position: 'absolute', borderWidth: 1.5, borderColor: '#B9D46A', backgroundColor: 'rgba(215,243,107,0.14)' },
  stopAnchor: { position: 'absolute', width: 170, marginLeft: -85, marginTop: -40, alignItems: 'center' },
  anchorRight: { marginLeft: -162, alignItems: 'flex-end' },
  anchorLeft: { marginLeft: -8, alignItems: 'flex-start' },
  stopLabel: { flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: 170, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.94)', borderWidth: 1, borderColor: c.line },
  labelPickup: { backgroundColor: c.lime, borderColor: c.limePressed },
  labelDropoff: { backgroundColor: c.indigo, borderColor: c.indigo },
  labelDone: { backgroundColor: c.success, borderColor: c.success },
  labelDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#D9826A' },
  stopText: { fontSize: 11, fontWeight: '700', color: c.text, flexShrink: 1 },
  stopTextInverse: { color: '#FFFFFF' },
  badge: { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: c.ink },
  badgeText: { fontSize: 10, fontWeight: '900', color: c.lime },
  pin: { width: 10, height: 10, marginTop: 4, borderRadius: 5, backgroundColor: '#8E8A84', borderWidth: 2, borderColor: '#FFFFFF' },
  pinPickup: { width: 16, height: 16, borderRadius: 8, backgroundColor: c.lime, borderColor: c.ink },
  pinDropoff: { width: 16, height: 16, borderRadius: 8, backgroundColor: c.indigo },
  pinDone: { backgroundColor: c.success },
  carAnchor: { position: 'absolute', width: 56, height: 56, marginLeft: -28, marginTop: -28, alignItems: 'center', justifyContent: 'center' },
  carHalo: { position: 'absolute', width: 56, height: 56, borderRadius: 28, backgroundColor: 'rgba(91,76,230,0.16)' },
  car: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: c.indigo, borderWidth: 3, borderColor: '#FFFFFF' },
  carGlass: { width: 10, height: 6, borderRadius: 2, backgroundColor: '#FFFFFF' },
  pill: { position: 'absolute', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, backgroundColor: c.lime, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  pillInk: { backgroundColor: c.ink },
  pillText: { fontSize: 14, fontWeight: '900', color: c.ink },
  pillTextInk: { color: c.lime },
});

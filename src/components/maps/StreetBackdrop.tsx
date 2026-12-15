import { StyleSheet, View } from 'react-native';

import { driverColors as c } from '@/theme/tokens';

const verticals = ['18%', '41%', '64%', '87%'] as const;
const horizontals = ['25%', '48%', '71%', '93%'] as const;

/** Illustrated street grid used wherever a real map is unavailable (no API key, no native map). */
export function StreetBackdrop() {
  return (
    <View pointerEvents="none" style={styles.land}>
      {verticals.map((left) => <View key={left} style={[styles.vertical, { left }]} />)}
      {horizontals.map((top) => <View key={top} style={[styles.horizontal, { top }]} />)}
      <View style={styles.park} />
      <View style={styles.arterial} />
      <View style={styles.water} />
    </View>
  );
}

const styles = StyleSheet.create({
  land: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, overflow: 'hidden', backgroundColor: c.mapLand },
  vertical: { position: 'absolute', top: 0, bottom: 0, width: 10, marginLeft: -5, backgroundColor: c.sheet },
  horizontal: { position: 'absolute', left: 0, right: 0, height: 10, marginTop: -5, backgroundColor: c.sheet },
  park: { position: 'absolute', left: '55%', top: '33%', width: 104, height: 88, borderRadius: 52, backgroundColor: c.mapPark },
  arterial: { position: 'absolute', left: '-5%', right: '-5%', top: '36%', height: 8, backgroundColor: c.mapArterial, transform: [{ rotate: '-1.5deg' }] },
  water: { position: 'absolute', left: '84%', top: '-10%', bottom: '-10%', width: 14, backgroundColor: c.mapWater, transform: [{ rotate: '5deg' }] },
});

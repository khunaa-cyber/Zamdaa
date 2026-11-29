import { useEffect, useRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';

import type { GeoPoint } from '@/features/maps/types';
import { colors, radii } from '@/theme/tokens';
import type { GoogleRouteMapProps } from './GoogleRouteMap';

const ULAANBAATAR_REGION = {
  latitude: 47.9184,
  longitude: 106.9177,
  latitudeDelta: 0.12,
  longitudeDelta: 0.12,
};

export function GoogleRouteMap({ origin, destination, routeCoordinates = [], compact = false }: GoogleRouteMapProps) {
  const mapRef = useRef<MapView>(null);

  useEffect(() => {
    const points: GeoPoint[] = [...routeCoordinates];
    if (points.length === 0) {
      if (origin) points.push(origin);
      if (destination) points.push(destination);
    }
    if (points.length > 0) {
      mapRef.current?.fitToCoordinates(points, { edgePadding: { top: 54, right: 42, bottom: 54, left: 42 }, animated: true });
    }
  }, [destination, origin, routeCoordinates]);

  return (
    <View style={[styles.wrapper, compact && styles.compact]}>
      <MapView
        ref={mapRef}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        initialRegion={ULAANBAATAR_REGION}
        loadingEnabled
        mapType="standard"
        showsCompass={false}
        showsPointsOfInterests
        toolbarEnabled={false}
        style={StyleSheet.absoluteFill}>
        {origin ? <Marker coordinate={origin} pinColor={colors.primary} title="Эхлэх газар" /> : null}
        {destination ? <Marker coordinate={destination} pinColor={colors.accent} title="Очих газар" /> : null}
        {routeCoordinates.length > 1 ? (
          <Polyline coordinates={[...routeCoordinates]} strokeColor={colors.primary} strokeWidth={5} />
        ) : null}
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { height: 250, overflow: 'hidden', borderRadius: radii.xl, backgroundColor: colors.mapBackground },
  compact: { height: 190 },
});

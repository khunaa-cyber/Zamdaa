/// <reference types="google.maps" />

import { importLibrary, setOptions } from '@googlemaps/js-api-loader';
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import type { GeoPoint } from '@/features/maps/types';
import { colors, radii, spacing } from '@/theme/tokens';
import { AppText } from '../ui/AppText';
import { RouteMap } from '../ui/RouteMap';
import type { GoogleRouteMapProps } from './GoogleRouteMap';

const GOOGLE_MAPS_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
const GOOGLE_MAPS_MAP_ID = process.env.EXPO_PUBLIC_GOOGLE_MAPS_MAP_ID;
const ULAANBAATAR_CENTER = { lat: 47.9184, lng: 106.9177 };

type MapStatus = 'loading' | 'ready' | 'error' | 'missing-key';

type MapConstructors = {
  AdvancedMarkerElement: typeof google.maps.marker.AdvancedMarkerElement;
  LatLngBounds: typeof google.maps.LatLngBounds;
  PinElement: typeof google.maps.marker.PinElement;
  Polyline: typeof google.maps.Polyline;
};

let loaderConfigured = false;

function configureLoader(apiKey: string): void {
  if (loaderConfigured) return;

  setOptions({
    key: apiKey,
    v: 'weekly',
    language: 'mn',
    region: 'MN',
  });
  loaderConfigured = true;
}

function toLatLng(point: GeoPoint): google.maps.LatLngLiteral {
  return { lat: point.latitude, lng: point.longitude };
}

const mapElementStyle: CSSProperties = {
  width: '100%',
  height: '100%',
};

// Stable default: a new array per render would re-run the map effects.
const EMPTY_ROUTE: readonly GeoPoint[] = [];

function InteractiveGoogleMap({ origin, destination, routeCoordinates = EMPTY_ROUTE, compact = false }: GoogleRouteMapProps) {
  const mapElementRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const constructorsRef = useRef<MapConstructors | null>(null);
  const markersRef = useRef<google.maps.marker.AdvancedMarkerElement[]>([]);
  const polylineRef = useRef<google.maps.Polyline | null>(null);
  const [status, setStatus] = useState<MapStatus>(GOOGLE_MAPS_API_KEY ? 'loading' : 'missing-key');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const apiKey = GOOGLE_MAPS_API_KEY ?? '';
    if (!apiKey || !mapElementRef.current) return;

    let cancelled = false;

    async function initializeMap(): Promise<void> {
      try {
        configureLoader(apiKey);
        const [mapsLibrary, markerLibrary, coreLibrary] = await Promise.all([
          importLibrary('maps'),
          importLibrary('marker'),
          importLibrary('core'),
        ]);
        if (cancelled || !mapElementRef.current) return;

        const map = new mapsLibrary.Map(mapElementRef.current, {
          center: ULAANBAATAR_CENTER,
          zoom: 12,
          mapId: GOOGLE_MAPS_MAP_ID || mapsLibrary.Map.DEMO_MAP_ID,
          gestureHandling: 'cooperative',
          clickableIcons: true,
          fullscreenControl: false,
          mapTypeControl: false,
          streetViewControl: false,
          zoomControl: true,
        });

        mapRef.current = map;
        constructorsRef.current = {
          AdvancedMarkerElement: markerLibrary.AdvancedMarkerElement,
          LatLngBounds: coreLibrary.LatLngBounds,
          PinElement: markerLibrary.PinElement,
          Polyline: mapsLibrary.Polyline,
        };
        setStatus('ready');
      } catch (cause: unknown) {
        if (cancelled) return;
        setErrorMessage(cause instanceof Error ? cause.message : 'Google Maps ачаалж чадсангүй.');
        setStatus('error');
      }
    }

    void initializeMap();

    return () => {
      cancelled = true;
      mapRef.current = null;
      constructorsRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const constructors = constructorsRef.current;
    if (status !== 'ready' || !map || !constructors) return;

    for (const marker of markersRef.current) marker.map = null;
    markersRef.current = [];
    polylineRef.current?.setMap(null);
    polylineRef.current = null;

    const addMarker = (point: GeoPoint, title: string, glyphText: string, background: string): void => {
      const pin = new constructors.PinElement({
        background,
        borderColor: colors.surface,
        glyphColor: colors.surface,
        glyphText,
        scale: 1.05,
      });
      const marker = new constructors.AdvancedMarkerElement({
        map,
        position: toLatLng(point),
        title,
        content: pin,
        gmpClickable: true,
      });
      markersRef.current.push(marker);
    };

    if (origin) addMarker(origin, 'Эхлэх газар', 'A', colors.primary);
    if (destination) addMarker(destination, 'Очих газар', 'B', colors.accent);

    if (routeCoordinates.length > 1) {
      polylineRef.current = new constructors.Polyline({
        map,
        path: routeCoordinates.map(toLatLng),
        strokeColor: colors.primary,
        strokeOpacity: 1,
        strokeWeight: 5,
      });
    }

    const visiblePoints = [
      ...routeCoordinates,
      ...(origin ? [origin] : []),
      ...(destination ? [destination] : []),
    ];

    if (visiblePoints.length === 1) {
      map.setCenter(toLatLng(visiblePoints[0]));
      map.setZoom(15);
    } else if (visiblePoints.length > 1) {
      const bounds = new constructors.LatLngBounds();
      for (const point of visiblePoints) bounds.extend(toLatLng(point));
      map.fitBounds(bounds, { top: 48, right: 44, bottom: 48, left: 44 });
    }

    return () => {
      for (const marker of markersRef.current) marker.map = null;
      markersRef.current = [];
      polylineRef.current?.setMap(null);
      polylineRef.current = null;
    };
  }, [destination, origin, routeCoordinates, status]);

  return (
    <View style={[styles.wrapper, compact && styles.compact]}>
      <div
        ref={mapElementRef}
        aria-label="Интерактив Google газрын зураг"
        role="region"
        style={mapElementStyle}
      />

      {status === 'loading' ? (
        <View pointerEvents="none" style={styles.stateOverlay}>
          <ActivityIndicator color={colors.primary} />
          <AppText size={12} weight="800">Газрын зураг ачаалж байна…</AppText>
        </View>
      ) : null}

      {status === 'missing-key' ? (
        <View style={styles.stateOverlay}>
          <AppText weight="900">Google Maps тохиргоо дутуу байна</AppText>
          <AppText size={11} tone="secondary" style={styles.centerText}>
            API түлхүүрээ тохируулсны дараа интерактив газрын зураг энд харагдана.
          </AppText>
        </View>
      ) : null}

      {status === 'error' ? (
        <View style={styles.stateOverlay}>
          <AppText weight="900">Газрын зураг нээгдсэнгүй</AppText>
          <AppText size={11} tone="secondary" style={styles.centerText}>
            {errorMessage ?? 'API тохиргоо болон интернет холболтоо шалгана уу.'}
          </AppText>
        </View>
      ) : null}

      {status === 'ready' ? (
        <View pointerEvents="none" style={styles.badge}>
          <AppText size={10} weight="800">Чирэх · Томруулах</AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    height: 250,
    position: 'relative',
    overflow: 'hidden',
    borderRadius: radii.xl,
    backgroundColor: colors.mapBackground,
  },
  compact: { height: 190 },
  stateOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.xl,
    backgroundColor: colors.mapBackground,
  },
  centerText: { textAlign: 'center' },
  badge: {
    position: 'absolute',
    right: spacing.sm,
    top: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
  },
});

/** Without a key the web build shows the same illustrated map as the demo mode. */
export function GoogleRouteMap(props: GoogleRouteMapProps) {
  if (!GOOGLE_MAPS_API_KEY) return <RouteMap compact={props.compact} showCar={false} />;
  return <InteractiveGoogleMap {...props} />;
}

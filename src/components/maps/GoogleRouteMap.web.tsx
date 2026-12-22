/// <reference types="google.maps" />

import { importLibrary } from '@googlemaps/js-api-loader';
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { configureGoogleMaps, GOOGLE_MAPS_MAP_ID } from '@/features/maps/google-loader';
import type { GeoPoint } from '@/features/maps/types';
import { colors, radii, spacing } from '@/theme/tokens';
import { AppText } from '../ui/AppText';
import { mapFitKey, pointsFromFitKey } from '@/features/maps/map-fit';
import type { GoogleRouteMapProps, MapLineSpec, MapMarkerSpec } from './GoogleRouteMap';
import { IllustratedRouteMap } from './IllustratedRouteMap';

const GOOGLE_MAPS_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
const ULAANBAATAR_CENTER = { lat: 47.9184, lng: 106.9177 };

type MapStatus = 'loading' | 'ready' | 'error' | 'missing-key';

type MapConstructors = {
  AdvancedMarkerElement: typeof google.maps.marker.AdvancedMarkerElement;
  LatLngBounds: typeof google.maps.LatLngBounds;
  PinElement: typeof google.maps.marker.PinElement;
  Polyline: typeof google.maps.Polyline;
};

function toLatLng(point: GeoPoint): google.maps.LatLngLiteral {
  return { lat: point.latitude, lng: point.longitude };
}

const mapElementStyle: CSSProperties = {
  width: '100%',
  height: '100%',
};

// Stable default: a new array per render would re-run the map effects.
const EMPTY_ROUTE: readonly GeoPoint[] = [];
const EMPTY_MARKERS: readonly MapMarkerSpec[] = [];
const EMPTY_LINES: readonly MapLineSpec[] = [];

/** DOM twin of MapMarkerView; null means "use the default pin". */
function markerElement(marker: MapMarkerSpec): HTMLElement | null {
  const root = document.createElement('div');
  if (marker.variant === 'label') {
    root.textContent = marker.glyph ?? marker.title;
    root.style.cssText = `transform:translateY(50%);max-width:180px;padding:6px 12px;border-radius:999px;border:2px solid ${colors.surface};background:${marker.color};color:${marker.textColor ?? colors.surface};font:800 12px system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis`;
    return root;
  }
  if (marker.variant === 'dot') {
    root.style.cssText = `transform:translateY(50%);width:20px;height:20px;box-sizing:border-box;border-radius:50%;border:4px solid ${colors.surface};background:${marker.color};box-shadow:0 0 0 12px ${marker.color}29`;
    return root;
  }
  return null;
}

function InteractiveGoogleMap({ origin, destination, routeCoordinates = EMPTY_ROUTE, compact = false, fill = false, routeColor = colors.indigo, dashed = false, markers = EMPTY_MARKERS, lines = EMPTY_LINES, onPressMap }: GoogleRouteMapProps) {
  const mapElementRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const constructorsRef = useRef<MapConstructors | null>(null);
  const markersRef = useRef<google.maps.marker.AdvancedMarkerElement[]>([]);
  const polylineRef = useRef<google.maps.Polyline | null>(null);
  const [status, setStatus] = useState<MapStatus>(GOOGLE_MAPS_API_KEY ? 'loading' : 'missing-key');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const onPressMapRef = useRef(onPressMap);

  useEffect(() => {
    onPressMapRef.current = onPressMap;
  }, [onPressMap]);

  useEffect(() => {
    const apiKey = GOOGLE_MAPS_API_KEY ?? '';
    if (!apiKey || !mapElementRef.current) return;

    let cancelled = false;

    async function initializeMap(): Promise<void> {
      try {
        configureGoogleMaps();
        const [mapsLibrary, markerLibrary, coreLibrary] = await Promise.all([
          importLibrary('maps'),
          importLibrary('marker'),
          importLibrary('core'),
        ]);
        if (cancelled || !mapElementRef.current) return;

        const map = new mapsLibrary.Map(mapElementRef.current, {
          center: ULAANBAATAR_CENTER,
          zoom: 12,
          mapId: GOOGLE_MAPS_MAP_ID,
          gestureHandling: 'cooperative',
          clickableIcons: true,
          fullscreenControl: false,
          mapTypeControl: false,
          streetViewControl: false,
          zoomControl: false,
          // Google's own camera button would sit under the app's location button.
          cameraControl: false,
        });

        map.addListener('click', (event: google.maps.MapMouseEvent) => {
          if (!event.latLng) return;
          onPressMapRef.current?.({ latitude: event.latLng.lat(), longitude: event.latLng.lng() });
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

    const addMarker = (point: GeoPoint, title: string, glyphText: string, background: string, onPress?: () => void, content?: HTMLElement | null): void => {
      const pin = content ?? new constructors.PinElement({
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
      if (onPress) marker.addListener('click', onPress);
      markersRef.current.push(marker);
    };

    if (origin) addMarker(origin, 'Эхлэх газар', 'A', colors.indigo);
    if (destination) addMarker(destination, 'Очих газар', 'B', colors.danger);
    for (const marker of markers) addMarker(marker.coordinate, marker.title, marker.glyph ?? '', marker.color, marker.onPress, markerElement(marker));

    const extraLines = lines.filter((line) => line.coordinates.length > 1).map((line) => new constructors.Polyline({
      map,
      path: line.coordinates.map(toLatLng),
      strokeColor: line.color,
      strokeOpacity: line.dashed ? 0 : 1,
      strokeWeight: line.width ?? 4,
      zIndex: 1,
      icons: line.dashed ? [{ icon: { path: 'M 0,-1 0,1', strokeColor: line.color, strokeOpacity: 1, scale: 3 }, offset: '0', repeat: '12px' }] : undefined,
    }));

    if (routeCoordinates.length > 1) {
      polylineRef.current = new constructors.Polyline({
        zIndex: 2,
        map,
        path: routeCoordinates.map(toLatLng),
        strokeColor: routeColor,
        strokeOpacity: dashed ? 0 : 1,
        strokeWeight: 5,
        icons: dashed ? [{ icon: { path: 'M 0,-1 0,1', strokeColor: routeColor, strokeOpacity: 1, scale: 3 }, offset: '0', repeat: '14px' }] : undefined,
      });
    }

    return () => {
      for (const marker of markersRef.current) marker.map = null;
      markersRef.current = [];
      polylineRef.current?.setMap(null);
      polylineRef.current = null;
      for (const line of extraLines) line.setMap(null);
    };
  }, [dashed, destination, lines, markers, origin, routeColor, routeCoordinates, status]);

  const fitKey = mapFitKey(routeCoordinates, origin, destination, markers);

  useEffect(() => {
    const map = mapRef.current;
    const constructors = constructorsRef.current;
    if (status !== 'ready' || !map || !constructors) return;
    const visiblePoints = pointsFromFitKey(fitKey);
    if (visiblePoints.length === 1) {
      map.setCenter(toLatLng(visiblePoints[0]));
      map.setZoom(15);
    } else if (visiblePoints.length > 1) {
      const bounds = new constructors.LatLngBounds();
      for (const point of visiblePoints) bounds.extend(toLatLng(point));
      map.fitBounds(bounds, { top: 48, right: 44, bottom: 48, left: 44 });
    }
  }, [fitKey, status]);

  return (
    <View style={[styles.wrapper, compact && styles.compact, fill && styles.fill]}>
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
  fill: { flex: 1, height: undefined, borderRadius: 0 },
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
});

/** Without a key the web build shows the same illustrated map as the demo mode. */
export function GoogleRouteMap(props: GoogleRouteMapProps) {
  if (!GOOGLE_MAPS_API_KEY) return <IllustratedRouteMap {...props} />;
  return <InteractiveGoogleMap {...props} />;
}

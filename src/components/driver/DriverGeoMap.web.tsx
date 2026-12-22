/// <reference types="google.maps" />

import { importLibrary } from '@googlemaps/js-api-loader';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { configureGoogleMaps, GOOGLE_MAPS_MAP_ID, GOOGLE_MAPS_WEB_KEY } from '@/features/maps/google-loader';
import type { GeoPoint } from '@/features/maps/types';
import { driverColors as c } from '@/theme/tokens';

import type { DriverGeoMapProps, GeoStop } from './DriverGeoMap.types';

/** On the web a real map needs the Maps JavaScript API key; without it the drawn map is used. */
export const hasRealDriverMap = GOOGLE_MAPS_WEB_KEY.length > 0;

const UB = { lat: 47.9184, lng: 106.9177 };
const EMPTY: readonly never[] = [];
const EMPTY_LINES: readonly (readonly GeoPoint[])[] = [];
const fill: CSSProperties = { width: '100%', height: '100%' };
const toLatLng = (point: GeoPoint): google.maps.LatLngLiteral => ({ lat: point.latitude, lng: point.longitude });

type Libs = {
  Map: typeof google.maps.Map;
  AdvancedMarkerElement: typeof google.maps.marker.AdvancedMarkerElement;
  LatLngBounds: typeof google.maps.LatLngBounds;
  Polyline: typeof google.maps.Polyline;
  Circle: typeof google.maps.Circle;
};

const TONES: Record<NonNullable<GeoStop['tone']>, { bg: string; fg: string; border: string }> = {
  stop: { bg: '#FFFFFF', fg: c.text, border: c.line },
  pickup: { bg: c.lime, fg: c.ink, border: c.limePressed },
  dropoff: { bg: c.indigo, fg: '#FFFFFF', border: c.indigo },
  done: { bg: c.success, fg: '#FFFFFF', border: c.success },
  route: { bg: c.ink, fg: c.lime, border: c.ink },
};

function stopElement(stop: GeoStop): HTMLElement {
  const tone = TONES[stop.tone ?? 'stop'];
  const root = document.createElement('div');
  root.style.cssText = 'display:flex;flex-direction:column;align-items:center;transform:translateY(-2px);font-family:system-ui,sans-serif';
  const label = document.createElement('div');
  label.style.cssText = `display:flex;align-items:center;gap:5px;max-width:180px;padding:5px 10px;border-radius:999px;background:${tone.bg};color:${tone.fg};border:1px solid ${tone.border};font-size:11px;font-weight:700;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,.12)`;
  const text = document.createElement('span');
  text.textContent = stop.label;
  text.style.cssText = 'overflow:hidden;text-overflow:ellipsis';
  label.appendChild(text);
  if (stop.badge) {
    const badge = document.createElement('span');
    badge.textContent = stop.badge;
    badge.style.cssText = `min-width:18px;height:18px;border-radius:9px;padding:0 5px;display:inline-flex;align-items:center;justify-content:center;background:${c.ink};color:${c.lime};font-size:10px;font-weight:900`;
    label.appendChild(badge);
  }
  const pin = document.createElement('div');
  pin.style.cssText = `width:12px;height:12px;margin-top:3px;border-radius:6px;background:${stop.tone === 'stop' || !stop.tone ? '#8E8A84' : stop.tone === 'route' ? c.lime : tone.bg};border:2px solid ${stop.tone === 'pickup' || stop.tone === 'route' ? c.ink : '#FFFFFF'}`;
  root.append(label, pin);
  return root;
}

function carElement(): HTMLElement {
  const halo = document.createElement('div');
  halo.style.cssText = 'width:44px;height:44px;border-radius:22px;display:flex;align-items:center;justify-content:center;background:rgba(53,37,205,.14);transform:translateY(22px)';
  const car = document.createElement('div');
  car.style.cssText = `width:28px;height:28px;border-radius:14px;background:${c.indigo};border:3px solid #fff;box-sizing:border-box`;
  halo.appendChild(car);
  return halo;
}

export function DriverGeoMap({ height, stops, car, route = EMPTY, commute = EMPTY, alternatives = EMPTY_LINES, radiusMeters, radiusTone = 'indigo', onPress, children, accessibilityLabel = 'Газрын зураг' }: DriverGeoMapProps) {
  const element = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const libsRef = useRef<Libs | null>(null);
  const pressRef = useRef(onPress);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    pressRef.current = onPress;
  }, [onPress]);

  useEffect(() => {
    if (!configureGoogleMaps() || !element.current) return undefined;
    let cancelled = false;
    void (async () => {
      try {
        const [maps, marker, core] = await Promise.all([importLibrary('maps'), importLibrary('marker'), importLibrary('core')]);
        if (cancelled || !element.current) return;
        const map = new maps.Map(element.current, {
          center: UB,
          zoom: 13,
          mapId: GOOGLE_MAPS_MAP_ID,
          gestureHandling: 'greedy',
          disableDefaultUI: true,
          clickableIcons: false,
        });
        map.addListener('click', (event: google.maps.MapMouseEvent) => {
          if (event.latLng && pressRef.current) pressRef.current({ latitude: event.latLng.lat(), longitude: event.latLng.lng() });
        });
        mapRef.current = map;
        libsRef.current = { Map: maps.Map, AdvancedMarkerElement: marker.AdvancedMarkerElement, LatLngBounds: core.LatLngBounds, Polyline: maps.Polyline, Circle: maps.Circle };
        setStatus('ready');
      } catch (cause: unknown) {
        if (cancelled) return;
        setError(cause instanceof Error ? cause.message : 'Google Maps ачаалж чадсангүй.');
        setStatus('error');
      }
    })();
    return () => {
      cancelled = true;
      mapRef.current = null;
    };
  }, []);

  const fitKey = [car, ...stops.map((stop) => stop.location), ...route, ...commute, ...alternatives.flat()].filter(Boolean).map((point) => `${point?.latitude.toFixed(4)},${point?.longitude.toFixed(4)}`).join('|');
  const drawKey = `${fitKey}#${stops.map((stop) => `${stop.id}:${stop.tone ?? ''}:${stop.badge ?? ''}`).join(',')}#${radiusMeters ?? 0}`;

  useEffect(() => {
    const map = mapRef.current;
    const libs = libsRef.current;
    if (status !== 'ready' || !map || !libs) return undefined;
    const markers = stops.map((stop) => new libs.AdvancedMarkerElement({ map, position: toLatLng(stop.location), title: stop.label, content: stopElement(stop) }));
    const carMarker = car ? new libs.AdvancedMarkerElement({ map, position: toLatLng(car), title: 'Таны машин', content: carElement() }) : null;
    const altLines = alternatives.filter((line) => line.length > 1).map((line) => new libs.Polyline({ map, path: line.map(toLatLng), strokeColor: '#9C978F', strokeOpacity: 0.9, strokeWeight: 5, zIndex: 0 }));
    const commuteEdge = commute.length > 1 ? new libs.Polyline({ map, path: commute.map(toLatLng), strokeColor: c.ink, strokeOpacity: 1, strokeWeight: 11, zIndex: 1 }) : null;
    const commuteLine = commute.length > 1 ? new libs.Polyline({ map, path: commute.map(toLatLng), strokeColor: c.lime, strokeOpacity: 1, strokeWeight: 6, zIndex: 2 }) : null;
    const line = route.length > 1 ? new libs.Polyline({ map, path: route.map(toLatLng), strokeColor: c.indigo, strokeOpacity: 1, strokeWeight: 5, zIndex: 3 }) : null;
    const circle = car && radiusMeters ? new libs.Circle({ map, center: toLatLng(car), radius: radiusMeters, strokeColor: radiusTone === 'lime' ? c.limePressed : c.indigoBorder, strokeWeight: 1.5, fillColor: radiusTone === 'lime' ? c.lime : c.indigo, fillOpacity: radiusTone === 'lime' ? 0.24 : 0.06 }) : null;
    const points = [...(car ? [car] : []), ...stops.map((stop) => stop.location), ...route, ...commute, ...alternatives.flat()];
    if (points.length === 1) {
      map.setCenter(toLatLng(points[0]));
      map.setZoom(15);
    } else if (points.length > 1) {
      const bounds = new libs.LatLngBounds();
      points.forEach((point) => bounds.extend(toLatLng(point)));
      map.fitBounds(bounds, { top: 120, right: 100, bottom: 70, left: 100 });
    }
    return () => {
      markers.forEach((marker) => { marker.map = null; });
      if (carMarker) carMarker.map = null;
      line?.setMap(null);
      commuteEdge?.setMap(null);
      for (const altLine of altLines) altLine.setMap(null);
      commuteLine?.setMap(null);
      circle?.setMap(null);
    };
    // drawKey captures every input that changes the drawing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, drawKey]);

  return (
    <View style={[styles.wrap, { height }]}>
      <div ref={element} role="region" aria-label={accessibilityLabel} style={fill} />
      {status === 'loading' ? <View pointerEvents="none" style={styles.overlay}><ActivityIndicator color={c.indigo} /></View> : null}
      {status === 'error' ? (
        <View style={styles.overlay}>
          <Text style={styles.errorTitle}>Google Maps ачаалж чадсангүй</Text>
          <Text style={styles.errorText}>{error ?? 'Түлхүүр, Maps JavaScript API, billing-ээ шалгана уу.'}</Text>
        </View>
      ) : null}
      <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', overflow: 'hidden', backgroundColor: c.mapLand, position: 'relative' },
  overlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 24, backgroundColor: 'rgba(244,243,237,0.85)' },
  errorTitle: { fontSize: 14, fontWeight: '800', color: c.text },
  errorText: { fontSize: 12, color: c.muted, textAlign: 'center' },
});

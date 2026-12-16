import * as Location from 'expo-location';
import { useEffect } from 'react';
import { Linking, Platform } from 'react-native';
import { create } from 'zustand';

import type { GeoPoint, PlaceSuggestion } from './types';

/** idle → locating → ready, or denied / unavailable when the phone can't give a position. */
export type DeviceLocationStatus = 'idle' | 'locating' | 'ready' | 'denied' | 'unavailable';

type DeviceLocationState = {
  point: GeoPoint | null;
  /** Metres; null until the first fix. */
  accuracy: number | null;
  status: DeviceLocationStatus;
  start: () => void;
  retry: () => void;
};

let subscription: Location.LocationSubscription | null = null;

function toPoint(position: Location.LocationObject): GeoPoint {
  return { latitude: position.coords.latitude, longitude: position.coords.longitude };
}

/**
 * One shared GPS watch for the whole app, so every screen shows the same
 * position and the permission prompt appears at most once.
 */
export const useDeviceLocationStore = create<DeviceLocationState>((set, get) => {
  async function begin() {
    set({ status: 'locating' });
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        set({ status: 'denied' });
        return;
      }
      const last = await Location.getLastKnownPositionAsync().catch(() => null);
      if (last) set({ point: toPoint(last), accuracy: last.coords.accuracy ?? null, status: 'ready' });
      subscription?.remove();
      subscription = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, distanceInterval: 15, timeInterval: 5_000 },
        (position) => set({ point: toPoint(position), accuracy: position.coords.accuracy ?? null, status: 'ready' }),
      );
    } catch {
      if (get().point === null) set({ status: 'unavailable' });
    }
  }

  return {
    point: null,
    accuracy: null,
    status: 'idle',
    start: () => {
      if (get().status !== 'idle') return;
      void begin();
    },
    retry: () => {
      if (get().status === 'denied' && Platform.OS !== 'web') {
        // iOS only asks once; after a refusal the switch lives in Settings.
        void Linking.openSettings().catch(() => undefined);
      }
      void begin();
    },
  };
});

/** Starts the shared GPS watch on first use and returns the latest fix. */
export function useDeviceLocation() {
  const point = useDeviceLocationStore((state) => state.point);
  const status = useDeviceLocationStore((state) => state.status);
  const start = useDeviceLocationStore((state) => state.start);
  const retry = useDeviceLocationStore((state) => state.retry);
  useEffect(() => {
    start();
  }, [start]);
  return { point, status, retry };
}

/** Latest fix if the watch already has one, otherwise a one-off request. */
export async function currentDevicePoint(): Promise<GeoPoint> {
  const known = useDeviceLocationStore.getState().point;
  if (known) return known;
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) throw new Error('Байршлын зөвшөөрөл олгогдоогүй байна.');
  const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  return toPoint(position);
}

/** A name for a point tapped on the map: the street address when the phone can look it up. */
export async function describePoint(point: GeoPoint): Promise<PlaceSuggestion> {
  const addresses = await Location.reverseGeocodeAsync(point).catch(() => []);
  const address = addresses[0];
  const name = [address?.street, address?.name].filter((part, index, all) => part && all.indexOf(part) === index).join(' ') || address?.district || 'Газрын зураг дээр сонгосон цэг';
  const detail = [address?.district, address?.city].filter(Boolean).join(', ');
  return { id: `map-${point.latitude.toFixed(5)},${point.longitude.toFixed(5)}`, name, address: detail || `${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}`, location: point };
}

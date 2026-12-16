import type { ReactNode } from 'react';

import type { GeoPoint } from '@/features/maps/types';

export type GeoStopTone = 'stop' | 'pickup' | 'dropoff' | 'done';
export type GeoStop = { id: string; label: string; location: GeoPoint; tone?: GeoStopTone; badge?: string };

/** A real street map for the driver screens (Apple Maps on iOS Expo Go, Google elsewhere). */
export type DriverGeoMapProps = {
  height: number;
  stops: readonly GeoStop[];
  car?: GeoPoint | null;
  route?: readonly GeoPoint[];
  /** A circle around the car showing the pickup radius. */
  radiusMeters?: number;
  radiusTone?: 'indigo' | 'lime';
  onPress?: (point: GeoPoint) => void;
  /** Overlays (pills, search hint) drawn above the map. */
  children?: ReactNode;
  accessibilityLabel?: string;
};

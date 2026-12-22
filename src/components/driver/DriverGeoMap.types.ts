import type { ReactNode } from 'react';

import type { GeoPoint } from '@/features/maps/types';

/** `route`: the start or end of the driver's active recurring route. */
export type GeoStopTone = 'stop' | 'pickup' | 'dropoff' | 'done' | 'route';
export type GeoStop = { id: string; label: string; location: GeoPoint; tone?: GeoStopTone; badge?: string };

/** A real street map for the driver screens (Apple Maps on iOS Expo Go, Google elsewhere). */
export type DriverGeoMapProps = {
  height: number;
  stops: readonly GeoStop[];
  car?: GeoPoint | null;
  route?: readonly GeoPoint[];
  /** Other ways the driver could go, drawn thin and grey under the chosen `route`. */
  alternatives?: readonly (readonly GeoPoint[])[];
  /** The active recurring route: a wide lime band with a dark edge, drawn under everything else. */
  commute?: readonly GeoPoint[];
  /** A circle around the car showing the pickup radius. */
  radiusMeters?: number;
  radiusTone?: 'indigo' | 'lime';
  onPress?: (point: GeoPoint) => void;
  /** Overlays (pills, search hint) drawn above the map. */
  children?: ReactNode;
  accessibilityLabel?: string;
};

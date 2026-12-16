import type { GeoPoint } from '@/features/maps/types';

import { IllustratedRouteMap } from './IllustratedRouteMap';

/** An extra line under the main route: a driver's whole path, or a dashed walk. */
export type MapLineSpec = { id: string; coordinates: readonly GeoPoint[]; color: string; width?: number; dashed?: boolean };

export type MapMarkerSpec = {
  id: string;
  coordinate: GeoPoint;
  title: string;
  color: string;
  /** Short text inside the pin (web glyph / native badge). */
  glyph?: string;
  /** 'label' = text pill, 'dot' = haloed point; default is a round badge. */
  variant?: 'badge' | 'label' | 'dot';
  /** Label text color (default white). */
  textColor?: string;
  onPress?: () => void;
  /** Include in the camera fit. Set false for moving markers (e.g. a live car). */
  fit?: boolean;
};

export type GoogleRouteMapProps = {
  origin?: GeoPoint | null;
  destination?: GeoPoint | null;
  routeCoordinates?: readonly GeoPoint[];
  encodedPolyline?: string;
  compact?: boolean;
  /** Stretch to the parent instead of the fixed card height (full-screen maps). */
  fill?: boolean;
  routeColor?: string;
  dashed?: boolean;
  markers?: readonly MapMarkerSpec[];
  lines?: readonly MapLineSpec[];
  /** Called with the tapped coordinate; used for picking a point on the map. */
  onPressMap?: (point: GeoPoint) => void;
};

/** Platforms without a real map; see the .native and .web variants. */
export function GoogleRouteMap(props: GoogleRouteMapProps) {
  return <IllustratedRouteMap {...props} />;
}

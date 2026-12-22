export type GeoPoint = {
  latitude: number;
  longitude: number;
};

export type PlaceSuggestion = {
  id: string;
  name: string;
  address: string;
  location: GeoPoint;
};

export type RouteDetails = {
  distanceMeters: number;
  distanceKm: number;
  durationSeconds: number;
  durationMinutes: number;
  encodedPolyline: string;
  coordinates: readonly GeoPoint[];
  /** Google's summary of the way, e.g. "Энхтайваны өргөн чөлөө" (absent offline). */
  description?: string;
  /** DEFAULT_ROUTE, DEFAULT_ROUTE_ALTERNATE or FUEL_EFFICIENT from Google. */
  labels?: readonly string[];
};

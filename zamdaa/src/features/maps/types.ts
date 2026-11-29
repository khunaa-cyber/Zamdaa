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
};

import type { GeoPoint } from '@/features/maps/types';

export type DriverSummary = {
  id: string;
  name: string;
  rating: number;
  vehicle: string;
  plateNumber: string;
  availableSeats: number;
  arrivalMinutes: number;
  sharedDistanceKm: number;
  additionalDetourKm: number;
  completedTrips: number;
  verified: boolean;
  /** Passengers splitting the fare, this one included. Demo drivers use the demo assumption. */
  sharedBy?: number;
  /** Where a published route really starts and ends. */
  route?: { origin: GeoPoint; destination: GeoPoint };
  /** The road path the driver follows; passengers walk to it. */
  path?: readonly GeoPoint[];
  /** Names of the route's ends when known (demo routes); live routes look their addresses up. */
  routeName?: { from: string; to: string };
  /** When the car leaves its start. */
  departureIso?: string;
  /** The largest detour the driver accepts (km); the server refuses requests beyond it. */
  maxDetourKm?: number;
};

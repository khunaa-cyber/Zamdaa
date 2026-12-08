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
};

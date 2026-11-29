export type MatchCandidate = {
  id: string;
  approved: boolean;
  active: boolean;
  availableSeats: number;
  additionalDetourKm: number;
  departureDifferenceMinutes: number;
  pickupInRouteOrder: boolean;
  dropoffAfterPickup: boolean;
  farePerPassenger: number;
};

export type MatchOptions = { maxDetourKm?: number; maxDepartureDifferenceMinutes?: number };

export function isRouteCompatible(candidate: MatchCandidate, options: MatchOptions = {}): boolean {
  const maxDetour = options.maxDetourKm ?? 1.5;
  const maxDifference = options.maxDepartureDifferenceMinutes ?? 10;
  return candidate.approved
    && candidate.active
    && candidate.availableSeats >= 1
    && candidate.pickupInRouteOrder
    && candidate.dropoffAfterPickup
    && candidate.additionalDetourKm <= maxDetour
    && candidate.departureDifferenceMinutes <= maxDifference;
}

export function rankCandidates(candidates: MatchCandidate[], options: MatchOptions = {}): MatchCandidate[] {
  return candidates
    .filter((candidate) => isRouteCompatible(candidate, options))
    .sort((left, right) =>
      left.additionalDetourKm - right.additionalDetourKm
      || left.departureDifferenceMinutes - right.departureDifferenceMinutes
      || right.availableSeats - left.availableSeats
      || left.farePerPassenger - right.farePerPassenger
      || left.id.localeCompare(right.id));
}

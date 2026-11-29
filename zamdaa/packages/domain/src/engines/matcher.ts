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
  preferencesSatisfied?: boolean;
};

function isNonNegativeFinite(value: number): boolean {
  return Number.isFinite(value) && value >= 0;
}

export function isRouteCompatible(
  candidate: MatchCandidate,
  maxDetourKm = 1.5,
  maxDepartureDifferenceMinutes = 10,
): boolean {
  return candidate.approved
    && candidate.active
    && Number.isInteger(candidate.availableSeats)
    && candidate.availableSeats >= 1
    && candidate.pickupInRouteOrder
    && candidate.dropoffAfterPickup
    && candidate.preferencesSatisfied !== false
    && isNonNegativeFinite(candidate.additionalDetourKm)
    && candidate.additionalDetourKm <= maxDetourKm
    && Number.isFinite(candidate.departureDifferenceMinutes)
    && Math.abs(candidate.departureDifferenceMinutes) <= maxDepartureDifferenceMinutes
    && isNonNegativeFinite(candidate.farePerPassenger);
}

export function rankCandidates(
  candidates: readonly MatchCandidate[],
  maxDetourKm = 1.5,
  maxDepartureDifferenceMinutes = 10,
): MatchCandidate[] {
  return candidates
    .filter((candidate) => isRouteCompatible(candidate, maxDetourKm, maxDepartureDifferenceMinutes))
    .sort((a, b) =>
      a.additionalDetourKm - b.additionalDetourKm
      || Math.abs(a.departureDifferenceMinutes) - Math.abs(b.departureDifferenceMinutes)
      || b.availableSeats - a.availableSeats
      || a.farePerPassenger - b.farePerPassenger
      || a.id.localeCompare(b.id));
}

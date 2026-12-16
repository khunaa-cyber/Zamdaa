import type { ProfileGender, ProfileStats, TripRecord, TripRole } from './types';

export function calculateProfileStats(trips: readonly TripRecord[], role?: TripRole): ProfileStats {
  const completed = trips.filter((trip) => trip.status === 'completed' && (role === undefined || trip.role === role));
  let totalSavedMnt = 0;
  let totalCo2SavedKg = 0;
  let driverRevenueMnt = 0;
  for (const trip of completed) {
    totalCo2SavedKg += trip.co2SavedKg;
    if (trip.role === 'passenger') totalSavedMnt += Math.max(0, trip.taxiBenchmarkMnt - trip.amountMnt);
    else driverRevenueMnt += trip.amountMnt;
  }
  return {
    completedTrips: completed.length,
    totalSavedMnt,
    totalCo2SavedKg: Math.round(totalCo2SavedKg * 10) / 10,
    driverRevenueMnt,
  };
}

/** One wording for the trip count, so the profile card and the history list always agree. */
export function tripCountLabel(trips: readonly TripRecord[], role: TripRole): string {
  const own = trips.filter((trip) => trip.role === role);
  const cancelled = own.filter((trip) => trip.status === 'cancelled').length;
  return `${own.length - cancelled} дууссан${cancelled > 0 ? ` · ${cancelled} цуцлагдсан` : ''}`;
}

/** Masks a Mongolian phone number as `+976 9••• ••89`. */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '').replace(/^976/, '');
  if (digits.length === 0) return 'Утасны дугаар нэмээгүй';
  if (digits.length !== 8) return '+976 •••• ••••';
  return `+976 ${digits[0]}••• ••${digits.slice(6)}`;
}

export function initialsOf(fullName: string): string {
  const first = fullName.trim().charAt(0);
  return first ? first.toUpperCase() : '?';
}

export const genderLabels: Record<ProfileGender, string> = {
  female: 'Эмэгтэй',
  male: 'Эрэгтэй',
  unspecified: 'Хэлэхгүй',
};

const monthNames = ['1-р сар', '2-р сар', '3-р сар', '4-р сар', '5-р сар', '6-р сар', '7-р сар', '8-р сар', '9-р сар', '10-р сар', '11-р сар', '12-р сар'] as const;

export function formatTripDate(dateIso: string): string {
  const date = new Date(dateIso);
  if (Number.isNaN(date.getTime())) return '';
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${monthNames[date.getMonth()]} ${date.getDate()} · ${hours}:${minutes}`;
}

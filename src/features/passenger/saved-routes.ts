import type { PlaceSuggestion } from '@/features/maps/types';

/**
 * A passenger's saved route: the trip they take again and again (home → work
 * at 08:00 on weekdays) and how long before it they want a reminder. Kept on
 * the device; nothing here is a booking.
 */

/** 1 = Даваа … 7 = Ням, as on the driver side. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export const weekdays: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 7];
export const weekdayShort: Record<Weekday, string> = { 1: 'Да', 2: 'Мя', 3: 'Лх', 4: 'Пү', 5: 'Ба', 6: 'Бя', 7: 'Ня' };

/** Minutes before departure; 0 means no reminder. */
export const reminderOptions = [0, 5, 10, 15, 30, 60] as const;
export type ReminderMinutes = (typeof reminderOptions)[number];

export type SavedRoute = {
  id: string;
  pickup: PlaceSuggestion;
  destination: PlaceSuggestion;
  /** 'HH:MM', 24-hour. */
  time: string;
  days: Weekday[];
  remindMinutes: ReminderMinutes;
};

export type SavedRouteDraft = Omit<SavedRoute, 'id'>;

export const MAX_SAVED_ROUTES = 10;
const MINUTES_PER_DAY = 24 * 60;
const MINUTES_PER_WEEK = 7 * MINUTES_PER_DAY;

function clock(time: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : null;
}

const CURRENT_LOCATION_IDS = new Set(['current-location', 'current']);
const GENERIC_ADDRESSES = new Set(['Таны одоогийн байршил', 'Демо байршил']);

/**
 * "Одоогийн байршил" means wherever the phone is; a saved route keeps the
 * point it was saved at, so it gets that point's address as its name.
 */
export function pinnedPlace(place: PlaceSuggestion): PlaceSuggestion {
  if (!CURRENT_LOCATION_IDS.has(place.id)) return place;
  const name = place.address && !GENERIC_ADDRESSES.has(place.address) ? place.address : 'Хадгалсан цэг';
  return { ...place, id: `pinned-${place.location.latitude.toFixed(5)},${place.location.longitude.toFixed(5)}`, name };
}

/** What is wrong with a draft, in words for the passenger; null when it can be saved. */
export function savedRouteError(draft: SavedRouteDraft): string | null {
  if (clock(draft.time) === null) return 'Хөдлөх цагаа сонгоно уу.';
  if (draft.days.length === 0) return 'Ядаж нэг гараг сонгоно уу.';
  const [a, b] = [draft.pickup.location, draft.destination.location];
  if (Math.abs(a.latitude - b.latitude) < 1e-5 && Math.abs(a.longitude - b.longitude) < 1e-5) return 'Авах цэг, очих газар хоёр ижил байна.';
  return null;
}

/** Whether the passenger already saved this trip at this time (to avoid duplicates). */
export function sameRoute(a: SavedRouteDraft, b: SavedRouteDraft): boolean {
  const near = (x: PlaceSuggestion, y: PlaceSuggestion) => Math.abs(x.location.latitude - y.location.latitude) < 1e-4 && Math.abs(x.location.longitude - y.location.longitude) < 1e-4;
  return a.time === b.time && near(a.pickup, b.pickup) && near(a.destination, b.destination);
}

/** "Да–Ба", "Бүх өдөр", "Бя, Ня". */
export function daysLabel(days: readonly Weekday[]): string {
  const sorted = [...new Set(days)].sort((x, y) => x - y);
  if (sorted.length === 7) return 'Өдөр бүр';
  if (sorted.join() === '1,2,3,4,5') return 'Ажлын өдөр';
  if (sorted.join() === '6,7') return 'Амралтын өдөр';
  return sorted.map((day) => weekdayShort[day]).join(', ');
}

/** Minutes since Monday 00:00 for a weekday and clock time. */
const weekMinute = (day: Weekday, minuteOfDay: number) => (day - 1) * MINUTES_PER_DAY + minuteOfDay;
/** Monday-based weekday of a Date. */
const weekdayOf = (date: Date): Weekday => (date.getDay() === 0 ? 7 : date.getDay()) as Weekday;

/**
 * When the reminders go off, one per chosen day: departure minus the lead
 * time, moved to the day before when it crosses midnight. Weekdays here are
 * the notification system's: 1 = Sunday … 7 = Saturday.
 */
export function reminderTriggers(route: Pick<SavedRoute, 'time' | 'days' | 'remindMinutes'>): { weekday: number; hour: number; minute: number }[] {
  const departure = clock(route.time);
  if (departure === null || route.remindMinutes === 0) return [];
  const triggers = [...new Set(route.days)].map((day) => {
    const at = (((weekMinute(day, departure) - route.remindMinutes) % MINUTES_PER_WEEK) + MINUTES_PER_WEEK) % MINUTES_PER_WEEK;
    const mondayBased = Math.floor(at / MINUTES_PER_DAY) + 1;
    const minuteOfDay = at % MINUTES_PER_DAY;
    return { weekday: (mondayBased % 7) + 1, hour: Math.floor(minuteOfDay / 60), minute: minuteOfDay % 60 };
  });
  return triggers.sort((x, y) => x.weekday - y.weekday || x.hour - y.hour || x.minute - y.minute);
}

/** The next time this route leaves, strictly after `now`. */
export function nextDeparture(route: Pick<SavedRoute, 'time' | 'days'>, now: Date): Date | null {
  const departure = clock(route.time);
  if (departure === null || route.days.length === 0) return null;
  for (let offset = 0; offset <= 7; offset += 1) {
    const candidate = new Date(now);
    candidate.setDate(now.getDate() + offset);
    candidate.setHours(Math.floor(departure / 60), departure % 60, 0, 0);
    if (route.days.includes(weekdayOf(candidate)) && candidate.getTime() > now.getTime()) return candidate;
  }
  return null;
}

/**
 * The saved route leaving soonest within `withinMinutes` (default: its own
 * reminder lead, at least 30 min), for the "leaving soon" card in the app.
 * Works where phone notifications don't (web, or permission refused).
 */
export function upcomingRoute(routes: readonly SavedRoute[], now: Date, withinMinutes?: number): { route: SavedRoute; departure: Date; minutesLeft: number } | null {
  let best: { route: SavedRoute; departure: Date; minutesLeft: number } | null = null;
  for (const route of routes) {
    const departure = nextDeparture(route, now);
    if (!departure) continue;
    const minutesLeft = Math.ceil((departure.getTime() - now.getTime()) / 60_000);
    const window = withinMinutes ?? Math.max(30, route.remindMinutes);
    if (minutesLeft <= window && (!best || departure < best.departure)) best = { route, departure, minutesLeft };
  }
  return best;
}

/** "Гэр → Ажил". */
export function routeTitle(route: Pick<SavedRoute, 'pickup' | 'destination'>): string {
  return `${route.pickup.name} → ${route.destination.name}`;
}

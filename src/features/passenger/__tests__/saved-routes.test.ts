import { describe, expect, it } from 'vitest';

import { daysLabel, nextDeparture, pinnedPlace, reminderTriggers, routeTitle, sameRoute, savedRouteError, upcomingRoute, type SavedRoute } from '../saved-routes';

const place = (id: string, name: string, latitude: number, longitude: number) => ({ id, name, address: name, location: { latitude, longitude } });
const home = place('home', 'Баянгол', 47.923, 106.872);
const work = place('work', 'Сүхбаатарын талбай', 47.9178, 106.9192);
const route = (patch: Partial<SavedRoute> = {}): SavedRoute => ({ id: 'r1', pickup: home, destination: work, time: '08:00', days: [1, 2, 3, 4, 5], remindMinutes: 15, ...patch });

describe('saved routes', () => {
  it('needs a time, a day and two different places', () => {
    expect(savedRouteError(route())).toBeNull();
    expect(savedRouteError(route({ days: [] }))).toMatch(/гараг/);
    expect(savedRouteError(route({ time: '25:00' }))).toMatch(/цаг/);
    expect(savedRouteError(route({ destination: home }))).toMatch(/ижил/);
  });

  it('names days and routes', () => {
    expect(daysLabel([5, 1, 2, 3, 4])).toBe('Ажлын өдөр');
    expect(daysLabel([1, 2, 3, 4, 5, 6, 7])).toBe('Өдөр бүр');
    expect(daysLabel([7, 6])).toBe('Амралтын өдөр');
    expect(daysLabel([3, 1])).toBe('Да, Лх');
    expect(routeTitle(route())).toBe('Баянгол → Сүхбаатарын талбай');
  });

  it('saves "current location" as the point it was, named by its address', () => {
    const here = { id: 'current-location', name: 'Одоогийн байршил', address: 'Баянгол, 3-р хороолол', location: { latitude: 47.923, longitude: 106.872 } };
    expect(pinnedPlace(here)).toMatchObject({ name: 'Баянгол, 3-р хороолол', location: here.location });
    expect(pinnedPlace({ ...here, address: 'Таны одоогийн байршил' }).name).toBe('Хадгалсан цэг');
    expect(pinnedPlace(work)).toBe(work);
  });

  it('spots the same trip at the same time', () => {
    expect(sameRoute(route(), route({ days: [6] }))).toBe(true);
    expect(sameRoute(route(), route({ time: '08:30' }))).toBe(false);
  });

  it('reminds the lead time before departure, in the notification weekdays (1 = Sunday)', () => {
    expect(reminderTriggers(route({ days: [1, 3] }))).toEqual([
      { weekday: 2, hour: 7, minute: 45 },
      { weekday: 4, hour: 7, minute: 45 },
    ]);
    expect(reminderTriggers(route({ remindMinutes: 0 }))).toEqual([]);
  });

  it('moves a reminder to the day before when it crosses midnight, Monday back to Sunday', () => {
    expect(reminderTriggers(route({ time: '00:10', days: [1], remindMinutes: 30 }))).toEqual([{ weekday: 1, hour: 23, minute: 40 }]);
    expect(reminderTriggers(route({ time: '00:10', days: [7], remindMinutes: 30 }))).toEqual([{ weekday: 7, hour: 23, minute: 40 }]);
  });

  it('finds the next departure on a chosen day', () => {
    // 2026-12-23 is a Wednesday.
    const wednesdayMorning = new Date(2026, 11, 23, 7, 50);
    expect(nextDeparture(route(), wednesdayMorning)).toEqual(new Date(2026, 11, 23, 8, 0));
    const fridayEvening = new Date(2026, 11, 25, 9, 0);
    expect(nextDeparture(route(), fridayEvening)).toEqual(new Date(2026, 11, 28, 8, 0));
  });

  it('shows a route leaving soon in the app', () => {
    const now = new Date(2026, 11, 23, 7, 48);
    expect(upcomingRoute([route()], now)).toMatchObject({ minutesLeft: 12 });
    expect(upcomingRoute([route({ time: '08:40' })], now)).toBeNull();
    expect(upcomingRoute([route({ time: '08:40', remindMinutes: 60 })], now)?.route.time).toBe('08:40');
  });
});

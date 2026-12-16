import { describe, expect, it } from 'vitest';

import { validateProfileDetails } from '../schema';
import { calculateProfileStats, maskPhone, tripCountLabel } from '../selectors';
import type { TripRecord } from '../types';

function trip(overrides: Partial<TripRecord>): TripRecord {
  return {
    id: 't', role: 'passenger', from: 'A', to: 'B', dateIso: '2026-12-01T09:00:00',
    amountMnt: 3_000, taxiBenchmarkMnt: 10_000, co2SavedKg: 1.25, seats: 1,
    counterpartName: 'X', status: 'completed', ...overrides,
  };
}

describe('profile stats', () => {
  const trips = [
    trip({ id: '1' }),
    trip({ id: '2', role: 'driver', amountMnt: 8_000, co2SavedKg: 2 }),
    trip({ id: '3', status: 'cancelled' }),
  ];

  it('counts only completed trips for the role', () => {
    expect(calculateProfileStats(trips, 'passenger')).toEqual({ completedTrips: 1, totalSavedMnt: 7_000, totalCo2SavedKg: 1.3, driverRevenueMnt: 0 });
    expect(calculateProfileStats(trips, 'driver')).toEqual({ completedTrips: 1, totalSavedMnt: 0, totalCo2SavedKg: 2, driverRevenueMnt: 8_000 });
  });

  it('labels the same number of finished trips as the stats', () => {
    expect(tripCountLabel(trips, 'passenger')).toBe('1 дууссан · 1 цуцлагдсан');
    expect(tripCountLabel(trips, 'driver')).toBe('1 дууссан');
  });

  it('never reports negative savings', () => {
    expect(calculateProfileStats([trip({ amountMnt: 12_000 })]).totalSavedMnt).toBe(0);
  });
});

describe('maskPhone', () => {
  it('masks the middle digits', () => {
    expect(maskPhone('99112289')).toBe('+976 9••• ••89');
    expect(maskPhone('+976 9911-2289')).toBe('+976 9••• ••89');
  });

  it('labels a missing number', () => {
    expect(maskPhone('')).toBe('Утасны дугаар нэмээгүй');
  });

  it('hides malformed numbers completely', () => {
    expect(maskPhone('123')).toBe('+976 •••• ••••');
  });
});

describe('validateProfileDetails', () => {
  it('normalises a valid phone number', () => {
    expect(validateProfileDetails({ fullName: '  Сараа ', phone: '+976 9911 2289', gender: 'female' }))
      .toEqual({ ok: true, value: { fullName: 'Сараа', phone: '99112289', gender: 'female' } });
  });

  it('allows an empty phone number', () => {
    expect(validateProfileDetails({ fullName: 'Сараа', phone: '', gender: 'unspecified' }))
      .toEqual({ ok: true, value: { fullName: 'Сараа', phone: '', gender: 'unspecified' } });
  });

  it('returns Mongolian field errors', () => {
    const result = validateProfileDetails({ fullName: 'С', phone: '1234', gender: 'male' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.fullName).toBeDefined();
      expect(result.errors.phone).toBeDefined();
    }
  });
});

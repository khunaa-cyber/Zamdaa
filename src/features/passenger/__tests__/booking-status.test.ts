import { describe, expect, it } from 'vitest';

import { bookingStatusCard, ENDED_VISIBLE_MS } from '../booking-status';

const now = Date.parse('2026-12-22T09:00:00Z');
const booking = (patch: Partial<Parameters<typeof bookingStatusCard>[0] & object> = {}) => ({
  status: 'REQUESTED' as const, cancelReason: null, updatedAt: new Date(now).toISOString(),
  expiresAt: new Date(now + 125_000).toISOString(), route: { driverName: 'Бат' }, ...patch,
});

describe('home booking status', () => {
  it('always gives the next step for a live request', () => {
    expect(bookingStatusCard(booking(), now)).toMatchObject({ tone: 'waiting', action: 'open', detail: 'Бат · 2:05 үлдсэн' });
    expect(bookingStatusCard(booking({ status: 'ACCEPTED' }), now)).toMatchObject({ tone: 'good', action: 'open', actionLabel: 'Суух код, машин харах' });
    expect(bookingStatusCard(booking({ status: 'IN_PROGRESS' }), now)).toMatchObject({ tone: 'good', action: 'open' });
  });

  it('says what ended a request and offers another driver', () => {
    expect(bookingStatusCard(booking({ status: 'REJECTED' }), now)).toMatchObject({ tone: 'ended', title: 'Жолооч татгалзлаа', action: 'search' });
    expect(bookingStatusCard(booking({ status: 'EXPIRED' }), now)?.title).toBe('Жолоочоос хариу ирсэнгүй');
    expect(bookingStatusCard(booking({ status: 'CANCELLED', cancelReason: 'driver' }), now)?.title).toBe('Жолооч захиалгыг цуцаллаа');
    expect(bookingStatusCard(booking({ status: 'CANCELLED', cancelReason: 'passenger' }), now)?.title).toBe('Та захиалгаа цуцаллаа');
    expect(bookingStatusCard(booking({ status: 'CANCELLED', cancelReason: 'no_show' }), now)?.title).toBe('Жолооч таныг ирээгүй гэж тэмдэглэлээ');
  });

  it('stops talking about old endings and finished rides', () => {
    const old = new Date(now - ENDED_VISIBLE_MS - 1).toISOString();
    expect(bookingStatusCard(booking({ status: 'REJECTED', updatedAt: old }), now)).toBeNull();
    expect(bookingStatusCard(booking({ status: 'COMPLETED' }), now)).toBeNull();
    expect(bookingStatusCard(null, now)).toBeNull();
    // A closed route hides the driver's name; the card still reads.
    expect(bookingStatusCard(booking({ route: null }), now)?.detail).toMatch(/^Жолооч/);
  });
});

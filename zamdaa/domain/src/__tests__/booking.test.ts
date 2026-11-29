import { describe, expect, it } from 'vitest';
import { canTransitionBooking } from '../state-machines/booking';
describe('booking state machine', () => {
  it('allows requested to accepted', () => expect(canTransitionBooking('REQUESTED', 'ACCEPTED')).toBe(true));
  it('rejects skipped PIN verification', () => expect(canTransitionBooking('DRIVER_ARRIVED', 'IN_PROGRESS')).toBe(false));
  it('allows terminal completion', () => expect(canTransitionBooking('IN_PROGRESS', 'COMPLETED')).toBe(true));
});

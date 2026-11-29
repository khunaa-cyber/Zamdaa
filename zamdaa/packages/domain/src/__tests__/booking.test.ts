import { describe, expect, it } from 'vitest';
import { applyPaymentCallback, canTransitionBooking, reserveSeat, transitionBooking } from '../state-machines/booking';

describe('booking', () => {
  it('allows the complete validated state path', () => {
    expect(transitionBooking('REQUESTED', 'ACCEPTED')).toBe('ACCEPTED');
    expect(transitionBooking('DRIVER_ARRIVED', 'PIN_VERIFIED')).toBe('PIN_VERIFIED');
    expect(transitionBooking('IN_PROGRESS', 'COMPLETED')).toBe('COMPLETED');
  });

  it('rejects skipped PIN and terminal-state transitions', () => {
    expect(canTransitionBooking('DRIVER_ARRIVED', 'IN_PROGRESS')).toBe(false);
    expect(() => transitionBooking('EXPIRED', 'ACCEPTED')).toThrow();
  });

  it('makes a repeated seat request idempotent', () => {
    const first = reserveSeat({ capacity: 2, reserved: 0, processedRequestIds: [] }, 'request-1');
    const duplicate = reserveSeat(first, 'request-1');
    expect(first.reserved).toBe(1);
    expect(duplicate.reserved).toBe(1);
  });

  it('rejects concurrent requests after capacity is reached', () => {
    const full = reserveSeat({ capacity: 1, reserved: 0, processedRequestIds: [] }, 'request-1');
    expect(() => reserveSeat(full, 'request-2')).toThrow('No seats');
  });

  it('handles duplicate payment callbacks idempotently', () => {
    const first = applyPaymentCallback('PENDING', 'callback-1', []);
    const duplicate = applyPaymentCallback(first.status, 'callback-1', first.processedCallbackIds);
    expect(first.status).toBe('PAID');
    expect(duplicate.processedCallbackIds).toHaveLength(1);
  });
});

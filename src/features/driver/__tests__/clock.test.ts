import { describe, expect, it } from 'vitest';

import { clockMinuteOptions, clockMinutes, formatClockMinutes, shiftClock, withHour, withMinute } from '../clock';

describe('route clock', () => {
  it('reads and writes HH:MM', () => {
    expect(clockMinutes('07:30')).toBe(450);
    expect(clockMinutes('7:05')).toBe(425);
    expect(formatClockMinutes(450)).toBe('07:30');
    expect(formatClockMinutes(-5)).toBe('23:55');
  });

  it('steps by five minutes onto the grid and wraps at midnight', () => {
    expect(shiftClock('07:30', 5)).toBe('07:35');
    expect(shiftClock('07:30', -5)).toBe('07:25');
    expect(shiftClock('07:43', 5)).toBe('07:45');
    expect(shiftClock('07:43', -5)).toBe('07:40');
    expect(shiftClock('23:55', 5)).toBe('00:00');
    expect(shiftClock('00:00', -5)).toBe('23:55');
  });

  it('changes the hour or the minute alone', () => {
    expect(withHour('07:45', 18)).toBe('18:45');
    expect(withMinute('07:45', 10)).toBe('07:10');
  });

  it('offers every 5 minutes and keeps an off-grid minute', () => {
    expect(clockMinuteOptions('07:30')).toHaveLength(12);
    expect(clockMinuteOptions('18:12')).toContain(12);
  });
});

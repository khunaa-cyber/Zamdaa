/** "HH:MM" times of day for recurring routes. Pure, so the picker and tests share it. */

const MINUTES_PER_DAY = 24 * 60;

export function clockMinutes(time: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!match) return 0;
  return (Number(match[1]) % 24) * 60 + (Number(match[2]) % 60);
}

export function formatClockMinutes(total: number): string {
  const minutes = ((Math.round(total) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/**
 * Moves a time by `step` minutes and lands on the step grid, wrapping past
 * midnight: 07:43 +5 → 07:45, 07:43 −5 → 07:40, 23:55 +5 → 00:00.
 */
export function shiftClock(time: string, step: number): string {
  const now = clockMinutes(time);
  const size = Math.abs(step);
  if (size === 0) return formatClockMinutes(now);
  const onGrid = now % size === 0;
  const next = step > 0 ? (onGrid ? now + size : Math.ceil(now / size) * size) : (onGrid ? now - size : Math.floor(now / size) * size);
  return formatClockMinutes(next);
}

export function withHour(time: string, hour: number): string {
  return formatClockMinutes(hour * 60 + (clockMinutes(time) % 60));
}

export function withMinute(time: string, minute: number): string {
  return formatClockMinutes(Math.floor(clockMinutes(time) / 60) * 60 + minute);
}

export const clockHours: readonly number[] = Array.from({ length: 24 }, (_, hour) => hour);

/** Every 5 minutes, plus the current minute when it is off the grid (e.g. an older 18:12 route). */
export function clockMinuteOptions(time: string): number[] {
  const grid = Array.from({ length: 12 }, (_, index) => index * 5);
  const current = clockMinutes(time) % 60;
  return grid.includes(current) ? grid : [...grid, current].sort((a, b) => a - b);
}

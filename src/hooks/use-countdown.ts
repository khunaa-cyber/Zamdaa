import { useEffect, useState } from 'react';

export function useCountdown(initialSeconds: number): number {
  const [seconds, setSeconds] = useState(initialSeconds);

  useEffect(() => {
    if (seconds <= 0) return;
    const timer = setTimeout(() => setSeconds((value) => Math.max(0, value - 1)), 1_000);
    return () => clearTimeout(timer);
  }, [seconds]);

  return seconds;
}

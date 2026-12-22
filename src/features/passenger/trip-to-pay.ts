import type { AuthStatus } from '@/features/auth/store';

/**
 * Whether the payment and receipt screens have a real trip to show. A guest
 * in demo mode always has the demo trip; everyone else needs the ride the app
 * just finished (its driver is set when the ride ends), never a made-up one.
 */
export function hasTripToPay(status: AuthStatus, selectedDriverId: string | null): boolean {
  return status === 'demo' || selectedDriverId !== null;
}

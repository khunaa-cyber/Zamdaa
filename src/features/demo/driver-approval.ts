import '@/features/database/auth-storage';

import { useAuthStore } from '@/features/auth/store';
import { useDemoStore } from './store';

/**
 * Remembers the demo driver approval on this device, separately for each account
 * and for guest demo mode. It is not a real verification, so it never goes to `driver_kyc`.
 */
const storageKey = () => `zamdaa.demo-driver-approved.${useAuthStore.getState().session?.user.id ?? 'guest'}`;

// Storage can be missing (server rendering) or blocked (private browsing); approval then lasts for the session only.
function withStorage<T>(action: (storage: Storage) => T, fallback: T): T {
  try {
    return typeof localStorage === 'undefined' ? fallback : action(localStorage);
  } catch {
    return fallback;
  }
}

export function approveCurrentDriver(): void {
  useDemoStore.getState().setDriverApproved(true);
  withStorage((storage) => storage.setItem(storageKey(), '1'), undefined);
}

/** Loads the approval of whoever is using the app now. Call after the session is restored or changes. */
export function restoreDriverApproval(): void {
  useDemoStore.getState().setDriverApproved(withStorage((storage) => storage.getItem(storageKey()) === '1', false));
}

export function forgetDriverApproval(): void {
  useDemoStore.getState().setDriverApproved(false);
  withStorage((storage) => storage.removeItem(storageKey()), undefined);
}

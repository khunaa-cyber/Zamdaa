import '@/features/database/auth-storage';

import { useAuthStore } from '@/features/auth/store';
import { useDemoStore } from './store';

/**
 * Guest demo mode only: remembers on this device that the demo checklist was finished.
 * A signed-in account never uses this flag; it needs a real driver profile
 * (features/driver/use-driver-access.ts), so the checklist cannot open the driver section for it.
 */
const GUEST_KEY = 'zamdaa.demo-driver-approved.guest';
const ACCOUNT_KEY_PREFIX = 'zamdaa.demo-driver-approved.';

const isGuest = () => useAuthStore.getState().status !== 'signedIn';

// Storage can be missing (server rendering) or blocked (private browsing); approval then lasts for the session only.
function withStorage<T>(action: (storage: Storage) => T, fallback: T): T {
  try {
    return typeof localStorage === 'undefined' ? fallback : action(localStorage);
  } catch {
    return fallback;
  }
}

export function approveCurrentDriver(): void {
  if (!isGuest()) return;
  useDemoStore.getState().setDriverApproved(true);
  withStorage((storage) => storage.setItem(GUEST_KEY, '1'), undefined);
}

/** Loads the guest approval. For a signed-in account it clears the flag an older build left behind. */
export function restoreDriverApproval(): void {
  if (!isGuest()) {
    useDemoStore.getState().setDriverApproved(false);
    const userId = useAuthStore.getState().session?.user.id;
    if (userId) withStorage((storage) => storage.removeItem(`${ACCOUNT_KEY_PREFIX}${userId}`), undefined);
    return;
  }
  useDemoStore.getState().setDriverApproved(withStorage((storage) => storage.getItem(GUEST_KEY) === '1', false));
}

export function forgetDriverApproval(): void {
  useDemoStore.getState().setDriverApproved(false);
  withStorage((storage) => storage.removeItem(GUEST_KEY), undefined);
}

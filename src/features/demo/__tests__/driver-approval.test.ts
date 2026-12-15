import type { Session } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/features/auth/store';
import { approveCurrentDriver, forgetDriverApproval, restoreDriverApproval } from '../driver-approval';
import { useDemoStore } from '../store';

const signIn = (id: string) => useAuthStore.getState().setSession({ user: { id } } as Session);
const approved = () => useDemoStore.getState().driverApproved;

/** What a restart or sign-out does to memory, followed by the restore on start-up. */
function restart() {
  useDemoStore.getState().resetDemo();
  restoreDriverApproval();
}

describe('driver approval', () => {
  beforeEach(() => {
    const items = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => { items.set(key, value); },
      removeItem: (key: string) => { items.delete(key); },
    });
    useDemoStore.getState().resetDemo();
    signIn('driver-a');
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('survives a restart', () => {
    approveCurrentDriver();
    restart();
    expect(approved()).toBe(true);
  });

  it('belongs to one account', () => {
    approveCurrentDriver();
    signIn('driver-b');
    restoreDriverApproval();
    expect(approved()).toBe(false);
    useAuthStore.getState().enterDemo();
    restoreDriverApproval();
    expect(approved()).toBe(false);
    signIn('driver-a');
    restoreDriverApproval();
    expect(approved()).toBe(true);
  });

  it('can be forgotten', () => {
    approveCurrentDriver();
    forgetDriverApproval();
    restart();
    expect(approved()).toBe(false);
  });

  it('still approves for the session when storage is blocked', () => {
    const blocked = () => { throw new Error('blocked'); };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked, removeItem: blocked });
    approveCurrentDriver();
    expect(approved()).toBe(true);
    expect(restoreDriverApproval).not.toThrow();
  });
});

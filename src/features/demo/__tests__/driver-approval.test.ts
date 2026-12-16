import type { Session } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/features/auth/store';
import { approveCurrentDriver, forgetDriverApproval, restoreDriverApproval } from '../driver-approval';
import { useDemoStore } from '../store';

const signIn = (id: string) => useAuthStore.getState().setSession({ user: { id } } as Session);
const approved = () => useDemoStore.getState().driverApproved;
let items: Map<string, string>;

/** What a restart or sign-out does to memory, followed by the restore on start-up. */
function restart() {
  useDemoStore.getState().resetDemo();
  restoreDriverApproval();
}

describe('demo driver approval', () => {
  beforeEach(() => {
    items = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => { items.set(key, value); },
      removeItem: (key: string) => { items.delete(key); },
    });
    useDemoStore.getState().resetDemo();
    useAuthStore.getState().enterDemo();
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('survives a restart in guest demo mode', () => {
    approveCurrentDriver();
    restart();
    expect(approved()).toBe(true);
  });

  it('never approves a signed-in account', () => {
    signIn('driver-a');
    approveCurrentDriver();
    expect(approved()).toBe(false);
    restart();
    expect(approved()).toBe(false);
  });

  it('does not carry the guest approval into an account', () => {
    approveCurrentDriver();
    signIn('driver-a');
    restoreDriverApproval();
    expect(approved()).toBe(false);
  });

  it('clears an approval an older build stored for an account', () => {
    items.set('zamdaa.demo-driver-approved.driver-a', '1');
    signIn('driver-a');
    restoreDriverApproval();
    expect(approved()).toBe(false);
    expect(items.has('zamdaa.demo-driver-approved.driver-a')).toBe(false);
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

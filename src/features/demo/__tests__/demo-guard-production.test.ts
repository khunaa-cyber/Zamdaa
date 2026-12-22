import { describe, expect, it, vi } from 'vitest';

// A production build without EXPO_PUBLIC_ALLOW_DEMO.
vi.mock('@/features/demo/guard', () => ({ DEMO_ALLOWED: false, isDemoAllowed: () => false }));
vi.mock('@/features/database/supabase', () => ({ supabase: null, isSupabaseConfigured: false }));

describe('demo mode in a production build', () => {
  it('cannot be entered, so made-up drivers and prices never show', async () => {
    const { useAuthStore } = await import('@/features/auth/store');
    useAuthStore.getState().enterDemo();
    expect(useAuthStore.getState().status).not.toBe('demo');
  });

  it('reads live drivers whenever the backend is configured', async () => {
    vi.resetModules();
    vi.doMock('@/features/database/supabase', () => ({ supabase: {}, isSupabaseConfigured: true }));
    const listPublishedDrivers = vi.fn(async () => []);
    vi.doMock('@/features/database/driver-route-repository', () => ({ listPublishedDrivers }));
    const { getAvailableDrivers } = await import('@/features/demo/service');
    const result = await getAvailableDrivers(false, 'user-1');
    expect(result.source).toBe('supabase');
    expect(result.drivers).toEqual([]);
    expect(listPublishedDrivers).toHaveBeenCalledWith(false, 'user-1');
  });
});

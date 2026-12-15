import { listPublishedDrivers, type DriverListResult } from '@/features/database/driver-route-repository';
import { isSupabaseConfigured } from '@/features/database/supabase';
import { demoDrivers } from './fixtures';

export async function getAvailableDrivers(womenOnly: boolean, userId: string | null = null): Promise<DriverListResult> {
  if (!isSupabaseConfigured) {
    return { drivers: demoDrivers, source: 'demo' };
  }

  return {
    drivers: await listPublishedDrivers(womenOnly, userId),
    source: 'supabase',
  };
}

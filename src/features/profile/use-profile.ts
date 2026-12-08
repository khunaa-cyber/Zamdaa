import { useQuery } from '@tanstack/react-query';

import { fetchProfile } from '@/features/database/profile-repository';
import { isSupabaseConfigured } from '@/features/database/supabase';
import { demoProfile, demoProfileId } from './fixtures';
import { useProfileStore } from './store';
import type { ProfileSource, ProfileView } from './types';

export type ProfileState = {
  profile: ProfileView;
  source: ProfileSource;
  isLoading: boolean;
  errorMessage: string | null;
  hasLocalEdits: boolean;
  retry: () => void;
};

export function useProfile(): ProfileState {
  const localEdits = useProfileStore((state) => state.localEdits);
  const query = useQuery({
    queryKey: ['profile', demoProfileId],
    queryFn: () => fetchProfile(demoProfileId),
    enabled: isSupabaseConfigured,
  });

  const base = query.data ?? demoProfile;
  return {
    profile: localEdits ? { ...base, ...localEdits } : base,
    source: query.data ? 'supabase' : 'demo',
    isLoading: isSupabaseConfigured && query.isPending,
    errorMessage: query.error instanceof Error ? query.error.message : null,
    hasLocalEdits: localEdits !== null,
    retry: () => { void query.refetch(); },
  };
}

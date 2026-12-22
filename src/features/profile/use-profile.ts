import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { toAuthMessage } from '@/features/auth/errors';
import { useAuthStore } from '@/features/auth/store';
import { fetchOwnProfile, fetchPublicProfile, ProfileSaveError, updateProfile } from '@/features/database/profile-repository';
import { isSupabaseConfigured } from '@/features/database/supabase';
import { demoProfile, demoProfileId } from './fixtures';
import { useProfileStore } from './store';
import type { ProfileDetails, ProfileSource, ProfileView } from './types';

/** account: a signed-in Supabase user. demo: guest mode reading the seeded demo row. */
export type ProfileMode = 'account' | 'demo';

export type ProfileState = {
  profile: ProfileView;
  email: string | null;
  mode: ProfileMode;
  source: ProfileSource;
  isLoading: boolean;
  errorMessage: string | null;
  hasLocalEdits: boolean;
  retry: () => void;
};

function useAccount() {
  const status = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.session?.user ?? null);
  return status === 'signedIn' && user ? user : null;
}

const profileKey = (profileId: string) => ['profile', profileId] as const;

/** Guests may not read phone and gender from the database, so the demo values fill them in. */
async function fetchDemoProfile(): Promise<ProfileView> {
  const { phone, gender } = demoProfile;
  return { ...await fetchPublicProfile(demoProfileId), phone, gender };
}

export function useProfile(): ProfileState {
  const account = useAccount();
  const localEdits = useProfileStore((state) => state.localEdits);
  const profileId = account?.id ?? demoProfileId;
  const query = useQuery({
    queryKey: profileKey(profileId),
    queryFn: () => (account ? fetchOwnProfile() : fetchDemoProfile()),
    enabled: isSupabaseConfigured,
  });

  const metadataName: unknown = account?.user_metadata.full_name;
  const accountFallback: ProfileView | null = account
    ? {
        id: account.id,
        fullName: typeof metadataName === 'string' && metadataName.trim() ? metadataName.trim() : account.email ?? 'Хэрэглэгч',
        phone: '',
        gender: 'unspecified',
        rating: 0,
        isVerified: false,
        isAdmin: false,
      }
    : null;

  const base = query.data ?? accountFallback ?? demoProfile;
  const useLocalEdits = !account && localEdits !== null;
  return {
    profile: useLocalEdits ? { ...base, ...localEdits } : base,
    email: account?.email ?? null,
    mode: account ? 'account' : 'demo',
    source: query.data ? 'supabase' : 'demo',
    isLoading: isSupabaseConfigured && query.isPending,
    errorMessage: query.error instanceof Error ? query.error.message : null,
    hasLocalEdits: useLocalEdits,
    retry: () => { void query.refetch(); },
  };
}

export type SaveResult = { ok: true } | { ok: false; message: string };

/** Saves to Supabase for signed-in users; guests keep edits on this device only. */
export function useSaveProfile() {
  const account = useAccount();
  const updateLocal = useProfileStore((state) => state.updateDetails);
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: ({ id, details }: { id: string; details: ProfileDetails }) => updateProfile(id, details),
    onSuccess: (profile) => queryClient.setQueryData(profileKey(profile.id), profile),
  });

  async function save(details: ProfileDetails): Promise<SaveResult> {
    if (!account) {
      updateLocal(details);
      return { ok: true };
    }
    try {
      await mutation.mutateAsync({ id: account.id, details });
      return { ok: true };
    } catch (error) {
      if (error instanceof ProfileSaveError) {
        return { ok: false, message: error.code ? toAuthMessage({ code: error.code, message: error.message }) : error.message };
      }
      return { ok: false, message: toAuthMessage(error instanceof Error ? error : null) };
    }
  }

  return { save, saving: mutation.isPending };
}

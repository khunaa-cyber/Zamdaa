import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuthStore } from '@/features/auth/store';
import { DriverProfileSaveError, fetchMyDriverProfile, saveMyDriverProfile, saveMyVehicle } from '@/features/database/driver-profile-repository';
import { isSupabaseConfigured } from '@/features/database/supabase';
import { useDemoStore } from '@/features/demo/store';
import { resolveDriverAccess, type DriverAccessStatus, type DriverProfile, type DriverRegistration, type DriverVehicle } from './registration';

export type { DriverAccessStatus };

export type DriverAccess = {
  status: DriverAccessStatus;
  mode: 'account' | 'demo';
  profile: DriverProfile | null;
  verified: boolean;
  errorMessage: string | null;
  retry: () => void;
};

const driverProfileKey = (userId: string) => ['driver-profile', userId] as const;

function useAccountId(): string | null {
  return useAuthStore((state) => (state.status === 'signedIn' ? state.session?.user.id ?? null : null));
}

export function useDriverAccess(): DriverAccess {
  const accountId = useAccountId();
  const demoApproved = useDemoStore((state) => state.driverApproved);
  const query = useQuery({
    queryKey: driverProfileKey(accountId ?? 'guest'),
    queryFn: () => fetchMyDriverProfile(accountId as string),
    enabled: Boolean(accountId) && isSupabaseConfigured,
  });
  return {
    ...resolveDriverAccess({ accountId, demoApproved, query: { isPending: query.isPending, error: query.error, data: query.data } }),
    retry: () => { void query.refetch(); },
  };
}

export type DriverSaveResult = { ok: true; profile: DriverProfile } | { ok: false; message: string };

/** Saves the signed-in user's car and contact details; the driver section opens once it succeeds. */
export function useSaveDriverProfile() {
  const accountId = useAccountId();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: ({ userId, input }: { userId: string; input: DriverRegistration | { vehicle: DriverVehicle; vehicleOnly: true } }) =>
      'vehicleOnly' in input ? saveMyVehicle(userId, input.vehicle) : saveMyDriverProfile(userId, input),
    onSuccess: (profile, { userId }) => {
      queryClient.setQueryData(driverProfileKey(userId), profile);
      void queryClient.invalidateQueries({ queryKey: ['profile', userId] });
    },
  });

  async function save(input: DriverRegistration | { vehicle: DriverVehicle; vehicleOnly: true }): Promise<DriverSaveResult> {
    if (!accountId) return { ok: false, message: 'Жолоочоор бүртгүүлэхийн тулд нэвтэрнэ үү.' };
    try {
      return { ok: true, profile: await mutation.mutateAsync({ userId: accountId, input }) };
    } catch (error) {
      if (error instanceof DriverProfileSaveError || error instanceof Error) return { ok: false, message: error.message };
      return { ok: false, message: 'Хадгалж чадсангүй. Дахин оролдоно уу.' };
    }
  }

  return { save, saving: mutation.isPending };
}

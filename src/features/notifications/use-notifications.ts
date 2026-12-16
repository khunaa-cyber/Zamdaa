import { useQuery } from '@tanstack/react-query';

import { fetchNotifications } from '@/features/database/notification-repository';
import { useUserId } from '@/features/passenger/use-booking';

/** The signed-in user's latest notifications; guests have none. */
export function useNotifications() {
  const userId = useUserId();
  return useQuery({
    queryKey: ['notifications', userId],
    queryFn: () => fetchNotifications(userId as string),
    enabled: userId !== null,
    staleTime: 0,
    refetchInterval: 15_000,
  });
}

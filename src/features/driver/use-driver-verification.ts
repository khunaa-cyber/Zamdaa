import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  deleteOldDriverFiles, fetchDriverDocuments, fetchReviewQueue, reviewDriver, submitDriverDocuments, uploadDriverDocument, type DocumentPhoto,
} from '@/features/database/driver-verification-repository';
import type { DocumentKind, DriverSubmission } from './verification';

const documentsKey = (userId: string) => ['driver-documents', userId] as const;
const queueKey = ['driver-review-queue'] as const;
/** Signed links live 5 minutes; fetch new ones before they stop working. */
const LINK_REFRESH_MS = 240_000;

export function useDriverDocuments(userId: string | null) {
  return useQuery({
    queryKey: documentsKey(userId ?? 'none'),
    queryFn: () => fetchDriverDocuments(userId as string),
    enabled: userId !== null,
    staleTime: LINK_REFRESH_MS,
    refetchInterval: LINK_REFRESH_MS,
  });
}

/** Uploads and submits the signed-in driver's documents; both change the review status. */
export function useSendDocuments(userId: string | null) {
  const queryClient = useQueryClient();
  const refresh = () => Promise.all([
    queryClient.invalidateQueries({ queryKey: documentsKey(userId ?? 'none') }),
    queryClient.invalidateQueries({ queryKey: ['driver-profile', userId] }),
    queryClient.invalidateQueries({ queryKey: ['profile', userId] }),
  ]);
  const upload = useMutation({
    mutationFn: ({ kind, photo }: { kind: DocumentKind; photo: DocumentPhoto }) => uploadDriverDocument(userId as string, kind, photo),
    onSettled: refresh,
  });
  const submit = useMutation({ mutationFn: submitDriverDocuments, onSettled: refresh });
  return { upload, submit };
}

export function useReviewQueue(enabled: boolean) {
  return useQuery({
    queryKey: queueKey,
    queryFn: async () => {
      // Housekeeping must not keep an admin from the queue; it runs again next time.
      await deleteOldDriverFiles().catch((error: unknown) => console.warn('[admin] old driver files', error));
      return fetchReviewQueue();
    },
    enabled,
  });
}

export function useReviewDriver() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ submission, approve, reason }: { submission: DriverSubmission; approve: boolean; reason: string | null }) => reviewDriver(submission, approve, reason),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queueKey }),
  });
}
